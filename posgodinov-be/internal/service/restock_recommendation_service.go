package service

import (
	"context"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"posgodinov-backend/internal/domain"
)

type restockRecommendationService struct {
	repo         domain.RestockRecommendationRepository
	outletRepo   domain.OutletRepository
	businessRepo domain.BusinessRepository
	now          func() time.Time
}

func NewRestockRecommendationService(
	repo domain.RestockRecommendationRepository,
	outletRepo domain.OutletRepository,
	businessRepo domain.BusinessRepository,
) domain.RestockRecommendationService {
	return &restockRecommendationService{
		repo:         repo,
		outletRepo:   outletRepo,
		businessRepo: businessRepo,
		now:          time.Now,
	}
}

func roundQty4(v float64) float64 {
	return math.Round(v*10000) / 10000
}

func urgencyRank(u string) int {
	switch u {
	case domain.RestockUrgencyCritical:
		return 0
	case domain.RestockUrgencySoon:
		return 1
	default:
		return 2
	}
}

func formatShiftScopeLabel(prefix string, meta *domain.RestockShiftMeta, loc *time.Location) string {
	timeRef := meta.ClientOpenedAt
	if meta.ClientClosedAt != nil {
		timeRef = *meta.ClientClosedAt
	}
	tsStr := timeRef.In(loc).Format("02 Jan 2006 15:04")
	staff := strings.TrimSpace(meta.StaffName)
	if staff == "" {
		shortID := meta.ID
		if len(shortID) > 8 {
			shortID = shortID[:8]
		}
		return fmt.Sprintf("%s %s (%s WIB)", prefix, shortID, tsStr)
	}
	return fmt.Sprintf("%s %s (%s WIB)", prefix, staff, tsStr)
}

