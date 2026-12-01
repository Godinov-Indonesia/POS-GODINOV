package service

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/xuri/excelize/v2"

	"posgodinov-backend/internal/domain"
)

var ErrInvalidDateFilter = errors.New("format tanggal tidak valid")

type bookkeepingService struct {
	repo         domain.BookkeepingRepository
	outletRepo   domain.OutletRepository
	businessRepo domain.BusinessRepository
	policyEngine domain.PolicyEngine
	now          func() time.Time
}

func NewBookkeepingService(
	repo domain.BookkeepingRepository,
	outletRepo domain.OutletRepository,
	businessRepo domain.BusinessRepository,
	policyEngine domain.PolicyEngine,
) domain.BookkeepingService {
	return &bookkeepingService{
		repo:         repo,
		outletRepo:   outletRepo,
		businessRepo: businessRepo,
		policyEngine: policyEngine,
		now:          time.Now,
	}
}

func jakartaLocation() *time.Location {
	loc, err := time.LoadLocation("Asia/Jakarta")
	if err != nil {
		return time.FixedZone("WIB", 7*3600)
	}
	return loc
}

type resolvedBookkeepingFilter struct {
	filter           domain.BookkeepingFilter
	historyDaysLimit int64
	wasClamped       bool
	canExportExcel   bool
	outletName       string
	businessName     string
}

func (s *bookkeepingService) resolveAndCheck(ctx context.Context, raw domain.BookkeepingFilter) (*resolvedBookkeepingFilter, error) {
	if raw.BusinessID == "" || raw.OutletID == "" {
		return nil, fmt.Errorf("%w: business_id dan outlet_id wajib diisi", ErrInvalidDateFilter)
	}

	var outletName string
	if s.outletRepo != nil {
		outlet, err := assertOutlet(ctx, s.outletRepo, raw.BusinessID, raw.OutletID)
		if err != nil {
			return nil, err
		}
		if outlet != nil {
			outletName = outlet.Name
		}
	}

	businessName := raw.BusinessID
	if s.businessRepo != nil {
		// context.Background(): businesses lives in landlord DB, never tenant DB.
		if biz, err := s.businessRepo.GetByID(context.Background(), raw.BusinessID); err == nil && biz != nil && biz.Name != "" {
			businessName = biz.Name
		}
	}

	loc := jakartaLocation()
	nowWIB := s.now().In(loc)

	endDate := strings.TrimSpace(raw.EndDate)
	if endDate == "" {
		endDate = nowWIB.Format("2006-01-02")
	}
	endParsed, err := time.ParseInLocation("2006-01-02", endDate, loc)
	if err != nil {
		return nil, fmt.Errorf("%w: format end_date harus YYYY-MM-DD", ErrInvalidDateFilter)
	}

	startDate := strings.TrimSpace(raw.StartDate)
	if startDate == "" {
		startDate = endParsed.AddDate(0, 0, -29).Format("2006-01-02")
	}
	startParsed, err := time.ParseInLocation("2006-01-02", startDate, loc)
	if err != nil {
		return nil, fmt.Errorf("%w: format start_date harus YYYY-MM-DD", ErrInvalidDateFilter)
	}
	if startParsed.After(endParsed) {
		return nil, fmt.Errorf("%w: start_date tidak boleh melebihi end_date", ErrInvalidDateFilter)
	}

	historyLimit := int64(-1)
	wasClamped := false
	canExport := true
	if s.policyEngine != nil {
		// context.Background(): policyEngine queries landlord DB.
		if lim, lErr := s.policyEngine.GetNumericLimit(context.Background(), raw.BusinessID, "history_days_limit"); lErr == nil {
			historyLimit = lim
			if lim > 0 {
				earliest := nowWIB.AddDate(0, 0, -int(lim)).Format("2006-01-02")
				if startDate < earliest {
					startDate = earliest
					wasClamped = true
				}
				if endDate < startDate {
					endDate = startDate
				}
			}
		}
		canExport = s.policyEngine.AssertFeature(context.Background(), raw.BusinessID, "export_reports") == nil
	}

	return &resolvedBookkeepingFilter{
		filter: domain.BookkeepingFilter{
			BusinessID: raw.BusinessID,
			OutletID:   raw.OutletID,
			StartDate:  startDate,
			EndDate:    endDate,
		},
		historyDaysLimit: historyLimit,
		wasClamped:       wasClamped,
		canExportExcel:   canExport,
		outletName:       outletName,
		businessName:     businessName,
	}, nil
}

