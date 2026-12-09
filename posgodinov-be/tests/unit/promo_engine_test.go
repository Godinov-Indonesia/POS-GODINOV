package unit

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"gorm.io/gorm"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/repository"
	"posgodinov-backend/internal/service"
)

/* ── Mocks ───────────────────────────────────────────────────────────────── */

type memPromoRepo struct {
	promos map[string]*domain.Promo
}

func newMemPromoRepo() *memPromoRepo {
	return &memPromoRepo{promos: make(map[string]*domain.Promo)}
}

func (m *memPromoRepo) Create(_ context.Context, p *domain.Promo) error {
	m.promos[p.ID] = p
	return nil
}
func (m *memPromoRepo) Update(_ context.Context, p *domain.Promo) error {
	m.promos[p.ID] = p
	return nil
}
func (m *memPromoRepo) Delete(_ context.Context, businessID, id string) error {
	if p, ok := m.promos[id]; ok && p.BusinessID == businessID {
		delete(m.promos, id)
		return nil
	}
	return gorm.ErrRecordNotFound
}
func (m *memPromoRepo) GetByID(_ context.Context, businessID, id string) (*domain.Promo, error) {
	if p, ok := m.promos[id]; ok && p.BusinessID == businessID {
		return p, nil
	}
	return nil, gorm.ErrRecordNotFound
}
func (m *memPromoRepo) GetByCode(_ context.Context, businessID, code string) (*domain.Promo, error) {
	for _, p := range m.promos {
		if p.BusinessID == businessID && p.Code != nil && *p.Code == code {
			return p, nil
		}
	}
	return nil, gorm.ErrRecordNotFound
}
func (m *memPromoRepo) List(_ context.Context, f domain.PromoFilter) ([]*domain.Promo, int64, error) {
	var out []*domain.Promo
	for _, p := range m.promos {
		if p.BusinessID == f.BusinessID {
			out = append(out, p)
		}
	}
	return out, int64(len(out)), nil
}
func (m *memPromoRepo) GetActiveForOutlet(_ context.Context, businessID, _ string, _ time.Time) ([]*domain.Promo, error) {
	var out []*domain.Promo
	for _, p := range m.promos {
		if p.BusinessID == businessID && p.Status == domain.PromoStatusActive {
			out = append(out, p)
		}
	}
	return out, nil
}
func (m *memPromoRepo) GetByIDs(_ context.Context, businessID string, ids []string) ([]*domain.Promo, error) {
	var out []*domain.Promo
	for _, id := range ids {
		if p, ok := m.promos[id]; ok && p.BusinessID == businessID {
			out = append(out, p)
		}
	}
	return out, nil
}
func (m *memPromoRepo) IncrementUsedCount(_ context.Context, promoID string) (int, *int, error) {
	p, ok := m.promos[promoID]
	if !ok {
		return 0, nil, gorm.ErrRecordNotFound
	}
	if p.Quota != nil && p.UsedCount >= *p.Quota {
		return 0, nil, repository.ErrPromoQuotaExhausted
	}
	p.UsedCount++
	if p.Quota != nil && p.UsedCount >= *p.Quota {
		p.Status = domain.PromoStatusQuotaExhausted
	}
	return p.UsedCount, p.Quota, nil
}
func (m *memPromoRepo) UpdateStatus(_ context.Context, promoID, status string) error {
	if p, ok := m.promos[promoID]; ok {
		p.Status = status
		return nil
	}
	return gorm.ErrRecordNotFound
}

type memPromoRevRepo struct {
	revs []*domain.PromoRevision
}

