package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/pkg/utils"
)

/* ── Shared Validation & Revision Helpers ────────────────────────────────── */

type promoGuardHelper struct {
	outletRepo   domain.OutletRepository
	productRepo  domain.ProductRepository
	categoryRepo domain.ProductCategoryRepository
	revRepo      domain.PromoRevisionRepository
	policyEngine domain.PolicyEngine
	versions     masterVersionBumper
}

func (h *promoGuardHelper) assertPromoEngineEnabled(businessID string) error {
	if h.policyEngine == nil {
		return nil
	}
	// context.Background(): policyEngine membaca landlord DB, bukan tenant DB pada ctx.
	if err := h.policyEngine.AssertFeature(context.Background(), businessID, domain.FeaturePromoEngine); err != nil {
		return ErrPromoFeatureDisabled
	}
	return nil
}

// resolveTargetOutlets memvalidasi outletIDs milik businessID (anti-IDOR) dan
// mengembalikan (allOutlets, outletIDsUntukBump). Jika input kosong -> berlaku semua outlet.
func (h *promoGuardHelper) resolveTargetOutlets(ctx context.Context, businessID string, outletIDs []string) (bool, []string, error) {
	allOutlets, err := h.outletRepo.GetAllByBusinessID(ctx, businessID)
	if err != nil {
		return false, nil, err
	}
	validMap := make(map[string]struct{}, len(allOutlets))
	allIDs := make([]string, 0, len(allOutlets))
	for _, o := range allOutlets {
		validMap[o.ID] = struct{}{}
		allIDs = append(allIDs, o.ID)
	}

	if len(outletIDs) == 0 {
		return true, allIDs, nil
	}

	seen := make(map[string]struct{}, len(outletIDs))
	uniqueIDs := make([]string, 0, len(outletIDs))
	for _, oid := range outletIDs {
		oid = strings.TrimSpace(oid)
		if oid == "" {
			continue
		}
		if _, ok := validMap[oid]; !ok {
			return false, nil, ErrPromoForbidden
		}
		if _, dup := seen[oid]; !dup {
			seen[oid] = struct{}{}
			uniqueIDs = append(uniqueIDs, oid)
		}
	}
	if len(uniqueIDs) == 0 {
		return true, allIDs, nil
	}
	return false, uniqueIDs, nil
}

func (h *promoGuardHelper) validateBusinessProductsAndCategories(
	ctx context.Context,
	businessID string,
	productIDs []string,
	categoryIDs []string,
) error {
	outlets, err := h.outletRepo.GetAllByBusinessID(ctx, businessID)
	if err != nil {
		return err
	}
	outletSet := make(map[string]struct{}, len(outlets))
	for _, o := range outlets {
		outletSet[o.ID] = struct{}{}
	}

	seenProd := make(map[string]struct{}, len(productIDs))
	for _, pid := range productIDs {
		if _, ok := seenProd[pid]; ok {
			continue
		}
		seenProd[pid] = struct{}{}
		if h.productRepo == nil {
			continue
		}
		p, pErr := h.productRepo.GetByID(ctx, pid)
		if pErr != nil || p == nil {
			return fmt.Errorf("%w: produk %s tidak ditemukan", ErrPromoInvalidInput, pid)
		}
		if _, owned := outletSet[p.OutletID]; !owned {
			return ErrPromoForbidden
		}
	}

	seenCat := make(map[string]struct{}, len(categoryIDs))
	for _, cid := range categoryIDs {
		if _, ok := seenCat[cid]; ok {
			continue
		}
		seenCat[cid] = struct{}{}
		if h.categoryRepo == nil {
			continue
		}
		c, cErr := h.categoryRepo.GetByID(ctx, cid)
		if cErr != nil || c == nil {
			return fmt.Errorf("%w: kategori %s tidak ditemukan", ErrPromoInvalidInput, cid)
		}
		if _, owned := outletSet[c.OutletID]; !owned {
			return ErrPromoForbidden
		}
	}
	return nil
}

