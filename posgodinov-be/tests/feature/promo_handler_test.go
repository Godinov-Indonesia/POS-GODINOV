package feature

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"gorm.io/gorm"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/handler"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/token"
)

type stubPromoRepo struct {
	items map[string]*domain.Promo
}

func (s *stubPromoRepo) Create(_ context.Context, p *domain.Promo) error {
	s.items[p.ID] = p
	return nil
}
func (s *stubPromoRepo) Update(_ context.Context, p *domain.Promo) error {
	s.items[p.ID] = p
	return nil
}
func (s *stubPromoRepo) Delete(_ context.Context, businessID, id string) error {
	if p, ok := s.items[id]; ok && p.BusinessID == businessID {
		delete(s.items, id)
		return nil
	}
	return gorm.ErrRecordNotFound
}
func (s *stubPromoRepo) GetByID(_ context.Context, businessID, id string) (*domain.Promo, error) {
	if p, ok := s.items[id]; ok && p.BusinessID == businessID {
		return p, nil
	}
	return nil, gorm.ErrRecordNotFound
}
func (s *stubPromoRepo) GetByCode(_ context.Context, businessID, code string) (*domain.Promo, error) {
	for _, p := range s.items {
		if p.BusinessID == businessID && p.Code != nil && *p.Code == code {
			return p, nil
		}
	}
	return nil, gorm.ErrRecordNotFound
}
func (s *stubPromoRepo) List(_ context.Context, f domain.PromoFilter) ([]*domain.Promo, int64, error) {
	var out []*domain.Promo
	for _, p := range s.items {
		if p.BusinessID == f.BusinessID {
			out = append(out, p)
		}
	}
	return out, int64(len(out)), nil
}
func (s *stubPromoRepo) GetActiveForOutlet(_ context.Context, _, _ string, _ time.Time) ([]*domain.Promo, error) {
	return nil, nil
}
func (s *stubPromoRepo) GetByIDs(_ context.Context, _ string, _ []string) ([]*domain.Promo, error) {
	return nil, nil
}
func (s *stubPromoRepo) IncrementUsedCount(_ context.Context, _ string) (int, *int, error) {
	return 0, nil, nil
}
func (s *stubPromoRepo) UpdateStatus(_ context.Context, id, status string) error {
	if p, ok := s.items[id]; ok {
		p.Status = status
		return nil
	}
	return gorm.ErrRecordNotFound
}

type stubPromoRevRepo struct {
	revs []*domain.PromoRevision
}

func (s *stubPromoRevRepo) Create(_ context.Context, rev *domain.PromoRevision) error {
	s.revs = append(s.revs, rev)
	return nil
}
func (s *stubPromoRevRepo) ListByPromoID(_ context.Context, id string) ([]*domain.PromoRevision, error) {
	var out []*domain.PromoRevision
	for _, r := range s.revs {
		if r.PromoID != nil && *r.PromoID == id {
			out = append(out, r)
		}
	}
	return out, nil
}
func (s *stubPromoRevRepo) ListByPackageID(_ context.Context, _ string) ([]*domain.PromoRevision, error) {
	return nil, nil
}
func (s *stubPromoRevRepo) ResolveForOutletVersion(_ context.Context, _, _ string, _ int64) (*domain.PromoRevision, error) {
	return nil, gorm.ErrRecordNotFound
}
func (s *stubPromoRevRepo) ResolvePackageForOutletVersion(_ context.Context, _, _ string, _ int64) (*domain.PromoRevision, error) {
	return nil, gorm.ErrRecordNotFound
}

type stubPromoOutletRepo struct {
	outlets []*domain.Outlet
}

func (s *stubPromoOutletRepo) Create(_ context.Context, _ *domain.Outlet) error { return nil }
func (s *stubPromoOutletRepo) CountByBusinessID(_ context.Context, _ string) (int64, error) {
	return int64(len(s.outlets)), nil
}
func (s *stubPromoOutletRepo) GetAllByBusinessID(_ context.Context, businessID string) ([]*domain.Outlet, error) {
	var out []*domain.Outlet
	for _, o := range s.outlets {
		if o.BusinessID == businessID {
			out = append(out, o)
		}
	}
	return out, nil
}
func (s *stubPromoOutletRepo) GetBySerialOutlet(_ context.Context, _, _ string) (*domain.Outlet, error) {
	return nil, gorm.ErrRecordNotFound
}
func (s *stubPromoOutletRepo) GetByID(_ context.Context, _ string) (*domain.Outlet, error) {
	return nil, gorm.ErrRecordNotFound
}
func (s *stubPromoOutletRepo) UpdateMenuSettings(_ context.Context, _ string, _ *bool, _ *string, _ bool) error { return nil }
func (s *stubPromoOutletRepo) UpdateReceiptSettings(_ context.Context, _, _ string, _ domain.JSONB) error {
	return nil
}
func (s *stubPromoOutletRepo) UpdateAllReceiptSettingsByBusiness(_ context.Context, _, _ string, _ domain.JSONB) error {
	return nil
}