func (s *bookkeepingService) GetSummary(ctx context.Context, filter domain.BookkeepingFilter) (*domain.BookkeepingResponse, error) {
	resolved, err := s.resolveAndCheck(ctx, filter)
	if err != nil {
		return nil, err
	}

	summary, daily, err := s.repo.GetSummaryAndDaily(ctx, resolved.filter)
	if err != nil {
		return nil, err
	}
	if daily == nil {
		daily = []domain.BookkeepingDailyRow{}
	}

	return &domain.BookkeepingResponse{
		OutletID:         resolved.filter.OutletID,
		StartDate:        resolved.filter.StartDate,
		EndDate:          resolved.filter.EndDate,
		HistoryDaysLimit: resolved.historyDaysLimit,
		WasClamped:       resolved.wasClamped,
		CanExportExcel:   resolved.canExportExcel,
		COGSNote:         domain.BookkeepingCOGSNote,
		Summary:          *summary,
		Daily:            daily,
	}, nil
}

func (s *bookkeepingService) ExportExcel(ctx context.Context, filter domain.BookkeepingFilter) ([]byte, string, error) {
	resolved, err := s.resolveAndCheck(ctx, filter)
	if err != nil {
		return nil, "", err
	}

	if s.policyEngine != nil && filter.BusinessID != "" {
		// context.Background(): policyEngine queries landlord DB.
		if err := s.policyEngine.AssertFeature(context.Background(), filter.BusinessID, "export_reports"); err != nil {
			return nil, "", err
		}
	}

	summary, daily, err := s.repo.GetSummaryAndDaily(ctx, resolved.filter)
	if err != nil {
		return nil, "", err
	}
	if daily == nil {
		daily = []domain.BookkeepingDailyRow{}
	}
	dataset, err := s.repo.GetExportDataset(ctx, resolved.filter)
	if err != nil {
		return nil, "", err
	}
	if dataset == nil {
		dataset = &domain.BookkeepingExportDataset{}
	}

	resp := &domain.BookkeepingResponse{
		OutletID:         resolved.filter.OutletID,
		StartDate:        resolved.filter.StartDate,
		EndDate:          resolved.filter.EndDate,
		HistoryDaysLimit: resolved.historyDaysLimit,
		WasClamped:       resolved.wasClamped,
		CanExportExcel:   true,
		COGSNote:         domain.BookkeepingCOGSNote,
		Summary:          *summary,
		Daily:            daily,
	}

	bytes, err := buildBookkeepingWorkbook(resp, dataset, resolved.businessName, resolved.outletName)
	if err != nil {
		return nil, "", err
	}

	filename := fmt.Sprintf("pembukuan-%s-%s_sd_%s.xlsx", resolved.filter.OutletID, resolved.filter.StartDate, resolved.filter.EndDate)
	return bytes, filename, nil
}

