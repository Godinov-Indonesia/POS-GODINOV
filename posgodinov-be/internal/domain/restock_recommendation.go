package domain

import (
	"context"
	"time"
)

type RestockRecommendationFilter struct {
	BusinessID string
	OutletID   string
	ShiftID    string
	StartDate  string // YYYY-MM-DD (Asia/Jakarta)
	EndDate    string // YYYY-MM-DD (Asia/Jakarta)
}

type RestockRecommendationItem struct {
	RawMaterialID        string   `json:"raw_material_id"`
	Name                 string   `json:"name"`
	SKU                  *string  `json:"sku"`
	Unit                 string   `json:"unit"`
	PackageUnit          *string  `json:"package_unit"`
	QuantityPerPackage   *float64 `json:"quantity_per_package"`
	DeductedBaseUnits    float64  `json:"deducted_base_units"`
	RecommendedPackages  int      `json:"recommended_packages"`
	RemainderLooseUnits  float64  `json:"remainder_loose_units"`
	CurrentPackageStock  int      `json:"current_package_stock"`
	CurrentLooseStock    float64  `json:"current_loose_stock"`
	EstimatedPackageCost float64  `json:"estimated_package_cost"`
	EstimatedTotalCost   float64  `json:"estimated_total_cost"`
}

type RestockRecommendationResponse struct {
	OutletID                  string                      `json:"outlet_id"`
	OutletName                string                      `json:"outlet_name"`
	BusinessName              string                      `json:"business_name"`
	ScopeLabel                string                      `json:"scope_label"`
	ShiftIDs                  []string                    `json:"shift_ids"`
	ExcludedBelowPackageCount int                         `json:"excluded_below_package_count"`
	TotalEstimatedCost        float64                     `json:"total_estimated_cost"`
	Items                     []RestockRecommendationItem `json:"items"`
}

type RestockShiftMeta struct {
	ID             string
	StaffName      string
	ClientOpenedAt time.Time
	ClientClosedAt *time.Time
}

type RestockMaterialDeduction struct {
	RawMaterialID       string
	Name                string
	SKU                 *string
	Unit                string
	PackageUnit         *string
	QuantityPerPackage  *float64
	CurrentPackageStock int
	CurrentLooseStock   float64
	CostPerUnit         float64
	DeductedBaseUnits   float64
}

type RestockRecommendationRepository interface {
	GetShiftByID(ctx context.Context, businessID, outletID, shiftID string) (*RestockShiftMeta, error)
	ListClosedShiftsByDateRange(ctx context.Context, businessID, outletID, startDate, endDate string) ([]RestockShiftMeta, error)
	GetLatestClosedShift(ctx context.Context, businessID, outletID string) (*RestockShiftMeta, error)
	GetNetDeductedByShifts(ctx context.Context, businessID, outletID string, shiftIDs []string) ([]RestockMaterialDeduction, error)
}

type RestockRecommendationService interface {
	GetRecommendations(ctx context.Context, filter RestockRecommendationFilter) (*RestockRecommendationResponse, error)
}
