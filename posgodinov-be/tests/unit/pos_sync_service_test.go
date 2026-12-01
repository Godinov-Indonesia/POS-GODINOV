package unit

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

type MockPOSRepository struct {
	shifts                 map[string]*domain.Shift
	transactions           map[string]*domain.Transaction
	wastes                 map[string]*domain.ProductWaste
	missGetTrxCount        int
	forceSaveTrxConflict   bool
	forceSaveWasteConflict bool
	forceCancelConflict    bool
}

func NewMockPOSRepository() *MockPOSRepository {
	return &MockPOSRepository{
		shifts:       make(map[string]*domain.Shift),
		transactions: make(map[string]*domain.Transaction),
		wastes:       make(map[string]*domain.ProductWaste),
	}
}

func (m *MockPOSRepository) SaveShift(ctx context.Context, shift *domain.Shift) error {
	m.shifts[shift.ID] = shift
	return nil
}

func (m *MockPOSRepository) GetShiftByID(ctx context.Context, id string) (*domain.Shift, error) {
	if s, ok := m.shifts[id]; ok {
		return s, nil
	}
	return nil, errors.New("not found")
}
func (m *MockPOSRepository) TouchShiftHeartbeat(ctx context.Context, shiftID string) error {
	if s, ok := m.shifts[shiftID]; ok {
		s.LastHeartbeatAt = time.Now().UTC()
	}
	return nil
}

func (m *MockPOSRepository) SaveTransaction(ctx context.Context, trx *domain.Transaction) (bool, error) {
	if _, exists := m.transactions[trx.ID]; exists || m.forceSaveTrxConflict {
		return false, nil
	}
	m.transactions[trx.ID] = trx
	return true, nil
}

func (m *MockPOSRepository) GetTransactionByID(ctx context.Context, id string) (*domain.Transaction, error) {
	if m.missGetTrxCount > 0 {
		m.missGetTrxCount--
		return nil, errors.New("not found")
	}
	if t, ok := m.transactions[id]; ok {
		return t, nil
	}
	return nil, errors.New("not found")
}
func (m *MockPOSRepository) LookupTransaction(ctx context.Context, outletID, code string) (*domain.Transaction, error) {
	trimmed := strings.TrimSpace(code)
	if trimmed == "" {
		return nil, errors.New("kode transaksi kosong")
	}
	upper := strings.ToUpper(trimmed)
	for _, t := range m.transactions {
		if t.OutletID != outletID {
			continue
		}
		if t.ID == trimmed || (t.ShortCode != nil && *t.ShortCode == upper) {
			return t, nil
		}
	}
	return nil, errors.New("transaksi tidak ditemukan")
}

func (m *MockPOSRepository) GetTransactions(ctx context.Context, outletID string, limit, offset int) ([]*domain.Transaction, error) {
	return nil, nil
}

func (m *MockPOSRepository) UpdateTransactionStatus(ctx context.Context, id, status, cancelNotes string) (bool, error) {
	if m.forceCancelConflict {
		return false, nil
	}
	if t, ok := m.transactions[id]; ok {
		if t.Status != domain.TxStatusCompleted {
			return false, nil
		}
		t.Status = status
		t.CancelNotes = cancelNotes
		return true, nil
	}
	return false, errors.New("not found")
}

func (m *MockPOSRepository) SaveProductWaste(ctx context.Context, waste *domain.ProductWaste) (bool, error) {
	if _, exists := m.wastes[waste.ID]; exists || m.forceSaveWasteConflict {
		return false, nil
	}
	m.wastes[waste.ID] = waste
	return true, nil
}

func (m *MockPOSRepository) GetProductWasteByID(ctx context.Context, id string) (*domain.ProductWaste, error) {
	if w, ok := m.wastes[id]; ok {
		return w, nil
	}
	return nil, errors.New("not found")
}

// Mock ProductRepository
type MockProductRepository_Sync struct {
	products map[string]*domain.Product
}

func (m *MockProductRepository_Sync) CreateProductWithRecipes(ctx context.Context, product *domain.Product) error {
	return nil
}
func (m *MockProductRepository_Sync) CreateBulkProductsWithRecipes(ctx context.Context, products []*domain.Product) error {
	return nil
}
func (m *MockProductRepository_Sync) GetAllByOutletID(ctx context.Context, outletID string) ([]*domain.Product, error) {
	return nil, nil
}
func (m *MockProductRepository_Sync) GetByID(ctx context.Context, id string) (*domain.Product, error) {
	if p, ok := m.products[id]; ok {
		return p, nil
	}
	return nil, errors.New("not found")
}
func (m *MockProductRepository_Sync) DeleteProduct(ctx context.Context, id string) error { return nil }
func (m *MockProductRepository_Sync) UpdateProductWithRecipes(ctx context.Context, product *domain.Product) error {
	return nil
}

