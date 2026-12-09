package service

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/pkg/utils"
)

type PosPaymentService interface {
	CreateQRISIntent(ctx context.Context, businessID, outletID string, req *domain.CreatePosQRISRequest) (*domain.PosQRISIntentDTO, error)
	GetQRISIntentStatus(ctx context.Context, businessID, outletID, intentID string) (*domain.PosQRISIntentDTO, error)
	CancelQRISIntent(ctx context.Context, businessID, outletID, intentID string) (*domain.PosQRISIntentDTO, error)
	HandlePOSQRISWebhook(ctx context.Context, businessID, outletID, intentID string, payload *domain.PaymentHubWebhookPayload) error
}

type posPaymentService struct {
	intentRepo      domain.PosPaymentIntentRepository
	pgRepo          domain.PaymentGatewayRepository
	router          domain.PaymentHubRouter
	businessManager *database.BusinessDBManager
}

func NewPosPaymentService(
	intentRepo domain.PosPaymentIntentRepository,
	pgRepo domain.PaymentGatewayRepository,
	router domain.PaymentHubRouter,
	businessManager *database.BusinessDBManager,
) PosPaymentService {
	return &posPaymentService{
		intentRepo:      intentRepo,
		pgRepo:          pgRepo,
		router:          router,
		businessManager: businessManager,
	}
}

func toPosQRISIntentDTO(intent *domain.PosPaymentIntent) *domain.PosQRISIntentDTO {
	return &domain.PosQRISIntentDTO{
		ID:               intent.ID,
		OutletID:         intent.OutletID,
		ShiftID:          intent.ShiftID,
		TransactionID:    intent.TransactionID,
		Provider:         intent.Provider,
		GatewayReference: intent.GatewayReference,
		AmountMinor:      intent.AmountMinor,
		QRPayload:        intent.QRPayload,
		QRImageURL:       intent.QRImageURL,
		Status:           intent.Status,
		ExpiresAt:        intent.ExpiresAt,
		PaidAt:           intent.PaidAt,
	}
}

func (s *posPaymentService) CreateQRISIntent(
	ctx context.Context,
	businessID, outletID string,
	req *domain.CreatePosQRISRequest,
) (*domain.PosQRISIntentDTO, error) {
	if strings.TrimSpace(businessID) == "" || strings.TrimSpace(outletID) == "" {
		return nil, errors.New("kredensial bisnis atau outlet tidak valid")
	}
	if req == nil || req.AmountMinor < 100 {
		return nil, errors.New("nominal QRIS tidak valid: minimal Rp 1 (100 sen)")
	}
	if s.router == nil {
		return nil, domain.ErrPaymentGatewayNotConfigured
	}

	var txID *string
	if req.TransactionID != nil {
		if trimmed := strings.TrimSpace(*req.TransactionID); trimmed != "" {
			txID = &trimmed
			if existing, gErr := s.intentRepo.GetActiveIntentByTransactionID(ctx, outletID, trimmed); gErr == nil && existing != nil {
				if existing.Status == domain.PosPaymentStatusPaid {
					return toPosQRISIntentDTO(existing), nil
				}
				if existing.Status == domain.PosPaymentStatusPending {
					if existing.ExpiresAt.IsZero() || existing.ExpiresAt.After(time.Now()) {
						return toPosQRISIntentDTO(existing), nil
					}
					_, _ = s.intentRepo.UpdateIntentStatusFrom(ctx, existing.ID, domain.PosPaymentStatusPending, domain.PosPaymentStatusExpired, nil)
				}
			}
		}
	}

	expiryMinutes := req.ExpiryMinutes
	if expiryMinutes <= 0 {
		expiryMinutes = 15
	}
	if expiryMinutes > 60 {
		expiryMinutes = 60
	}

	intentID := utils.NewUUID()
	qrisResp, err := s.router.GenerateDynamicQRIS(ctx, &domain.QRISRequest{
		TransactionID: intentID,
		BusinessID:    businessID,
		OutletID:      outletID,
		AmountMinor:   req.AmountMinor,
		ExpiryMinutes: expiryMinutes,
		EntityType:    domain.WebhookEntityPosQRIS,
		EntityID:      intentID,
		Metadata: map[string]string{
			"type":        "pos_qris",
			"business_id": businessID,
			"outlet_id":   outletID,
			"intent_id":   intentID,
		},
	})
	if err != nil {
		return nil, err
	}

	gwRef := strings.TrimSpace(qrisResp.GatewayReference)
	if gwRef == "" {
		gwRef = strings.TrimSpace(qrisResp.TransactionID)
	}
	if gwRef == "" {
		gwRef = intentID
	}

	expiresAt := qrisResp.ExpiredAt
	if expiresAt.IsZero() {
		expiresAt = time.Now().Add(time.Duration(expiryMinutes) * time.Minute)
	}

	intent := &domain.PosPaymentIntent{
		ID:               intentID,
		OutletID:         outletID,
		ShiftID:          req.ShiftID,
		TransactionID:    txID,
		GatewayConfigID:  qrisResp.GatewayConfigID,
		Provider:         qrisResp.Provider,
		GatewayReference: gwRef,
		AmountMinor:      req.AmountMinor,
		QRPayload:        qrisResp.QRPayload,
		QRImageURL:       qrisResp.QRImageURL,
		Status:           domain.PosPaymentStatusPending,
		ExpiresAt:        expiresAt,
	}

	if err := s.intentRepo.CreateIntent(ctx, intent); err != nil {
		if txID != nil && strings.Contains(err.Error(), "uq_pos_payment_intents_active_tx") {
			if existing, gErr := s.intentRepo.GetActiveIntentByTransactionID(ctx, outletID, *txID); gErr == nil && existing != nil {
				return toPosQRISIntentDTO(existing), nil
			}
		}
		return nil, fmt.Errorf("gagal menyimpan intent QRIS POS: %w", err)
	}

	return toPosQRISIntentDTO(intent), nil
}