func (h *promoGuardHelper) saveRevision(
	ctx context.Context,
	promoID, packageID *string,
	revision int,
	snapshotObj any,
	outletVersions map[string]int64,
) error {
	if h.revRepo == nil {
		return nil
	}
	snapBytes, err := json.Marshal(snapshotObj)
	if err != nil {
		return err
	}
	if outletVersions == nil {
		outletVersions = map[string]int64{}
	}
	verBytes, err := json.Marshal(outletVersions)
	if err != nil {
		return err
	}
	return h.revRepo.Create(ctx, &domain.PromoRevision{
		ID:             utils.NewUUID(),
		PromoID:        promoID,
		PackageID:      packageID,
		Revision:       revision,
		Snapshot:       domain.JSONB(snapBytes),
		OutletVersions: domain.JSONB(verBytes),
	})
}

/* ── Promo Service ───────────────────────────────────────────────────────── */

type promoService struct {
	repo domain.PromoRepository
	h    promoGuardHelper
}

// NewPromoService membuat PromoService untuk CRUD promo bisnis beserta revisinya.
func NewPromoService(
	repo domain.PromoRepository,
	revRepo domain.PromoRevisionRepository,
	outletRepo domain.OutletRepository,
	productRepo domain.ProductRepository,
	categoryRepo domain.ProductCategoryRepository,
	txManager database.TransactionManager,
	masterVersionRepo domain.MasterVersionRepository,
	policyEngine domain.PolicyEngine,
) domain.PromoService {
	return &promoService{
		repo: repo,
		h: promoGuardHelper{
			outletRepo:   outletRepo,
			productRepo:  productRepo,
			categoryRepo: categoryRepo,
			revRepo:      revRepo,
			policyEngine: policyEngine,
			versions:     masterVersionBumper{repo: masterVersionRepo, txManager: txManager},
		},
	}
}

func (s *promoService) CreatePromo(ctx context.Context, businessID string, req *domain.CreatePromoRequest) (*domain.Promo, error) {
	if err := s.h.assertPromoEngineEnabled(businessID); err != nil {
		return nil, err
	}
	if req == nil || strings.TrimSpace(req.Name) == "" {
		return nil, fmt.Errorf("%w: nama promo wajib diisi", ErrPromoInvalidInput)
	}
	if err := ValidatePromoRule(req.Type, req.Rule); err != nil {
		return nil, err
	}
	if err := ValidateSchedule(req.StartAt, req.EndAt, req.ActiveDays, req.StartTime, req.EndTime); err != nil {
		return nil, err
	}

	code, err := s.normalizeAndCheckCode(ctx, businessID, req.Type, req.Code, "")
	if err != nil {
		return nil, err
	}

	allOutlets, bumpOutlets, err := s.h.resolveTargetOutlets(ctx, businessID, req.OutletIDs)
	if err != nil {
		return nil, err
	}

	products, err := s.buildAndValidatePromoProducts(ctx, businessID, req.Type, req.Products)
	if err != nil {
		return nil, err
	}

	promo := &domain.Promo{
		ID:              utils.NewUUID(),
		BusinessID:      businessID,
		Name:            strings.TrimSpace(req.Name),
		Type:            req.Type,
		Code:            code,
		Rule:            req.Rule,
		Priority:        req.Priority,
		MaxApplications: req.MaxApplications,
		Quota:           req.Quota,
		StartAt:         req.StartAt,
		EndAt:           req.EndAt,
		ActiveDays:      req.ActiveDays,
		StartTime:       req.StartTime,
		EndTime:         req.EndTime,
		Status:          domain.PromoStatusActive,
		AllOutlets:      allOutlets,
		CurrentRevision: 1,
		Products:        products,
	}
	if !allOutlets {
		for _, oid := range bumpOutlets {
			promo.Outlets = append(promo.Outlets, domain.PromoOutlet{PromoID: promo.ID, OutletID: oid})
		}
	}

	outletVersions, err := s.h.versions.runMulti(ctx, bumpOutlets, func(txCtx context.Context) error {
		return s.repo.Create(txCtx, promo)
	})
	if err != nil {
		return nil, err
	}

	if err := s.h.saveRevision(ctx, &promo.ID, nil, promo.CurrentRevision, promo, outletVersions); err != nil {
		return nil, err
	}
	return s.repo.GetByID(ctx, businessID, promo.ID)
}

