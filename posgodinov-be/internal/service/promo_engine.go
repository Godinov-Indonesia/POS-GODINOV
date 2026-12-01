package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/repository"
	"posgodinov-backend/pkg/utils"
)

var (
	ErrPromoFeatureDisabled = errors.New("fitur promo engine tidak tersedia pada paket langganan Anda")
	ErrPromoNotFound        = errors.New("promo tidak ditemukan")
	ErrPackageNotFound      = errors.New("paket promo tidak ditemukan")
	ErrPromoCodeDuplicate   = errors.New("kode promo sudah digunakan")
	ErrPromoInvalidInput    = errors.New("data promo tidak valid")
	ErrPromoForbidden       = errors.New("akses ditolak: resource bukan milik bisnis Anda")
)

var promoWIB = time.FixedZone("WIB", 7*60*60)

const promoDiscountTolerance = 1.0 // toleransi pembulatan Rp 1

// ValidatePromoRule memvalidasi skema JSONB rule berdasarkan tipe promo.
func ValidatePromoRule(promoType string, raw domain.JSONB) error {
	if len(raw) == 0 {
		return fmt.Errorf("%w: rule wajib diisi", ErrPromoInvalidInput)
	}
	switch promoType {
	case domain.PromoTypeCode:
		var r domain.PromoRuleCode
		if err := json.Unmarshal(raw, &r); err != nil {
			return fmt.Errorf("%w: format rule CODE tidak valid", ErrPromoInvalidInput)
		}
		if r.DiscountType != domain.DiscountTypePercent && r.DiscountType != domain.DiscountTypeAmount {
			return fmt.Errorf("%w: discount_type CODE harus PERCENT atau AMOUNT", ErrPromoInvalidInput)
		}
		if r.Value <= 0 || (r.DiscountType == domain.DiscountTypePercent && r.Value > 100) {
			return fmt.Errorf("%w: nilai diskon CODE tidak valid", ErrPromoInvalidInput)
		}
		if r.MaxDiscount != nil && *r.MaxDiscount < 0 {
			return fmt.Errorf("%w: max_discount tidak boleh negatif", ErrPromoInvalidInput)
		}
		if r.MinPurchase != nil && *r.MinPurchase < 0 {
			return fmt.Errorf("%w: min_purchase tidak boleh negatif", ErrPromoInvalidInput)
		}
		return nil

	case domain.PromoTypeMinQty:
		var r domain.PromoRuleMinQty
		if err := json.Unmarshal(raw, &r); err != nil {
			return fmt.Errorf("%w: format rule MIN_QTY tidak valid", ErrPromoInvalidInput)
		}
		if r.MinQty < 1 {
			return fmt.Errorf("%w: min_qty minimal 1", ErrPromoInvalidInput)
		}
		return validateReward(r.Reward)

	case domain.PromoTypeBuyXGetY:
		var r domain.PromoRuleBuyXGetY
		if err := json.Unmarshal(raw, &r); err != nil {
			return fmt.Errorf("%w: format rule BUY_X_GET_Y tidak valid", ErrPromoInvalidInput)
		}
		if r.BuyQty < 1 || r.GetQty < 1 {
			return fmt.Errorf("%w: buy_qty dan get_qty minimal 1", ErrPromoInvalidInput)
		}
		return validateReward(r.Reward)

	case domain.PromoTypeCombo:
		var r domain.PromoRuleCombo
		if err := json.Unmarshal(raw, &r); err != nil {
			return fmt.Errorf("%w: format rule COMBO tidak valid", ErrPromoInvalidInput)
		}
		return validateReward(r.Reward)

	case domain.PromoTypeProductDiscount:
		var r domain.PromoRuleProductDiscount
		if err := json.Unmarshal(raw, &r); err != nil {
			return fmt.Errorf("%w: format rule PRODUCT_DISCOUNT tidak valid", ErrPromoInvalidInput)
		}
		return validateReward(r.Reward)

	case domain.PromoTypeCategoryDiscount:
		var r domain.PromoRuleCategoryDiscount
		if err := json.Unmarshal(raw, &r); err != nil {
			return fmt.Errorf("%w: format rule CATEGORY_DISCOUNT tidak valid", ErrPromoInvalidInput)
		}
		return validateReward(r.Reward)

	default:
		return fmt.Errorf("%w: tipe promo %q tidak dikenali", ErrPromoInvalidInput, promoType)
	}
}

