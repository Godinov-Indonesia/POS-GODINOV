package repository

import (
	"context"
	"errors"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/pkg/utils"
)

type postgresPaymentGatewayRepository struct {
	db *gorm.DB
}

// NewPaymentGatewayRepository creates a Landlord DB repository for dynamic payment gateways and webhook routes.
// Always uses the Landlord connection directly so calls from tenant-scoped contexts never query a tenant DB.
func NewPaymentGatewayRepository(db *gorm.DB) domain.PaymentGatewayRepository {
	return &postgresPaymentGatewayRepository{db: db}
}

func (r *postgresPaymentGatewayRepository) ListPlatformConfigs(ctx context.Context, scope string) ([]*domain.PaymentGatewayConfig, error) {
	q := r.db.WithContext(ctx).Where("owner_type = ?", domain.PaymentOwnerPlatform)
	if trimmed := strings.TrimSpace(scope); trimmed != "" {
		q = q.Where("scope = ?", trimmed)
	}
	var rows []*domain.PaymentGatewayConfig
	if err := q.Order("scope ASC, is_active DESC, created_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *postgresPaymentGatewayRepository) GetConfigByID(ctx context.Context, id string, includeDeleted bool) (*domain.PaymentGatewayConfig, error) {
	q := r.db.WithContext(ctx)
	if includeDeleted {
		q = q.Unscoped()
	}
	var cfg domain.PaymentGatewayConfig
	if err := q.Where("id = ?", id).First(&cfg).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, domain.ErrPaymentGatewayNotFound
		}
		return nil, err
	}
	return &cfg, nil
}

func (r *postgresPaymentGatewayRepository) GetActivePlatformConfig(ctx context.Context, scope string) (*domain.PaymentGatewayConfig, error) {
	var cfg domain.PaymentGatewayConfig
	err := r.db.WithContext(ctx).
		Where("owner_type = ? AND scope = ? AND is_active = ?", domain.PaymentOwnerPlatform, scope, true).
		First(&cfg).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, domain.ErrPaymentGatewayNotConfigured
		}
		return nil, err
	}
	return &cfg, nil
}

func (r *postgresPaymentGatewayRepository) CreateConfig(ctx context.Context, cfg *domain.PaymentGatewayConfig) error {
	if cfg.ID == "" {
		cfg.ID = utils.NewUUID()
	}
	if cfg.OwnerType == "" {
		cfg.OwnerType = domain.PaymentOwnerPlatform
	}
	if len(cfg.CredentialsHint) == 0 {
		cfg.CredentialsHint = domain.JSONB("{}")
	}
	now := time.Now()
	if cfg.CreatedAt.IsZero() {
		cfg.CreatedAt = now
	}
	cfg.UpdatedAt = now
	return r.db.WithContext(ctx).Create(cfg).Error
}

func (r *postgresPaymentGatewayRepository) UpdateConfig(ctx context.Context, cfg *domain.PaymentGatewayConfig) error {
	now := time.Now()
	cfg.UpdatedAt = now
	updates := map[string]any{
		"name":                  cfg.Name,
		"environment":           cfg.Environment,
		"credentials_encrypted": cfg.CredentialsEncrypted,
		"credentials_hint":      cfg.CredentialsHint,
		"last_tested_at":        cfg.LastTestedAt,
		"last_test_status":      cfg.LastTestStatus,
		"last_test_error":       cfg.LastTestError,
		"updated_by":            cfg.UpdatedBy,
		"updated_at":            now,
	}
	res := r.db.WithContext(ctx).Model(&domain.PaymentGatewayConfig{}).Where("id = ?", cfg.ID).Updates(updates)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrPaymentGatewayNotFound
	}
	return nil
}