// Mock RawMaterialRepository
type MockRawMaterialRepository_Sync struct {
	rms map[string]*domain.RawMaterial
}

func (m *MockRawMaterialRepository_Sync) Create(ctx context.Context, rawMaterial *domain.RawMaterial) error {
	return nil
}
func (m *MockRawMaterialRepository_Sync) CreateBulk(ctx context.Context, rawMaterials []*domain.RawMaterial) error {
	return nil
}
func (m *MockRawMaterialRepository_Sync) GetAllByOutletID(ctx context.Context, outletID string) ([]*domain.RawMaterial, error) {
	return nil, nil
}
func (m *MockRawMaterialRepository_Sync) GetByID(ctx context.Context, id string) (*domain.RawMaterial, error) {
	if r, ok := m.rms[id]; ok {
		return r, nil
	}
	return nil, errors.New("not found")
}
func (m *MockRawMaterialRepository_Sync) GetByIDs(ctx context.Context, ids []string) (map[string]*domain.RawMaterial, error) {
	return nil, nil
}
func (m *MockRawMaterialRepository_Sync) LockByID(ctx context.Context, id string) (*domain.RawMaterial, error) {
	return m.GetByID(ctx, id)
}
func (m *MockRawMaterialRepository_Sync) LockByIDs(ctx context.Context, ids []string) (map[string]*domain.RawMaterial, error) {
	return nil, nil
}
func (m *MockRawMaterialRepository_Sync) UpdateDualStock(ctx context.Context, id string, packageStock int, looseStock float64) error {
	if rm, ok := m.rms[id]; ok {
		rm.PackageStock = packageStock
		rm.LooseStock = looseStock
	}
	return nil
}
func (m *MockRawMaterialRepository_Sync) UpdateDualStockAndCost(ctx context.Context, id string, packageStock int, looseStock, newCost float64) error {
	if rm, ok := m.rms[id]; ok {
		rm.PackageStock = packageStock
		rm.LooseStock = looseStock
		rm.CostPerUnit = newCost
	}
	return nil
}
func (m *MockRawMaterialRepository_Sync) Update(ctx context.Context, rawMaterial *domain.RawMaterial) error {
	m.rms[rawMaterial.ID] = rawMaterial
	return nil
}
func (m *MockRawMaterialRepository_Sync) Delete(ctx context.Context, id string) error { return nil }

// Mock StaffRepository
type MockStaffRepository_Sync struct{}

func (m *MockStaffRepository_Sync) Create(ctx context.Context, staff *domain.Staff) error { return nil }
func (m *MockStaffRepository_Sync) GetByStaffIdentifier(ctx context.Context, outletID, staffIdentifier string) (*domain.Staff, error) {
	return nil, nil
}
func (m *MockStaffRepository_Sync) GetAllByOutletID(ctx context.Context, outletID string) ([]*domain.Staff, error) {
	return nil, nil
}
func (m *MockStaffRepository_Sync) GetAllByBusinessID(ctx context.Context, businessID string) ([]*domain.Staff, error) {
	return nil, nil
}
func (m *MockStaffRepository_Sync) GetByID(ctx context.Context, id string) (*domain.Staff, error) {
	return nil, nil
}
func (m *MockStaffRepository_Sync) Update(ctx context.Context, staff *domain.Staff) error { return nil }
func (m *MockStaffRepository_Sync) Delete(ctx context.Context, id string) error           { return nil }
func (m *MockStaffRepository_Sync) HasActiveShift(ctx context.Context, staffID string) (bool, error) {
	return false, nil
}

// Mock ProductCategoryRepository
type MockProductCategoryRepository_Sync struct{}

func (m *MockProductCategoryRepository_Sync) Create(ctx context.Context, category *domain.ProductCategory) error {
	return nil
}
func (m *MockProductCategoryRepository_Sync) CreateBulk(ctx context.Context, categories []*domain.ProductCategory) error {
	return nil
}
func (m *MockProductCategoryRepository_Sync) GetAllByOutletID(ctx context.Context, outletID string) ([]*domain.ProductCategory, error) {
	return nil, nil
}
func (m *MockProductCategoryRepository_Sync) GetByID(ctx context.Context, id string) (*domain.ProductCategory, error) {
	return nil, nil
}

