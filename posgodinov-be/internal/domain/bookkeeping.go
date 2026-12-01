package domain

import (
	"context"
	"time"
)

const BookkeepingCOGSNote = "Estimasi HPP & rugi waste dihitung memakai resep produk & HPP bergerak bahan baku saat ini."

type BookkeepingFilter struct {
	BusinessID string
	OutletID   string
	StartDate  string // YYYY-MM-DD (Asia/Jakarta)
	EndDate    string // YYYY-MM-DD (Asia/Jakarta)
}

type BookkeepingPaymentBreakdown struct {
	Cash     float64 `json:"cash"`
	QRIS     float64 `json:"qris"`
	Debit    float64 `json:"debit"`
	Credit   float64 `json:"credit"`
	Transfer float64 `json:"transfer"`
}

type BookkeepingSummary struct {
	TransactionCount     int64                       `json:"transaction_count"`
	VoidCount            int64                       `json:"void_count"`
	ReturnCount          int64                       `json:"return_count"`
	GrossSales           float64                     `json:"gross_sales"`
	TotalDiscount        float64                     `json:"total_discount"`
	TotalRefunds         float64                     `json:"total_refunds"`
	NetSales             float64                     `json:"net_sales"`
	EstimatedCOGS        float64                     `json:"estimated_cogs"`
	EstimatedGrossProfit float64                     `json:"estimated_gross_profit"`
	RestockPurchases     float64                     `json:"restock_purchases"`
	EstimatedWasteLoss   float64                     `json:"estimated_waste_loss"`
	OpnameVarianceValue  float64                     `json:"opname_variance_value"`
	ShiftCashVariance    float64                     `json:"shift_cash_variance"`
	PaymentBreakdown     BookkeepingPaymentBreakdown `json:"payment_breakdown"`
}

type BookkeepingDailyRow struct {
	Date                 string  `json:"date"`
	TransactionCount     int64   `json:"transaction_count"`
	GrossSales           float64 `json:"gross_sales"`
	Discount             float64 `json:"discount"`
	Refunds              float64 `json:"refunds"`
	NetSales             float64 `json:"net_sales"`
	EstimatedCOGS        float64 `json:"estimated_cogs"`
	EstimatedGrossProfit float64 `json:"estimated_gross_profit"`
	RestockPurchases     float64 `json:"restock_purchases"`
	CashSales            float64 `json:"cash_sales"`
	NonCashSales         float64 `json:"non_cash_sales"`
}

type BookkeepingResponse struct {
	OutletID         string                `json:"outlet_id"`
	StartDate        string                `json:"start_date"`
	EndDate          string                `json:"end_date"`
	HistoryDaysLimit int64                 `json:"history_days_limit"`
	WasClamped       bool                  `json:"was_clamped"`
	CanExportExcel   bool                  `json:"can_export_excel"`
	COGSNote         string                `json:"cogs_note"`
	Summary          BookkeepingSummary    `json:"summary"`
	Daily            []BookkeepingDailyRow `json:"daily"`
}

// ── Detail rows for 6-sheet Excel Export ────────────────────────────────────

type BookkeepingTransactionExportRow struct {
	OccurredAt    time.Time
	ReceiptCode   string
	ShiftID       string
	CustomerName  string
	PaymentMethod string
	Status        string
	Subtotal      float64
	Discount      float64
	TotalAmount   float64
	EstimatedCOGS float64
	ReturnState   string
	Notes         string
}

type BookkeepingReturnExportRow struct {
	OccurredAt            time.Time
	ReceiptCode           string
	OriginalTransactionID string
	ReturnType            string
	RefundMethod          string
	RefundAmount          float64
	Reason                string
	ReviewStatus          string
	StaffName             string
	AuthorizedByName      string
}

type BookkeepingInventoryMoveExportRow struct {
	OccurredAt time.Time
	MoveType   string // RESTOCK | WASTE_BAHAN | WASTE_PRODUK
	ItemName   string
	Quantity   float64
	Unit       string
	UnitCost   float64
	TotalValue float64
	Notes      string
	ActorName  string
}

type BookkeepingShiftExportRow struct {
	ShiftID           string
	StaffName         string
	Status            string
	OpenedAt          time.Time
	ClosedAt          *time.Time
	OpeningBalance    float64
	DeclaredCash      float64
	ExpectedCash      *float64
	CashVariance      *float64
	DeclaredEDCTotal  float64
	ExpectedEDCTotal  *float64
	EDCVariance       *float64
	DeclaredQRISTotal float64
	ExpectedQRISTotal *float64
	QRISVariance      *float64
	ReconciledAt      *time.Time
}

type BookkeepingExportDataset struct {
	Transactions   []BookkeepingTransactionExportRow
	Returns        []BookkeepingReturnExportRow
	InventoryMoves []BookkeepingInventoryMoveExportRow
	Shifts         []BookkeepingShiftExportRow
}

type BookkeepingRepository interface {
	GetSummaryAndDaily(ctx context.Context, filter BookkeepingFilter) (*BookkeepingSummary, []BookkeepingDailyRow, error)
	GetExportDataset(ctx context.Context, filter BookkeepingFilter) (*BookkeepingExportDataset, error)
}

type BookkeepingService interface {
	GetSummary(ctx context.Context, filter BookkeepingFilter) (*BookkeepingResponse, error)
	ExportExcel(ctx context.Context, filter BookkeepingFilter) ([]byte, string, error)
}
