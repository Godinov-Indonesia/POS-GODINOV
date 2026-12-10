package service

import (
	"context"
	"fmt"
	"strings"

	"posgodinov-backend/internal/domain"
)

type supplierProductService struct {
	repo domain.SupplierProductRepository
}

func NewSupplierProductService(repo domain.SupplierProductRepository) domain.SupplierProductService {
	return &supplierProductService{repo: repo}
}

func (s *supplierProductService) Create(ctx context.Context, supplierID string, req *domain.CreateSupplierProductRequest) (*domain.SupplierProduct, error) {
	name := strings.TrimSpace(req.Name)
	unitLabel := strings.TrimSpace(req.UnitLabel)
	baseUnit := strings.ToLower(strings.TrimSpace(req.SuggestedBaseUnit))
	if baseUnit == "" {
		baseUnit = "pcs"
	}
	baseQty := req.SuggestedBaseQty
	if baseQty == 0 {
		baseQty = 1
	}
	minOrder := req.MinOrderQty
	if minOrder == 0 {
		minOrder = 1
	}

	if name == "" || unitLabel == "" || req.Price <= 0 || baseQty <= 0 || minOrder < 1 || req.StockQty < 0 {
		return nil, fmt.Errorf("%w: nama produk, satuan kemasan, konversi base unit (>0), harga (>0), MOQ (>=1), dan stok (>=0) wajib valid", domain.ErrInvalidSupplierInput)
	}

	product := &domain.SupplierProduct{
		SupplierID:        supplierID,
		SKU:               strings.TrimSpace(req.SKU),
		Name:              name,
		Category:          strings.TrimSpace(req.Category),
		Description:       strings.TrimSpace(req.Description),
		ImageURL:          strings.TrimSpace(req.ImageURL),
		UnitLabel:         unitLabel,
		SuggestedBaseUnit: baseUnit,
		SuggestedBaseQty:  baseQty,
		Price:             req.Price,
		MinOrderQty:       minOrder,
		StockQty:          req.StockQty,
		ApprovalStatus:    domain.SupplierProductStatusPendingApproval,
		IsActive:          true,
	}

	if err := s.repo.Create(ctx, product); err != nil {
		return nil, err
	}
	return product, nil
}

func (s *supplierProductService) ListBySupplier(ctx context.Context, supplierID string, filter domain.SupplierProductFilter) ([]*domain.SupplierProduct, int64, error) {
	return s.repo.ListBySupplier(ctx, supplierID, filter)
}

func (s *supplierProductService) Update(ctx context.Context, supplierID, productID string, req *domain.UpdateSupplierProductRequest) (*domain.SupplierProduct, error) {
	existing, err := s.repo.FindByID(ctx, productID)
	if err != nil {
		return nil, err
	}
	if existing.SupplierID != supplierID {
		return nil, domain.ErrSupplierProductForbidden
	}

	needsReReview := req.Resubmit

	if req.Name != nil {
		v := strings.TrimSpace(*req.Name)
		if v == "" {
			return nil, fmt.Errorf("%w: nama produk tidak boleh kosong", domain.ErrInvalidSupplierInput)
		}
		if v != existing.Name {
			needsReReview = true
		}
		existing.Name = v
	}
	if req.Category != nil {
		v := strings.TrimSpace(*req.Category)
		if v != existing.Category {
			needsReReview = true
		}
		existing.Category = v
	}
	if req.ImageURL != nil {
		v := strings.TrimSpace(*req.ImageURL)
		if v != existing.ImageURL {
			needsReReview = true
		}
		existing.ImageURL = v
	}
	if req.UnitLabel != nil {
		v := strings.TrimSpace(*req.UnitLabel)
		if v == "" {
			return nil, fmt.Errorf("%w: satuan kemasan tidak boleh kosong", domain.ErrInvalidSupplierInput)
		}
		if v != existing.UnitLabel {
			needsReReview = true
		}
		existing.UnitLabel = v
	}
	if req.SuggestedBaseUnit != nil {
		v := strings.ToLower(strings.TrimSpace(*req.SuggestedBaseUnit))
		if v == "" {
			return nil, fmt.Errorf("%w: satuan dasar tidak boleh kosong", domain.ErrInvalidSupplierInput)
		}
		if v != existing.SuggestedBaseUnit {
			needsReReview = true
		}
		existing.SuggestedBaseUnit = v
	}
	if req.SuggestedBaseQty != nil {
		if *req.SuggestedBaseQty <= 0 {
			return nil, fmt.Errorf("%w: konversi base unit harus lebih dari 0", domain.ErrInvalidSupplierInput)
		}
		if *req.SuggestedBaseQty != existing.SuggestedBaseQty {
			needsReReview = true
		}
		existing.SuggestedBaseQty = *req.SuggestedBaseQty
	}

	// Field operasional: tidak memicu re-review Landlord
	if req.SKU != nil {
		existing.SKU = strings.TrimSpace(*req.SKU)
	}
	if req.Description != nil {
		existing.Description = strings.TrimSpace(*req.Description)
	}
	if req.Price != nil {
		if *req.Price <= 0 {
			return nil, fmt.Errorf("%w: harga harus lebih dari 0", domain.ErrInvalidSupplierInput)
		}
		existing.Price = *req.Price
	}
	if req.MinOrderQty != nil {
		if *req.MinOrderQty < 1 {
			return nil, fmt.Errorf("%w: minimal order minimal 1", domain.ErrInvalidSupplierInput)
		}
		existing.MinOrderQty = *req.MinOrderQty
	}
	if req.StockQty != nil {
		if *req.StockQty < 0 {
			return nil, fmt.Errorf("%w: stok tidak boleh negatif", domain.ErrInvalidSupplierInput)
		}
		existing.StockQty = *req.StockQty
	}
	if req.IsActive != nil {
		existing.IsActive = *req.IsActive
	}

	if needsReReview {
		existing.ApprovalStatus = domain.SupplierProductStatusPendingApproval
		existing.RejectionReason = ""
	}

	if err := s.repo.Update(ctx, existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (s *supplierProductService) Delete(ctx context.Context, supplierID, productID string) error {
	existing, err := s.repo.FindByID(ctx, productID)
	if err != nil {
		return err
	}
	if existing.SupplierID != supplierID {
		return domain.ErrSupplierProductForbidden
	}
	return s.repo.SoftDelete(ctx, productID, supplierID)
}

func (s *supplierProductService) ListForLandlord(ctx context.Context, filter domain.SupplierProductFilter) ([]*domain.SupplierProduct, int64, error) {
	return s.repo.ListForLandlord(ctx, filter)
}

func (s *supplierProductService) ApproveProduct(ctx context.Context, productID, landlordID string) (*domain.SupplierProduct, error) {
	return s.repo.UpdateApprovalStatus(ctx, productID, domain.SupplierProductStatusApproved, "", landlordID)
}

func (s *supplierProductService) RejectProduct(ctx context.Context, productID, landlordID, reason string) (*domain.SupplierProduct, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return nil, fmt.Errorf("%w: alasan penolakan produk wajib diisi", domain.ErrInvalidSupplierInput)
	}
	return s.repo.UpdateApprovalStatus(ctx, productID, domain.SupplierProductStatusRejected, reason, landlordID)
}

func (s *supplierProductService) TakedownProduct(ctx context.Context, productID, landlordID, reason string) (*domain.SupplierProduct, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return nil, fmt.Errorf("%w: alasan takedown produk wajib diisi", domain.ErrInvalidSupplierInput)
	}
	return s.repo.UpdateApprovalStatus(ctx, productID, domain.SupplierProductStatusTakedown, reason, landlordID)
}