func TestSyncUp(t *testing.T) {
	ctx := context.Background()

	staffRepo := &MockStaffRepository_Sync{}
	catRepo := &MockProductCategoryRepository_Sync{}
	productRepo := &MockProductRepository_Sync{
		products: map[string]*domain.Product{
			"prod-1": {
				ID: "prod-1",
				Recipes: []*domain.ProductRecipe{
					{RawMaterialID: "rm-1", Quantity: 2},
				},
			},
		},
	}
	posRepo := NewMockPOSRepository()
	rmRepo := &MockRawMaterialRepository_Sync{
		rms: map[string]*domain.RawMaterial{
			"rm-1": {ID: "rm-1", LooseStock: 10},
		},
	}
	txManager := database.NewMockTransactionManager()

	svc := service.NewPOSSyncService(staffRepo, catRepo, productRepo, posRepo, rmRepo, txManager)
	prodID := "prod-1"

	// 1. New Transaction (Completed)
	req1 := &domain.SyncUpRequestV2{SyncUpRequest: domain.SyncUpRequest{
		Transactions: []*domain.Transaction{
			{
				ID:     "trx-1",
				Status: "COMPLETED",
				Items: []*domain.TransactionItem{
					{ProductID: &prodID, Quantity: 1}, // Deducts 2 rm-1
				},
			},
		},
	}}

	res, err := svc.SyncUp(ctx, "biz-1", "out-1", req1)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if res.TransactionsSynced != 1 {
		t.Errorf("expected 1 transaction synced, got %d", res.TransactionsSynced)
	}

	rm1, _ := rmRepo.GetByID(ctx, "rm-1")
	if rm1.LooseStock != 8 {
		t.Errorf("expected rm-1 stock to be 8, got %f", rm1.LooseStock)
	}

	// 2. Idempotency Check (Duplicate Transaction)
	res, err = svc.SyncUp(ctx, "biz-1", "out-1", req1)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if res.TransactionsSynced != 1 { // Should still report 1 synced (handled silently)
		t.Errorf("expected 1 transaction synced, got %d", res.TransactionsSynced)
	}
	if rm1.LooseStock != 8 { // Stock should NOT be deducted again
		t.Errorf("expected rm-1 stock to still be 8, got %f", rm1.LooseStock)
	}

	// 3. Cancel Transaction (Reverse Deduction)
	req2 := &domain.SyncUpRequestV2{SyncUpRequest: domain.SyncUpRequest{
		Transactions: []*domain.Transaction{
			{
				ID:     "trx-1",
				Status: "CANCELLED", // Already exists as COMPLETED, so it will reverse
				Items: []*domain.TransactionItem{
					{ProductID: &prodID, Quantity: 1},
				},
			},
		},
	}}

	res, err = svc.SyncUp(ctx, "biz-1", "out-1", req2)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if rm1.LooseStock != 10 { // Stock should be returned
		t.Errorf("expected rm-1 stock to be 10, got %f", rm1.LooseStock)
	}
	trx1, _ := posRepo.GetTransactionByID(ctx, "trx-1")
	if trx1.Status != "CANCELLED" {
		t.Errorf("expected status CANCELLED, got %s", trx1.Status)
	}

	// 4. Negative Stock Allowed
	req3 := &domain.SyncUpRequestV2{SyncUpRequest: domain.SyncUpRequest{
		Transactions: []*domain.Transaction{
			{
				ID:     "trx-2",
				Status: "COMPLETED",
				Items: []*domain.TransactionItem{
					{ProductID: &prodID, Quantity: 10}, // Deducts 20 rm-1, stock is 10 -> -10
				},
			},
		},
	}}
	_, err = svc.SyncUp(ctx, "biz-1", "out-1", req3)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if rm1.LooseStock != -10 { // Allowed negative stock
		t.Errorf("expected rm-1 stock to be -10, got %f", rm1.LooseStock)
	}
}

func newRaceSyncHarness(initialStock float64) (*MockPOSRepository, *MockProductRepository_Sync, *MockRawMaterialRepository_Sync, domain.POSSyncService) {
	productRepo := &MockProductRepository_Sync{
		products: map[string]*domain.Product{
			"prod-1": {
				ID: "prod-1",
				Recipes: []*domain.ProductRecipe{
					{RawMaterialID: "rm-1", Quantity: 2},
				},
			},
		},
	}
	posRepo := NewMockPOSRepository()
	rmRepo := &MockRawMaterialRepository_Sync{
		rms: map[string]*domain.RawMaterial{
			"rm-1": {ID: "rm-1", LooseStock: initialStock},
		},
	}
	svc := service.NewPOSSyncService(
		&MockStaffRepository_Sync{},
		&MockProductCategoryRepository_Sync{},
		productRepo,
		posRepo,
		rmRepo,
		database.NewMockTransactionManager(),
	)
	return posRepo, productRepo, rmRepo, svc
}

