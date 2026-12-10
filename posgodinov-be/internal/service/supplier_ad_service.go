package service

import (
	"context"
	"fmt"
	"strings"
	"time"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

const (
	defaultCostPerImpression = 1
	defaultCostPerClick      = 5
)

type supplierAdService struct {
	adRepo       domain.SupplierAdRepository
	supplierRepo domain.SupplierRepository
	productRepo  domain.SupplierProductRepository
	txManager    database.TransactionManager
}

func NewSupplierAdService(
	adRepo domain.SupplierAdRepository,
	supplierRepo domain.SupplierRepository,
	productRepo domain.SupplierProductRepository,
	supplierTxManager database.TransactionManager,
) domain.SupplierAdService {
	return &supplierAdService{
		adRepo:       adRepo,
		supplierRepo: supplierRepo,
		productRepo:  productRepo,
		txManager:    supplierTxManager,
	}
}

func isValidAdPlacement(p string) bool {
	return p == domain.AdPlacementPOHeroCarousel ||
		p == domain.AdPlacementDashboardCarousel ||
		p == domain.AdPlacementDashboardPopup
}

func (s *supplierAdService) CreateAd(ctx context.Context, supplierID string, req *domain.CreateSupplierAdRequest) (*domain.SupplierAd, error) {
	title := strings.TrimSpace(req.Title)
	imageURL := strings.TrimSpace(req.ImageURL)
	placement := strings.ToUpper(strings.TrimSpace(req.Placement))

	if title == "" || imageURL == "" || !isValidAdPlacement(placement) || strings.TrimSpace(req.SupplierProductID) == "" {
		return nil, fmt.Errorf("%w: judul, gambar banner, produk, dan placement valid wajib diisi", domain.ErrInvalidSupplierInput)
	}
	if !req.EndsAt.After(req.StartsAt) {
		return nil, fmt.Errorf("%w: waktu berakhir iklan harus setelah waktu mulai", domain.ErrInvalidSupplierInput)
	}

	prod, err := s.productRepo.FindByID(ctx, req.SupplierProductID)
	if err != nil {
		return nil, err
	}
	if prod.SupplierID != supplierID {
		return nil, domain.ErrSupplierProductForbidden
	}
	if prod.ApprovalStatus != domain.SupplierProductStatusApproved {
		return nil, domain.ErrSupplierAdProductNotApproved
	}

	cta := strings.TrimSpace(req.CTALabel)
	if cta == "" {
		cta = "Pesan Sekarang"
	}
	skipDelay := req.SkipDelaySeconds
	if skipDelay < 0 {
		skipDelay = 3
	}

	ad := &domain.SupplierAd{
		SupplierID:         supplierID,
		SupplierProductID:  prod.ID,
		Title:              title,
		Subtitle:           strings.TrimSpace(req.Subtitle),
		ImageURL:           imageURL,
		CTALabel:           cta,
		Placement:          placement,
		ApprovalStatus:     domain.AdStatusPendingApproval,
		CostPerImpression:  defaultCostPerImpression,
		CostPerClick:       defaultCostPerClick,
		DailyBudgetCredits: req.DailyBudgetCredits,
		TotalBudgetCredits: req.TotalBudgetCredits,
		Priority:           req.Priority,
		SkipDelaySeconds:   skipDelay,
		StartsAt:           req.StartsAt,
		EndsAt:             req.EndsAt,
		IsActive:           true,
	}

	if err := s.adRepo.Create(ctx, ad); err != nil {
		return nil, err
	}
	return ad, nil
}

func (s *supplierAdService) ListBySupplier(ctx context.Context, supplierID string, filter domain.SupplierAdFilter) ([]*domain.SupplierAd, int64, error) {
	return s.adRepo.ListBySupplier(ctx, supplierID, filter)
}

func (s *supplierAdService) UpdateAd(ctx context.Context, supplierID, adID string, req *domain.UpdateSupplierAdRequest) (*domain.SupplierAd, error) {
	existing, err := s.adRepo.FindByID(ctx, adID)
	if err != nil {
		return nil, err
	}
	if existing.SupplierID != supplierID {
		return nil, domain.ErrSupplierAdForbidden
	}

	needsReReview := req.Resubmit
	if req.Title != nil {
		v := strings.TrimSpace(*req.Title)
		if v == "" {
			return nil, fmt.Errorf("%w: judul iklan tidak boleh kosong", domain.ErrInvalidSupplierInput)
		}
		if v != existing.Title {
			needsReReview = true
		}
		existing.Title = v
	}
	if req.Subtitle != nil {
		v := strings.TrimSpace(*req.Subtitle)
		if v != existing.Subtitle {
			needsReReview = true
		}
		existing.Subtitle = v
	}
	if req.ImageURL != nil {
		v := strings.TrimSpace(*req.ImageURL)
		if v == "" {
			return nil, fmt.Errorf("%w: gambar iklan tidak boleh kosong", domain.ErrInvalidSupplierInput)
		}
		if v != existing.ImageURL {
			needsReReview = true
		}
		existing.ImageURL = v
	}
	if req.CTALabel != nil {
		existing.CTALabel = strings.TrimSpace(*req.CTALabel)
	}
	if req.Placement != nil {
		p := strings.ToUpper(strings.TrimSpace(*req.Placement))
		if !isValidAdPlacement(p) {
			return nil, fmt.Errorf("%w: placement iklan tidak valid", domain.ErrInvalidSupplierInput)
		}
		if p != existing.Placement {
			needsReReview = true
		}
		existing.Placement = p
	}
	if req.DailyBudgetCredits != nil {
		existing.DailyBudgetCredits = req.DailyBudgetCredits
	}
	if req.TotalBudgetCredits != nil {
		existing.TotalBudgetCredits = req.TotalBudgetCredits
	}
	if req.StartsAt != nil {
		existing.StartsAt = *req.StartsAt
	}
	if req.EndsAt != nil {
		existing.EndsAt = *req.EndsAt
	}
	if !existing.EndsAt.After(existing.StartsAt) {
		return nil, fmt.Errorf("%w: waktu berakhir harus setelah waktu mulai", domain.ErrInvalidSupplierInput)
	}
	if req.IsActive != nil {
		existing.IsActive = *req.IsActive
	}

	if needsReReview {
		existing.ApprovalStatus = domain.AdStatusPendingApproval
		existing.RejectionReason = ""
	}

	if err := s.adRepo.Update(ctx, existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (s *supplierAdService) TogglePauseAd(ctx context.Context, supplierID, adID string, active bool) (*domain.SupplierAd, error) {
	existing, err := s.adRepo.FindByID(ctx, adID)
	if err != nil {
		return nil, err
	}
	if existing.SupplierID != supplierID {
		return nil, domain.ErrSupplierAdForbidden
	}
	return s.adRepo.SetActive(ctx, adID, supplierID, active)
}

func (s *supplierAdService) GetCreditsSummary(ctx context.Context, supplierID string) (*domain.SupplierCreditsSummary, error) {
	sup, err := s.supplierRepo.FindByID(ctx, supplierID)
	if err != nil {
		return nil, err
	}
	txs, err := s.supplierRepo.ListCreditTransactions(ctx, supplierID, 50)
	if err != nil {
		return nil, err
	}
	return &domain.SupplierCreditsSummary{
		Balance:      sup.AdCreditBalance,
		Transactions: txs,
	}, nil
}

func (s *supplierAdService) MockTopupCredits(ctx context.Context, supplierID string, req *domain.MockTopupCreditsRequest) (*domain.SupplierCreditTransaction, int64, error) {
	if req.Amount <= 0 || req.Amount > 1_000_000 {
		return nil, 0, fmt.Errorf("%w: jumlah top-up credits harus antara 1 sampai 1.000.000", domain.ErrInvalidSupplierInput)
	}
	note := strings.TrimSpace(req.Note)
	if note == "" {
		note = "Mock Top-Up Ad Credits (Static VA)"
	}

	var ledger *domain.SupplierCreditTransaction
	var newBalance int64
	err := s.txManager.WithTransaction(ctx, func(txCtx context.Context) error {
		var adjErr error
		actor := supplierID
		ledger, newBalance, adjErr = s.supplierRepo.AdjustCreditsAtomic(
			txCtx, supplierID, req.Amount, domain.CreditTxMockTopup, "MOCK_TOPUP", nil, note, &actor,
		)
		return adjErr
	})
	if err != nil {
		return nil, 0, err
	}
	return ledger, newBalance, nil
}

func (s *supplierAdService) ListActivePOHeroAds(ctx context.Context) ([]*domain.SupplierAd, error) {
	return s.adRepo.ListActiveServingAds(ctx, []string{domain.AdPlacementPOHeroCarousel})
}

func (s *supplierAdService) ListActiveDashboardCampaignsForFreeTier(ctx context.Context) ([]domain.SaaSCampaign, error) {
	ads, err := s.adRepo.ListActiveServingAds(ctx, []string{
		domain.AdPlacementDashboardCarousel,
		domain.AdPlacementDashboardPopup,
	})
	if err != nil {
		return nil, err
	}

	out := make([]domain.SaaSCampaign, 0, len(ads))
	for _, ad := range ads {
		format := "CAROUSEL_SLIDE"
		if ad.Placement == domain.AdPlacementDashboardPopup {
			format = "POPUP_MODAL"
		}
		deepLink := fmt.Sprintf("/admin/inventory/restock?tab=po&supplierId=%s&productId=%s", ad.SupplierID, ad.SupplierProductID)
		ends := ad.EndsAt
		out = append(out, domain.SaaSCampaign{
			ID:               ad.ID,
			Title:            ad.Title,
			Subtitle:         ad.Subtitle,
			Format:           format,
			Placement:        "dashboard",
			ImageURL:         ad.ImageURL,
			ActionType:       "SUPPLIER_PRODUCT_PO",
			ActionURL:        deepLink,
			ActionLabel:      ad.CTALabel,
			TargetTier:       "FREE_ONLY",
			Priority:         ad.Priority,
			SkipDelaySeconds: ad.SkipDelaySeconds,
			StartsAt:         ad.StartsAt,
			EndsAt:           &ends,
			IsActive:         true,
			ImpressionCount:  ad.ImpressionCount,
			ClickCount:       ad.ClickCount,
			CreatedAt:        ad.CreatedAt,
		})
	}
	return out, nil
}

func (s *supplierAdService) RecordAdEvent(ctx context.Context, adID, businessID, eventType string) (*domain.RecordAdEventResult, error) {
	eventType = strings.ToUpper(strings.TrimSpace(eventType))
	if eventType != domain.AdEventImpression && eventType != domain.AdEventClick {
		return nil, fmt.Errorf("%w: tipe event iklan tidak valid", domain.ErrInvalidSupplierInput)
	}
	return s.adRepo.RecordBillableEventAtomic(ctx, adID, businessID, eventType)
}

func (s *supplierAdService) ListForLandlord(ctx context.Context, filter domain.SupplierAdFilter) ([]*domain.SupplierAd, int64, error) {
	return s.adRepo.ListForLandlord(ctx, filter)
}

func (s *supplierAdService) ApproveAd(ctx context.Context, adID, landlordID string) (*domain.SupplierAd, error) {
	return s.adRepo.UpdateApprovalStatus(ctx, adID, domain.AdStatusApproved, "", landlordID)
}

func (s *supplierAdService) RejectAd(ctx context.Context, adID, landlordID, reason string) (*domain.SupplierAd, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return nil, fmt.Errorf("%w: alasan penolakan iklan wajib diisi", domain.ErrInvalidSupplierInput)
	}
	return s.adRepo.UpdateApprovalStatus(ctx, adID, domain.AdStatusRejected, reason, landlordID)
}

func (s *supplierAdService) TakedownAd(ctx context.Context, adID, landlordID, reason string) (*domain.SupplierAd, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return nil, fmt.Errorf("%w: alasan takedown iklan wajib diisi", domain.ErrInvalidSupplierInput)
	}
	return s.adRepo.UpdateApprovalStatus(ctx, adID, domain.AdStatusTakedown, reason, landlordID)
}

// Helper for time comparisons in tests
var _ = time.Now