func (r *postgresPaymentGatewayRepository) UpdateTestResult(ctx context.Context, id, status string, errMsg *string, testedAt time.Time) error {
	res := r.db.WithContext(ctx).Model(&domain.PaymentGatewayConfig{}).
		Where("id = ?", id).
		Updates(map[string]any{
			"last_tested_at":   testedAt,
			"last_test_status": status,
			"last_test_error":  errMsg,
			"updated_at":       time.Now(),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrPaymentGatewayNotFound
	}
	return nil
}

func (r *postgresPaymentGatewayRepository) ActivateConfig(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var target domain.PaymentGatewayConfig
		if err := tx.Where("id = ?", id).First(&target).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return domain.ErrPaymentGatewayNotFound
			}
			return err
		}

		now := time.Now()
		deactQuery := tx.Model(&domain.PaymentGatewayConfig{}).
			Where("owner_type = ? AND scope = ? AND is_active = ? AND id <> ?", target.OwnerType, target.Scope, true, target.ID)
		if target.OwnerType == domain.PaymentOwnerBusiness {
			deactQuery = deactQuery.Where("business_id = ?", target.BusinessID)
		}
		if err := deactQuery.Updates(map[string]any{
			"is_active":  false,
			"updated_at": now,
		}).Error; err != nil {
			return err
		}

		return tx.Model(&domain.PaymentGatewayConfig{}).
			Where("id = ?", target.ID).
			Updates(map[string]any{
				"is_active":  true,
				"updated_at": now,
			}).Error
	})
}

func (r *postgresPaymentGatewayRepository) DeactivateConfig(ctx context.Context, id string) error {
	res := r.db.WithContext(ctx).Model(&domain.PaymentGatewayConfig{}).
		Where("id = ?", id).
		Updates(map[string]any{
			"is_active":  false,
			"updated_at": time.Now(),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrPaymentGatewayNotFound
	}
	return nil
}

func (r *postgresPaymentGatewayRepository) SoftDeleteConfig(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var target domain.PaymentGatewayConfig
		if err := tx.Where("id = ?", id).First(&target).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return domain.ErrPaymentGatewayNotFound
			}
			return err
		}
		if target.IsActive {
			return domain.ErrPaymentGatewayActiveDelete
		}
		return tx.Where("id = ?", id).Delete(&domain.PaymentGatewayConfig{}).Error
	})
}

func (r *postgresPaymentGatewayRepository) UpsertWebhookRoute(ctx context.Context, route *domain.PaymentWebhookRoute) error {
	if route.ID == "" {
		route.ID = utils.NewUUID()
	}
	now := time.Now()
	if route.CreatedAt.IsZero() {
		route.CreatedAt = now
	}
	route.UpdatedAt = now
	if route.Status == "" {
		route.Status = "PENDING"
	}

	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "gateway_reference"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"external_id",
			"gateway_config_id",
			"scope",
			"entity_type",
			"entity_id",
			"business_id",
			"outlet_id",
			"expected_amount_minor",
			"status",
			"updated_at",
		}),
	}).Create(route).Error
}

func (r *postgresPaymentGatewayRepository) GetWebhookRouteByRef(ctx context.Context, ref string) (*domain.PaymentWebhookRoute, error) {
	var route domain.PaymentWebhookRoute
	err := r.db.WithContext(ctx).
		Where("gateway_reference = ? OR external_id = ?", ref, ref).
		Order("created_at DESC").
		First(&route).Error
	if err != nil {
		return nil, err
	}
	return &route, nil
}

func (r *postgresPaymentGatewayRepository) UpdateWebhookRouteStatus(ctx context.Context, gatewayRef, status string) error {
	return r.db.WithContext(ctx).Model(&domain.PaymentWebhookRoute{}).
		Where("(gateway_reference = ? OR external_id = ?) AND status = ?", gatewayRef, gatewayRef, "PENDING").
		Updates(map[string]any{
			"status":     status,
			"updated_at": time.Now(),
		}).Error
}