func (s *posPaymentService) GetQRISIntentStatus(
	ctx context.Context,
	_, outletID, intentID string,
) (*domain.PosQRISIntentDTO, error) {
	intent, err := s.intentRepo.GetIntentByID(ctx, outletID, intentID)
	if err != nil {
		return nil, err
	}

	if intent.Status == domain.PosPaymentStatusPending {
		var liveStatus string
		if s.router != nil && intent.GatewayReference != "" {
			if st, sErr := s.router.CheckPaymentStatusWithConfig(ctx, intent.GatewayConfigID, intent.GatewayReference); sErr == nil && st != nil {
				liveStatus = st.Status
			}
		}

		switch liveStatus {
		case domain.PosPaymentStatusPaid:
			now := time.Now()
			if rows, uErr := s.intentRepo.UpdateIntentStatusFrom(ctx, intent.ID, domain.PosPaymentStatusPending, domain.PosPaymentStatusPaid, &now); uErr == nil {
				if rows > 0 {
					intent.Status = domain.PosPaymentStatusPaid
					intent.PaidAt = &now
					if s.pgRepo != nil {
						_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, intent.GatewayReference, domain.PosPaymentStatusPaid)
					}
				} else if fresh, rErr := s.intentRepo.GetIntentByID(ctx, outletID, intentID); rErr == nil && fresh != nil {
					intent = fresh
				}
			}
		case domain.PosPaymentStatusExpired, domain.PosPaymentStatusCancelled:
			if rows, uErr := s.intentRepo.UpdateIntentStatusFrom(ctx, intent.ID, domain.PosPaymentStatusPending, liveStatus, nil); uErr == nil {
				if rows > 0 {
					intent.Status = liveStatus
					if s.pgRepo != nil {
						_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, intent.GatewayReference, liveStatus)
					}
				} else if fresh, rErr := s.intentRepo.GetIntentByID(ctx, outletID, intentID); rErr == nil && fresh != nil {
					intent = fresh
				}
			}
		default:
			if !intent.ExpiresAt.IsZero() && time.Now().After(intent.ExpiresAt) {
				if rows, uErr := s.intentRepo.UpdateIntentStatusFrom(ctx, intent.ID, domain.PosPaymentStatusPending, domain.PosPaymentStatusExpired, nil); uErr == nil {
					if rows > 0 {
						intent.Status = domain.PosPaymentStatusExpired
						if s.pgRepo != nil {
							_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, intent.GatewayReference, domain.PosPaymentStatusExpired)
						}
					} else if fresh, rErr := s.intentRepo.GetIntentByID(ctx, outletID, intentID); rErr == nil && fresh != nil {
						intent = fresh
					}
				}
			}
		}
	}

	return toPosQRISIntentDTO(intent), nil
}