func validateReward(reward domain.PromoReward) error {
	switch reward.Type {
	case domain.RewardTypeFree:
		return nil
	case domain.RewardTypePercent:
		if reward.Value <= 0 || reward.Value > 100 {
			return fmt.Errorf("%w: persentase reward harus antara 0 dan 100", ErrPromoInvalidInput)
		}
		return nil
	case domain.RewardTypeAmount:
		if reward.Value <= 0 {
			return fmt.Errorf("%w: nominal reward harus > 0", ErrPromoInvalidInput)
		}
		return nil
	case domain.RewardTypeFixedPrice:
		if reward.Value < 0 {
			return fmt.Errorf("%w: fixed_price reward tidak boleh negatif", ErrPromoInvalidInput)
		}
		return nil
	default:
		return fmt.Errorf("%w: tipe reward %q tidak valid", ErrPromoInvalidInput, reward.Type)
	}
}

// ValidateSchedule memvalidasi rentang tanggal, bitmask hari aktif, dan jam operasional.
func ValidateSchedule(startAt time.Time, endAt *time.Time, activeDays int16, startTime, endTime *string) error {
	if startAt.IsZero() {
		return fmt.Errorf("%w: start_at wajib diisi", ErrPromoInvalidInput)
	}
	if endAt != nil && !endAt.After(startAt) {
		return fmt.Errorf("%w: end_at harus setelah start_at", ErrPromoInvalidInput)
	}
	if activeDays < 1 || activeDays > domain.ActiveDayAll {
		return fmt.Errorf("%w: active_days harus antara 1 dan 127", ErrPromoInvalidInput)
	}
	if (startTime != nil && endTime == nil) || (startTime == nil && endTime != nil) {
		return fmt.Errorf("%w: start_time dan end_time harus diisi berpasangan", ErrPromoInvalidInput)
	}
	if startTime != nil {
		if _, err := parseClockMinutes(*startTime); err != nil {
			return fmt.Errorf("%w: format start_time harus HH:MM", ErrPromoInvalidInput)
		}
		if _, err := parseClockMinutes(*endTime); err != nil {
			return fmt.Errorf("%w: format end_time harus HH:MM", ErrPromoInvalidInput)
		}
	}
	return nil
}

func parseClockMinutes(raw string) (int, error) {
	trimmed := strings.TrimSpace(raw)
	for _, layout := range []string{"15:04:05", "15:04"} {
		if t, err := time.Parse(layout, trimmed); err == nil {
			return t.Hour()*60 + t.Minute(), nil
		}
	}
	return 0, errors.New("invalid time")
}

// IsScheduleActive memeriksa apakah promo atau paket aktif pada waktu transaksi `at` (WIB).
func IsScheduleActive(startAt time.Time, endAt *time.Time, activeDays int16, startTime, endTime *string, at time.Time) bool {
	if at.Before(startAt) {
		return false
	}
	if endAt != nil && !at.Before(*endAt) {
		return false
	}

	local := at.In(promoWIB)
	dayBit := weekdayToBit(local.Weekday())
	if activeDays&dayBit == 0 {
		return false
	}

	if startTime != nil && endTime != nil {
		startMin, err1 := parseClockMinutes(*startTime)
		endMin, err2 := parseClockMinutes(*endTime)
		if err1 == nil && err2 == nil {
			curMin := local.Hour()*60 + local.Minute()
			if endMin >= startMin {
				if curMin < startMin || curMin > endMin {
					return false
				}
			} else {
				// Window lintas tengah malam, mis. 22:00 - 02:00
				if curMin < startMin && curMin > endMin {
					return false
				}
			}
		}
	}
	return true
}

