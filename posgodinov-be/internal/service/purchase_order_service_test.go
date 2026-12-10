package service_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

type fakePORepo struct {
	pos      map[string]*domain.PurchaseOrder
	products *fakeSupplierProductRepo
	mappings []domain.BusinessSupplierProductMapping
	seq      int
}

func newFakePORepo(products *fakeSupplierProductRepo) *fakePORepo {
	return &fakePORepo{pos: make(map[string]*domain.PurchaseOrder), products: products}
}

func (r *fakePORepo) ListRankedSuppliersForBusiness(_ context.Context, _, _ string) ([]*domain.RankedSupplier, error) {
	return nil, nil
}
func (r *fakePORepo) ListRankedProductsForSupplier(_ context.Context, _, _, _ string, _ []string, _ string) ([]*domain.RankedSupplierProduct, error) {
	return nil, nil
}
func (r *fakePORepo) CreatePO(_ context.Context, po *domain.PurchaseOrder) error {
	r.seq++
	po.ID = "po-" + string(rune('0'+r.seq))
	for i := range po.Items {
		if po.Items[i].ID == "" {
			po.Items[i].ID = po.ID + "-item-" + string(rune('1'+i))
		}
	}
	cp := *po
	cp.Items = append([]domain.PurchaseOrderItem(nil), po.Items...)
	r.pos[po.ID] = &cp
	return nil
}
func (r *fakePORepo) DecrementProductStock(_ context.Context, productID string, qty int) error {
	p, ok := r.products.items[productID]
	if !ok || p.StockQty < qty {
		return domain.ErrPOInsufficientStock
	}
	p.StockQty -= qty
	return nil
}
func (r *fakePORepo) IncrementProductStock(_ context.Context, productID string, qty int) error {
	if p, ok := r.products.items[productID]; ok {
		p.StockQty += qty
	}
	return nil
}
func (r *fakePORepo) FindByID(_ context.Context, id string) (*domain.PurchaseOrder, error) {
	po, ok := r.pos[id]
	if !ok {
		return nil, domain.ErrPONotFound
	}
	cp := *po
	cp.Items = append([]domain.PurchaseOrderItem(nil), po.Items...)
	return &cp, nil
}
func (r *fakePORepo) ListByBusiness(_ context.Context, businessID string, _ domain.POFilter) ([]*domain.PurchaseOrder, int64, error) {
	var out []*domain.PurchaseOrder
	for _, po := range r.pos {
		if po.BusinessID == businessID {
			cp := *po
			out = append(out, &cp)
		}
	}
	return out, int64(len(out)), nil
}
func (r *fakePORepo) ListBySupplier(_ context.Context, supplierID string, _ domain.POFilter) ([]*domain.PurchaseOrder, int64, error) {
	var out []*domain.PurchaseOrder
	for _, po := range r.pos {
		if po.SupplierID == supplierID {
			cp := *po
			out = append(out, &cp)
		}
	}
	return out, int64(len(out)), nil
}
func (r *fakePORepo) UpdateFields(_ context.Context, poID string, updates map[string]any) error {
	po, ok := r.pos[poID]
	if !ok {
		return domain.ErrPONotFound
	}
	if v, ok := updates["status"].(string); ok {
		po.Status = v
	}
	if v, ok := updates["courier_name"].(string); ok {
		po.CourierName = v
	}
	if v, ok := updates["tracking_number"].(string); ok {
		po.TrackingNumber = v
	}
	if v, ok := updates["cancelled_reason"].(string); ok {
		po.CancelledReason = v
	}
	if v, ok := updates["paid_at"].(time.Time); ok {
		po.PaidAt = &v
	}
	return nil
}