func buildBookkeepingWorkbook(
	resp *domain.BookkeepingResponse,
	dataset *domain.BookkeepingExportDataset,
	businessName, outletName string,
) ([]byte, error) {
	f := excelize.NewFile()
	defer f.Close()

	loc := jakartaLocation()
	rupiahFmt := `"Rp "#,##0;-"Rp "#,##0;"Rp "0`

	titleStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Size: 13, Color: "1E293B"},
	})
	noteStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Italic: true, Size: 10, Color: "64748B"},
	})
	headerStyle, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Color: "FFFFFF"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"1E293B"}, Pattern: 1},
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center"},
	})
	moneyStyle, _ := f.NewStyle(&excelize.Style{
		CustomNumFmt: &rupiahFmt,
	})
	boldStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true},
	})
	boldMoneyStyle, _ := f.NewStyle(&excelize.Style{
		Font:         &excelize.Font{Bold: true},
		CustomNumFmt: &rupiahFmt,
	})

	setCell := func(sheet string, col, row int, val interface{}) {
		cell, err := excelize.CoordinatesToCellName(col, row)
		if err == nil {
			_ = f.SetCellValue(sheet, cell, val)
		}
	}
	styleRange := func(sheet string, c1, r1, c2, r2, styleID int) {
		p1, e1 := excelize.CoordinatesToCellName(c1, r1)
		p2, e2 := excelize.CoordinatesToCellName(c2, r2)
		if e1 == nil && e2 == nil {
			_ = f.SetCellStyle(sheet, p1, p2, styleID)
		}
	}
	writeTableHeaders := func(sheet string, headers []string, row int) {
		for i, h := range headers {
			setCell(sheet, i+1, row, h)
		}
		styleRange(sheet, 1, row, len(headers), row, headerStyle)
		_ = f.SetPanes(sheet, &excelize.Panes{
			Freeze:      true,
			YSplit:      row,
			TopLeftCell: fmt.Sprintf("A%d", row+1),
			ActivePane:  "bottomLeft",
		})
	}
	setColWidths := func(sheet string, widths []float64) {
		for i, w := range widths {
			colName, err := excelize.ColumnNumberToName(i + 1)
			if err == nil {
				_ = f.SetColWidth(sheet, colName, colName, w)
			}
		}
	}

	// ── Sheet 1: Ringkasan Keuangan ─────────────────────────────────────────
	s1 := "Ringkasan Keuangan"
	_ = f.SetSheetName("Sheet1", s1)
	title := fmt.Sprintf("LAPORAN PEMBUKUAN - %s", businessName)
	if outletName != "" {
		title = fmt.Sprintf("%s (%s)", title, outletName)
	}
	setCell(s1, 1, 1, title)
	styleRange(s1, 1, 1, 2, 1, titleStyle)
	setCell(s1, 1, 2, fmt.Sprintf("Outlet ID: %s | Periode: %s s/d %s (WIB)", resp.OutletID, resp.StartDate, resp.EndDate))
	setCell(s1, 1, 3, "Catatan HPP: "+resp.COGSNote)
	styleRange(s1, 1, 3, 2, 3, noteStyle)
	if resp.WasClamped {
		setCell(s1, 1, 4, fmt.Sprintf("Rentang tanggal disesuaikan batas paket (%d hari terakhir).", resp.HistoryDaysLimit))
		styleRange(s1, 1, 4, 2, 4, noteStyle)
	}

	writeTableHeaders(s1, []string{"Metrik Keuangan", "Nilai"}, 6)
	type kpiRow struct {
		label   string
		val     interface{}
		isMoney bool
		isBold  bool
	}
	s := resp.Summary
	kpis := []kpiRow{
		{"Jumlah Transaksi Selesai", s.TransactionCount, false, false},
		{"Jumlah Void / Pembatalan", s.VoidCount, false, false},
		{"Jumlah Retur", s.ReturnCount, false, false},
		{"Penjualan Kotor (Gross Sales)", s.GrossSales, true, false},
		{"Total Diskon", s.TotalDiscount, true, false},
		{"Total Refund / Retur", s.TotalRefunds, true, false},
		{"Penjualan Bersih (Net Sales)", s.NetSales, true, true},
		{"Estimasi HPP (COGS)", s.EstimatedCOGS, true, false},
		{"Estimasi Laba Kotor (Gross Profit)", s.EstimatedGrossProfit, true, true},
		{"Pembelian Restock Bahan Baku", s.RestockPurchases, true, false},
		{"Estimasi Kerugian Waste", s.EstimatedWasteLoss, true, false},
		{"Selisih Stock Opname (Approved)", s.OpnameVarianceValue, true, false},
		{"Selisih Kas Shift (Reconciled)", s.ShiftCashVariance, true, false},
	}
	row := 7
	for _, k := range kpis {
		setCell(s1, 1, row, k.label)
		setCell(s1, 2, row, k.val)
		if k.isBold {
			styleRange(s1, 1, row, 1, row, boldStyle)
			if k.isMoney {
				styleRange(s1, 2, row, 2, row, boldMoneyStyle)
			}
		} else if k.isMoney {
			styleRange(s1, 2, row, 2, row, moneyStyle)
		}
		row++
	}

	row += 1
	for i, h := range []string{"Metode Pembayaran", "Total Diterima"} {
		setCell(s1, i+1, row, h)
	}
	styleRange(s1, 1, row, 2, row, headerStyle)
	row++
	pb := s.PaymentBreakdown
	totalPayments := pb.Cash + pb.QRIS + pb.Debit + pb.Credit + pb.Transfer
	payments := []kpiRow{
		{"CASH (Tunai)", pb.Cash, true, false},
		{"QRIS", pb.QRIS, true, false},
		{"DEBIT", pb.Debit, true, false},
		{"CREDIT", pb.Credit, true, false},
		{"TRANSFER", pb.Transfer, true, false},
		{"Total Pembayaran Masuk", totalPayments, true, true},
	}
	for _, p := range payments {
		setCell(s1, 1, row, p.label)
		setCell(s1, 2, row, p.val)
		if p.isBold {
			styleRange(s1, 1, row, 1, row, boldStyle)
			styleRange(s1, 2, row, 2, row, boldMoneyStyle)
		} else {
			styleRange(s1, 2, row, 2, row, moneyStyle)
		}
		row++
	}
	setColWidths(s1, []float64{40, 24})

	// ── Sheet 2: Rekap Harian ───────────────────────────────────────────────
	s2 := "Rekap Harian"
	_, _ = f.NewSheet(s2)
	writeTableHeaders(s2, []string{
		"Tanggal", "Jml Transaksi", "Penjualan Kotor", "Diskon", "Refund",
		"Penjualan Bersih", "Estimasi HPP", "Estimasi Laba Kotor",
		"Pembelian Restock", "Tunai", "Non-Tunai",
	}, 1)
	r2 := 2
	for _, d := range resp.Daily {
		setCell(s2, 1, r2, d.Date)
		setCell(s2, 2, r2, d.TransactionCount)
		setCell(s2, 3, r2, d.GrossSales)
		setCell(s2, 4, r2, d.Discount)
		setCell(s2, 5, r2, d.Refunds)
		setCell(s2, 6, r2, d.NetSales)
		setCell(s2, 7, r2, d.EstimatedCOGS)
		setCell(s2, 8, r2, d.EstimatedGrossProfit)
		setCell(s2, 9, r2, d.RestockPurchases)
		setCell(s2, 10, r2, d.CashSales)
		setCell(s2, 11, r2, d.NonCashSales)
		styleRange(s2, 3, r2, 11, r2, moneyStyle)
		r2++
	}
	if len(resp.Daily) > 0 {
		setCell(s2, 1, r2, "TOTAL")
		setCell(s2, 2, r2, s.TransactionCount)
		setCell(s2, 3, r2, s.GrossSales)
		setCell(s2, 4, r2, s.TotalDiscount)
		setCell(s2, 5, r2, s.TotalRefunds)
		setCell(s2, 6, r2, s.NetSales)
		setCell(s2, 7, r2, s.EstimatedCOGS)
		setCell(s2, 8, r2, s.EstimatedGrossProfit)
		setCell(s2, 9, r2, s.RestockPurchases)
		setCell(s2, 10, r2, pb.Cash)
		setCell(s2, 11, r2, pb.QRIS+pb.Debit+pb.Credit+pb.Transfer)
		styleRange(s2, 1, r2, 2, r2, boldStyle)
		styleRange(s2, 3, r2, 11, r2, boldMoneyStyle)
	}
	setColWidths(s2, []float64{14, 15, 18, 16, 16, 18, 18, 20, 18, 16, 16})

	// ── Sheet 3: Rincian Transaksi ──────────────────────────────────────────
	s3 := "Rincian Transaksi"
	_, _ = f.NewSheet(s3)
	writeTableHeaders(s3, []string{
		"Waktu (WIB)", "Kode Struk", "Shift ID", "Pelanggan", "Metode Bayar",
		"Status", "Subtotal", "Diskon", "Total Akhir", "Estimasi HPP", "Status Retur", "Catatan / Promo",
	}, 1)
	for idx, tx := range dataset.Transactions {
		rn := idx + 2
		setCell(s3, 1, rn, tx.OccurredAt.In(loc).Format("2006-01-02 15:04:05"))
		setCell(s3, 2, rn, tx.ReceiptCode)
		setCell(s3, 3, rn, tx.ShiftID)
		setCell(s3, 4, rn, tx.CustomerName)
		setCell(s3, 5, rn, tx.PaymentMethod)
		setCell(s3, 6, rn, tx.Status)
		setCell(s3, 7, rn, tx.Subtotal)
		setCell(s3, 8, rn, tx.Discount)
		setCell(s3, 9, rn, tx.TotalAmount)
		setCell(s3, 10, rn, tx.EstimatedCOGS)
		setCell(s3, 11, rn, tx.ReturnState)
		setCell(s3, 12, rn, tx.Notes)
		styleRange(s3, 7, rn, 10, rn, moneyStyle)
	}
	setColWidths(s3, []float64{20, 20, 36, 22, 14, 12, 16, 15, 16, 16, 14, 24})

	// ── Sheet 4: Retur & Refund ─────────────────────────────────────────────
	s4 := "Retur & Refund"
	_, _ = f.NewSheet(s4)
	writeTableHeaders(s4, []string{
		"Waktu Retur (WIB)", "Kode Retur", "ID Transaksi Asal", "Tipe", "Metode Refund",
		"Nominal Refund", "Alasan", "Status Review", "Kasir", "Otorisator",
	}, 1)
	for idx, rt := range dataset.Returns {
		rn := idx + 2
		setCell(s4, 1, rn, rt.OccurredAt.In(loc).Format("2006-01-02 15:04:05"))
		setCell(s4, 2, rn, rt.ReceiptCode)
		setCell(s4, 3, rn, rt.OriginalTransactionID)
		setCell(s4, 4, rn, rt.ReturnType)
		setCell(s4, 5, rn, rt.RefundMethod)
		setCell(s4, 6, rn, rt.RefundAmount)
		setCell(s4, 7, rn, rt.Reason)
		setCell(s4, 8, rn, rt.ReviewStatus)
		setCell(s4, 9, rn, rt.StaffName)
		setCell(s4, 10, rn, rt.AuthorizedByName)
		styleRange(s4, 6, rn, 6, rn, moneyStyle)
	}
	setColWidths(s4, []float64{20, 20, 36, 12, 16, 18, 28, 15, 18, 18})

	// ── Sheet 5: Restock & Waste ────────────────────────────────────────────
	s5 := "Restock & Waste"
	_, _ = f.NewSheet(s5)
	writeTableHeaders(s5, []string{
		"Waktu (WIB)", "Jenis", "Nama Item", "Kuantitas", "Satuan",
		"Harga / Unit", "Total Nilai", "Keterangan / Supplier", "Petugas",
	}, 1)
	for idx, mv := range dataset.InventoryMoves {
		rn := idx + 2
		setCell(s5, 1, rn, mv.OccurredAt.In(loc).Format("2006-01-02 15:04:05"))
		setCell(s5, 2, rn, mv.MoveType)
		setCell(s5, 3, rn, mv.ItemName)
		setCell(s5, 4, rn, mv.Quantity)
		setCell(s5, 5, rn, mv.Unit)
		setCell(s5, 6, rn, mv.UnitCost)
		setCell(s5, 7, rn, mv.TotalValue)
		setCell(s5, 8, rn, mv.Notes)
		setCell(s5, 9, rn, mv.ActorName)
		styleRange(s5, 6, rn, 7, rn, moneyStyle)
	}
	setColWidths(s5, []float64{20, 15, 26, 12, 12, 16, 18, 28, 18})

	// ── Sheet 6: Rekap Shift ────────────────────────────────────────────────
	s6 := "Rekap Shift"
	_, _ = f.NewSheet(s6)
	writeTableHeaders(s6, []string{
		"ID Shift", "Kasir", "Status", "Waktu Buka (WIB)", "Waktu Tutup (WIB)",
		"Modal Awal", "Deklarasi Tunai", "Ekspektasi Tunai", "Selisih Tunai",
		"Deklarasi EDC", "Ekspektasi EDC", "Selisih EDC",
		"Deklarasi QRIS", "Ekspektasi QRIS", "Selisih QRIS", "Waktu Rekonsiliasi (WIB)",
	}, 1)
	formatOptMoney := func(col, rn int, v *float64) {
		if v == nil {
			setCell(s6, col, rn, "-")
			return
		}
		setCell(s6, col, rn, *v)
		styleRange(s6, col, rn, col, rn, moneyStyle)
	}
	for idx, sh := range dataset.Shifts {
		rn := idx + 2
		setCell(s6, 1, rn, sh.ShiftID)
		setCell(s6, 2, rn, sh.StaffName)
		setCell(s6, 3, rn, sh.Status)
		setCell(s6, 4, rn, sh.OpenedAt.In(loc).Format("2006-01-02 15:04:05"))
		if sh.ClosedAt != nil {
			setCell(s6, 5, rn, sh.ClosedAt.In(loc).Format("2006-01-02 15:04:05"))
		} else {
			setCell(s6, 5, rn, "-")
		}
		setCell(s6, 6, rn, sh.OpeningBalance)
		setCell(s6, 7, rn, sh.DeclaredCash)
		styleRange(s6, 6, rn, 7, rn, moneyStyle)
		formatOptMoney(8, rn, sh.ExpectedCash)
		formatOptMoney(9, rn, sh.CashVariance)
		setCell(s6, 10, rn, sh.DeclaredEDCTotal)
		styleRange(s6, 10, rn, 10, rn, moneyStyle)
		formatOptMoney(11, rn, sh.ExpectedEDCTotal)
		formatOptMoney(12, rn, sh.EDCVariance)
		setCell(s6, 13, rn, sh.DeclaredQRISTotal)
		styleRange(s6, 13, rn, 13, rn, moneyStyle)
		formatOptMoney(14, rn, sh.ExpectedQRISTotal)
		formatOptMoney(15, rn, sh.QRISVariance)
		if sh.ReconciledAt != nil {
			setCell(s6, 16, rn, sh.ReconciledAt.In(loc).Format("2006-01-02 15:04:05"))
		} else {
			setCell(s6, 16, rn, "-")
		}
	}
	setColWidths(s6, []float64{36, 20, 10, 20, 20, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 22})

	buf, err := f.WriteToBuffer()
	if err != nil {
		return nil, fmt.Errorf("gagal membuat file excel: %w", err)
	}
	return buf.Bytes(), nil
}