func weekdayToBit(w time.Weekday) int16 {
	if w == time.Sunday {
		return domain.ActiveDaySunday
	}
	return int16(1 << uint(w-1))
}

// PromoVerifier memverifikasi diskon promo dan paket dari transaksi POS offline saat SyncUp.
type PromoVerifier struct {
	promoRepo   domain.PromoRepository
	pkgRepo     domain.PromoPackageRepository
	revRepo     domain.PromoRevisionRepository
	productRepo domain.ProductRepository
}

// NewPromoVerifier membuat instance PromoVerifier untuk jalur SyncUp.
func NewPromoVerifier(
	promoRepo domain.PromoRepository,
	pkgRepo domain.PromoPackageRepository,
	revRepo domain.PromoRevisionRepository,
	productRepo domain.ProductRepository,
) *PromoVerifier {
	return &PromoVerifier{
		promoRepo:   promoRepo,
		pkgRepo:     pkgRepo,
		revRepo:     revRepo,
		productRepo: productRepo,
	}
}

// VerifyTransaction memverifikasi klaim promo/paket pada transaksi offline,
// melakukan increment kuota atomic untuk promo baru, dan mengembalikan
// baris TransactionPromo serta SecurityEvent jika ada mismatch/kecurangan.
func (v *PromoVerifier) VerifyTransaction(
	ctx context.Context,
	businessID, outletID string,
	trx *domain.Transaction,
) ([]*domain.TransactionPromo, []*domain.SecurityEvent, error) {
	if len(trx.Promos) == 0 {
		if trx.DiscountAmount > promoDiscountTolerance {
			ev := newPromoSecurityEvent(businessID, outletID, trx, domain.EventPromoMismatch, domain.SeverityWarn, map[string]any{
				"reason":          "discount_without_promo_record",
				"discount_amount": trx.DiscountAmount,
			})
			return nil, []*domain.SecurityEvent{ev}, nil
		}
		return nil, nil, nil
	}

	productCategories := v.loadProductCategories(ctx, trx.Items)
	packageItemIDs := collectPackageItemIDs(trx.Items)

	verified := make([]*domain.TransactionPromo, 0, len(trx.Promos))
	var events []*domain.SecurityEvent

	for _, claim := range trx.Promos {
		if claim == nil {
			continue
		}
		tp := cloneTransactionPromo(trx.ID, claim)

		switch {
		case tp.PromoID != nil && *tp.PromoID != "":
			ev, err := v.verifySinglePromo(ctx, businessID, outletID, trx, tp, productCategories, packageItemIDs)
			if err != nil {
				return nil, nil, err
			}
			if ev != nil {
				events = append(events, ev)
			}

		case tp.PackageID != nil && *tp.PackageID != "":
			ev := v.verifySinglePackage(ctx, businessID, outletID, trx, tp)
			if ev != nil {
				events = append(events, ev)
			}
		}

		verified = append(verified, tp)
	}

	return verified, events, nil
}

