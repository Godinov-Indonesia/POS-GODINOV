package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"unicode/utf8"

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

func (h *promoGuardHelper) resolveExistingBumpOutlets(ctx context.Context, businessID string, allOutlets bool, currentIDs []string) []string {
	if !allOutlets && len(currentIDs) > 0 {
		return currentIDs
	}
	_, allIDs, err := h.resolveTargetOutlets(ctx, businessID, nil)
	if err != nil {
		return currentIDs
	}
	return allIDs
}

func (h *promoGuardHelper) validateBusinessProductsAndCategories(
	ctx context.Context,
	businessID string,
	allOutlets bool,
	selectedOutletIDs []string,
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
	allowedSet := outletSet
	if !allOutlets && len(selectedOutletIDs) > 0 {
		allowedSet = make(map[string]struct{}, len(selectedOutletIDs))
		for _, oid := range selectedOutletIDs {
			allowedSet[oid] = struct{}{}
		}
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
		if _, allowed := allowedSet[p.OutletID]; !allowed {
			return fmt.Errorf("%w: produk %s tidak termasuk dalam outlet yang dipilih", ErrPromoInvalidInput, pid)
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
		if _, allowed := allowedSet[c.OutletID]; !allowed {
			return fmt.Errorf("%w: kategori %s tidak termasuk dalam outlet yang dipilih", ErrPromoInvalidInput, cid)
		}
	}
	return nil
}

func (h *promoGuardHelper) runWithRevision(
	ctx context.Context,
	outletIDs []string,
	mutate func(txCtx context.Context) error,
	onVersions func(txCtx context.Context, outletVersions map[string]int64) error,
) error {
	exec := func(txCtx context.Context) error {
		if err := mutate(txCtx); err != nil {
			return err
		}
		versions := make(map[string]int64, len(outletIDs))
		if h.versions.repo != nil {
			for _, oid := range outletIDs {
				if oid == "" {
					continue
				}
				v, err := h.versions.repo.Bump(txCtx, oid)
				if err != nil {
					return err
				}
				versions[oid] = v
			}
		}
		return onVersions(txCtx, versions)
	}

	if h.versions.txManager == nil {
		return exec(ctx)
	}
	return h.versions.txManager.WithTransaction(ctx, exec)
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
	if req == nil {
		return nil, fmt.Errorf("%w: data promo wajib diisi", ErrPromoInvalidInput)
	}
	name, maxApps, quota, err := normalizePromoFields(req.Name, req.MaxApplications, req.Quota)
	if err != nil {
		return nil, err
	}
	if err := ValidatePromoRule(req.Type, req.Rule); err != nil {
		return nil, err
	}
	rule, err := normalizePromoRule(req.Type, req.Rule)
	if err != nil {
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

	products, err := s.buildAndValidatePromoProducts(ctx, businessID, req.Type, allOutlets, bumpOutlets, req.Products)
	if err != nil {
		return nil, err
	}

	promo := &domain.Promo{
		ID:              utils.NewUUID(),
		BusinessID:      businessID,
		Name:            name,
		Type:            req.Type,
		Code:            code,
		Rule:            rule,
		Priority:        req.Priority,
		MaxApplications: maxApps,
		Quota:           quota,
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

	err = s.h.runWithRevision(
		ctx,
		bumpOutlets,
		func(txCtx context.Context) error {
			return s.repo.Create(txCtx, promo)
		},
		func(txCtx context.Context, outletVersions map[string]int64) error {
			return s.h.saveRevision(txCtx, &promo.ID, nil, promo.CurrentRevision, promo, outletVersions)
		},
	)
	if err != nil {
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
	if req == nil {
		return nil, fmt.Errorf("%w: data promo wajib diisi", ErrPromoInvalidInput)
	}
	name, maxApps, quota, err := normalizePromoFields(req.Name, req.MaxApplications, req.Quota)
	if err != nil {
		return nil, err
	}
	if err := ValidatePromoRule(existing.Type, req.Rule); err != nil {
		return nil, err
	}
	rule, err := normalizePromoRule(existing.Type, req.Rule)
	if err != nil {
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

	products, err := s.buildAndValidatePromoProducts(ctx, businessID, existing.Type, allOutlets, bumpOutlets, req.Products)
	if err != nil {
		return nil, err
	}

	// Gabungkan outlet lama & baru agar outlet yang dicabut promonya juga ikut naik versinya
	oldOutlets := s.h.resolveExistingBumpOutlets(ctx, businessID, existing.AllOutlets, extractPromoOutletIDs(existing))
	combinedBump := mergeUniqueStrings(oldOutlets, bumpOutlets)

	existing.Name = name
	existing.Code = code
	existing.Rule = rule
	existing.Priority = req.Priority
	existing.MaxApplications = maxApps
	existing.Quota = quota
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
	if existing.Status == domain.PromoStatusQuotaExhausted && (quota == nil || *quota > existing.UsedCount) {
		existing.Status = domain.PromoStatusActive
	} else if existing.Status == domain.PromoStatusActive && quota != nil && *quota <= existing.UsedCount {
		existing.Status = domain.PromoStatusQuotaExhausted
	}

	err = s.h.runWithRevision(
		ctx,
		combinedBump,
		func(txCtx context.Context) error {
			return s.repo.Update(txCtx, existing)
		},
		func(txCtx context.Context, outletVersions map[string]int64) error {
			return s.h.saveRevision(txCtx, &existing.ID, nil, existing.CurrentRevision, existing, outletVersions)
		},
	)
	if err != nil {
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

	bumpIDs := s.h.resolveExistingBumpOutlets(ctx, businessID, existing.AllOutlets, extractPromoOutletIDs(existing))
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
	if status == domain.PromoStatusActive && existing.Quota != nil && existing.UsedCount >= *existing.Quota {
		return nil, fmt.Errorf("%w: kuota promo sudah habis, naikkan kuota terlebih dahulu sebelum mengaktifkan kembali", ErrPromoInvalidInput)
	}

	bumpIDs := s.h.resolveExistingBumpOutlets(ctx, businessID, existing.AllOutlets, extractPromoOutletIDs(existing))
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
	if utf8.RuneCountInString(normalized) > 50 {
		return nil, fmt.Errorf("%w: kode promo maksimal 50 karakter", ErrPromoInvalidInput)
	}
	if dup, err := s.repo.GetByCode(ctx, businessID, normalized); err == nil && dup != nil && dup.ID != excludeID {
		return nil, ErrPromoCodeDuplicate
	}
	return &normalized, nil
}

func (s *promoService) buildAndValidatePromoProducts(
	ctx context.Context,
	businessID, promoType string,
	allOutlets bool,
	selectedOutlets []string,
	inputs []domain.PromoProductInput,
) ([]domain.PromoProduct, error) {
	if promoType == domain.PromoTypeCode {
		return nil, nil
	}
	if len(inputs) == 0 {
		return nil, fmt.Errorf("%w: produk atau kategori target promo wajib diisi", ErrPromoInvalidInput)
	}

	var productIDs, categoryIDs []string
	triggerCount := 0
	out := make([]domain.PromoProduct, 0, len(inputs))
	for _, in := range inputs {
		prodID := ""
		if in.ProductID != nil {
			prodID = strings.TrimSpace(*in.ProductID)
		}
		catID := ""
		if in.CategoryID != nil {
			catID = strings.TrimSpace(*in.CategoryID)
		}
		hasProd := prodID != ""
		hasCat := catID != ""
		if hasProd == hasCat {
			return nil, fmt.Errorf("%w: setiap target promo harus mengisi tepat satu product_id atau category_id", ErrPromoInvalidInput)
		}
		if promoType == domain.PromoTypeProductDiscount && !hasProd {
			return nil, fmt.Errorf("%w: promo PRODUCT_DISCOUNT wajib menargetkan produk", ErrPromoInvalidInput)
		}
		if promoType == domain.PromoTypeCategoryDiscount && !hasCat {
			return nil, fmt.Errorf("%w: promo CATEGORY_DISCOUNT wajib menargetkan kategori", ErrPromoInvalidInput)
		}
		if in.Role != domain.PromoRoleTrigger && in.Role != domain.PromoRoleReward {
			return nil, fmt.Errorf("%w: role target harus TRIGGER atau REWARD", ErrPromoInvalidInput)
		}
		if in.Role == domain.PromoRoleTrigger {
			triggerCount++
		}
		qty := in.Qty
		if qty < 1 {
			qty = 1
		}
		var prodPtr, catPtr *string
		if hasProd {
			productIDs = append(productIDs, prodID)
			prodPtr = &prodID
		} else {
			categoryIDs = append(categoryIDs, catID)
			catPtr = &catID
		}
		out = append(out, domain.PromoProduct{
			ID:         utils.NewUUID(),
			ProductID:  prodPtr,
			CategoryID: catPtr,
			Role:       in.Role,
			Qty:        qty,
		})
	}

	if triggerCount == 0 {
		return nil, fmt.Errorf("%w: minimal satu target dengan role TRIGGER wajib diisi", ErrPromoInvalidInput)
	}

	if err := s.h.validateBusinessProductsAndCategories(ctx, businessID, allOutlets, selectedOutlets, productIDs, categoryIDs); err != nil {
		return nil, err
	}
	return out, nil
}

func normalizePromoFields(name string, maxApps, quota *int) (string, *int, *int, error) {
	trimmedName := strings.TrimSpace(name)
	if trimmedName == "" {
		return "", nil, nil, fmt.Errorf("%w: nama promo wajib diisi", ErrPromoInvalidInput)
	}
	if utf8.RuneCountInString(trimmedName) > 100 {
		return "", nil, nil, fmt.Errorf("%w: nama promo maksimal 100 karakter", ErrPromoInvalidInput)
	}

	var outMaxApps *int
	if maxApps != nil {
		if *maxApps < 0 {
			return "", nil, nil, fmt.Errorf("%w: max_applications minimal 1", ErrPromoInvalidInput)
		}
		if *maxApps > 0 {
			v := *maxApps
			outMaxApps = &v
		}
	}

	if quota != nil && *quota < 1 {
		return "", nil, nil, fmt.Errorf("%w: kuota promo minimal 1", ErrPromoInvalidInput)
	}
	return trimmedName, outMaxApps, quota, nil
}

func normalizePromoRule(promoType string, raw domain.JSONB) (domain.JSONB, error) {
	if promoType != domain.PromoTypeCode {
		return raw, nil
	}
	var r domain.PromoRuleCode
	if err := json.Unmarshal(raw, &r); err != nil {
		return nil, fmt.Errorf("%w: format rule CODE tidak valid", ErrPromoInvalidInput)
	}
	if strings.EqualFold(r.DiscountType, domain.DiscountTypeAmount) {
		r.MaxDiscount = nil
	} else if r.MaxDiscount != nil && *r.MaxDiscount <= 0 {
		r.MaxDiscount = nil
	}
	if r.MinPurchase != nil && *r.MinPurchase <= 0 {
		r.MinPurchase = nil
	}
	b, err := json.Marshal(r)
	if err != nil {
		return nil, err
	}
	return domain.JSONB(b), nil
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
	if req == nil {
		return nil, fmt.Errorf("%w: data paket wajib diisi", ErrPromoInvalidInput)
	}
	name, categoryID, imageURL, err := normalizePackageFields(req.Name, req.Price, req.CategoryID, req.ImageURL)
	if err != nil {
		return nil, err
	}
	if err := ValidateSchedule(req.StartAt, req.EndAt, req.ActiveDays, req.StartTime, req.EndTime); err != nil {
		return nil, err
	}

	allOutlets, bumpOutlets, err := s.h.resolveTargetOutlets(ctx, businessID, req.OutletIDs)
	if err != nil {
		return nil, err
	}
	items, err := s.buildAndValidateItems(ctx, businessID, allOutlets, bumpOutlets, categoryID, req.Items)
	if err != nil {
		return nil, err
	}

	pkg := &domain.PromoPackage{
		ID:              utils.NewUUID(),
		BusinessID:      businessID,
		Name:            name,
		Price:           req.Price,
		ImageURL:        imageURL,
		CategoryID:      categoryID,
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

	err = s.h.runWithRevision(
		ctx,
		bumpOutlets,
		func(txCtx context.Context) error {
			return s.repo.Create(txCtx, pkg)
		},
		func(txCtx context.Context, outletVersions map[string]int64) error {
			return s.h.saveRevision(txCtx, nil, &pkg.ID, pkg.CurrentRevision, pkg, outletVersions)
		},
	)
	if err != nil {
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
	if req == nil {
		return nil, fmt.Errorf("%w: data paket wajib diisi", ErrPromoInvalidInput)
	}
	name, categoryID, imageURL, err := normalizePackageFields(req.Name, req.Price, req.CategoryID, req.ImageURL)
	if err != nil {
		return nil, err
	}
	if err := ValidateSchedule(req.StartAt, req.EndAt, req.ActiveDays, req.StartTime, req.EndTime); err != nil {
		return nil, err
	}

	allOutlets, bumpOutlets, err := s.h.resolveTargetOutlets(ctx, businessID, req.OutletIDs)
	if err != nil {
		return nil, err
	}
	items, err := s.buildAndValidateItems(ctx, businessID, allOutlets, bumpOutlets, categoryID, req.Items)
	if err != nil {
		return nil, err
	}

	oldOutlets := s.h.resolveExistingBumpOutlets(ctx, businessID, existing.AllOutlets, extractPackageOutletIDs(existing))
	combinedBump := mergeUniqueStrings(oldOutlets, bumpOutlets)

	existing.Name = name
	existing.Price = req.Price
	existing.ImageURL = imageURL
	existing.CategoryID = categoryID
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

	err = s.h.runWithRevision(
		ctx,
		combinedBump,
		func(txCtx context.Context) error {
			return s.repo.Update(txCtx, existing)
		},
		func(txCtx context.Context, outletVersions map[string]int64) error {
			return s.h.saveRevision(txCtx, nil, &existing.ID, existing.CurrentRevision, existing, outletVersions)
		},
	)
	if err != nil {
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
	bumpIDs := s.h.resolveExistingBumpOutlets(ctx, businessID, existing.AllOutlets, extractPackageOutletIDs(existing))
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
	bumpIDs := s.h.resolveExistingBumpOutlets(ctx, businessID, existing.AllOutlets, extractPackageOutletIDs(existing))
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
	allOutlets bool,
	selectedOutlets []string,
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

	if err := s.h.validateBusinessProductsAndCategories(ctx, businessID, allOutlets, selectedOutlets, productIDs, categoryIDs); err != nil {
		return nil, err
	}
	return items, nil
}

func normalizePackageFields(name string, price float64, categoryID, imageURL *string) (string, *string, *string, error) {
	trimmedName := strings.TrimSpace(name)
	if trimmedName == "" || price < 0 || math.IsNaN(price) || math.IsInf(price, 0) {
		return "", nil, nil, fmt.Errorf("%w: nama dan harga paket tidak valid", ErrPromoInvalidInput)
	}
	if utf8.RuneCountInString(trimmedName) > 100 {
		return "", nil, nil, fmt.Errorf("%w: nama paket maksimal 100 karakter", ErrPromoInvalidInput)
	}
	var outCat *string
	if categoryID != nil {
		if trimmed := strings.TrimSpace(*categoryID); trimmed != "" {
			outCat = &trimmed
		}
	}
	var outImg *string
	if imageURL != nil {
		if trimmed := strings.TrimSpace(*imageURL); trimmed != "" {
			outImg = &trimmed
		}
	}
	return trimmedName, outCat, outImg, nil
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
