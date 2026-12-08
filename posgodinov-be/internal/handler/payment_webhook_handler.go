package handler

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/logger"
	"posgodinov-backend/pkg/response"
)

type PaymentWebhookHandler struct {
	router        domain.PaymentHubRouter
	pgRepo        domain.PaymentGatewayRepository
	landlordSvc   service.LandlordService
	menuOrderSvc  domain.MenuOrderService
	posPaymentSvc service.PosPaymentService
	pgSvc         service.PaymentGatewayService
}

func NewPaymentWebhookHandler(
	router domain.PaymentHubRouter,
	pgRepo domain.PaymentGatewayRepository,
	landlordSvc service.LandlordService,
	menuOrderSvc domain.MenuOrderService,
	posPaymentSvc service.PosPaymentService,
	pgSvcs ...service.PaymentGatewayService,
) *PaymentWebhookHandler {
	var pgSvc service.PaymentGatewayService
	if len(pgSvcs) > 0 {
		pgSvc = pgSvcs[0]
	}
	return &PaymentWebhookHandler{
		router:        router,
		pgRepo:        pgRepo,
		landlordSvc:   landlordSvc,
		menuOrderSvc:  menuOrderSvc,
		posPaymentSvc: posPaymentSvc,
		pgSvc:         pgSvc,
	}
}

func (h *PaymentWebhookHandler) HandleWebhook(w http.ResponseWriter, r *http.Request) {
	configID := strings.TrimSpace(r.PathValue("config_id"))
	if configID == "" {
		response.Error(w, http.StatusNotFound, "Konfigurasi gateway tidak ditemukan", nil)
		return
	}

	payload, err := h.router.VerifyWebhookForConfig(r.Context(), configID, r)
	if err != nil {
		if errors.Is(err, domain.ErrPaymentGatewayNotFound) {
			response.Error(w, http.StatusNotFound, "Konfigurasi payment gateway tidak ditemukan", nil)
			return
		}
		logger.Warn("payment webhook signature verification failed", "config_id", configID, "error", err)
		response.Error(w, http.StatusUnauthorized, "Verifikasi signature webhook gagal", nil)
		return
	}

	if payload.Event == "account.updated" {
		var syncErr error
		if h.pgSvc != nil {
			syncErr = h.pgSvc.SyncXenditAccountWebhookStatus(r.Context(), payload.ReferenceID, payload.RawStatus)
		} else if h.pgRepo != nil && payload.ReferenceID != "" && payload.RawStatus != "" {
			syncErr = h.pgRepo.UpdateBusinessXenditStatusBySubAccountID(r.Context(), payload.ReferenceID, payload.RawStatus, time.Now())
		}
		if syncErr != nil {
			logger.Error("xendit account webhook sync failed", "sub_account_id", payload.ReferenceID, "status", payload.RawStatus, "error", syncErr)
			response.Error(w, http.StatusInternalServerError, "Gagal memperbarui status akun Xendit", nil)
			return
		}
		response.Success(w, http.StatusOK, "Webhook status akun Xendit berhasil diproses", nil)
		return
	}

	route, err := h.pgRepo.GetWebhookRouteByRef(r.Context(), payload.ReferenceID)
	if (err != nil || route == nil) && payload.ExternalID != "" && payload.ExternalID != payload.ReferenceID {
		route, err = h.pgRepo.GetWebhookRouteByRef(r.Context(), payload.ExternalID)
	}
	if err != nil || route == nil {
		logger.Warn("payment webhook route not found; acknowledging", "config_id", configID, "reference_id", payload.ReferenceID, "external_id", payload.ExternalID)
		response.Success(w, http.StatusOK, "Webhook diterima", nil)
		return
	}

	if route.GatewayConfigID != "" && route.GatewayConfigID != configID {
		logger.Warn("payment webhook config mismatch", "route_config_id", route.GatewayConfigID, "path_config_id", configID, "reference_id", payload.ReferenceID)
		response.Error(w, http.StatusUnauthorized, "Konfigurasi gateway webhook tidak cocok", nil)
		return
	}

	var dispatchErr error
	switch route.EntityType {
	case domain.WebhookEntitySubscriptionInvoice:
		if h.landlordSvc != nil {
			dispatchErr = h.landlordSvc.HandleVerifiedSubscriptionWebhook(r.Context(), payload)
		}
	case domain.WebhookEntityMenuOrder:
		if h.menuOrderSvc != nil {
			bizID := ""
			if route.BusinessID != nil {
				bizID = *route.BusinessID
			}
			dispatchErr = h.menuOrderSvc.HandleVerifiedMenuPaymentWebhook(r.Context(), bizID, payload)
		}
	case domain.WebhookEntityPosQRIS:
		if h.posPaymentSvc != nil {
			bizID := ""
			if route.BusinessID != nil {
				bizID = *route.BusinessID
			}
			outletID := ""
			if route.OutletID != nil {
				outletID = *route.OutletID
			}
			dispatchErr = h.posPaymentSvc.HandlePOSQRISWebhook(r.Context(), bizID, outletID, route.EntityID, payload)
		}
	default:
		logger.Warn("unknown webhook route entity type", "entity_type", route.EntityType, "reference_id", payload.ReferenceID)
	}

	if dispatchErr != nil {
		logger.Error("payment webhook dispatch failed", "entity_type", route.EntityType, "entity_id", route.EntityID, "error", dispatchErr)
		statusCode := http.StatusInternalServerError
		if strings.Contains(dispatchErr.Error(), "tidak cocok") {
			statusCode = http.StatusBadRequest
		}
		response.Error(w, statusCode, dispatchErr.Error(), nil)
		return
	}

	switch payload.Event {
	case "payment.settled":
		_ = h.pgRepo.UpdateWebhookRouteStatus(r.Context(), route.GatewayReference, "PAID")
	case "payment.expired":
		_ = h.pgRepo.UpdateWebhookRouteStatus(r.Context(), route.GatewayReference, "EXPIRED")
	}

	response.Success(w, http.StatusOK, "Webhook pembayaran berhasil diproses", nil)
}