func (v *PromoVerifier) verifySinglePromo(
	ctx context.Context,
	businessID, outletID string,
	trx *domain.Transaction,
	tp *domain.TransactionPromo,
	productCategories map[string]string,
	packageItemIDs map[string]bool,
) (*domain.SecurityEvent, error) {
	promo, revID, err := v.resolvePromoSnapshot(ctx, businessID, outletID, *tp.PromoID, trx.MasterDataVersion)
	if err != nil || promo == nil || !promoAppliesToOutlet(promo, outletID) {
		tp.IsFlagged = true
		reason := domain.EventPromoVersionInvalid
		tp.FlagReason = &reason
		return newPromoSecurityEvent(businessID, outletID, trx, domain.EventPromoVersionInvalid, domain.SeverityWarn, map[string]any{
			"promo_id":            *tp.PromoID,
			"master_data_version": trx.MasterDataVersion,
		}), nil
	}
	if revID != nil {
		tp.RevisionID = revID
	}

	serverDiscount, _ := CalculatePromoDiscount(promo, trx.Items, productCategories, packageItemIDs)
	tp.ServerDiscountAmount = &serverDiscount

	if !IsScheduleActive(promo.StartAt, promo.EndAt, promo.ActiveDays, promo.StartTime, promo.EndTime, trx.ClientCreatedAt) ||
		math.Abs(tp.DiscountAmount-serverDiscount) > promoDiscountTolerance {
		tp.IsFlagged = true
		reason := domain.EventPromoMismatch
		tp.FlagReason = &reason
		return newPromoSecurityEvent(businessID, outletID, trx, domain.EventPromoMismatch, domain.SeverityCritical, map[string]any{
			"promo_id":               promo.ID,
			"client_discount_amount": tp.DiscountAmount,
			"server_discount_amount": serverDiscount,
		}), nil
	}

	if promo.Quota != nil && trx.Status == domain.TxStatusCompleted {
		if _, _, qErr := v.promoRepo.IncrementUsedCount(ctx, promo.ID); qErr != nil {
			if errors.Is(qErr, repository.ErrPromoQuotaExhausted) {
				tp.IsFlagged = true
				reason := domain.EventPromoQuotaExceeded
				tp.FlagReason = &reason
				return newPromoSecurityEvent(businessID, outletID, trx, domain.EventPromoQuotaExceeded, domain.SeverityWarn, map[string]any{
					"promo_id": promo.ID,
					"quota":    *promo.Quota,
				}), nil
			}
			return nil, qErr
		}
	}

	return nil, nil
}

func (v *PromoVerifier) verifySinglePackage(
	ctx context.Context,
	businessID, outletID string,
	trx *domain.Transaction,
	tp *domain.TransactionPromo,
) *domain.SecurityEvent {
	pkg, revID, err := v.resolvePackageSnapshot(ctx, businessID, outletID, *tp.PackageID, trx.MasterDataVersion)
	if err != nil || pkg == nil || !packageAppliesToOutlet(pkg, outletID) {
		tp.IsFlagged = true
		reason := domain.EventPromoVersionInvalid
		tp.FlagReason = &reason
		return newPromoSecurityEvent(businessID, outletID, trx, domain.EventPromoVersionInvalid, domain.SeverityWarn, map[string]any{
			"package_id":          *tp.PackageID,
			"master_data_version": trx.MasterDataVersion,
		})
	}
	if revID != nil {
		tp.RevisionID = revID
	}

	if !IsScheduleActive(pkg.StartAt, pkg.EndAt, pkg.ActiveDays, pkg.StartTime, pkg.EndTime, trx.ClientCreatedAt) {
		tp.IsFlagged = true
		reason := domain.EventPromoMismatch
		tp.FlagReason = &reason
		return newPromoSecurityEvent(businessID, outletID, trx, domain.EventPromoMismatch, domain.SeverityWarn, map[string]any{
			"package_id": pkg.ID,
			"reason":     "outside_active_schedule",
		})
	}

	// Validasi harga paket pada header transaksi jika item header paket hadir
	for _, item := range trx.Items {
		if item.PackageID != nil && *item.PackageID == pkg.ID && item.ParentItemID == nil {
			if math.Abs(item.UnitPrice-pkg.Price) > promoDiscountTolerance {
				tp.IsFlagged = true
				reason := domain.EventPromoMismatch
				tp.FlagReason = &reason
				return newPromoSecurityEvent(businessID, outletID, trx, domain.EventPromoMismatch, domain.SeverityCritical, map[string]any{
					"package_id":        pkg.ID,
					"client_unit_price": item.UnitPrice,
					"server_price":      pkg.Price,
				})
			}
		}
	}
	return nil
}