func (r *postgresPaymentGatewayRepository) UpdateBusinessPaymentConfig(ctx context.Context, businessID, mode string, subAccountID *string) error {
	var cleanSub *string
	if subAccountID != nil {
		if trimmed := strings.TrimSpace(*subAccountID); trimmed != "" {
			cleanSub = &trimmed
		}
	}
	res := r.db.WithContext(ctx).Table("businesses").
		Where("id = ? AND is_deleted = ?", businessID, false).
		Updates(map[string]any{
			"merchant_payment_mode": mode,
			"xendit_sub_account_id": cleanSub,
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return errors.New("bisnis tidak ditemukan")
	}
	return nil
}

func (r *postgresPaymentGatewayRepository) GetBusinessPaymentConfig(ctx context.Context, businessID string) (*domain.BusinessPaymentConfig, error) {
	var row struct {
		ID                  string     `gorm:"column:id"`
		Name                string     `gorm:"column:name"`
		Email               string     `gorm:"column:email"`
		MerchantPaymentMode string     `gorm:"column:merchant_payment_mode"`
		XenditSubAccountID  *string    `gorm:"column:xendit_sub_account_id"`
		XenditAccountType   string     `gorm:"column:xendit_account_type"`
		XenditAccountStatus *string    `gorm:"column:xendit_account_status"`
		XenditAccountEmail  *string    `gorm:"column:xendit_account_email"`
		XenditInvitedAt     *time.Time `gorm:"column:xendit_invited_at"`
		XenditSyncedAt      *time.Time `gorm:"column:xendit_synced_at"`
	}
	err := r.db.WithContext(ctx).Table("businesses").
		Select("id, name, email, merchant_payment_mode, xendit_sub_account_id, xendit_account_type, xendit_account_status, xendit_account_email, xendit_invited_at, xendit_synced_at").
		Where("id = ? AND is_deleted = ?", businessID, false).
		First(&row).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("bisnis tidak ditemukan")
		}
		return nil, err
	}
	mode := row.MerchantPaymentMode
	if mode == "" {
		mode = domain.MerchantPaymentModePlatformManaged
	}
	acctType := row.XenditAccountType
	if acctType == "" {
		acctType = domain.XenditAccountTypeManaged
	}
	return &domain.BusinessPaymentConfig{
		BusinessID:          row.ID,
		BusinessName:        row.Name,
		BusinessEmail:       row.Email,
		MerchantPaymentMode: mode,
		XenditSubAccountID:  row.XenditSubAccountID,
		XenditAccountType:   acctType,
		XenditAccountStatus: row.XenditAccountStatus,
		XenditAccountEmail:  row.XenditAccountEmail,
		XenditInvitedAt:     row.XenditInvitedAt,
		XenditSyncedAt:      row.XenditSyncedAt,
	}, nil
}