func TestSyncUp_ParallelConflictSkipsStockMutation(t *testing.T) {
	ctx := context.Background()
	posRepo, _, rmRepo, svc := newRaceSyncHarness(10)
	posRepo.forceSaveTrxConflict = true
	posRepo.forceSaveWasteConflict = true

	prodID := "prod-1"
	req := &domain.SyncUpRequestV2{SyncUpRequest: domain.SyncUpRequest{
		Transactions: []*domain.Transaction{{
			ID:     "trx-race",
			Status: domain.TxStatusCompleted,
			Items: []*domain.TransactionItem{{
				ID:        "ti-1",
				ProductID: &prodID,
				Quantity:  1,
			}},
		}},
		Wastes: []*domain.ProductWaste{{
			ID:        "waste-race",
			ProductID: prodID,
			Quantity:  2,
			Reason:    "Rusak",
		}},
	}}

	res, err := svc.SyncUp(ctx, "biz-1", "out-1", req)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if res.TransactionsSynced != 1 {
		t.Errorf("expected TransactionsSynced=1, got %d", res.TransactionsSynced)
	}
	if res.WastesSynced != 1 {
		t.Errorf("expected WastesSynced=1, got %d", res.WastesSynced)
	}
	if len(res.Errors) != 0 {
		t.Errorf("expected 0 sync errors, got %+v", res.Errors)
	}
	if rm1, _ := rmRepo.GetByID(ctx, "rm-1"); rm1.LooseStock != 10 {
		t.Errorf("expected rm-1 stock untouched at 10 when ON CONFLICT DO NOTHING, got %f", rm1.LooseStock)
	}
}

func TestSyncUp_ParallelCancelConflictSkipsDoubleRestore(t *testing.T) {
	ctx := context.Background()
	posRepo, _, rmRepo, svc := newRaceSyncHarness(8)
	prodID := "prod-1"
	posRepo.transactions["trx-cancel-race"] = &domain.Transaction{
		ID:       "trx-cancel-race",
		OutletID: "out-1",
		Status:   domain.TxStatusCompleted,
		Items: []*domain.TransactionItem{{
			ID:        "ti-1",
			ProductID: &prodID,
			Quantity:  1,
		}},
	}
	posRepo.forceCancelConflict = true

	req := &domain.SyncUpRequestV2{SyncUpRequest: domain.SyncUpRequest{
		Transactions: []*domain.Transaction{{
			ID:     "trx-cancel-race",
			Status: domain.TxStatusVoided,
		}},
	}}

	res, err := svc.SyncUp(ctx, "biz-1", "out-1", req)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if res.TransactionsSynced != 1 || len(res.Errors) != 0 {
		t.Fatalf("expected idempotent cancel success, got synced=%d errors=%+v", res.TransactionsSynced, res.Errors)
	}
	if rm1, _ := rmRepo.GetByID(ctx, "rm-1"); rm1.LooseStock != 8 {
		t.Errorf("expected rm-1 stock untouched at 8 when cancel loses race, got %f", rm1.LooseStock)
	}
}

type mockRaceReturnRepo struct {
	saved             map[string]*domain.Return
	snapshot          *domain.ReturnSnapshot
	missGetByIDCount  int
	forceSaveConflict bool
	updateStateCalls  int
}

func (m *mockRaceReturnRepo) Save(ctx context.Context, ret *domain.Return) (bool, error) {
	if _, exists := m.saved[ret.ID]; exists || m.forceSaveConflict {
		return false, nil
	}
	m.saved[ret.ID] = ret
	return true, nil
}

func (m *mockRaceReturnRepo) GetByID(ctx context.Context, id string) (*domain.Return, error) {
	if m.missGetByIDCount > 0 {
		m.missGetByIDCount--
		return nil, errors.New("not found")
	}
	if r, ok := m.saved[id]; ok {
		return r, nil
	}
	return nil, errors.New("not found")
}

func (m *mockRaceReturnRepo) ListByOriginalTransaction(ctx context.Context, transactionID string) ([]*domain.Return, error) {
	return nil, nil
}