func (v *PromoVerifier) resolvePromoSnapshot(
	ctx context.Context,
	businessID, outletID, promoID string,
	masterVersion *int64,
) (*domain.Promo, *string, error) {
	if masterVersion != nil && v.revRepo != nil {
		if rev, err := v.revRepo.ResolveForOutletVersion(ctx, promoID, outletID, *masterVersion); err == nil && rev != nil {
			var snap domain.Promo
			if uErr := json.Unmarshal(rev.Snapshot, &snap); uErr == nil && snap.BusinessID == businessID {
				return &snap, &rev.ID, nil
			}
		}
	}
	promo, err := v.promoRepo.GetByID(ctx, businessID, promoID)
	if err != nil {
		return nil, nil, err
	}
	// Jika perangkat mengirim versi master lebih lama daripada revisi saat ini,
	// dan tidak ada revisi cocok di riwayat outlet, tolak sebagai versi tidak valid.
	if masterVersion != nil && v.revRepo != nil {
		if revs, rErr := v.revRepo.ListByPromoID(ctx, promoID); rErr == nil && len(revs) > 0 {
			return nil, nil, ErrPromoNotFound
		}
	}
	return promo, nil, nil
}

func (v *PromoVerifier) resolvePackageSnapshot(
	ctx context.Context,
	businessID, outletID, pkgID string,
	masterVersion *int64,
) (*domain.PromoPackage, *string, error) {
	if masterVersion != nil && v.revRepo != nil {
		if rev, err := v.revRepo.ResolvePackageForOutletVersion(ctx, pkgID, outletID, *masterVersion); err == nil && rev != nil {
			var snap domain.PromoPackage
			if uErr := json.Unmarshal(rev.Snapshot, &snap); uErr == nil && snap.BusinessID == businessID {
				return &snap, &rev.ID, nil
			}
		}
	}
	pkg, err := v.pkgRepo.GetByID(ctx, businessID, pkgID)
	if err != nil {
		return nil, nil, err
	}
	if masterVersion != nil && v.revRepo != nil {
		if revs, rErr := v.revRepo.ListByPackageID(ctx, pkgID); rErr == nil && len(revs) > 0 {
			return nil, nil, ErrPackageNotFound
		}
	}
	return pkg, nil, nil
}

func (v *PromoVerifier) loadProductCategories(ctx context.Context, items []*domain.TransactionItem) map[string]string {
	out := make(map[string]string)
	if v.productRepo == nil {
		return out
	}
	for _, it := range items {
		pid := it.GetProductID()
		if pid == "" {
			continue
		}
		if _, seen := out[pid]; seen {
			continue
		}
		if prod, err := v.productRepo.GetByID(ctx, pid); err == nil && prod != nil && prod.CategoryID != nil {
			out[pid] = *prod.CategoryID
		} else {
			out[pid] = ""
		}
	}
	return out
}

func collectPackageItemIDs(items []*domain.TransactionItem) map[string]bool {
	out := make(map[string]bool)
	for _, it := range items {
		if it.PackageID != nil || it.ParentItemID != nil {
			out[it.ID] = true
		}
	}
	return out
}

func promoAppliesToOutlet(promo *domain.Promo, outletID string) bool {
	if promo.AllOutlets || len(promo.Outlets) == 0 {
		return true
	}
	for _, o := range promo.Outlets {
		if o.OutletID == outletID {
			return true
		}
	}
	return false
}

func packageAppliesToOutlet(pkg *domain.PromoPackage, outletID string) bool {
	if pkg.AllOutlets || len(pkg.Outlets) == 0 {
		return true
	}
	for _, o := range pkg.Outlets {
		if o.OutletID == outletID {
			return true
		}
	}
	return false
}