func (s *promoService) UpdatePromo(ctx context.Context, businessID, id string, req *domain.UpdatePromoRequest) (*domain.Promo, error) {
	if err := s.h.assertPromoEngineEnabled(businessID); err != nil {
		return nil, err
	}
	existing, err := s.repo.GetByID(ctx, businessID, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPromoNotFound
		}
		return nil, err
	}
	if req == nil || strings.TrimSpace(req.Name) == "" {
		return nil, fmt.Errorf("%w: nama promo wajib diisi", ErrPromoInvalidInput)
	}
	if err := ValidatePromoRule(existing.Type, req.Rule); err != nil {
		return nil, err
	}
	if err := ValidateSchedule(req.StartAt, req.EndAt, req.ActiveDays, req.StartTime, req.EndTime); err != nil {
		return nil, err
	}

	code, err := s.normalizeAndCheckCode(ctx, businessID, existing.Type, req.Code, existing.ID)
	if err != nil {
		return nil, err
	}

	allOutlets, bumpOutlets, err := s.h.resolveTargetOutlets(ctx, businessID, req.OutletIDs)
	if err != nil {
		return nil, err
	}

	products, err := s.buildAndValidatePromoProducts(ctx, businessID, existing.Type, req.Products)
	if err != nil {
		return nil, err
	}

	// Gabungkan outlet lama & baru agar outlet yang dicabut promonya juga ikut naik versinya
	combinedBump := mergeUniqueStrings(extractPromoOutletIDs(existing), bumpOutlets)

	existing.Name = strings.TrimSpace(req.Name)
	existing.Code = code
	existing.Rule = req.Rule
	existing.Priority = req.Priority
	existing.MaxApplications = req.MaxApplications
	existing.Quota = req.Quota
	existing.StartAt = req.StartAt
	existing.EndAt = req.EndAt
	existing.ActiveDays = req.ActiveDays
	existing.StartTime = req.StartTime
	existing.EndTime = req.EndTime
	existing.AllOutlets = allOutlets
	existing.CurrentRevision++
	existing.Products = products
	existing.Outlets = nil
	if !allOutlets {
		for _, oid := range bumpOutlets {
			existing.Outlets = append(existing.Outlets, domain.PromoOutlet{PromoID: existing.ID, OutletID: oid})
		}
	}

	outletVersions, err := s.h.versions.runMulti(ctx, combinedBump, func(txCtx context.Context) error {
		return s.repo.Update(txCtx, existing)
	})
	if err != nil {
		return nil, err
	}

	if err := s.h.saveRevision(ctx, &existing.ID, nil, existing.CurrentRevision, existing, outletVersions); err != nil {
		return nil, err
	}
	return s.repo.GetByID(ctx, businessID, existing.ID)
}

func (s *promoService) DeletePromo(ctx context.Context, businessID, id string) error {
	if err := s.h.assertPromoEngineEnabled(businessID); err != nil {
		return err
	}
	existing, err := s.repo.GetByID(ctx, businessID, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrPromoNotFound
		}
		return err
	}

	bumpIDs := s.resolveExistingBumpOutlets(ctx, businessID, existing.AllOutlets, extractPromoOutletIDs(existing))
	_, err = s.h.versions.runMulti(ctx, bumpIDs, func(txCtx context.Context) error {
		return s.repo.Delete(txCtx, businessID, id)
	})
	return err
}