func (r *fakePORepo) SaveReceiveAndMappings(_ context.Context, poID, receivedBy, idempKey string, itemUpdates []domain.ReceivePOItemUpdate, mappings []domain.BusinessSupplierProductMapping) error {
	po, ok := r.pos[poID]
	if !ok {
		return domain.ErrPONotFound
	}
	now := time.Now()
	po.Status = domain.POStatusReceived
	po.ReceivedAt = &now
	po.ReceivedBy = &receivedBy
	po.RestockSyncedAt = &now
	po.RestockIdempotencyKey = &idempKey
	for _, upd := range itemUpdates {
		for i := range po.Items {
			if po.Items[i].ID == upd.ItemID {
				q := upd.ReceivedQty
				po.Items[i].ReceivedQty = &q
				po.Items[i].MappedRawMaterialID = upd.MappedRawMaterialID
				po.Items[i].ConversionToBaseUnit = upd.ConversionToBaseUnit
			}
		}
	}
	r.mappings = append(r.mappings, mappings...)
	return nil
}

type fakeRestockSync struct {
	calls   int
	synced  map[string]bool
	lastReq []*domain.CreateBulkRestockLogRequest
}

func (f *fakeRestockSync) RecordRestock(context.Context, string, string, string, string, *domain.CreateRestockLogRequest) (*domain.RestockLog, error) {
	return nil, nil
}
func (f *fakeRestockSync) RecordBulkRestock(_ context.Context, _, _, _ string, reqs []*domain.CreateBulkRestockLogRequest) ([]*domain.RestockLog, error) {
	f.calls++
	f.lastReq = reqs
	for _, req := range reqs {
		if req.PurchaseOrderID != nil {
			f.synced[*req.PurchaseOrderID] = true
		}
	}
	return nil, nil
}
func (f *fakeRestockSync) GetAllByOutlet(context.Context, string, string) ([]*domain.RestockLog, error) {
	return nil, nil
}
func (f *fakeRestockSync) ExistsByPurchaseOrderID(_ context.Context, poID string) (bool, error) {
	return f.synced[poID], nil
}

type fakeRawMaterialCreator struct {
	created []*domain.CreateRawMaterialRequest
}

func (f *fakeRawMaterialCreator) Create(_ context.Context, _, _ string, req *domain.CreateRawMaterialRequest) (*domain.RawMaterial, error) {
	f.created = append(f.created, req)
	return &domain.RawMaterial{ID: "rm-new-1", Name: req.Name, Unit: req.Unit}, nil
}
func (f *fakeRawMaterialCreator) CreateBulk(context.Context, string, string, []*domain.CreateRawMaterialRequest) ([]*domain.RawMaterial, error) {
	return nil, nil
}
func (f *fakeRawMaterialCreator) GetAllByOutlet(context.Context, string, string) ([]*domain.RawMaterial, error) {
	return nil, nil
}
func (f *fakeRawMaterialCreator) Update(context.Context, string, string, *domain.UpdateRawMaterialRequest) (*domain.RawMaterial, error) {
	return nil, nil
}
func (f *fakeRawMaterialCreator) Delete(context.Context, string, string) error { return nil }