func (m *memPromoRevRepo) Create(_ context.Context, rev *domain.PromoRevision) error {
	m.revs = append(m.revs, rev)
	return nil
}
func (m *memPromoRevRepo) ListByPromoID(_ context.Context, promoID string) ([]*domain.PromoRevision, error) {
	var out []*domain.PromoRevision
	for _, r := range m.revs {
		if r.PromoID != nil && *r.PromoID == promoID {
			out = append(out, r)
		}
	}
	return out, nil
}
func (m *memPromoRevRepo) ListByPackageID(_ context.Context, pkgID string) ([]*domain.PromoRevision, error) {
	var out []*domain.PromoRevision
	for _, r := range m.revs {
		if r.PackageID != nil && *r.PackageID == pkgID {
			out = append(out, r)
		}
	}
	return out, nil
}
func (m *memPromoRevRepo) ResolveForOutletVersion(_ context.Context, promoID, outletID string, masterVersion int64) (*domain.PromoRevision, error) {
	var best *domain.PromoRevision
	for _, r := range m.revs {
		if r.PromoID == nil || *r.PromoID != promoID {
			continue
		}
		var vers map[string]int64
		_ = json.Unmarshal(r.OutletVersions, &vers)
		if v, ok := vers[outletID]; ok && v <= masterVersion {
			if best == nil || r.Revision > best.Revision {
				best = r
			}
		}
	}
	if best == nil {
		return nil, gorm.ErrRecordNotFound
	}
	return best, nil
}
func (m *memPromoRevRepo) ResolvePackageForOutletVersion(_ context.Context, _ string, _ string, _ int64) (*domain.PromoRevision, error) {
	return nil, gorm.ErrRecordNotFound
}

type memOutletRepo struct {
	outlets []*domain.Outlet
}

func (m *memOutletRepo) Create(_ context.Context, _ *domain.Outlet) error { return nil }
func (m *memOutletRepo) CountByBusinessID(_ context.Context, _ string) (int64, error) {
	return int64(len(m.outlets)), nil
}
func (m *memOutletRepo) GetAllByBusinessID(_ context.Context, businessID string) ([]*domain.Outlet, error) {
	var out []*domain.Outlet
	for _, o := range m.outlets {
		if o.BusinessID == businessID {
			out = append(out, o)
		}
	}
	return out, nil
}
func (m *memOutletRepo) GetBySerialOutlet(_ context.Context, _, _ string) (*domain.Outlet, error) {
	return nil, gorm.ErrRecordNotFound
}
func (m *memOutletRepo) GetByID(_ context.Context, id string) (*domain.Outlet, error) {
	for _, o := range m.outlets {
		if o.ID == id {
			return o, nil
		}
	}
	return nil, gorm.ErrRecordNotFound
}
func (m *memOutletRepo) UpdateMenuSettings(_ context.Context, _ string, _ *bool, _ *string, _ bool) error { return nil }
func (m *memOutletRepo) UpdateReceiptSettings(_ context.Context, outletID, prefix string, template domain.JSONB) error {
	for _, o := range m.outlets {
		if o.ID == outletID {
			o.ReceiptPrefix = prefix
			o.ReceiptTemplate = template
		}
	}
	return nil
}
func (m *memOutletRepo) UpdateAllReceiptSettingsByBusiness(_ context.Context, businessID, prefix string, template domain.JSONB) error {
	for _, o := range m.outlets {
		if o.BusinessID == businessID {
			o.ReceiptPrefix = prefix
			o.ReceiptTemplate = template
		}
	}
	return nil
}

type memCatRepo struct{}

func (m *memCatRepo) Create(_ context.Context, _ *domain.ProductCategory) error      { return nil }
func (m *memCatRepo) CreateBulk(_ context.Context, _ []*domain.ProductCategory) error { return nil }
func (m *memCatRepo) GetAllByOutletID(_ context.Context, _ string) ([]*domain.ProductCategory, error) {
	return nil, nil
}
func (m *memCatRepo) GetByID(_ context.Context, id string) (*domain.ProductCategory, error) {
	return &domain.ProductCategory{ID: id, OutletID: "out-1"}, nil
}

/* ── Unit Tests ──────────────────────────────────────────────────────────── */