func (s *promoService) GetPromo(ctx context.Context, businessID, id string) (*domain.Promo, error) {
	p, err := s.repo.GetByID(ctx, businessID, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPromoNotFound
		}
		return nil, err
	}
	return p, nil
}

func (s *promoService) ListPromos(ctx context.Context, filter domain.PromoFilter) ([]*domain.Promo, int64, error) {
	return s.repo.List(ctx, filter)
}

func (s *promoService) UpdatePromoStatus(ctx context.Context, businessID, id, status string) (*domain.Promo, error) {
	if err := s.h.assertPromoEngineEnabled(businessID); err != nil {
		return nil, err
	}
	if status != domain.PromoStatusActive && status != domain.PromoStatusInactive {
		return nil, fmt.Errorf("%w: status harus ACTIVE atau INACTIVE", ErrPromoInvalidInput)
	}
	existing, err := s.repo.GetByID(ctx, businessID, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPromoNotFound
		}
		return nil, err
	}

	bumpIDs := s.resolveExistingBumpOutlets(ctx, businessID, existing.AllOutlets, extractPromoOutletIDs(existing))
	_, err = s.h.versions.runMulti(ctx, bumpIDs, func(txCtx context.Context) error {
		return s.repo.UpdateStatus(txCtx, existing.ID, status)
	})
	if err != nil {
		return nil, err
	}
	return s.repo.GetByID(ctx, businessID, id)
}

func (s *promoService) ListPromoRevisions(ctx context.Context, businessID, id string) ([]*domain.PromoRevision, error) {
	if _, err := s.GetPromo(ctx, businessID, id); err != nil {
		return nil, err
	}
	return s.h.revRepo.ListByPromoID(ctx, id)
}

func (s *promoService) normalizeAndCheckCode(ctx context.Context, businessID, promoType string, raw *string, excludeID string) (*string, error) {
	if promoType != domain.PromoTypeCode {
		return nil, nil
	}
	if raw == nil || strings.TrimSpace(*raw) == "" {
		return nil, fmt.Errorf("%w: kode promo wajib diisi untuk tipe CODE", ErrPromoInvalidInput)
	}
	normalized := strings.ToUpper(strings.TrimSpace(*raw))
	if dup, err := s.repo.GetByCode(ctx, businessID, normalized); err == nil && dup != nil && dup.ID != excludeID {
		return nil, ErrPromoCodeDuplicate
	}
	return &normalized, nil
}

func (s *promoService) buildAndValidatePromoProducts(
	ctx context.Context,
	businessID, promoType string,
	inputs []domain.PromoProductInput,
) ([]domain.PromoProduct, error) {
	if promoType != domain.PromoTypeCode && len(inputs) == 0 {
		return nil, fmt.Errorf("%w: produk atau kategori target promo wajib diisi", ErrPromoInvalidInput)
	}

	var productIDs, categoryIDs []string
	out := make([]domain.PromoProduct, 0, len(inputs))
	for _, in := range inputs {
		hasProd := in.ProductID != nil && strings.TrimSpace(*in.ProductID) != ""
		hasCat := in.CategoryID != nil && strings.TrimSpace(*in.CategoryID) != ""
		if hasProd == hasCat {
			return nil, fmt.Errorf("%w: setiap target promo harus mengisi tepat satu product_id atau category_id", ErrPromoInvalidInput)
		}
		if in.Role != domain.PromoRoleTrigger && in.Role != domain.PromoRoleReward {
			return nil, fmt.Errorf("%w: role target harus TRIGGER atau REWARD", ErrPromoInvalidInput)
		}
		qty := in.Qty
		if qty < 1 {
			qty = 1
		}
		if hasProd {
			productIDs = append(productIDs, *in.ProductID)
		} else {
			categoryIDs = append(categoryIDs, *in.CategoryID)
		}
		out = append(out, domain.PromoProduct{
			ID:         utils.NewUUID(),
			ProductID:  in.ProductID,
			CategoryID: in.CategoryID,
			Role:       in.Role,
			Qty:        qty,
		})
	}

	if err := s.h.validateBusinessProductsAndCategories(ctx, businessID, productIDs, categoryIDs); err != nil {
		return nil, err
	}
	return out, nil
}

