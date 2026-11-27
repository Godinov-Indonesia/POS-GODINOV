package repository

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

// ErrPromoQuotaExhausted menandakan kuota promo telah habis saat increment atomik.
var ErrPromoQuotaExhausted = errors.New("kuota promo telah habis")

type promoRepository struct {
	db *gorm.DB
}

// NewPromoRepository membuat implementasi PromoRepository berbasis PostgreSQL/GORM.
func NewPromoRepository(db *gorm.DB) domain.PromoRepository {
	return &promoRepository{db: db}
}

func (r *promoRepository) Create(ctx context.Context, promo *domain.Promo) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(promo).Error
}

func (r *promoRepository) Update(ctx context.Context, promo *domain.Promo) error {
	db := database.GetDB(ctx, r.db)

	if err := db.WithContext(ctx).Where("promo_id = ?", promo.ID).Delete(&domain.PromoOutlet{}).Error; err != nil {
		return err
	}
	if err := db.WithContext(ctx).Where("promo_id = ?", promo.ID).Delete(&domain.PromoProduct{}).Error; err != nil {
		return err
	}

	res := db.WithContext(ctx).
		Model(&domain.Promo{}).
		Where("id = ? AND business_id = ? AND is_deleted = false", promo.ID, promo.BusinessID).
		Updates(map[string]any{
			"name":             promo.Name,
			"code":             promo.Code,
			"rule":             promo.Rule,
			"priority":         promo.Priority,
			"max_applications": promo.MaxApplications,
			"quota":            promo.Quota,
			"start_at":         promo.StartAt,
			"end_at":           promo.EndAt,
			"active_days":      promo.ActiveDays,
			"start_time":       promo.StartTime,
			"end_time":         promo.EndTime,
			"status":           promo.Status,
			"all_outlets":      promo.AllOutlets,
			"current_revision": promo.CurrentRevision,
			"updated_at":       time.Now(),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}

	if len(promo.Outlets) > 0 {
		for i := range promo.Outlets {
			promo.Outlets[i].PromoID = promo.ID
		}
		if err := db.WithContext(ctx).Create(&promo.Outlets).Error; err != nil {
			return err
		}
	}
	if len(promo.Products) > 0 {
		for i := range promo.Products {
			promo.Products[i].PromoID = promo.ID
		}
		if err := db.WithContext(ctx).Create(&promo.Products).Error; err != nil {
			return err
		}
	}
	return nil
}

func (r *promoRepository) Delete(ctx context.Context, businessID, id string) error {
	db := database.GetDB(ctx, r.db)
	res := db.WithContext(ctx).
		Model(&domain.Promo{}).
		Where("id = ? AND business_id = ? AND is_deleted = false", id, businessID).
		Updates(map[string]any{
			"is_deleted": true,
			"updated_at": time.Now(),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *promoRepository) GetByID(ctx context.Context, businessID, id string) (*domain.Promo, error) {
	db := database.GetDB(ctx, r.db)
	var promo domain.Promo
	err := db.WithContext(ctx).
		Preload("Outlets").
		Preload("Products").
		Where("business_id = ? AND id = ? AND is_deleted = false", businessID, id).
		First(&promo).Error
	if err != nil {
		return nil, err
	}
	return &promo, nil
}

func (r *promoRepository) GetByCode(ctx context.Context, businessID, code string) (*domain.Promo, error) {
	db := database.GetDB(ctx, r.db)
	var promo domain.Promo
	err := db.WithContext(ctx).
		Preload("Outlets").
		Preload("Products").
		Where("business_id = ? AND UPPER(code) = UPPER(?) AND is_deleted = false", businessID, code).
		First(&promo).Error
	if err != nil {
		return nil, err
	}
	return &promo, nil
}

func (r *promoRepository) List(ctx context.Context, filter domain.PromoFilter) ([]*domain.Promo, int64, error) {
	db := database.GetDB(ctx, r.db)
	q := db.WithContext(ctx).Model(&domain.Promo{}).Where("business_id = ? AND is_deleted = false", filter.BusinessID)

	if filter.Status != "" {
		q = q.Where("status = ?", filter.Status)
	}
	if filter.Type != "" {
		q = q.Where("type = ?", filter.Type)
	}
	if filter.OutletID != "" {
		q = q.Where("(all_outlets = true OR EXISTS (SELECT 1 FROM promo_outlets po WHERE po.promo_id = promos.id AND po.outlet_id = ?))", filter.OutletID)
	}
	if filter.Search != "" {
		like := "%" + filter.Search + "%"
		q = q.Where("(name ILIKE ? OR code ILIKE ?)", like, like)
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	limit := filter.Limit
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	offset := filter.Offset
	if offset < 0 {
		offset = 0
	}

	var promos []*domain.Promo
	err := q.Preload("Outlets").
		Preload("Products").
		Order("priority DESC, created_at DESC").
		Limit(limit).
		Offset(offset).
		Find(&promos).Error
	return promos, total, err
}

func (r *promoRepository) GetActiveForOutlet(ctx context.Context, businessID, outletID string, now time.Time) ([]*domain.Promo, error) {
	db := database.GetDB(ctx, r.db)
	var promos []*domain.Promo
	err := db.WithContext(ctx).
		Preload("Products").
		Where("business_id = ? AND is_deleted = false AND status = ?", businessID, domain.PromoStatusActive).
		Where("start_at <= ? AND (end_at IS NULL OR end_at > ?)", now, now).
		Where("(all_outlets = true OR EXISTS (SELECT 1 FROM promo_outlets po WHERE po.promo_id = promos.id AND po.outlet_id = ?))", outletID).
		Order("priority DESC, created_at ASC").
		Find(&promos).Error
	return promos, err
}

func (r *promoRepository) GetByIDs(ctx context.Context, businessID string, ids []string) ([]*domain.Promo, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	db := database.GetDB(ctx, r.db)
	var promos []*domain.Promo
	err := db.WithContext(ctx).
		Preload("Outlets").
		Preload("Products").
		Where("business_id = ? AND id IN ? AND is_deleted = false", businessID, ids).
		Find(&promos).Error
	return promos, err
}

func (r *promoRepository) IncrementUsedCount(ctx context.Context, promoID string) (int, *int, error) {
	db := database.GetDB(ctx, r.db)
	type row struct {
		UsedCount int  `gorm:"column:used_count"`
		Quota     *int `gorm:"column:quota"`
	}
	var res row
	tx := db.WithContext(ctx).Raw(`
		UPDATE promos
		SET used_count = used_count + 1,
		    status = CASE
		        WHEN quota IS NOT NULL AND used_count + 1 >= quota THEN ?
		        ELSE status
		    END,
		    updated_at = NOW()
		WHERE id = ? AND is_deleted = false AND (quota IS NULL OR used_count < quota)
		RETURNING used_count, quota
	`, domain.PromoStatusQuotaExhausted, promoID).Scan(&res)
	if tx.Error != nil {
		return 0, nil, tx.Error
	}
	if tx.RowsAffected == 0 {
		return 0, nil, ErrPromoQuotaExhausted
	}
	return res.UsedCount, res.Quota, nil
}

func (r *promoRepository) UpdateStatus(ctx context.Context, promoID, status string) error {
	db := database.GetDB(ctx, r.db)
	res := db.WithContext(ctx).
		Model(&domain.Promo{}).
		Where("id = ? AND is_deleted = false", promoID).
		Updates(map[string]any{
			"status":     status,
			"updated_at": time.Now(),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

/* ── Promo Package Repository ────────────────────────────────────────────── */

type promoPackageRepository struct {
	db *gorm.DB
}

// NewPromoPackageRepository membuat implementasi PromoPackageRepository berbasis PostgreSQL/GORM.
func NewPromoPackageRepository(db *gorm.DB) domain.PromoPackageRepository {
	return &promoPackageRepository{db: db}
}

func (r *promoPackageRepository) Create(ctx context.Context, pkg *domain.PromoPackage) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(pkg).Error
}

func (r *promoPackageRepository) Update(ctx context.Context, pkg *domain.PromoPackage) error {
	db := database.GetDB(ctx, r.db)

	if err := db.WithContext(ctx).Where("package_id = ?", pkg.ID).Delete(&domain.PromoPackageOutlet{}).Error; err != nil {
		return err
	}
	if err := db.WithContext(ctx).Where("package_id = ?", pkg.ID).Delete(&domain.PromoPackageItem{}).Error; err != nil {
		return err
	}

	res := db.WithContext(ctx).
		Model(&domain.PromoPackage{}).
		Where("id = ? AND business_id = ? AND is_deleted = false", pkg.ID, pkg.BusinessID).
		Updates(map[string]any{
			"name":             pkg.Name,
			"price":            pkg.Price,
			"image_url":        pkg.ImageURL,
			"category_id":      pkg.CategoryID,
			"start_at":         pkg.StartAt,
			"end_at":           pkg.EndAt,
			"active_days":      pkg.ActiveDays,
			"start_time":       pkg.StartTime,
			"end_time":         pkg.EndTime,
			"status":           pkg.Status,
			"all_outlets":      pkg.AllOutlets,
			"current_revision": pkg.CurrentRevision,
			"updated_at":       time.Now(),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}

	if len(pkg.Outlets) > 0 {
		for i := range pkg.Outlets {
			pkg.Outlets[i].PackageID = pkg.ID
		}
		if err := db.WithContext(ctx).Create(&pkg.Outlets).Error; err != nil {
			return err
		}
	}
	if len(pkg.Items) > 0 {
		for i := range pkg.Items {
			pkg.Items[i].PackageID = pkg.ID
		}
		if err := db.WithContext(ctx).Create(&pkg.Items).Error; err != nil {
			return err
		}
	}
	return nil
}

func (r *promoPackageRepository) Delete(ctx context.Context, businessID, id string) error {
	db := database.GetDB(ctx, r.db)
	res := db.WithContext(ctx).
		Model(&domain.PromoPackage{}).
		Where("id = ? AND business_id = ? AND is_deleted = false", id, businessID).
		Updates(map[string]any{
			"is_deleted": true,
			"updated_at": time.Now(),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *promoPackageRepository) GetByID(ctx context.Context, businessID, id string) (*domain.PromoPackage, error) {
	db := database.GetDB(ctx, r.db)
	var pkg domain.PromoPackage
	err := db.WithContext(ctx).
		Preload("Outlets").
		Preload("Items").
		Where("business_id = ? AND id = ? AND is_deleted = false", businessID, id).
		First(&pkg).Error
	if err != nil {
		return nil, err
	}
	return &pkg, nil
}

func (r *promoPackageRepository) List(ctx context.Context, filter domain.PackageFilter) ([]*domain.PromoPackage, int64, error) {
	db := database.GetDB(ctx, r.db)
	q := db.WithContext(ctx).Model(&domain.PromoPackage{}).Where("business_id = ? AND is_deleted = false", filter.BusinessID)

	if filter.Status != "" {
		q = q.Where("status = ?", filter.Status)
	}
	if filter.OutletID != "" {
		q = q.Where("(all_outlets = true OR EXISTS (SELECT 1 FROM promo_package_outlets ppo WHERE ppo.package_id = promo_packages.id AND ppo.outlet_id = ?))", filter.OutletID)
	}
	if filter.Search != "" {
		q = q.Where("name ILIKE ?", "%"+filter.Search+"%")
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	limit := filter.Limit
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	offset := filter.Offset
	if offset < 0 {
		offset = 0
	}

	var pkgs []*domain.PromoPackage
	err := q.Preload("Outlets").
		Preload("Items").
		Order("created_at DESC").
		Limit(limit).
		Offset(offset).
		Find(&pkgs).Error
	return pkgs, total, err
}

func (r *promoPackageRepository) GetActiveForOutlet(ctx context.Context, businessID, outletID string, now time.Time) ([]*domain.PromoPackage, error) {
	db := database.GetDB(ctx, r.db)
	var pkgs []*domain.PromoPackage
	err := db.WithContext(ctx).
		Preload("Items").
		Where("business_id = ? AND is_deleted = false AND status = ?", businessID, domain.PackageStatusActive).
		Where("start_at <= ? AND (end_at IS NULL OR end_at > ?)", now, now).
		Where("(all_outlets = true OR EXISTS (SELECT 1 FROM promo_package_outlets ppo WHERE ppo.package_id = promo_packages.id AND ppo.outlet_id = ?))", outletID).
		Order("created_at ASC").
		Find(&pkgs).Error
	return pkgs, err
}

func (r *promoPackageRepository) GetByIDs(ctx context.Context, businessID string, ids []string) ([]*domain.PromoPackage, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	db := database.GetDB(ctx, r.db)
	var pkgs []*domain.PromoPackage
	err := db.WithContext(ctx).
		Preload("Outlets").
		Preload("Items").
		Where("business_id = ? AND id IN ? AND is_deleted = false", businessID, ids).
		Find(&pkgs).Error
	return pkgs, err
}

func (r *promoPackageRepository) UpdateStatus(ctx context.Context, packageID, status string) error {
	db := database.GetDB(ctx, r.db)
	res := db.WithContext(ctx).
		Model(&domain.PromoPackage{}).
		Where("id = ? AND is_deleted = false", packageID).
		Updates(map[string]any{
			"status":     status,
			"updated_at": time.Now(),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

/* ── Promo Revision Repository ───────────────────────────────────────────── */

type promoRevisionRepository struct {
	db *gorm.DB
}

// NewPromoRevisionRepository membuat implementasi PromoRevisionRepository berbasis PostgreSQL/GORM.
func NewPromoRevisionRepository(db *gorm.DB) domain.PromoRevisionRepository {
	return &promoRevisionRepository{db: db}
}

func (r *promoRevisionRepository) Create(ctx context.Context, rev *domain.PromoRevision) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(rev).Error
}

func (r *promoRevisionRepository) ListByPromoID(ctx context.Context, promoID string) ([]*domain.PromoRevision, error) {
	db := database.GetDB(ctx, r.db)
	var revs []*domain.PromoRevision
	err := db.WithContext(ctx).
		Where("promo_id = ?", promoID).
		Order("revision DESC").
		Find(&revs).Error
	return revs, err
}

func (r *promoRevisionRepository) ListByPackageID(ctx context.Context, packageID string) ([]*domain.PromoRevision, error) {
	db := database.GetDB(ctx, r.db)
	var revs []*domain.PromoRevision
	err := db.WithContext(ctx).
		Where("package_id = ?", packageID).
		Order("revision DESC").
		Find(&revs).Error
	return revs, err
}

func (r *promoRevisionRepository) ResolveForOutletVersion(ctx context.Context, promoID, outletID string, masterVersion int64) (*domain.PromoRevision, error) {
	return r.resolveRevision(ctx, "promo_id", promoID, outletID, masterVersion)
}

func (r *promoRevisionRepository) ResolvePackageForOutletVersion(ctx context.Context, packageID, outletID string, masterVersion int64) (*domain.PromoRevision, error) {
	return r.resolveRevision(ctx, "package_id", packageID, outletID, masterVersion)
}

func (r *promoRevisionRepository) resolveRevision(ctx context.Context, col, targetID, outletID string, masterVersion int64) (*domain.PromoRevision, error) {
	db := database.GetDB(ctx, r.db)
	var rev domain.PromoRevision
	err := db.WithContext(ctx).
		Where(col+" = ? AND (outlet_versions ? ?) AND (outlet_versions->>?)::bigint <= ?", targetID, outletID, outletID, masterVersion).
		Order("revision DESC").
		First(&rev).Error
	if err != nil {
		return nil, err
	}
	return &rev, nil
}

/* ── Transaction Promo Repository ────────────────────────────────────────── */

type transactionPromoRepository struct {
	db *gorm.DB
}

// NewTransactionPromoRepository membuat implementasi TransactionPromoRepository berbasis PostgreSQL/GORM.
func NewTransactionPromoRepository(db *gorm.DB) domain.TransactionPromoRepository {
	return &transactionPromoRepository{db: db}
}

func (r *transactionPromoRepository) SaveBatch(ctx context.Context, promos []*domain.TransactionPromo) error {
	if len(promos) == 0 {
		return nil
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "id"}},
		DoNothing: true,
	}).Create(&promos).Error
}

func (r *transactionPromoRepository) ListByTransactionID(ctx context.Context, txID string) ([]*domain.TransactionPromo, error) {
	db := database.GetDB(ctx, r.db)
	var out []*domain.TransactionPromo
	err := db.WithContext(ctx).
		Where("transaction_id = ?", txID).
		Order("created_at ASC").
		Find(&out).Error
	return out, err
}
