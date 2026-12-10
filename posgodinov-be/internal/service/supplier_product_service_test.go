package service_test

import (
	"context"
	"errors"
	"testing"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

type fakeSupplierProductRepo struct {
	items map[string]*domain.SupplierProduct
	seq   int
}

func newFakeSupplierProductRepo() *fakeSupplierProductRepo {
	return &fakeSupplierProductRepo{items: make(map[string]*domain.SupplierProduct)}
}

func (r *fakeSupplierProductRepo) Create(_ context.Context, p *domain.SupplierProduct) error {
	r.seq++
	p.ID = "prod-" + string(rune('0'+r.seq))
	cp := *p
	r.items[p.ID] = &cp
	return nil
}

func (r *fakeSupplierProductRepo) FindByID(_ context.Context, id string) (*domain.SupplierProduct, error) {
	p, ok := r.items[id]
	if !ok || p.DeletedAt != nil {
		return nil, domain.ErrSupplierProductNotFound
	}
	cp := *p
	return &cp, nil
}

func (r *fakeSupplierProductRepo) ListBySupplier(_ context.Context, supplierID string, _ domain.SupplierProductFilter) ([]*domain.SupplierProduct, int64, error) {
	var out []*domain.SupplierProduct
	for _, p := range r.items {
		if p.SupplierID == supplierID && p.DeletedAt == nil {
			cp := *p
			out = append(out, &cp)
		}
	}
	return out, int64(len(out)), nil
}

func (r *fakeSupplierProductRepo) Update(_ context.Context, p *domain.SupplierProduct) error {
	cp := *p
	r.items[p.ID] = &cp
	return nil
}

func (r *fakeSupplierProductRepo) SoftDelete(_ context.Context, id, supplierID string) error {
	p, ok := r.items[id]
	if !ok || p.SupplierID != supplierID {
		return domain.ErrSupplierProductNotFound
	}
	delete(r.items, id)
	return nil
}

func (r *fakeSupplierProductRepo) ListForLandlord(_ context.Context, _ domain.SupplierProductFilter) ([]*domain.SupplierProduct, int64, error) {
	var out []*domain.SupplierProduct
	for _, p := range r.items {
		cp := *p
		out = append(out, &cp)
	}
	return out, int64(len(out)), nil
}

func (r *fakeSupplierProductRepo) UpdateApprovalStatus(_ context.Context, id, status, reason, _ string) (*domain.SupplierProduct, error) {
	p, ok := r.items[id]
	if !ok {
		return nil, domain.ErrSupplierProductNotFound
	}
	p.ApprovalStatus = status
	p.RejectionReason = reason
	if status == domain.SupplierProductStatusTakedown {
		p.IsActive = false
	}
	cp := *p
	return &cp, nil
}

func TestSupplierProductReviewLifecycle(t *testing.T) {
	repo := newFakeSupplierProductRepo()
	svc := service.NewSupplierProductService(repo)
	ctx := context.Background()

	// 1. Create starts as PENDING_APPROVAL
	p, err := svc.Create(ctx, "sup-1", &domain.CreateSupplierProductRequest{
		Name:              "Susu UHT Full Cream",
		Category:          "Dairy",
		UnitLabel:         "Karton (12x1L)",
		SuggestedBaseUnit: "ml",
		SuggestedBaseQty:  12000,
		Price:             210000,
		MinOrderQty:       2,
		StockQty:          50,
	})
	if err != nil {
		t.Fatalf("create failed: %v", err)
	}
	if p.ApprovalStatus != domain.SupplierProductStatusPendingApproval {
		t.Fatalf("expected PENDING_APPROVAL, got %s", p.ApprovalStatus)
	}

	// 2. Landlord approves
	approved, err := svc.ApproveProduct(ctx, p.ID, "landlord-1")
	if err != nil || approved.ApprovalStatus != domain.SupplierProductStatusApproved {
		t.Fatalf("approve failed: err=%v status=%s", err, approved.ApprovalStatus)
	}

	// 3. Operational edit (price & stock) keeps APPROVED
	newPrice := 215000.0
	newStock := 40
	opUpdated, err := svc.Update(ctx, "sup-1", p.ID, &domain.UpdateSupplierProductRequest{
		Price:    &newPrice,
		StockQty: &newStock,
	})
	if err != nil || opUpdated.ApprovalStatus != domain.SupplierProductStatusApproved {
		t.Fatalf("operational update should stay APPROVED, err=%v status=%s", err, opUpdated.ApprovalStatus)
	}

	// 4. Identity/conversion edit resets to PENDING_APPROVAL
	newQty := 6000.0
	reReview, err := svc.Update(ctx, "sup-1", p.ID, &domain.UpdateSupplierProductRequest{
		SuggestedBaseQty: &newQty,
	})
	if err != nil || reReview.ApprovalStatus != domain.SupplierProductStatusPendingApproval {
		t.Fatalf("unit conversion change must reset to PENDING_APPROVAL, err=%v status=%s", err, reReview.ApprovalStatus)
	}

	// 5. Foreign supplier cannot update or delete
	if _, err := svc.Update(ctx, "sup-2", p.ID, &domain.UpdateSupplierProductRequest{StockQty: &newStock}); !errors.Is(err, domain.ErrSupplierProductForbidden) {
		t.Fatalf("expected ErrSupplierProductForbidden, got %v", err)
	}

	// 6. Reject requires reason
	if _, err := svc.RejectProduct(ctx, p.ID, "landlord-1", "   "); !errors.Is(err, domain.ErrInvalidSupplierInput) {
		t.Fatalf("expected empty reject reason to fail, got %v", err)
	}
	rejected, err := svc.RejectProduct(ctx, p.ID, "landlord-1", "Konversi ml tidak sesuai kemasan")
	if err != nil || rejected.ApprovalStatus != domain.SupplierProductStatusRejected {
		t.Fatalf("reject failed: err=%v", err)
	}
}
