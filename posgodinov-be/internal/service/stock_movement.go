package service

import (
	"cmp"
	"context"
	"errors"
	"math"
	"slices"

	"posgodinov-backend/internal/domain"
)

// bomStockAdjuster menggerakkan stok bahan baku lewat resep (BOM).
//
// ═══════════════════════════════════════════════════════════════════════════
// SATU TEMPAT, TIGA PEMANGGIL
// ═══════════════════════════════════════════════════════════════════════════
//
// Penjualan memotong stok, void mengembalikannya, retur mengembalikan sebagian.
// Ketiganya menempuh penelusuran BOM yang persis sama. Menyalinnya ke tiga
// tempat berarti perubahan berikutnya — mis. penanganan produk tanpa resep, atau
// pembulatan satuan — akan mengenai dua di antaranya dan meninggalkan satu yang
// diam-diam memakai aturan lama. Yang terlewat itu adalah tempat stok bocor.
//
// Seluruh metode di sini **mengandaikan pemanggilnya sudah membuka transaksi
// basis data**; `LockByID` menahan baris bahan baku sampai transaksi itu
// selesai. Dipanggil di luar transaksi, kuncinya dilepas begitu kueri selesai
// dan dua sinkronisasi bersamaan dapat saling menimpa.
type bomStockAdjuster struct {
	productRepo  domain.ProductRepository
	rawMatRepo   domain.RawMaterialRepository
	policyEngine domain.PolicyEngine
}

// applyToProduct menambah (`sign = +1`) atau mengurangi (`sign = -1`) stok
// bahan baku untuk sejumlah `quantity` unit produk.
//
// Produk yang sudah lenyap dari master data **dilewati, bukan digagalkan**:
// pemilik boleh menghapus produk kapan saja, dan penjualan yang sudah terjadi
// tidak boleh gagal tersinkron karena katalognya berubah setelahnya.
//
// Stok **boleh menjadi negatif**. Itu bukan kelalaian: memaksa stok berhenti di
// nol berarti menyembunyikan selisih yang justru harus dilihat pemilik pada
// opname berikutnya.
func (a bomStockAdjuster) applyToProduct(
	ctx context.Context,
	productID string,
	quantity int,
	sign float64,
	scope ...string,
) error {
	if quantity == 0 {
		return nil
	}
	if quantity < 0 {
		return errors.New("kuantitas item harus lebih besar dari nol")
	}

	product, err := a.productRepo.GetByID(ctx, productID)
	if err != nil || product == nil {
		return nil // produk sudah tidak ada — lihat catatan di atas
	}
	if len(scope) > 0 && scope[0] != "" && product.OutletID != "" && product.OutletID != scope[0] {
		return errors.New("produk bukan milik outlet ini")
	}

	allowAutoUnpack := true
	if a.policyEngine != nil && len(scope) > 1 && scope[1] != "" {
		allowAutoUnpack = a.policyEngine.AssertFeature(ctx, scope[1], "dual_stock_auto_unpack") == nil
	}

	recipes := slices.Clone(product.Recipes)
	slices.SortFunc(recipes, func(a, b *domain.ProductRecipe) int {
		return cmp.Compare(a.RawMaterialID, b.RawMaterialID)
	})

	for _, recipe := range recipes {
		rm, err := a.rawMatRepo.LockByID(ctx, recipe.RawMaterialID)
		if err != nil {
			// Bahan baku yang hilang diperlakukan sama dengan produk yang
			// hilang: dilewati, bukan menggagalkan seluruh batch.
			continue
		}

		delta := recipe.Quantity * float64(quantity)

		if sign < 0 {
			// Pengurangan stok: potong dari loose_stock dulu, auto-unpack jika kurang & fitur diizinkan paket
			if allowAutoUnpack && rm.LooseStock < delta && rm.PackageStock > 0 && rm.QuantityPerPackage != nil && *rm.QuantityPerPackage > 0 {
				deficit := delta - rm.LooseStock
				qtyPerPkg := *rm.QuantityPerPackage
				packagesNeeded := int(math.Ceil(deficit / qtyPerPkg))
				if packagesNeeded > rm.PackageStock {
					packagesNeeded = rm.PackageStock
				}
				rm.PackageStock -= packagesNeeded
				rm.LooseStock += float64(packagesNeeded) * qtyPerPkg
			}
			rm.LooseStock -= delta
		} else {
			// Pengembalian stok (void / retur): kembalikan ke loose_stock
			rm.LooseStock += delta
		}

		if err := a.rawMatRepo.Update(ctx, rm); err != nil {
			return err
		}
	}
	return nil
}

// deductTransaction memotong stok untuk seluruh item sebuah transaksi.
func (a bomStockAdjuster) deductTransaction(ctx context.Context, trx *domain.Transaction) error {
	return a.applyTransaction(ctx, trx, -1)
}

// restoreTransaction mengembalikan stok PENUH — dipakai jalur Void.
//
// Void menyatakan transaksi tidak pernah terjadi, sehingga seluruh bahan baku
// kembali. Berbeda dari Retur, yang mengembalikan hanya item ber-`restock`.
func (a bomStockAdjuster) restoreTransaction(ctx context.Context, trx *domain.Transaction) error {
	return a.applyTransaction(ctx, trx, +1)
}

func (a bomStockAdjuster) applyTransaction(
	ctx context.Context,
	trx *domain.Transaction,
	sign float64,
) error {
	for _, item := range trx.Items {
		if item.ProductID == nil || *item.ProductID == "" {
			continue // Lewati header paket tanpa product_id
		}
		if err := a.applyToProduct(ctx, *item.ProductID, item.Quantity, sign, trx.OutletID, trx.BusinessID); err != nil {
			return err
		}
	}
	return nil
}

// deductWaste memotong stok untuk satu laporan pembuangan.
//
// ⚠️ **Tidak dipakai jalur Retur.** Barang yang tidak kembali ke stok pada retur
// stoknya memang sudah terpotong saat penjualan; memotongnya lagi akan
// menghitung barang yang sama dua kali. Lihat `returnService.applyStockMovement`.
func (a bomStockAdjuster) deductWaste(ctx context.Context, waste *domain.ProductWaste) error {
	return a.applyToProduct(ctx, waste.ProductID, waste.Quantity, -1, waste.OutletID, waste.BusinessID)
}