func TestValidatePromoRuleAndSchedule(t *testing.T) {
	if err := service.ValidatePromoRule(domain.PromoTypeCode, domain.JSONB(`{"discount_type":"PERCENT","value":15}`)); err != nil {
		t.Fatalf("expected valid CODE rule, got %v", err)
	}
	if err := service.ValidatePromoRule(domain.PromoTypeCode, domain.JSONB(`{"discount_type":"PERCENT","value":150}`)); err == nil {
		t.Fatal("expected error for percent > 100")
	}
	if err := service.ValidatePromoRule(domain.PromoTypeBuyXGetY, domain.JSONB(`{"buy_qty":2,"get_qty":1,"reward":{"type":"FREE"}}`)); err != nil {
		t.Fatalf("expected valid BUY_X_GET_Y rule, got %v", err)
	}

	wib := time.FixedZone("WIB", 7*60*60)
	start := time.Date(2026, 11, 1, 0, 0, 0, 0, wib)
	st, et := "08:00", "17:00"
	if err := service.ValidateSchedule(start, nil, domain.ActiveDayMonday|domain.ActiveDayTuesday, &st, &et); err != nil {
		t.Fatalf("expected valid schedule, got %v", err)
	}
	// Monday 10:00 WIB -> active
	mon10 := time.Date(2026, 11, 2, 10, 0, 0, 0, wib)
	if !service.IsScheduleActive(start, nil, domain.ActiveDayMonday, &st, &et, mon10) {
		t.Fatal("expected Monday 10:00 WIB to be active")
	}
	// Monday 18:00 WIB -> inactive
	mon18 := time.Date(2026, 11, 2, 18, 0, 0, 0, wib)
	if service.IsScheduleActive(start, nil, domain.ActiveDayMonday, &st, &et, mon18) {
		t.Fatal("expected Monday 18:00 WIB to be inactive")
	}
	// Overnight window 22:00 - 02:00
	nightStart, nightEnd := "22:00", "02:00"
	mon23 := time.Date(2026, 11, 2, 23, 30, 0, 0, wib)
	if !service.IsScheduleActive(start, nil, domain.ActiveDayAll, &nightStart, &nightEnd, mon23) {
		t.Fatal("expected 23:30 WIB to match overnight window")
	}
}

func TestCalculatePromoDiscount_AllTypes(t *testing.T) {
	p1, p2, p3 := "prod-1", "prod-2", "prod-3"
	catA := "cat-a"
	prodCats := map[string]string{p1: catA, p2: catA, p3: "cat-b"}
	items := []*domain.TransactionItem{
		{ID: "i1", ProductID: &p1, Quantity: 2, UnitPrice: 20000},
		{ID: "i2", ProductID: &p2, Quantity: 1, UnitPrice: 15000},
		{ID: "i3", ProductID: &p3, Quantity: 1, UnitPrice: 30000},
	}

	// 1. CODE with max_discount cap
	codePromo := &domain.Promo{
		Type: domain.PromoTypeCode,
		Rule: domain.JSONB(`{"discount_type":"PERCENT","value":20,"max_discount":10000,"min_purchase":50000}`),
	}
	disc, apps := service.CalculatePromoDiscount(codePromo, items, prodCats, map[string]bool{})
	if disc != 10000 || apps != 1 {
		t.Fatalf("CODE: expected (10000, 1), got (%v, %d)", disc, apps)
	}

	// 2. BUY_X_GET_Y (Buy 2 get 1 cheapest free across prod-1 & prod-2)
	bogoPromo := &domain.Promo{
		Type: domain.PromoTypeBuyXGetY,
		Rule: domain.JSONB(`{"buy_qty":2,"get_qty":1,"reward":{"type":"FREE"}}`),
		Products: []domain.PromoProduct{
			{CategoryID: &catA, Role: domain.PromoRoleTrigger, Qty: 1},
		},
	}
	disc, apps = service.CalculatePromoDiscount(bogoPromo, items, prodCats, map[string]bool{})
	if disc != 15000 || apps != 1 {
		t.Fatalf("BUY_X_GET_Y: expected (15000, 1), got (%v, %d)", disc, apps)
	}

	// 3. COMBO (prod-1 qty 1 + prod-3 qty 1 -> Rp 5000 off)
	comboPromo := &domain.Promo{
		Type: domain.PromoTypeCombo,
		Rule: domain.JSONB(`{"reward":{"type":"AMOUNT","value":5000}}`),
		Products: []domain.PromoProduct{
			{ProductID: &p1, Role: domain.PromoRoleTrigger, Qty: 1},
			{ProductID: &p3, Role: domain.PromoRoleTrigger, Qty: 1},
		},
	}
	disc, apps = service.CalculatePromoDiscount(comboPromo, items, prodCats, map[string]bool{})
	if disc != 5000 || apps != 1 {
		t.Fatalf("COMBO: expected (5000, 1), got (%v, %d)", disc, apps)
	}

	// 4. MIN_QTY
	minQtyPromo := &domain.Promo{
		Type: domain.PromoTypeMinQty,
		Rule: domain.JSONB(`{"min_qty":2,"reward":{"type":"PERCENT","value":10}}`),
		Products: []domain.PromoProduct{
			{ProductID: &p1, Role: domain.PromoRoleTrigger, Qty: 1},
		},
	}
	disc, _ = service.CalculatePromoDiscount(minQtyPromo, items, prodCats, map[string]bool{})
	if disc != 4000 {
		t.Fatalf("MIN_QTY: expected 4000, got %v", disc)
	}
}