func (s *promoService) resolveExistingBumpOutlets(ctx context.Context, businessID string, allOutlets bool, currentIDs []string) []string {
	if !allOutlets && len(currentIDs) > 0 {
		return currentIDs
	}
	_, allIDs, err := s.h.resolveTargetOutlets(ctx, businessID, nil)
	if err != nil {
		return currentIDs
	}
	return allIDs
}

/* ── Promo Package Service ───────────────────────────────────────────────── */

type promoPackageService struct {
	repo domain.PromoPackageRepository
	h    promoGuardHelper
}

// NewPromoPackageService membuat PromoPackageService untuk CRUD paket bundling.
func NewPromoPackageService(
	repo domain.PromoPackageRepository,
	revRepo domain.PromoRevisionRepository,
	outletRepo domain.OutletRepository,
	productRepo domain.ProductRepository,
	categoryRepo domain.ProductCategoryRepository,
	txManager database.TransactionManager,
	masterVersionRepo domain.MasterVersionRepository,
	policyEngine domain.PolicyEngine,
) domain.PromoPackageService {
	return &promoPackageService{
		repo: repo,
		h: promoGuardHelper{
			outletRepo:   outletRepo,
			productRepo:  productRepo,
			categoryRepo: categoryRepo,
			revRepo:      revRepo,
			policyEngine: policyEngine,
			versions:     masterVersionBumper{repo: masterVersionRepo, txManager: txManager},
		},
	}
}

func (s *promoPackageService) CreatePackage(ctx context.Context, businessID string, req *domain.CreatePackageRequest) (*domain.PromoPackage, error) {
	if err := s.h.assertPromoEngineEnabled(businessID); err != nil {
		return nil, err
	}
	if req == nil || strings.TrimSpace(req.Name) == "" || req.Price < 0 {
		return nil, fmt.Errorf("%w: nama dan harga paket tidak valid", ErrPromoInvalidInput)
	}
	if err := ValidateSchedule(req.StartAt, req.EndAt, req.ActiveDays, req.StartTime, req.EndTime); err != nil {
		return nil, err
	}

	allOutlets, bumpOutlets, err := s.h.resolveTargetOutlets(ctx, businessID, req.OutletIDs)
	if err != nil {
		return nil, err
	}
	items, err := s.buildAndValidateItems(ctx, businessID, req.CategoryID, req.Items)
	if err != nil {
		return nil, err
	}

	pkg := &domain.PromoPackage{
		ID:              utils.NewUUID(),
		BusinessID:      businessID,
		Name:            strings.TrimSpace(req.Name),
		Price:           req.Price,
		ImageURL:        req.ImageURL,
		CategoryID:      req.CategoryID,
		StartAt:         req.StartAt,
		EndAt:           req.EndAt,
		ActiveDays:      req.ActiveDays,
		StartTime:       req.StartTime,
		EndTime:         req.EndTime,
		Status:          domain.PackageStatusActive,
		AllOutlets:      allOutlets,
		CurrentRevision: 1,
		Items:           items,
	}
	if !allOutlets {
		for _, oid := range bumpOutlets {
			pkg.Outlets = append(pkg.Outlets, domain.PromoPackageOutlet{PackageID: pkg.ID, OutletID: oid})
		}
	}

	outletVersions, err := s.h.versions.runMulti(ctx, bumpOutlets, func(txCtx context.Context) error {
		return s.repo.Create(txCtx, pkg)
	})
	if err != nil {
		return nil, err
	}

	if err := s.h.saveRevision(ctx, nil, &pkg.ID, pkg.CurrentRevision, pkg, outletVersions); err != nil {
		return nil, err
	}
	return s.repo.GetByID(ctx, businessID, pkg.ID)
}