func (r *postgresPaymentGatewayRepository) SaveBusinessXenditManagedAccount(
	ctx context.Context,
	businessID, accountID, accountType, status, email string,
	invitedAt, syncedAt time.Time,
) error {
	cleanID := strings.TrimSpace(accountID)
	cleanType := strings.ToUpper(strings.TrimSpace(accountType))
	if cleanType == "" {
		cleanType = domain.XenditAccountTypeManaged
	}
	cleanStatus := strings.ToUpper(strings.TrimSpace(status))
	cleanEmail := strings.TrimSpace(email)

	res := r.db.WithContext(ctx).Table("businesses").
		Where("id = ? AND is_deleted = ?", businessID, false).
		Updates(map[string]any{
			"xendit_sub_account_id": cleanID,
			"xendit_account_type":   cleanType,
			"xendit_account_status": cleanStatus,
			"xendit_account_email":  cleanEmail,
			"xendit_invited_at":     invitedAt,
			"xendit_synced_at":      syncedAt,
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return errors.New("bisnis tidak ditemukan")
	}
	return nil
}

func (r *postgresPaymentGatewayRepository) UpdateBusinessXenditStatusBySubAccountID(
	ctx context.Context,
	subAccountID, status string,
	syncedAt time.Time,
) error {
	cleanID := strings.TrimSpace(subAccountID)
	cleanStatus := strings.ToUpper(strings.TrimSpace(status))
	if cleanID == "" || cleanStatus == "" {
		return nil
	}
	return r.db.WithContext(ctx).Table("businesses").
		Where("xendit_sub_account_id = ? AND is_deleted = ?", cleanID, false).
		Updates(map[string]any{
			"xendit_account_status": cleanStatus,
			"xendit_synced_at":      syncedAt,
		}).Error
}

// ── Tenant DB Repository: POS Dynamic QRIS Intents ───────────────────────────

type postgresPosPaymentIntentRepository struct {
	db *gorm.DB
}

func NewPosPaymentIntentRepository(db *gorm.DB) domain.PosPaymentIntentRepository {
	return &postgresPosPaymentIntentRepository{db: db}
}

func (r *postgresPosPaymentIntentRepository) CreateIntent(ctx context.Context, intent *domain.PosPaymentIntent) error {
	if intent.ID == "" {
		intent.ID = utils.NewUUID()
	}
	now := time.Now()
	if intent.CreatedAt.IsZero() {
		intent.CreatedAt = now
	}
	intent.UpdatedAt = now
	if intent.Status == "" {
		intent.Status = domain.PosPaymentStatusPending
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(intent).Error
}

func (r *postgresPosPaymentIntentRepository) GetIntentByID(ctx context.Context, outletID, id string) (*domain.PosPaymentIntent, error) {
	db := database.GetDB(ctx, r.db)
	q := db.WithContext(ctx).Where("id = ?", id)
	if strings.TrimSpace(outletID) != "" {
		q = q.Where("outlet_id = ?", outletID)
	}
	var intent domain.PosPaymentIntent
	if err := q.First(&intent).Error; err != nil {
		return nil, err
	}
	return &intent, nil
}

func (r *postgresPosPaymentIntentRepository) GetIntentByGatewayRef(ctx context.Context, gatewayRef string) (*domain.PosPaymentIntent, error) {
	db := database.GetDB(ctx, r.db)
	var intent domain.PosPaymentIntent
	if err := db.WithContext(ctx).Where("gateway_reference = ?", gatewayRef).First(&intent).Error; err != nil {
		return nil, err
	}
	return &intent, nil
}

func (r *postgresPosPaymentIntentRepository) GetActiveIntentByTransactionID(ctx context.Context, outletID, transactionID string) (*domain.PosPaymentIntent, error) {
	db := database.GetDB(ctx, r.db)
	var intent domain.PosPaymentIntent
	err := db.WithContext(ctx).
		Where("outlet_id = ? AND transaction_id = ? AND status IN (?, ?)",
			outletID, transactionID, domain.PosPaymentStatusPending, domain.PosPaymentStatusPaid).
		Order("created_at DESC").
		Limit(1).
		First(&intent).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &intent, nil
}

func (r *postgresPosPaymentIntentRepository) UpdateIntentStatus(ctx context.Context, id, status string, paidAt *time.Time) error {
	db := database.GetDB(ctx, r.db)
	updates := map[string]any{
		"status":     status,
		"updated_at": time.Now(),
	}
	if paidAt != nil {
		updates["paid_at"] = paidAt
	}
	res := db.WithContext(ctx).Model(&domain.PosPaymentIntent{}).Where("id = ?", id).Updates(updates)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *postgresPosPaymentIntentRepository) UpdateIntentStatusFrom(ctx context.Context, id, expectedStatus, newStatus string, paidAt *time.Time) (int64, error) {
	db := database.GetDB(ctx, r.db)
	updates := map[string]any{
		"status":     newStatus,
		"updated_at": time.Now(),
	}
	if paidAt != nil {
		updates["paid_at"] = paidAt
	}
	res := db.WithContext(ctx).Model(&domain.PosPaymentIntent{}).
		Where("id = ? AND status = ?", id, expectedStatus).
		Updates(updates)
	return res.RowsAffected, res.Error
}