func TestPurchaseOrderLifecycleAndStockReservation(t *testing.T) {
	ctx := context.Background()
	supRepo := newFakeSupplierRepo()
	prodRepo := newFakeSupplierProductRepo()
	poRepo := newFakePORepo(prodRepo)

	sup := &domain.Supplier{
		ID:                  "sup-1",
		Email:               "s@example.com",
		CompanyName:         "PT Kopi",
		VerificationStatus:  domain.SupplierStatusVerified,
		StaticVABank:        "BCA",
		StaticVANumber:      "88081234567890",
		StaticVAAccountName: "PT Kopi",
		PaymentInstructions: "Transfer ke VA",
	}
	_ = supRepo.Create(ctx, sup)

	prod := &domain.SupplierProduct{
		SupplierID:        sup.ID,
		Name:              "Biji Kopi Arabika 1kg",
		UnitLabel:         "Pack 1kg",
		SuggestedBaseUnit: "gram",
		SuggestedBaseQty:  1000,
		Price:             150000,
		MinOrderQty:       2,
		StockQty:          10,
		ApprovalStatus:    domain.SupplierProductStatusApproved,
		IsActive:          true,
	}
	_ = prodRepo.Create(ctx, prod)

	svc := service.NewPurchaseOrderService(poRepo, supRepo, prodRepo, nil, nil, database.NewMockTransactionManager())

	// 1. Create PO reserves stock and snapshots Static VA
	po, err := svc.CreatePO(ctx, "biz-1", "owner-1", &domain.CreatePORequest{
		OutletID:   "outlet-1",
		SupplierID: sup.ID,
		Items:      []domain.CreatePOItemRequest{{SupplierProductID: prod.ID, OrderedQty: 3}},
	})
	if err != nil {
		t.Fatalf("create PO failed: %v", err)
	}
	if po.Status != domain.POStatusAwaitingPayment || po.TotalAmount != 450000 {
		t.Fatalf("unexpected PO: status=%s total=%v", po.Status, po.TotalAmount)
	}
	if po.PaymentVASnapshot.VANumber != "88081234567890" {
		t.Fatalf("expected VA snapshot, got %+v", po.PaymentVASnapshot)
	}
	if prodRepo.items[prod.ID].StockQty != 7 {
		t.Fatalf("expected stock reserved to 7, got %d", prodRepo.items[prod.ID].StockQty)
	}

	// 2. Supplier cannot process before PAID
	if _, err := svc.ProcessBySupplier(ctx, sup.ID, po.ID); !errors.Is(err, domain.ErrPOInvalidTransition) {
		t.Fatalf("expected invalid transition before PAID, got %v", err)
	}

	// 3. Direct Mock Pay -> PAID -> PROCESSING -> SHIPPED
	po, err = svc.MarkPaid(ctx, "biz-1", po.ID, "MOCK_STATIC_VA")
	if err != nil || po.Status != domain.POStatusPaid {
		t.Fatalf("mark paid failed: err=%v status=%s", err, po.Status)
	}
	po, err = svc.ProcessBySupplier(ctx, sup.ID, po.ID)
	if err != nil || po.Status != domain.POStatusProcessing {
		t.Fatalf("process failed: err=%v status=%s", err, po.Status)
	}
	po, err = svc.ShipBySupplier(ctx, sup.ID, po.ID, &domain.ShipPORequest{
		CourierName:    "Kurir Internal",
		TrackingNumber: "RESI-001",
	})
	if err != nil || po.Status != domain.POStatusShipped || po.CourierName != "Kurir Internal" {
		t.Fatalf("ship failed: err=%v po=%+v", err, po)
	}

	// 4. Owner cancel on new PO restores stock
	po2, err := svc.CreatePO(ctx, "biz-1", "owner-1", &domain.CreatePORequest{
		OutletID:   "outlet-1",
		SupplierID: sup.ID,
		Items:      []domain.CreatePOItemRequest{{SupplierProductID: prod.ID, OrderedQty: 2}},
	})
	if err != nil || prodRepo.items[prod.ID].StockQty != 5 {
		t.Fatalf("create PO2 failed: err=%v stock=%d", err, prodRepo.items[prod.ID].StockQty)
	}
	po2, err = svc.CancelByOwner(ctx, "biz-1", po2.ID, "Salah jumlah")
	if err != nil || po2.Status != domain.POStatusCancelled || prodRepo.items[prod.ID].StockQty != 7 {
		t.Fatalf("cancel PO2 failed: err=%v status=%s stock=%d", err, po2.Status, prodRepo.items[prod.ID].StockQty)
	}
}