func cloneTransactionPromo(txID string, src *domain.TransactionPromo) *domain.TransactionPromo {
	id := src.ID
	if id == "" {
		id = utils.NewUUID()
	}
	ruleSnap := src.RuleSnapshot
	if len(ruleSnap) == 0 {
		ruleSnap = domain.JSONB("{}")
	}
	apps := src.Applications
	if apps < 1 {
		apps = 1
	}
	return &domain.TransactionPromo{
		ID:             id,
		TransactionID:  txID,
		PromoID:        src.PromoID,
		PackageID:      src.PackageID,
		RevisionID:     src.RevisionID,
		Type:           src.Type,
		Code:           src.Code,
		Name:           src.Name,
		RuleSnapshot:   ruleSnap,
		DiscountAmount: src.DiscountAmount,
		Applications:   apps,
	}
}

func newPromoSecurityEvent(
	businessID, outletID string,
	trx *domain.Transaction,
	eventType, severity string,
	details map[string]any,
) *domain.SecurityEvent {
	details["transaction_id"] = trx.ID
	raw, _ := json.Marshal(details)
	return &domain.SecurityEvent{
		ID:              utils.NewUUID(),
		OutletID:        outletID,
		BusinessID:      businessID,
		DeviceID:        trx.DeviceID,
		ShiftID:         &trx.ShiftID,
		EventType:       eventType,
		Severity:        severity,
		Details:         domain.JSONB(raw),
		ClientCreatedAt: trx.ClientCreatedAt,
	}
}

// CalculatePromoDiscount menghitung besaran diskon server-side untuk satu promo terhadap item transaksi.
func CalculatePromoDiscount(
	promo *domain.Promo,
	items []*domain.TransactionItem,
	productCategories map[string]string,
	packageItemIDs map[string]bool,
) (float64, int) {
	if promo == nil || len(items) == 0 {
		return 0, 0
	}

	switch promo.Type {
	case domain.PromoTypeCode:
		var rule domain.PromoRuleCode
		if err := json.Unmarshal(promo.Rule, &rule); err != nil {
			return 0, 0
		}
		return calcCodeDiscount(rule, items, packageItemIDs)

	case domain.PromoTypeProductDiscount:
		var rule domain.PromoRuleProductDiscount
		if err := json.Unmarshal(promo.Rule, &rule); err != nil {
			return 0, 0
		}
		return calcTargetItemDiscount(promo, rule.Reward, items, productCategories, packageItemIDs, 1)

	case domain.PromoTypeCategoryDiscount:
		var rule domain.PromoRuleCategoryDiscount
		if err := json.Unmarshal(promo.Rule, &rule); err != nil {
			return 0, 0
		}
		return calcTargetItemDiscount(promo, rule.Reward, items, productCategories, packageItemIDs, 1)

	case domain.PromoTypeMinQty:
		var rule domain.PromoRuleMinQty
		if err := json.Unmarshal(promo.Rule, &rule); err != nil {
			return 0, 0
		}
		return calcTargetItemDiscount(promo, rule.Reward, items, productCategories, packageItemIDs, rule.MinQty)

	case domain.PromoTypeBuyXGetY:
		var rule domain.PromoRuleBuyXGetY
		if err := json.Unmarshal(promo.Rule, &rule); err != nil {
			return 0, 0
		}
		return calcBuyXGetYDiscount(promo, rule, items, productCategories, packageItemIDs)

	case domain.PromoTypeCombo:
		var rule domain.PromoRuleCombo
		if err := json.Unmarshal(promo.Rule, &rule); err != nil {
			return 0, 0
		}
		return calcComboDiscount(promo, rule.Reward, items, productCategories, packageItemIDs)

	default:
		return 0, 0
	}
}