func TestPromoVerifier_OfflineRevisionAndTampering(t *testing.T) {
	ctx := context.Background()
	promoRepo := newMemPromoRepo()
	revRepo := &memPromoRevRepo{}

	p1 := "prod-1"
	promoID := "promo-1"
	code := "HEMAT10"
	start := time.Now().Add(-24 * time.Hour)
	// Revision 1 (at outlet master version 5): 10% off
	rev1Promo := &domain.Promo{
		ID: promoID, BusinessID: "biz-1", Name: "Hemat", Type: domain.PromoTypeCode, Code: &code,
		Rule: domain.JSONB(`{"discount_type":"PERCENT","value":10}`),
		StartAt: start, ActiveDays: domain.ActiveDayAll, Status: domain.PromoStatusActive, AllOutlets: true, CurrentRevision: 1,
	}
	snap1, _ := json.Marshal(rev1Promo)
	_ = revRepo.Create(ctx, &domain.PromoRevision{
		ID: "rev-1", PromoID: &promoID, Revision: 1, Snapshot: snap1,
		OutletVersions: domain.JSONB(`{"out-1":5}`),
	})

	// Admin later changed promo to 5% at master version 9 (revision 2)
	quota := 1
	rev2Promo := &domain.Promo{
		ID: promoID, BusinessID: "biz-1", Name: "Hemat", Type: domain.PromoTypeCode, Code: &code,
		Rule: domain.JSONB(`{"discount_type":"PERCENT","value":5}`), Quota: &quota,
		StartAt: start, ActiveDays: domain.ActiveDayAll, Status: domain.PromoStatusActive, AllOutlets: true, CurrentRevision: 2,
	}
	_ = promoRepo.Create(ctx, rev2Promo)
	snap2, _ := json.Marshal(rev2Promo)
	_ = revRepo.Create(ctx, &domain.PromoRevision{
		ID: "rev-2", PromoID: &promoID, Revision: 2, Snapshot: snap2,
		OutletVersions: domain.JSONB(`{"out-1":9}`),
	})

	verifier := service.NewPromoVerifier(promoRepo, nil, revRepo, nil)

	// Offline device at master_data_version=5 used 10% (Rp 5.000 of Rp 50.000) -> MUST NOT false-flag!
	v5 := int64(5)
	trxValid := &domain.Transaction{
		ID: "tx-1", OutletID: "out-1", BusinessID: "biz-1", DeviceID: "dev-1", ShiftID: "sh-1",
		Status: domain.TxStatusCompleted, ClientCreatedAt: time.Now(), MasterDataVersion: &v5,
		Items: []*domain.TransactionItem{{ID: "i1", ProductID: &p1, Quantity: 1, UnitPrice: 50000}},
		Promos: []*domain.TransactionPromo{{
			ID: "tp-1", PromoID: &promoID, Type: domain.PromoTypeCode, Name: "Hemat", DiscountAmount: 5000, Applications: 1,
		}},
	}
	tps, evs, err := verifier.VerifyTransaction(ctx, "biz-1", "out-1", trxValid)
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if len(evs) != 0 || tps[0].IsFlagged {
		t.Fatalf("expected no false-flag on valid rev-1 offline tx, got flagged=%v evs=%d", tps[0].IsFlagged, len(evs))
	}

	// Tampered device at master_data_version=9 claims Rp 20.000 (server expects 5% = Rp 2.500)
	v9 := int64(9)
	trxTampered := &domain.Transaction{
		ID: "tx-2", OutletID: "out-1", BusinessID: "biz-1", DeviceID: "dev-1", ShiftID: "sh-1",
		Status: domain.TxStatusCompleted, ClientCreatedAt: time.Now(), MasterDataVersion: &v9,
		Items: []*domain.TransactionItem{{ID: "i1", ProductID: &p1, Quantity: 1, UnitPrice: 50000}},
		Promos: []*domain.TransactionPromo{{
			ID: "tp-2", PromoID: &promoID, Type: domain.PromoTypeCode, Name: "Hemat", DiscountAmount: 20000, Applications: 1,
		}},
	}
	tps, evs, err = verifier.VerifyTransaction(ctx, "biz-1", "out-1", trxTampered)
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if !tps[0].IsFlagged || len(evs) != 1 || evs[0].EventType != domain.EventPromoMismatch {
		t.Fatalf("expected PROMO_MISMATCH flag and security event, got flagged=%v evs=%v", tps[0].IsFlagged, evs)
	}
}