func (s *posPaymentService) CancelQRISIntent(
	ctx context.Context,
	_, outletID, intentID string,
) (*domain.PosQRISIntentDTO, error) {
	intent, err := s.intentRepo.GetIntentByID(ctx, outletID, intentID)
	if err != nil {
		return nil, err
	}
	if intent.Status == domain.PosPaymentStatusPaid {
		return nil, errors.New("pembayaran QRIS sudah lunas dan tidak dapat dibatalkan")
	}
	if intent.Status == domain.PosPaymentStatusCancelled {
		return toPosQRISIntentDTO(intent), nil
	}

	if intent.Status == domain.PosPaymentStatusPending && s.router != nil && intent.GatewayReference != "" {
		if cErr := s.router.CancelPaymentWithConfig(ctx, intent.GatewayConfigID, intent.GatewayReference); cErr != nil {
			// Verify whether the payment was actually settled right before cancel.
			if st, sErr := s.router.CheckPaymentStatusWithConfig(ctx, intent.GatewayConfigID, intent.GatewayReference); sErr == nil && st != nil && st.Status == domain.PosPaymentStatusPaid {
				now := time.Now()
				if rows, uErr := s.intentRepo.UpdateIntentStatusFrom(ctx, intent.ID, domain.PosPaymentStatusPending, domain.PosPaymentStatusPaid, &now); uErr == nil && rows > 0 && s.pgRepo != nil {
					_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, intent.GatewayReference, domain.PosPaymentStatusPaid)
				}
				return nil, errors.New("pembayaran QRIS sudah lunas dan tidak dapat dibatalkan")
			}
		}
	}

	rows, err := s.intentRepo.UpdateIntentStatusFrom(ctx, intent.ID, domain.PosPaymentStatusPending, domain.PosPaymentStatusCancelled, nil)
	if err != nil {
		return nil, err
	}
	if rows == 0 {
		if fresh, rErr := s.intentRepo.GetIntentByID(ctx, outletID, intentID); rErr == nil && fresh != nil {
			if fresh.Status == domain.PosPaymentStatusPaid {
				return nil, errors.New("pembayaran QRIS sudah lunas dan tidak dapat dibatalkan")
			}
			return toPosQRISIntentDTO(fresh), nil
		}
		return toPosQRISIntentDTO(intent), nil
	}
	intent.Status = domain.PosPaymentStatusCancelled
	if s.pgRepo != nil && intent.GatewayReference != "" {
		_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, intent.GatewayReference, domain.PosPaymentStatusCancelled)
	}

	return toPosQRISIntentDTO(intent), nil
}

func (s *posPaymentService) HandlePOSQRISWebhook(
	ctx context.Context,
	businessID, outletID, intentID string,
	payload *domain.PaymentHubWebhookPayload,
) error {
	if payload == nil {
		return errors.New("payload webhook tidak boleh nil")
	}
	tenantCtx := ctx
	if s.businessManager != nil && strings.TrimSpace(businessID) != "" {
		tenantDB, err := s.businessManager.GetBusinessDB(ctx, businessID)
		if err != nil {
			return err
		}
		tenantCtx = context.WithValue(ctx, database.BusinessDBKey, tenantDB)
	}

	var (
		intent *domain.PosPaymentIntent
		err    error
	)
	if strings.TrimSpace(intentID) != "" {
		intent, err = s.intentRepo.GetIntentByID(tenantCtx, outletID, intentID)
	}
	if err != nil || intent == nil {
		intent, err = s.intentRepo.GetIntentByGatewayRef(tenantCtx, payload.ReferenceID)
	}
	if err != nil {
		return err
	}

	if intent.Status == domain.PosPaymentStatusPaid {
		if s.pgRepo != nil {
			_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, intent.GatewayReference, domain.PosPaymentStatusPaid)
		}
		return nil
	}

	switch payload.Event {
	case "payment.settled":
		if payload.AmountMinor > 0 && payload.AmountMinor != intent.AmountMinor {
			return fmt.Errorf("nominal pembayaran webhook (%d sen) tidak cocok dengan intent QRIS (%d sen)", payload.AmountMinor, intent.AmountMinor)
		}
		now := time.Now()
		rows, uErr := s.intentRepo.UpdateIntentStatusFrom(tenantCtx, intent.ID, domain.PosPaymentStatusPending, domain.PosPaymentStatusPaid, &now)
		if uErr != nil {
			return uErr
		}
		if rows > 0 && s.pgRepo != nil {
			_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, intent.GatewayReference, domain.PosPaymentStatusPaid)
		}
	case "payment.expired":
		rows, uErr := s.intentRepo.UpdateIntentStatusFrom(tenantCtx, intent.ID, domain.PosPaymentStatusPending, domain.PosPaymentStatusExpired, nil)
		if uErr != nil {
			return uErr
		}
		if rows > 0 && s.pgRepo != nil {
			_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, intent.GatewayReference, domain.PosPaymentStatusExpired)
		}
	}

	return nil
}