func calcCodeDiscount(rule domain.PromoRuleCode, items []*domain.TransactionItem, packageItemIDs map[string]bool) (float64, int) {
	eligibleSubtotal := 0.0
	for _, it := range items {
		if it.ParentItemID != nil {
			continue // hindari hitung ganda item anak paket
		}
		if rule.ExcludePackages && (packageItemIDs[it.ID] || it.PackageID != nil) {
			continue
		}
		if rule.ExcludeDiscountedItems && it.DiscountAmount > 0 {
			continue
		}
		line := float64(it.Quantity)*it.UnitPrice - it.DiscountAmount
		if line > 0 {
			eligibleSubtotal += line
		}
	}

	if eligibleSubtotal <= 0 {
		return 0, 0
	}
	if rule.MinPurchase != nil && eligibleSubtotal < *rule.MinPurchase {
		return 0, 0
	}

	var disc float64
	if rule.DiscountType == domain.DiscountTypePercent {
		disc = eligibleSubtotal * (rule.Value / 100.0)
		if rule.MaxDiscount != nil && *rule.MaxDiscount > 0 && disc > *rule.MaxDiscount {
			disc = *rule.MaxDiscount
		}
	} else {
		disc = rule.Value
	}
	if disc > eligibleSubtotal {
		disc = eligibleSubtotal
	}
	if disc <= 0 {
		return 0, 0
	}
	return roundIDR(disc), 1
}

func calcTargetItemDiscount(
	promo *domain.Promo,
	reward domain.PromoReward,
	items []*domain.TransactionItem,
	productCategories map[string]string,
	packageItemIDs map[string]bool,
	minQty int,
) (float64, int) {
	triggers := filterPromoTargets(promo.Products, domain.PromoRoleTrigger)
	if len(triggers) == 0 {
		return 0, 0
	}

	totalQty := 0
	var unitPrices []float64
	for _, it := range items {
		if it.ParentItemID != nil || packageItemIDs[it.ID] {
			continue
		}
		if itemMatchesTargets(it, triggers, productCategories) {
			totalQty += it.Quantity
			for i := 0; i < it.Quantity; i++ {
				unitPrices = append(unitPrices, it.UnitPrice)
			}
		}
	}

	if totalQty < minQty || totalQty == 0 {
		return 0, 0
	}

	limitUnits := len(unitPrices)
	if promo.MaxApplications != nil && *promo.MaxApplications > 0 {
		maxUnits := *promo.MaxApplications
		if minQty > 1 {
			maxUnits = *promo.MaxApplications * minQty
		}
		if maxUnits < limitUnits {
			limitUnits = maxUnits
		}
	}

	disc := 0.0
	for i := 0; i < limitUnits; i++ {
		disc += rewardDiscountPerUnit(reward, unitPrices[i])
	}
	if disc <= 0 {
		return 0, 0
	}
	apps := limitUnits
	if minQty > 1 {
		apps = limitUnits / minQty
		if apps < 1 {
			apps = 1
		}
	}
	return roundIDR(disc), apps
}

func calcBuyXGetYDiscount(
	promo *domain.Promo,
	rule domain.PromoRuleBuyXGetY,
	items []*domain.TransactionItem,
	productCategories map[string]string,
	packageItemIDs map[string]bool,
) (float64, int) {
	if rule.BuyQty < 1 || rule.GetQty < 1 {
		return 0, 0
	}
	triggers := filterPromoTargets(promo.Products, domain.PromoRoleTrigger)
	rewards := filterPromoTargets(promo.Products, domain.PromoRoleReward)
	if len(triggers) == 0 {
		return 0, 0
	}

	triggerQty := 0
	var rewardPrices []float64
	sameTarget := len(rewards) == 0

	for _, it := range items {
		if it.ParentItemID != nil || packageItemIDs[it.ID] {
			continue
		}
		if itemMatchesTargets(it, triggers, productCategories) {
			triggerQty += it.Quantity
			if sameTarget {
				for i := 0; i < it.Quantity; i++ {
					rewardPrices = append(rewardPrices, it.UnitPrice)
				}
			}
		}
		if !sameTarget && itemMatchesTargets(it, rewards, productCategories) {
			for i := 0; i < it.Quantity; i++ {
				rewardPrices = append(rewardPrices, it.UnitPrice)
			}
		}
	}

	var sets int
	if sameTarget {
		sets = triggerQty / (rule.BuyQty + rule.GetQty)
	} else {
		sets = minInt(triggerQty/rule.BuyQty, len(rewardPrices)/rule.GetQty)
	}
	if promo.MaxApplications != nil && *promo.MaxApplications > 0 && sets > *promo.MaxApplications {
		sets = *promo.MaxApplications
	}
	if sets <= 0 || len(rewardPrices) == 0 {
		return 0, 0
	}

	// Berikan diskon pada item reward termurah agar adil & konsisten
	sort.Float64s(rewardPrices)
	rewardCount := minInt(sets*rule.GetQty, len(rewardPrices))
	disc := 0.0
	for i := 0; i < rewardCount; i++ {
		disc += rewardDiscountPerUnit(rule.Reward, rewardPrices[i])
	}
	if disc <= 0 {
		return 0, 0
	}
	return roundIDR(disc), sets
}

