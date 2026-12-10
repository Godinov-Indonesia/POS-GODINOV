package database

import (
	"context"

	"gorm.io/gorm"
)

type contextKey string

const (
	txKey         contextKey = "gorm_transaction"
	supplierTxKey contextKey = "supplier_gorm_transaction"
	BusinessDBKey contextKey = "tenant_db"
	OutletIDKey   contextKey = "outlet_id"
)

// TransactionManager adalah kontrak untuk menjalankan fungsi di dalam scope transaksi
type TransactionManager interface {
	WithTransaction(ctx context.Context, fn func(ctx context.Context) error) error
}

type postgresTransactionManager struct {
	db *gorm.DB
}

func NewTransactionManager(db *gorm.DB) TransactionManager {
	return &postgresTransactionManager{db: db}
}

// WithTransaction membungkus fungsi callback ke dalam sebuah DB transaction.
// Jika terjadi error pada `fn`, transaksi akan otomatis di-Rollback.
func (tm *postgresTransactionManager) WithTransaction(ctx context.Context, fn func(ctx context.Context) error) error {
	// IKUT SERTA pada transaksi yang sudah berjalan, jangan membuka yang kedua.
	//
	// `tm.db` selalu koneksi ROOT, bukan handle transaksi dari context. Tanpa
	// penjaga ini, panggilan bersarang akan membuka transaksi KEDUA yang berdiri
	// sendiri: ia commit walau transaksi luar di-rollback, sehingga sebagian
	// perubahan bertahan dan sebagian lenyap. Kegagalan seperti itu tidak
	// memunculkan galat apa pun — ia hanya menyisakan data yang tidak konsisten.
	//
	// Ikut serta, bukan SavePoint: bila langkah dalam gagal, seluruh unit logis
	// memang harus batal. Galatnya merambat ke atas dan transaksi luar
	// menggulungnya.
	if _, ok := ctx.Value(txKey).(*gorm.DB); ok {
		return fn(ctx)
	}

	// First determine which DB to use (Tenant vs Default)
	dbToUse := GetDB(ctx, tm.db)

	return dbToUse.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if outletID, ok := ctx.Value(OutletIDKey).(string); ok && outletID != "" {
			if err := tx.Exec("SELECT set_config('app.current_outlet_id', ?, true)", outletID).Error; err != nil {
				return err
			}
		}
		// Simpan object transaksi GORM ke dalam Context
		txCtx := context.WithValue(ctx, txKey, tx)
		return fn(txCtx)
	})
}

// GetDB adalah helper method untuk mengambil instance DB.
// Jika di dalam context terdapat transaksi aktif, maka ia akan mengembalikan DB Transaksi.
// Jika tidak ada transaksi, ia mengecek DB Tenant.
// Jika tidak ada, ia mengembalikan DB koneksi standard (Landlord).
func GetDB(ctx context.Context, defaultDB *gorm.DB) *gorm.DB {
	// 1. Transaction has highest priority
	if tx, ok := ctx.Value(txKey).(*gorm.DB); ok {
		return tx
	}
	
	// 2. Business DB has second priority
	if businessDB, ok := ctx.Value(BusinessDBKey).(*gorm.DB); ok && businessDB != nil {
		return businessDB
	}
	
	// 3. Fallback to default (Landlord) DB
	return defaultDB
}

// supplierTransactionManager mengelola transaksi khusus untuk Supplier DB,
// terisolasi dari BusinessDBKey agar request Owner tetap menulis ke posgodinov_supplier.
type supplierTransactionManager struct {
	db *gorm.DB
}

func NewSupplierTransactionManager(db *gorm.DB) TransactionManager {
	return &supplierTransactionManager{db: db}
}

func (tm *supplierTransactionManager) WithTransaction(ctx context.Context, fn func(ctx context.Context) error) error {
	if _, ok := ctx.Value(supplierTxKey).(*gorm.DB); ok {
		return fn(ctx)
	}
	return tm.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		txCtx := context.WithValue(ctx, supplierTxKey, tx)
		return fn(txCtx)
	})
}

// GetSupplierDB mengembalikan transaksi Supplier DB aktif jika ada, selain itu koneksi default Supplier DB.
func GetSupplierDB(ctx context.Context, defaultDB *gorm.DB) *gorm.DB {
	if tx, ok := ctx.Value(supplierTxKey).(*gorm.DB); ok {
		return tx
	}
	return defaultDB
}

// MockTransactionManager khusus digunakan di Unit / Feature Testing
type MockTransactionManager struct{}

func NewMockTransactionManager() TransactionManager {
	return &MockTransactionManager{}
}

func (m *MockTransactionManager) WithTransaction(ctx context.Context, fn func(ctx context.Context) error) error {
	// Jalankan secara langsung tanpa inisiasi DB GORM di mock test
	return fn(ctx)
}
