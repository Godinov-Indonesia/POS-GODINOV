package service

import (
	"context"
	"crypto/rand"
	"fmt"
	"math/big"
	"strings"
	"time"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

type purchaseOrderService struct {
	poRepo         domain.PurchaseOrderRepository
	supplierRepo   domain.SupplierRepository
	productRepo    domain.SupplierProductRepository
	businessRepo   domain.BusinessRepository
	outletRepo     domain.OutletRepository
	txManager      database.TransactionManager
	restockLogSvc  domain.RestockLogService
	restockChecker domain.PurchaseOrderRestockChecker
	rawMaterialSvc domain.RawMaterialService
}

type POServiceOption func(*purchaseOrderService)

func WithPORestockIntegration(
	restockLogSvc domain.RestockLogService,
	restockChecker domain.PurchaseOrderRestockChecker,
	rawMaterialSvc domain.RawMaterialService,
) POServiceOption {
	return func(s *purchaseOrderService) {
		s.restockLogSvc = restockLogSvc
		s.restockChecker = restockChecker
		s.rawMaterialSvc = rawMaterialSvc
	}
}

func NewPurchaseOrderService(
	poRepo domain.PurchaseOrderRepository,
	supplierRepo domain.SupplierRepository,
	productRepo domain.SupplierProductRepository,
	businessRepo domain.BusinessRepository,
	outletRepo domain.OutletRepository,
	supplierTxManager database.TransactionManager,
	opts ...POServiceOption,
) domain.PurchaseOrderService {
	svc := &purchaseOrderService{
		poRepo:       poRepo,
		supplierRepo: supplierRepo,
		productRepo:  productRepo,
		businessRepo: businessRepo,
		outletRepo:   outletRepo,
		txManager:    supplierTxManager,
	}
	for _, opt := range opts {
		if opt != nil {
			opt(svc)
		}
	}
	return svc
}

func generatePONumber() string {
	n, err := rand.Int(rand.Reader, big.NewInt(9000))
	suffix := int64(1000)
	if err == nil {
		suffix += n.Int64()
	} else {
		suffix += time.Now().UnixNano() % 9000
	}
	return fmt.Sprintf("PO-%s-%04d", time.Now().Format("20060102"), suffix)
}

func (s *purchaseOrderService) ListRankedSuppliers(ctx context.Context, businessID, search string) ([]*domain.RankedSupplier, error) {
	return s.poRepo.ListRankedSuppliersForBusiness(ctx, businessID, search)
}

func (s *purchaseOrderService) ListRankedProducts(ctx context.Context, businessID, outletID, supplierID string, rawMaterialIDs []string, search string) ([]*domain.RankedSupplierProduct, error) {
	sup, err := s.supplierRepo.FindByID(ctx, supplierID)
	if err != nil {
		return nil, err
	}
	if sup.VerificationStatus != domain.SupplierStatusVerified {
		return nil, domain.ErrSupplierNotVerified
	}
	return s.poRepo.ListRankedProductsForSupplier(ctx, businessID, outletID, supplierID, rawMaterialIDs, search)
}

func (s *purchaseOrderService) CreatePO(ctx context.Context, businessID, userID string, req *domain.CreatePORequest) (*domain.PurchaseOrder, error) {
	if strings.TrimSpace(req.OutletID) == "" || strings.TrimSpace(req.SupplierID) == "" || len(req.Items) == 0 {
		return nil, fmt.Errorf("%w: outlet_id, supplier_id, dan minimal 1 item wajib diisi", domain.ErrPOInvalidInput)
	}

	sup, err := s.supplierRepo.FindByID(ctx, req.SupplierID)
	if err != nil {
		return nil, err
	}
	if sup.VerificationStatus != domain.SupplierStatusVerified {
		return nil, domain.ErrSupplierNotVerified
	}

	// Snapshot nama bisnis & outlet secara best-effort (tidak memblokir jika repo nil di unit test)
	businessName := ""
	if s.businessRepo != nil {
		if biz, bErr := s.businessRepo.GetByID(context.Background(), businessID); bErr == nil && biz != nil {
			businessName = biz.Name
		}
	}
	outletName := ""
	if s.outletRepo != nil {
		if outlet, oErr := s.outletRepo.GetByID(ctx, req.OutletID); oErr == nil && outlet != nil {
			outletName = outlet.Name
		}
	}

	poItems := make([]domain.PurchaseOrderItem, 0, len(req.Items))
	var subtotal float64

	for _, itemReq := range req.Items {
		if itemReq.OrderedQty <= 0 {
			return nil, fmt.Errorf("%w: jumlah pesanan harus lebih dari 0", domain.ErrPOInvalidInput)
		}
		prod, pErr := s.productRepo.FindByID(ctx, itemReq.SupplierProductID)
		if pErr != nil {
			return nil, pErr
		}
		if prod.SupplierID != sup.ID || prod.ApprovalStatus != domain.SupplierProductStatusApproved || !prod.IsActive {
			return nil, domain.ErrProductNotAvailable
		}
		if itemReq.OrderedQty < prod.MinOrderQty {
			return nil, fmt.Errorf("%w: %s minimal order %d %s", domain.ErrPOInvalidInput, prod.Name, prod.MinOrderQty, prod.UnitLabel)
		}
		if prod.StockQty < itemReq.OrderedQty {
			return nil, fmt.Errorf("%w: stok %s tersisa %d", domain.ErrPOInsufficientStock, prod.Name, prod.StockQty)
		}

		conv := itemReq.ConversionToBaseUnit
		if conv == nil && prod.SuggestedBaseQty > 0 {
			v := prod.SuggestedBaseQty
			conv = &v
		}

		lineSub := prod.Price * float64(itemReq.OrderedQty)
		subtotal += lineSub
		poItems = append(poItems, domain.PurchaseOrderItem{
			SupplierProductID:    prod.ID,
			ProductNameSnapshot:  prod.Name,
			UnitLabelSnapshot:    prod.UnitLabel,
			UnitPriceSnapshot:    prod.Price,
			OrderedQty:           itemReq.OrderedQty,
			Subtotal:             lineSub,
			MappedRawMaterialID:  itemReq.MappedRawMaterialID,
			ConversionToBaseUnit: conv,
		})
	}

	po := &domain.PurchaseOrder{
		PONumber:             generatePONumber(),
		BusinessID:           businessID,
		BusinessNameSnapshot: businessName,
		OutletID:             req.OutletID,
		OutletNameSnapshot:   outletName,
		SupplierID:           sup.ID,
		Status:               domain.POStatusAwaitingPayment,
		Subtotal:             subtotal,
		ShippingFee:          0,
		TotalAmount:          subtotal,
		PaymentVASnapshot: domain.PaymentVASnapshot{
			Bank:         sup.StaticVABank,
			VANumber:     sup.StaticVANumber,
			AccountName:  sup.StaticVAAccountName,
			Instructions: sup.PaymentInstructions,
		},
		PaymentMethod: "MOCK_STATIC_VA",
		OwnerNotes:    strings.TrimSpace(req.OwnerNotes),
		CreatedBy:     userID,
		Items:         poItems,
	}

	err = s.txManager.WithTransaction(ctx, func(txCtx context.Context) error {
		for _, it := range po.Items {
			if decErr := s.poRepo.DecrementProductStock(txCtx, it.SupplierProductID, it.OrderedQty); decErr != nil {
				return decErr
			}
		}
		return s.poRepo.CreatePO(txCtx, po)
	})
	if err != nil {
		return nil, err
	}

	po.SupplierCompanyName = sup.CompanyName
	po.SupplierPhone = sup.Phone
	po.SupplierCity = sup.City
	return po, nil
}

func (s *purchaseOrderService) ListForOwner(ctx context.Context, businessID string, filter domain.POFilter) ([]*domain.PurchaseOrder, int64, error) {
	return s.poRepo.ListByBusiness(ctx, businessID, filter)
}

func (s *purchaseOrderService) GetForOwner(ctx context.Context, businessID, poID string) (*domain.PurchaseOrder, error) {
	po, err := s.poRepo.FindByID(ctx, poID)
	if err != nil {
		return nil, err
	}
	if po.BusinessID != businessID {
		return nil, domain.ErrPOForbidden
	}
	return po, nil
}

// MarkPaid adalah seam tunggal transisi AWAITING_PAYMENT -> PAID.
// Di MVP dipanggil oleh tombol "Saya Sudah Bayar" (MOCK_STATIC_VA); nanti bisa dipanggil webhook Xendit/Midtrans.
func (s *purchaseOrderService) MarkPaid(ctx context.Context, businessID, poID, paymentSource string) (*domain.PurchaseOrder, error) {
	po, err := s.poRepo.FindByID(ctx, poID)
	if err != nil {
		return nil, err
	}
	if businessID != "" && po.BusinessID != businessID {
		return nil, domain.ErrPOForbidden
	}
	if po.Status != domain.POStatusAwaitingPayment {
		return nil, fmt.Errorf("%w: PO berstatus %s tidak dapat dibayar", domain.ErrPOInvalidTransition, po.Status)
	}
	if paymentSource == "" {
		paymentSource = "MOCK_STATIC_VA"
	}
	now := time.Now()
	if err := s.poRepo.UpdateFields(ctx, po.ID, map[string]any{
		"status":         domain.POStatusPaid,
		"payment_method": paymentSource,
		"paid_at":        now,
	}); err != nil {
		return nil, err
	}
	return s.poRepo.FindByID(ctx, po.ID)
}

func (s *purchaseOrderService) CancelByOwner(ctx context.Context, businessID, poID, reason string) (*domain.PurchaseOrder, error) {
	po, err := s.poRepo.FindByID(ctx, poID)
	if err != nil {
		return nil, err
	}
	if po.BusinessID != businessID {
		return nil, domain.ErrPOForbidden
	}
	if po.Status != domain.POStatusAwaitingPayment {
		return nil, fmt.Errorf("%w: Owner hanya dapat membatalkan PO saat menunggu pembayaran", domain.ErrPOInvalidTransition)
	}
	reason = strings.TrimSpace(reason)
	if reason == "" {
		reason = "Dibatalkan oleh Owner"
	}

	err = s.txManager.WithTransaction(ctx, func(txCtx context.Context) error {
		for _, it := range po.Items {
			if incErr := s.poRepo.IncrementProductStock(txCtx, it.SupplierProductID, it.OrderedQty); incErr != nil {
				return incErr
			}
		}
		return s.poRepo.UpdateFields(txCtx, po.ID, map[string]any{
			"status":            domain.POStatusCancelled,
			"cancelled_reason":  reason,
			"cancelled_by_role": "OWNER",
		})
	})
	if err != nil {
		return nil, err
	}
	return s.poRepo.FindByID(ctx, po.ID)
}

// ReceiveByOwner menjalankan Idempotent Tenant-First Sync saat Owner menerima barang PO:
// 1. Validasi PO milik bisnis & status SHIPPED.
// 2. Buat bahan baku baru di Tenant DB bila diminta (inline create).
// 3. Sinkronkan stok, Moving Average HPP, dan pembukuan ke Tenant DB via RecordBulkRestock (idempoten by purchase_order_id).
// 4. Commit status RECEIVED + received_qty + simpan mapping history di Supplier DB.
func (s *purchaseOrderService) ReceiveByOwner(ctx context.Context, businessID, userID, poID string, req *domain.ReceivePORequest) (*domain.PurchaseOrder, error) {
	if req == nil || len(req.Items) == 0 {
		return nil, fmt.Errorf("%w: daftar item penerimaan wajib diisi", domain.ErrPOInvalidInput)
	}

	po, err := s.poRepo.FindByID(ctx, poID)
	if err != nil {
		return nil, err
	}
	if po.BusinessID != businessID {
		return nil, domain.ErrPOForbidden
	}
	if po.Status != domain.POStatusShipped || po.RestockSyncedAt != nil {
		return nil, fmt.Errorf("%w: hanya PO berstatus SHIPPED yang belum disinkronkan yang dapat diterima", domain.ErrPOInvalidTransition)
	}

	itemByID := make(map[string]domain.PurchaseOrderItem, len(po.Items))
	for _, it := range po.Items {
		itemByID[it.ID] = it
	}

	itemUpdates := make([]domain.ReceivePOItemUpdate, 0, len(req.Items))
	mappings := make([]domain.BusinessSupplierProductMapping, 0, len(req.Items))
	bulkReqs := make([]*domain.CreateBulkRestockLogRequest, 0, len(req.Items))

	poIDCopy := po.ID
	supplierName := po.SupplierCompanyName
	if supplierName == "" {
		supplierName = "Supplier PO " + po.PONumber
	}

	for _, rItem := range req.Items {
		poItem, exists := itemByID[rItem.ItemID]
		if !exists {
			return nil, fmt.Errorf("%w: item PO %s tidak ditemukan", domain.ErrPOInvalidInput, rItem.ItemID)
		}
		if rItem.ReceivedQty < 0 {
			return nil, fmt.Errorf("%w: qty diterima tidak boleh negatif", domain.ErrPOInvalidInput)
		}

		// Item kosong / tidak diterima: tetap catat received_qty = 0 tanpa masuk restock
		if rItem.ReceivedQty == 0 {
			itemUpdates = append(itemUpdates, domain.ReceivePOItemUpdate{
				ItemID:               poItem.ID,
				ReceivedQty:          0,
				MappedRawMaterialID:  poItem.MappedRawMaterialID,
				ConversionToBaseUnit: poItem.ConversionToBaseUnit,
			})
			continue
		}

		conv := rItem.ConversionToBaseUnit
		if conv <= 0 {
			return nil, fmt.Errorf("%w: konversi satuan dasar untuk %s harus lebih dari 0", domain.ErrPOInvalidInput, poItem.ProductNameSnapshot)
		}

		costPerBaseUnit := poItem.UnitPriceSnapshot / conv
		rmID := strings.TrimSpace(rItem.RawMaterialID)

		if rmID == "" {
			if rItem.CreateRawMaterial == nil {
				return nil, fmt.Errorf("%w: pilih bahan baku atau buat bahan baku baru untuk %s", domain.ErrPOInvalidInput, poItem.ProductNameSnapshot)
			}
			if s.rawMaterialSvc == nil {
				return nil, fmt.Errorf("layanan pembuatan bahan baku belum tersedia")
			}
			rmName := strings.TrimSpace(rItem.CreateRawMaterial.Name)
			rmUnit := strings.TrimSpace(rItem.CreateRawMaterial.Unit)
			if rmName == "" || rmUnit == "" {
				return nil, fmt.Errorf("%w: nama dan satuan dasar bahan baku baru wajib diisi", domain.ErrPOInvalidInput)
			}
			pkgUnit := rItem.CreateRawMaterial.PackageUnit
			if pkgUnit == nil || strings.TrimSpace(*pkgUnit) == "" {
				u := poItem.UnitLabelSnapshot
				pkgUnit = &u
			}
			qtyPerPkg := rItem.CreateRawMaterial.QuantityPerPackage
			if qtyPerPkg == nil || *qtyPerPkg <= 0 {
				c := conv
				qtyPerPkg = &c
			}
			createdRM, cErr := s.rawMaterialSvc.Create(ctx, businessID, po.OutletID, &domain.CreateRawMaterialRequest{
				Name:               rmName,
				Unit:               rmUnit,
				PackageUnit:        pkgUnit,
				QuantityPerPackage: qtyPerPkg,
				PackageStock:       0,
				LooseStock:         0,
				CostPerUnit:        costPerBaseUnit,
			})
			if cErr != nil {
				return nil, fmt.Errorf("gagal membuat bahan baku baru %s: %w", rmName, cErr)
			}
			rmID = createdRM.ID
		}

		rmIDCopy := rmID
		convCopy := conv
		itemUpdates = append(itemUpdates, domain.ReceivePOItemUpdate{
			ItemID:               poItem.ID,
			ReceivedQty:          rItem.ReceivedQty,
			MappedRawMaterialID:  &rmIDCopy,
			ConversionToBaseUnit: &convCopy,
		})
		mappings = append(mappings, domain.BusinessSupplierProductMapping{
			BusinessID:           businessID,
			OutletID:             po.OutletID,
			SupplierID:           po.SupplierID,
			SupplierProductID:    poItem.SupplierProductID,
			RawMaterialID:        rmID,
			ConversionToBaseUnit: conv,
			LastUnitPrice:        poItem.UnitPriceSnapshot,
		})
		bulkReqs = append(bulkReqs, &domain.CreateBulkRestockLogRequest{
			RawMaterialID:   rmID,
			Quantity:        float64(rItem.ReceivedQty) * conv,
			CostPerUnit:     costPerBaseUnit,
			SupplierName:    supplierName,
			PurchaseOrderID: &poIDCopy,
		})
	}

	// Tenant-First Idempotent Sync: cegah duplikasi stok saat retry
	if len(bulkReqs) > 0 && s.restockLogSvc != nil {
		alreadySynced := false
		if s.restockChecker != nil {
			var chkErr error
			alreadySynced, chkErr = s.restockChecker.ExistsByPurchaseOrderID(ctx, po.ID)
			if chkErr != nil {
				return nil, chkErr
			}
		}
		if !alreadySynced {
			if _, syncErr := s.restockLogSvc.RecordBulkRestock(ctx, businessID, po.OutletID, userID, bulkReqs); syncErr != nil {
				return nil, fmt.Errorf("gagal sinkronisasi restock ke tenant: %w", syncErr)
			}
		}
	}

	idempKey := "po-receive-" + po.ID
	if err := s.txManager.WithTransaction(ctx, func(txCtx context.Context) error {
		return s.poRepo.SaveReceiveAndMappings(txCtx, po.ID, userID, idempKey, itemUpdates, mappings)
	}); err != nil {
		return nil, err
	}

	return s.poRepo.FindByID(ctx, po.ID)
}

func (s *purchaseOrderService) ListForSupplier(ctx context.Context, supplierID string, filter domain.POFilter) ([]*domain.PurchaseOrder, int64, error) {
	return s.poRepo.ListBySupplier(ctx, supplierID, filter)
}

func (s *purchaseOrderService) GetForSupplier(ctx context.Context, supplierID, poID string) (*domain.PurchaseOrder, error) {
	po, err := s.poRepo.FindByID(ctx, poID)
	if err != nil {
		return nil, err
	}
	if po.SupplierID != supplierID {
		return nil, domain.ErrPOForbidden
	}
	return po, nil
}

func (s *purchaseOrderService) ProcessBySupplier(ctx context.Context, supplierID, poID string) (*domain.PurchaseOrder, error) {
	po, err := s.poRepo.FindByID(ctx, poID)
	if err != nil {
		return nil, err
	}
	if po.SupplierID != supplierID {
		return nil, domain.ErrPOForbidden
	}
	if po.Status != domain.POStatusPaid {
		return nil, fmt.Errorf("%w: hanya PO berstatus PAID yang dapat diproses", domain.ErrPOInvalidTransition)
	}
	if err := s.poRepo.UpdateFields(ctx, po.ID, map[string]any{
		"status": domain.POStatusProcessing,
	}); err != nil {
		return nil, err
	}
	return s.poRepo.FindByID(ctx, po.ID)
}

func (s *purchaseOrderService) ShipBySupplier(ctx context.Context, supplierID, poID string, req *domain.ShipPORequest) (*domain.PurchaseOrder, error) {
	po, err := s.poRepo.FindByID(ctx, poID)
	if err != nil {
		return nil, err
	}
	if po.SupplierID != supplierID {
		return nil, domain.ErrPOForbidden
	}
	if po.Status != domain.POStatusProcessing {
		return nil, fmt.Errorf("%w: hanya PO berstatus PROCESSING yang dapat dikirim", domain.ErrPOInvalidTransition)
	}
	courier := strings.TrimSpace(req.CourierName)
	if courier == "" {
		return nil, fmt.Errorf("%w: nama kurir / armada wajib diisi", domain.ErrPOInvalidInput)
	}
	now := time.Now()
	if err := s.poRepo.UpdateFields(ctx, po.ID, map[string]any{
		"status":          domain.POStatusShipped,
		"courier_name":    courier,
		"tracking_number": strings.TrimSpace(req.TrackingNumber),
		"shipping_note":   strings.TrimSpace(req.ShippingNote),
		"shipped_at":      now,
	}); err != nil {
		return nil, err
	}
	return s.poRepo.FindByID(ctx, po.ID)
}

func (s *purchaseOrderService) CancelBySupplier(ctx context.Context, supplierID, poID, reason string) (*domain.PurchaseOrder, error) {
	po, err := s.poRepo.FindByID(ctx, poID)
	if err != nil {
		return nil, err
	}
	if po.SupplierID != supplierID {
		return nil, domain.ErrPOForbidden
	}
	if po.Status != domain.POStatusPaid && po.Status != domain.POStatusProcessing {
		return nil, fmt.Errorf("%w: Supplier hanya dapat membatalkan PO berstatus PAID atau PROCESSING", domain.ErrPOInvalidTransition)
	}
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return nil, fmt.Errorf("%w: alasan pembatalan wajib diisi", domain.ErrPOInvalidInput)
	}

	err = s.txManager.WithTransaction(ctx, func(txCtx context.Context) error {
		for _, it := range po.Items {
			if incErr := s.poRepo.IncrementProductStock(txCtx, it.SupplierProductID, it.OrderedQty); incErr != nil {
				return incErr
			}
		}
		return s.poRepo.UpdateFields(txCtx, po.ID, map[string]any{
			"status":            domain.POStatusCancelled,
			"cancelled_reason":  reason,
			"cancelled_by_role": "SUPPLIER",
		})
	})
	if err != nil {
		return nil, err
	}
	return s.poRepo.FindByID(ctx, po.ID)
}