func (s *promoPackageService) UpdatePackage(ctx context.Context, businessID, id string, req *domain.UpdatePackageRequest) (*domain.PromoPackage, error) {
	if err := s.h.assertPromoEngineEnabled(businessID); err != nil {
		return nil, err
	}
	existing, err := s.repo.GetByID(ctx, businessID, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPackageNotFound
		}
		return nil, err
	}
	if req == nil || strings.TrimSpace(req.Name) == "" || req.Price < 0 {
		return nil, fmt.Errorf("%w: nama dan harga paket tidak valid", ErrPromoInvalidInput)
	}
	if err := ValidateSchedule(req.StartAt, req.EndAt, req.ActiveDays, req.StartTime, req.EndTime); err != nil {
		return nil, err
	}

	allOutlets, bumpOutlets, err := s.h.resolveTargetOutlets(ctx, businessID, req.OutletIDs)
	if err != nil {
		return nil, err
	}
	items, err := s.buildAndValidateItems(ctx, businessID, req.CategoryID, req.Items)
	if err != nil {
		return nil, err
	}

	combinedBump := mergeUniqueStrings(extractPackageOutletIDs(existing), bumpOutlets)

	existing.Name = strings.TrimSpace(req.Name)
	existing.Price = req.Price
	existing.ImageURL = req.ImageURL
	existing.CategoryID = req.CategoryID
	existing.StartAt = req.StartAt
	existing.EndAt = req.EndAt
	existing.ActiveDays = req.ActiveDays
	existing.StartTime = req.StartTime
	existing.EndTime = req.EndTime
	existing.AllOutlets = allOutlets
	existing.CurrentRevision++
	existing.Items = items
	existing.Outlets = nil
	if !allOutlets {
		for _, oid := range bumpOutlets {
			existing.Outlets = append(existing.Outlets, domain.PromoPackageOutlet{PackageID: existing.ID, OutletID: oid})
		}
	}

	outletVersions, err := s.h.versions.runMulti(ctx, combinedBump, func(txCtx context.Context) error {
		return s.repo.Update(txCtx, existing)
	})
	if err != nil {
		return nil, err
	}

	if err := s.h.saveRevision(ctx, nil, &existing.ID, existing.CurrentRevision, existing, outletVersions); err != nil {
		return nil, err
	}
	return s.repo.GetByID(ctx, businessID, existing.ID)
}

func (s *promoPackageService) DeletePackage(ctx context.Context, businessID, id string) error {
	if err := s.h.assertPromoEngineEnabled(businessID); err != nil {
		return err
	}
	existing, err := s.repo.GetByID(ctx, businessID, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrPackageNotFound
		}
		return err
	}
	bumpIDs := s.resolveExistingBumpOutlets(ctx, businessID, existing.AllOutlets, extractPackageOutletIDs(existing))
	_, err = s.h.versions.runMulti(ctx, bumpIDs, func(txCtx context.Context) error {
		return s.repo.Delete(txCtx, businessID, id)
	})
	return err
}

func (s *promoPackageService) GetPackage(ctx context.Context, businessID, id string) (*domain.PromoPackage, error) {
	pkg, err := s.repo.GetByID(ctx, businessID, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPackageNotFound
		}
		return nil, err
	}
	return pkg, nil
}

func (s *promoPackageService) ListPackages(ctx context.Context, filter domain.PackageFilter) ([]*domain.PromoPackage, int64, error) {
	return s.repo.List(ctx, filter)
}