type stubPromoSaaSRepo struct {
	domain.SaaSRepository
	subs map[string]*domain.Subscription
}

func (s *stubPromoSaaSRepo) GetSubscriptionByBusinessID(_ context.Context, businessID string) (*domain.Subscription, error) {
	return s.subs[businessID], nil
}
func (s *stubPromoSaaSRepo) ListActiveOverrides(_ context.Context, _ string) ([]domain.TenantFeatureOverride, error) {
	return nil, nil
}

func TestPromoHandler_CreateListAndPlanGating(t *testing.T) {
	promoRepo := &stubPromoRepo{items: make(map[string]*domain.Promo)}
	revRepo := &stubPromoRevRepo{}
	outletRepo := &stubPromoOutletRepo{outlets: []*domain.Outlet{{ID: "out-pro", BusinessID: "biz-pro"}}}
	saasRepo := &stubPromoSaaSRepo{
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
	promoSvc := service.NewPromoService(promoRepo, revRepo, outletRepo, nil, nil, nil, nil, pe)
	h := handler.NewPromoHandler(promoSvc, nil)

	body := map[string]any{
		"name":        "Diskon Akhir Pekan",
		"type":        "CODE",
		"code":        "weekend10",
		"rule":        map[string]any{"discount_type": "PERCENT", "value": 10},
		"start_at":    time.Now().Format(time.RFC3339),
		"active_days": 127,
	}
	raw, _ := json.Marshal(body)

	// 1. Free plan -> 403 Forbidden
	reqFree := httptest.NewRequest(http.MethodPost, "/v1/business/promos", bytes.NewReader(raw))
	reqFree = reqFree.WithContext(context.WithValue(reqFree.Context(), middleware.AuthPayloadKey, &token.Payload{ID: "biz-free"}))
	rrFree := httptest.NewRecorder()
	h.CreatePromo(rrFree, reqFree)
	if rrFree.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for free plan, got %d: %s", rrFree.Code, rrFree.Body.String())
	}

	// 2. Pro plan -> 201 Created (code normalized uppercase)
	reqPro := httptest.NewRequest(http.MethodPost, "/v1/business/promos", bytes.NewReader(raw))
	reqPro = reqPro.WithContext(context.WithValue(reqPro.Context(), middleware.AuthPayloadKey, &token.Payload{ID: "biz-pro"}))
	rrPro := httptest.NewRecorder()
	h.CreatePromo(rrPro, reqPro)
	if rrPro.Code != http.StatusCreated {
		t.Fatalf("expected 201 for pro plan, got %d: %s", rrPro.Code, rrPro.Body.String())
	}

	// 3. Duplicate code -> 409 Conflict
	reqDup := httptest.NewRequest(http.MethodPost, "/v1/business/promos", bytes.NewReader(raw))
	reqDup = reqDup.WithContext(context.WithValue(reqDup.Context(), middleware.AuthPayloadKey, &token.Payload{ID: "biz-pro"}))
	rrDup := httptest.NewRecorder()
	h.CreatePromo(rrDup, reqDup)
	if rrDup.Code != http.StatusConflict {
		t.Fatalf("expected 409 for duplicate promo code, got %d: %s", rrDup.Code, rrDup.Body.String())
	}

	// 4. List promos -> 200 OK
	reqList := httptest.NewRequest(http.MethodGet, "/v1/business/promos", nil)
	reqList = reqList.WithContext(context.WithValue(reqList.Context(), middleware.AuthPayloadKey, &token.Payload{ID: "biz-pro"}))
	rrList := httptest.NewRecorder()
	h.ListPromos(rrList, reqList)
	if rrList.Code != http.StatusOK {
		t.Fatalf("expected 200 for list promos, got %d: %s", rrList.Code, rrList.Body.String())
	}
}