func (s *restockRecommendationService) GetRecommendations(
	ctx context.Context,
	filter domain.RestockRecommendationFilter,
) (*domain.RestockRecommendationResponse, error) {
	if filter.BusinessID == "" || filter.OutletID == "" {
		return nil, fmt.Errorf("%w: business_id dan outlet_id wajib diisi", ErrInvalidDateFilter)
	}

	var outletName string
	if s.outletRepo != nil {
		outlet, err := assertOutlet(ctx, s.outletRepo, filter.BusinessID, filter.OutletID)
		if err != nil {
			return nil, err
		}
		if outlet != nil {
			outletName = outlet.Name
		}
	}

	businessName := filter.BusinessID
	if s.businessRepo != nil {
		// context.Background(): businesses lives in landlord DB, never tenant DB.
		if biz, err := s.businessRepo.GetByID(context.Background(), filter.BusinessID); err == nil && biz != nil && biz.Name != "" {
			businessName = biz.Name
		}
	}

	loc := jakartaLocation()
	now := s.now()
	nowWIB := now.In(loc)

	mode := strings.ToLower(strings.TrimSpace(filter.Mode))
	shiftID := strings.TrimSpace(filter.ShiftID)
	startDate := strings.TrimSpace(filter.StartDate)
	endDate := strings.TrimSpace(filter.EndDate)

	shiftIDs := []string{}
	scopeLabel := ""
	responseMode := domain.RestockModeShift

	var deductions []domain.RestockMaterialDeduction
	var err error

	useSinceLastRestock := shiftID == "" && startDate == "" && endDate == "" && mode != domain.RestockModeShift
	if useSinceLastRestock {
		responseMode = domain.RestockModeSinceLastRestock
		scopeLabel = "Sejak Restock Terakhir (Mode Cerdas)"
		deductions, err = s.repo.GetNetDeductedSinceLastRestock(ctx, filter.BusinessID, filter.OutletID, now)
		if err != nil {
			return nil, err
		}
	} else {
		switch {
		case shiftID != "":
			meta, err := s.repo.GetShiftByID(ctx, filter.BusinessID, filter.OutletID, shiftID)
			if err != nil {
				return nil, err
			}
			shiftIDs = []string{meta.ID}
			scopeLabel = formatShiftScopeLabel("Shift", meta, loc)

		case startDate != "" || endDate != "":
			if endDate == "" {
				endDate = nowWIB.Format("2006-01-02")
			}
			endParsed, err := time.ParseInLocation("2006-01-02", endDate, loc)
			if err != nil {
				return nil, fmt.Errorf("%w: format end_date harus YYYY-MM-DD", ErrInvalidDateFilter)
			}
			if startDate == "" {
				startDate = endDate
			}
			startParsed, err := time.ParseInLocation("2006-01-02", startDate, loc)
			if err != nil {
				return nil, fmt.Errorf("%w: format start_date harus YYYY-MM-DD", ErrInvalidDateFilter)
			}
			if startParsed.After(endParsed) {
				return nil, fmt.Errorf("%w: start_date tidak boleh melebihi end_date", ErrInvalidDateFilter)
			}

			shifts, err := s.repo.ListClosedShiftsByDateRange(ctx, filter.BusinessID, filter.OutletID, startDate, endDate)
			if err != nil {
				return nil, err
			}
			for _, sh := range shifts {
				shiftIDs = append(shiftIDs, sh.ID)
			}
			scopeLabel = fmt.Sprintf("Periode %s s/d %s (%d shift selesai)", startDate, endDate, len(shiftIDs))

		default:
			meta, err := s.repo.GetLatestClosedShift(ctx, filter.BusinessID, filter.OutletID)
			if err != nil {
				return nil, err
			}
			if meta == nil {
				return &domain.RestockRecommendationResponse{
					OutletID:     filter.OutletID,
					OutletName:   outletName,
					BusinessName: businessName,
					Mode:         responseMode,
					ScopeLabel:   "Belum ada shift selesai",
					ShiftIDs:     []string{},
					Items:        []domain.RestockRecommendationItem{},
				}, nil
			}
			shiftIDs = []string{meta.ID}
			scopeLabel = formatShiftScopeLabel("Shift Terakhir:", meta, loc)
		}

		if len(shiftIDs) == 0 {
			return &domain.RestockRecommendationResponse{
				OutletID:     filter.OutletID,
				OutletName:   outletName,
				BusinessName: businessName,
				Mode:         responseMode,
				ScopeLabel:   scopeLabel,
				ShiftIDs:     []string{},
				Items:        []domain.RestockRecommendationItem{},
			}, nil
		}

		deductions, err = s.repo.GetNetDeductedByShifts(ctx, filter.BusinessID, filter.OutletID, shiftIDs)
		if err != nil {
			return nil, err
		}
	}

	items := make([]domain.RestockRecommendationItem, 0, len(deductions))
	excludedBelowPackageCount := 0
	criticalCount := 0
	soonCount := 0
	var totalEstimatedCost float64

	const eps = 1e-9
	for _, row := range deductions {
		deducted := roundQty4(row.DeductedBaseUnits)
		if deducted <= 0 {
			continue
		}

		var recPackages int
		var remainderLoose float64
		var estPackageCost float64
		qtyPerPkg := 1.0

		if row.QuantityPerPackage != nil && *row.QuantityPerPackage > 0 {
			qtyPerPkg = *row.QuantityPerPackage
			if deducted+eps < qtyPerPkg {
				excludedBelowPackageCount++
				continue
			}
			recPackages = int(math.Floor(deducted/qtyPerPkg + eps))
			remainder := deducted - float64(recPackages)*qtyPerPkg
			if remainder < eps {
				remainder = 0
			}
			remainderLoose = roundQty4(remainder)
			estPackageCost = round2(qtyPerPkg * row.CostPerUnit)
		} else {
			if deducted+eps < 1 {
				excludedBelowPackageCount++
				continue
			}
			recPackages = int(math.Floor(deducted + eps))
			remainder := deducted - float64(recPackages)
			if remainder < eps {
				remainder = 0
			}
			remainderLoose = roundQty4(remainder)
			estPackageCost = round2(row.CostPerUnit)
		}

		currentTotal := float64(row.CurrentPackageStock)*qtyPerPkg + row.CurrentLooseStock
		if currentTotal < 0 {
			currentTotal = 0
		}
		avgDaily := roundQty4(row.Burn14dBaseUnits / 14.0)
		var estimatedDaysLeft *float64
		if avgDaily > eps {
			days := math.Round((currentTotal/avgDaily)*10) / 10
			estimatedDaysLeft = &days
		}

		urgency := domain.RestockUrgencyNormal
		if currentTotal <= eps || (estimatedDaysLeft != nil && *estimatedDaysLeft <= 2.0) {
			urgency = domain.RestockUrgencyCritical
			criticalCount++
		} else if estimatedDaysLeft != nil && *estimatedDaysLeft <= 5.0 {
			urgency = domain.RestockUrgencySoon
			soonCount++
		}

		estTotalCost := round2(float64(recPackages) * estPackageCost)
		totalEstimatedCost = round2(totalEstimatedCost + estTotalCost)

		items = append(items, domain.RestockRecommendationItem{
			RawMaterialID:        row.RawMaterialID,
			Name:                 row.Name,
			SKU:                  row.SKU,
			Unit:                 row.Unit,
			PackageUnit:          row.PackageUnit,
			QuantityPerPackage:   row.QuantityPerPackage,
			SoldBaseUnits:        roundQty4(row.SoldBaseUnits),
			WastedBaseUnits:      roundQty4(row.WastedBaseUnits),
			ReturnedBaseUnits:    roundQty4(row.ReturnedBaseUnits),
			DeductedBaseUnits:    deducted,
			RecommendedPackages:  recPackages,
			RemainderLooseUnits:  remainderLoose,
			CurrentPackageStock:  row.CurrentPackageStock,
			CurrentLooseStock:    roundQty4(row.CurrentLooseStock),
			EstimatedPackageCost: estPackageCost,
			EstimatedTotalCost:   estTotalCost,
			LastRestockAt:        row.LastRestockAt,
			LastSupplierName:     row.LastSupplierName,
			AvgDailyUsage:        avgDaily,
			EstimatedDaysLeft:    estimatedDaysLeft,
			Urgency:              urgency,
		})
	}

	sort.Slice(items, func(i, j int) bool {
		ri, rj := urgencyRank(items[i].Urgency), urgencyRank(items[j].Urgency)
		if ri != rj {
			return ri < rj
		}
		di, dj := items[i].EstimatedDaysLeft, items[j].EstimatedDaysLeft
		if di != nil && dj != nil && *di != *dj {
			return *di < *dj
		}
		if (di == nil) != (dj == nil) {
			return di != nil
		}
		if items[i].EstimatedTotalCost != items[j].EstimatedTotalCost {
			return items[i].EstimatedTotalCost > items[j].EstimatedTotalCost
		}
		if li, lj := strings.ToLower(items[i].Name), strings.ToLower(items[j].Name); li != lj {
			return li < lj
		}
		return items[i].Name < items[j].Name
	})

	return &domain.RestockRecommendationResponse{
		OutletID:                  filter.OutletID,
		OutletName:                outletName,
		BusinessName:              businessName,
		Mode:                      responseMode,
		ScopeLabel:                scopeLabel,
		ShiftIDs:                  shiftIDs,
		ExcludedBelowPackageCount: excludedBelowPackageCount,
		CriticalCount:             criticalCount,
		SoonCount:                 soonCount,
		TotalEstimatedCost:        totalEstimatedCost,
		Items:                     items,
	}, nil
}