func TestPromoService_PlanGatingFreeVsPro(t *testing.T) {
	ctx := context.Background()
	promoRepo := newMemPromoRepo()
	revRepo := &memPromoRevRepo{}
	outletRepo := &memOutletRepo{outlets: []*domain.Outlet{{ID: "out-1", BusinessID: "biz-free"}, {ID: "out-2", BusinessID: "biz-pro"}}}

	saasRepo := &mockSaaSRepository{
		subs: map[string]*domain.Subscription{
			"biz-free": {
				BusinessID: "biz-free", Status: "ACTIVE", PlanID: "plan_free",
				Plan: &domain.Plan{ID: "plan_free", Features: []domain.PlanFeature{{FeatureKey: domain.FeaturePromoEngine, IsEnabled: false}}},
			},
			"biz-pro": {
				BusinessID: "biz-pro", Status: "ACTIVE", PlanID: "plan_pro_monthly",
				Plan: &domain.Plan{ID: "plan_pro_monthly", Features: []domain.PlanFeature{{FeatureKey: domain.FeaturePromoEngine, IsEnabled: true}}},
			},
		},
	}
	pe := service.NewPolicyEngine(saasRepo)
	svc := service.NewPromoService(promoRepo, revRepo, outletRepo, nil, &memCatRepo{}, nil, nil, pe)

	code := "PROONLY"
	req := &domain.CreatePromoRequest{
		Name: "Promo Pro", Type: domain.PromoTypeCode, Code: &code,
		Rule: domain.JSONB(`{"discount_type":"AMOUNT","value":5000}`),
		StartAt: time.Now(), ActiveDays: domain.ActiveDayAll,
	}

	if _, err := svc.CreatePromo(ctx, "biz-free", req); !errors.Is(err, service.ErrPromoFeatureDisabled) {
		t.Fatalf("expected ErrPromoFeatureDisabled on Free plan, got %v", err)
	}

	created, err := svc.CreatePromo(ctx, "biz-pro", req)
	if err != nil {
		t.Fatalf("expected CreatePromo to succeed on Pro plan, got %v", err)
	}
	if created.CurrentRevision != 1 || !created.AllOutlets {
		t.Fatalf("unexpected created promo state: rev=%d allOutlets=%v", created.CurrentRevision, created.AllOutlets)
	}
}