func TestPurchaseOrderReceiveCrossDBSyncAndIdempotency(t *testing.T) {
	ctx := context.Background()
	supRepo := newFakeSupplierRepo()
	prodRepo := newFakeSupplierProductRepo()
	poRepo := newFakePORepo(prodRepo)
	restockSync := &fakeRestockSync{synced: make(map[string]bool)}
	rmCreator := &fakeRawMaterialCreator{}

	sup := &domain.Supplier{
		ID:                 "sup-1",
		Email:              "s2@example.com",
		CompanyName:        "PT Dairy",
		VerificationStatus: domain.SupplierStatusVerified,
		StaticVABank:       "BCA",
		StaticVANumber:     "88081234567899",
	}
	_ = supRepo.Create(ctx, sup)

	prod := &domain.SupplierProduct{
		SupplierID:        sup.ID,
		Name:              "Susu UHT 12x1L",
		UnitLabel:         "Karton",
		SuggestedBaseUnit: "ml",
		SuggestedBaseQty:  12000,
		Price:             240000,
		MinOrderQty:       1,
		StockQty:          20,
		ApprovalStatus:    domain.SupplierProductStatusApproved,
		IsActive:          true,
	}
	_ = prodRepo.Create(ctx, prod)

	svc := service.NewPurchaseOrderService(
		poRepo, supRepo, prodRepo, nil, nil, database.NewMockTransactionManager(),
		service.WithPORestockIntegration(restockSync, restockSync, rmCreator),
	)

	po, _ := svc.CreatePO(ctx, "biz-1", "owner-1", &domain.CreatePORequest{
		OutletID:   "outlet-1",
		SupplierID: sup.ID,
		Items:      []domain.CreatePOItemRequest{{SupplierProductID: prod.ID, OrderedQty: 3}},
	})
	_, _ = svc.MarkPaid(ctx, "biz-1", po.ID, "MOCK_STATIC_VA")
	_, _ = svc.ProcessBySupplier(ctx, sup.ID, po.ID)
	po, _ = svc.ShipBySupplier(ctx, sup.ID, po.ID, &domain.ShipPORequest{CourierName: "Kurir"})

	// Partial receive (2 of 3 karton) + inline create new RawMaterial
	received, err := svc.ReceiveByOwner(ctx, "biz-1", "owner-1", po.ID, &domain.ReceivePORequest{
		Items: []domain.ReceivePOItemRequest{{
			ItemID:               po.Items[0].ID,
			ReceivedQty:          2,
			ConversionToBaseUnit: 12000,
			CreateRawMaterial: &domain.CreateRawMaterialInlineRequest{
				Name: "Susu UHT Full Cream",
				Unit: "ml",
			},
		}},
	})
	if err != nil {
		t.Fatalf("receive PO failed: %v", err)
	}
	if received.Status != domain.POStatusReceived || received.RestockSyncedAt == nil {
		t.Fatalf("expected RECEIVED + RestockSyncedAt, got %+v", received)
	}
	if len(rmCreator.created) != 1 || restockSync.calls != 1 {
		t.Fatalf("expected 1 inline RM and 1 restock call, got rm=%d restock=%d", len(rmCreator.created), restockSync.calls)
	}
	// 2 karton * 12000 ml = 24000 ml; Rp 240000 / 12000 = Rp 20/ml
	if restockSync.lastReq[0].Quantity != 24000 || restockSync.lastReq[0].CostPerUnit != 20 {
		t.Fatalf("expected qty=24000 cost=20, got qty=%v cost=%v", restockSync.lastReq[0].Quantity, restockSync.lastReq[0].CostPerUnit)
	}
	if len(poRepo.mappings) != 1 || poRepo.mappings[0].RawMaterialID != "rm-new-1" {
		t.Fatalf("expected mapping saved to rm-new-1, got %+v", poRepo.mappings)
	}

	// Simulate retry after partial failure: reset PO status to SHIPPED while tenant already has restock_log
	poRepo.pos[po.ID].Status = domain.POStatusShipped
	poRepo.pos[po.ID].RestockSyncedAt = nil
	_, err = svc.ReceiveByOwner(ctx, "biz-1", "owner-1", po.ID, &domain.ReceivePORequest{
		Items: []domain.ReceivePOItemRequest{{
			ItemID:               po.Items[0].ID,
			ReceivedQty:          2,
			RawMaterialID:        "rm-new-1",
			ConversionToBaseUnit: 12000,
		}},
	})
	if err != nil {
		t.Fatalf("idempotent retry failed: %v", err)
	}
	if restockSync.calls != 1 {
		t.Fatalf("expected RecordBulkRestock NOT called twice on retry, calls=%d", restockSync.calls)
	}
}