func calcComboDiscount(
	promo *domain.Promo,
	reward domain.PromoReward,
	items []*domain.TransactionItem,
	productCategories map[string]string,
	packageItemIDs map[string]bool,
) (float64, int) {
	triggers := filterPromoTargets(promo.Products, domain.PromoRoleTrigger)
	if len(triggers) == 0 {
		return 0, 0
	}

	sets := -1
	comboBasePrice := 0.0

	for _, trig := range triggers {
		reqQty := trig.Qty
		if reqQty < 1 {
			reqQty = 1
		}
		matchedQty := 0
		unitSum := 0.0
		for _, it := range items {
			if it.ParentItemID != nil || packageItemIDs[it.ID] {
				continue
			}
			if itemMatchesTarget(it, trig, productCategories) {
				matchedQty += it.Quantity
				unitSum += float64(it.Quantity) * it.UnitPrice
			}
		}
		possible := matchedQty / reqQty
		if possible <= 0 {
			return 0, 0
		}
		if sets == -1 || possible < sets {
			sets = possible
		}
		avgUnit := unitSum / float64(matchedQty)
		comboBasePrice += avgUnit * float64(reqQty)
	}

	if promo.MaxApplications != nil && *promo.MaxApplications > 0 && sets > *promo.MaxApplications {
		sets = *promo.MaxApplications
	}
	if sets <= 0 || comboBasePrice <= 0 {
		return 0, 0
	}

	disc := rewardDiscountPerUnit(reward, comboBasePrice) * float64(sets)
	if disc <= 0 {
		return 0, 0
	}
	return roundIDR(disc), sets
}

func filterPromoTargets(all []domain.PromoProduct, role string) []domain.PromoProduct {
	var out []domain.PromoProduct
	for _, p := range all {
		if p.Role == role {
			out = append(out, p)
		}
	}
	return out
}

func itemMatchesTargets(it *domain.TransactionItem, targets []domain.PromoProduct, productCategories map[string]string) bool {
	for _, t := range targets {
		if itemMatchesTarget(it, t, productCategories) {
			return true
		}
	}
	return false
}

func itemMatchesTarget(it *domain.TransactionItem, target domain.PromoProduct, productCategories map[string]string) bool {
	pid := it.GetProductID()
	if pid == "" {
		return false
	}
	if target.ProductID != nil && *target.ProductID == pid {
		return true
	}
	if target.CategoryID != nil && productCategories[pid] != "" && *target.CategoryID == productCategories[pid] {
		return true
	}
	return false
}

func rewardDiscountPerUnit(reward domain.PromoReward, price float64) float64 {
	if price <= 0 {
		return 0
	}
	var disc float64
	switch reward.Type {
	case domain.RewardTypeFree:
		disc = price
	case domain.RewardTypePercent:
		disc = price * (reward.Value / 100.0)
	case domain.RewardTypeAmount:
		disc = reward.Value
	case domain.RewardTypeFixedPrice:
		if price > reward.Value {
			disc = price - reward.Value
		}
	}
	if disc > price {
		disc = price
	}
	if disc < 0 {
		disc = 0
	}
	return disc
}

func roundIDR(v float64) float64 {
	return math.Round(v*100) / 100
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}