func (m *mockRaceReturnRepo) SnapshotForReturn(ctx context.Context, transactionID string) (*domain.ReturnSnapshot, error) {
	return m.snapshot, nil
}

func (m *mockRaceReturnRepo) UpdateReturnState(ctx context.Context, transactionID, state string) error {
	m.updateStateCalls++
	return nil
}

func TestReturnService_ParallelConflictSkipsStockAndState(t *testing.T) {
	ctx := context.Background()
	printedAt := time.Now().UTC()
	prodID := "prod-1"

	buildReturn := func() *domain.Return {
		return &domain.Return{
			ID:                    "ret-race",
			OriginalTransactionID: "trx-orig",
			ShiftID:               "shift-1",
			StaffID:               "staff-1",
			ReturnType:            domain.ReturnTypeFull,
			RefundMethod:          domain.TenderCash,
			RefundAmount:          20000,
			ReasonCode:            "DAMAGED",
			Items: []*domain.ReturnItem{{
				ID:                "ri-1",
				TransactionItemID: "ti-1",
				ProductID:         prodID,
				Quantity:          1,
				UnitPrice:         20000,
				Restock:           true,
			}},
		}
	}

	t.Run("Save conflict skips restock and state update", func(t *testing.T) {
		posRepo, productRepo, rmRepo, _ := newRaceSyncHarness(8)
		posRepo.transactions["trx-orig"] = &domain.Transaction{
			ID:               "trx-orig",
			BusinessID:       "biz-1",
			OutletID:         "out-1",
			Status:           domain.TxStatusCompleted,
			ReceiptPrintedAt: &printedAt,
		}
		retRepo := &mockRaceReturnRepo{
			saved:             make(map[string]*domain.Return),
			forceSaveConflict: true,
			snapshot: &domain.ReturnSnapshot{Items: []*domain.ReturnableItem{{
				TransactionItemID: "ti-1",
				ProductID:         prodID,
				OriginalQuantity:  1,
				Returnable:        1,
				UnitPrice:         20000,
			}}},
		}
		svc := service.NewReturnService(retRepo, posRepo, productRepo, rmRepo, database.NewMockTransactionManager())

		if err := svc.Create(ctx, "biz-1", "out-1", buildReturn()); err != nil {
			t.Fatalf("expected nil on conflict, got %v", err)
		}
		if rm1, _ := rmRepo.GetByID(ctx, "rm-1"); rm1.LooseStock != 8 {
			t.Errorf("expected rm-1 stock untouched at 8, got %f", rm1.LooseStock)
		}
		if len(posRepo.wastes) != 0 {
			t.Errorf("expected 0 derived wastes, got %d", len(posRepo.wastes))
		}
		if retRepo.updateStateCalls != 0 {
			t.Errorf("expected 0 UpdateReturnState calls, got %d", retRepo.updateStateCalls)
		}
	})

	t.Run("Post-lock GetByID prevents spurious RETURN_EXCEEDS_QTY on full return race", func(t *testing.T) {
		posRepo, productRepo, rmRepo, _ := newRaceSyncHarness(10)
		posRepo.transactions["trx-orig"] = &domain.Transaction{
			ID:               "trx-orig",
			BusinessID:       "biz-1",
			OutletID:         "out-1",
			Status:           domain.TxStatusCompleted,
			ReceiptPrintedAt: &printedAt,
		}
		existingRet := buildReturn()
		retRepo := &mockRaceReturnRepo{
			saved:            map[string]*domain.Return{"ret-race": existingRet},
			missGetByIDCount: 1,
			snapshot: &domain.ReturnSnapshot{Items: []*domain.ReturnableItem{{
				TransactionItemID: "ti-1",
				ProductID:         prodID,
				OriginalQuantity:  1,
				AlreadyReturned:   1,
				Returnable:        0,
				UnitPrice:         20000,
			}}},
		}
		svc := service.NewReturnService(retRepo, posRepo, productRepo, rmRepo, database.NewMockTransactionManager())

		if err := svc.Create(ctx, "biz-1", "out-1", buildReturn()); err != nil {
			t.Fatalf("expected nil idempotent return after FOR UPDATE lock, got %v", err)
		}
		if rm1, _ := rmRepo.GetByID(ctx, "rm-1"); rm1.LooseStock != 10 {
			t.Errorf("expected rm-1 stock untouched at 10, got %f", rm1.LooseStock)
		}
		if retRepo.updateStateCalls != 0 {
			t.Errorf("expected 0 UpdateReturnState calls, got %d", retRepo.updateStateCalls)
		}
	})
}