func (s *promoPackageService) UpdatePackageStatus(ctx context.Context, businessID, id, status string) (*domain.PromoPackage, error) {
	if err := s.h.assertPromoEngineEnabled(businessID); err != nil {
		return nil, err
	}
	if status != domain.PackageStatusActive && status != domain.PackageStatusInactive {
		return nil, fmt.Errorf("%w: status paket harus ACTIVE atau INACTIVE", ErrPromoInvalidInput)
	}
	existing, err := s.repo.GetByID(ctx, businessID, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPackageNotFound
		}
		return nil, err
	}
	bumpIDs := s.resolveExistingBumpOutlets(ctx, businessID, existing.AllOutlets, extractPackageOutletIDs(existing))
	_, err = s.h.versions.runMulti(ctx, bumpIDs, func(txCtx context.Context) error {
		return s.repo.UpdateStatus(txCtx, existing.ID, status)
	})
	if err != nil {
		return nil, err
	}
	return s.repo.GetByID(ctx, businessID, id)
}

func (s *promoPackageService) ListPackageRevisions(ctx context.Context, businessID, id string) ([]*domain.PromoRevision, error) {
	if _, err := s.GetPackage(ctx, businessID, id); err != nil {
		return nil, err
	}
	return s.h.revRepo.ListByPackageID(ctx, id)
}

func (s *promoPackageService) buildAndValidateItems(
	ctx context.Context,
	businessID string,
	categoryID *string,
	inputs []domain.PromoPackageItemInput,
) ([]domain.PromoPackageItem, error) {
	if len(inputs) == 0 {
		return nil, fmt.Errorf("%w: paket wajib memiliki minimal 1 item produk", ErrPromoInvalidInput)
	}

	var productIDs, categoryIDs []string
	if categoryID != nil && *categoryID != "" {
		categoryIDs = append(categoryIDs, *categoryID)
	}
	seenProd := make(map[string]struct{}, len(inputs))
	items := make([]domain.PromoPackageItem, 0, len(inputs))
	for _, in := range inputs {
		pid := strings.TrimSpace(in.ProductID)
		if pid == "" || in.Qty < 1 {
			return nil, fmt.Errorf("%w: product_id dan qty (>= 1) item paket wajib valid", ErrPromoInvalidInput)
		}
		if _, dup := seenProd[pid]; dup {
			return nil, fmt.Errorf("%w: produk duplikat dalam paket", ErrPromoInvalidInput)
		}
		seenProd[pid] = struct{}{}
		productIDs = append(productIDs, pid)
		items = append(items, domain.PromoPackageItem{
			ID:        utils.NewUUID(),
			ProductID: pid,
			Qty:       in.Qty,
		})
	}

	if err := s.h.validateBusinessProductsAndCategories(ctx, businessID, productIDs, categoryIDs); err != nil {
		return nil, err
	}
	return items, nil
}

func (s *promoPackageService) resolveExistingBumpOutlets(ctx context.Context, businessID string, allOutlets bool, currentIDs []string) []string {
	if !allOutlets && len(currentIDs) > 0 {
		return currentIDs
	}
	_, allIDs, err := s.h.resolveTargetOutlets(ctx, businessID, nil)
	if err != nil {
		return currentIDs
	}
	return allIDs
}

func extractPromoOutletIDs(p *domain.Promo) []string {
	out := make([]string, 0, len(p.Outlets))
	for _, o := range p.Outlets {
		out = append(out, o.OutletID)
	}
	return out
}

func extractPackageOutletIDs(p *domain.PromoPackage) []string {
	out := make([]string, 0, len(p.Outlets))
	for _, o := range p.Outlets {
		out = append(out, o.OutletID)
	}
	return out
}

func mergeUniqueStrings(a, b []string) []string {
	seen := make(map[string]struct{}, len(a)+len(b))
	var out []string
	for _, s := range a {
		if s != "" {
			if _, ok := seen[s]; !ok {
				seen[s] = struct{}{}
				out = append(out, s)
			}
		}
	}
	for _, s := range b {
		if s != "" {
			if _, ok := seen[s]; !ok {
				seen[s] = struct{}{}
				out = append(out, s)
			}
		}
	}
	return out
}
