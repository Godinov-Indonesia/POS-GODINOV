package payment

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"posgodinov-backend/internal/domain"
)

const (
	defaultXenditBaseURL = "https://api.xendit.co"
	xenditQRAPIVersion   = "2022-07-31"
)

// XenditDriver executes real Xendit API v2 / QR Codes (2022-07-31) calls and verifies webhook callback tokens.
type XenditDriver struct {
	httpClient *http.Client
	baseURL    string
}

func NewXenditDriver(client *http.Client, baseURL string) *XenditDriver {
	base := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	if base == "" {
		base = defaultXenditBaseURL
	}
	return &XenditDriver{
		httpClient: ensureHTTPClient(client),
		baseURL:    base,
	}
}

var _ ProviderDriver = (*XenditDriver)(nil)

// ValidateXenditCredentials enforces Xendit secret key prefix alignment with SANDBOX/PRODUCTION environment.
func ValidateXenditCredentials(env string, creds *domain.PaymentGatewayCredentials) error {
	if creds == nil {
		return fmt.Errorf("%w: kredensial Xendit wajib diisi", domain.ErrPaymentGatewayInvalidInput)
	}
	secretKey := strings.TrimSpace(creds.SecretKey)
	if secretKey == "" {
		return fmt.Errorf("%w: secret_key Xendit wajib diisi", domain.ErrPaymentGatewayInvalidInput)
	}
	switch strings.ToUpper(strings.TrimSpace(env)) {
	case domain.PaymentEnvSandbox:
		if !strings.HasPrefix(secretKey, "xnd_development_") {
			return fmt.Errorf("%w: secret_key Xendit SANDBOX harus diawali 'xnd_development_'", domain.ErrPaymentGatewayInvalidInput)
		}
	case domain.PaymentEnvProduction:
		if !strings.HasPrefix(secretKey, "xnd_production_") {
			return fmt.Errorf("%w: secret_key Xendit PRODUCTION harus diawali 'xnd_production_'", domain.ErrPaymentGatewayInvalidInput)
		}
	default:
		return fmt.Errorf("%w: environment %q tidak valid", domain.ErrPaymentGatewayInvalidInput, env)
	}
	return nil
}

type xenditErrorResp struct {
	ErrorCode string `json:"error_code"`
	Message   string `json:"message"`
}

func formatXenditErr(statusCode int, raw []byte) error {
	var e xenditErrorResp
	if json.Unmarshal(raw, &e) == nil && (e.ErrorCode != "" || e.Message != "") {
		return fmt.Errorf("Xendit HTTP %d (%s): %s", statusCode, e.ErrorCode, e.Message)
	}
	return fmt.Errorf("Xendit HTTP %d: %s", statusCode, strings.TrimSpace(string(raw)))
}

func (d *XenditDriver) TestConnection(ctx context.Context, env string, creds *domain.PaymentGatewayCredentials) error {
	if err := ValidateXenditCredentials(env, creds); err != nil {
		return err
	}
	status, raw, err := doJSONRequest(ctx, d.httpClient, http.MethodGet, d.baseURL+"/balance", strings.TrimSpace(creds.SecretKey), nil, nil, nil)
	if err != nil {
		return err
	}
	if status < 200 || status >= 300 {
		return formatXenditErr(status, raw)
	}
	return nil
}

type xenditQRCreateReq struct {
	ReferenceID string `json:"reference_id"`
	Type        string `json:"type"`
	Currency    string `json:"currency"`
	Amount      int64  `json:"amount"`
	ExpiresAt   string `json:"expires_at"`
}

type xenditQRResp struct {
	ID          string `json:"id"`
	ReferenceID string `json:"reference_id"`
	QRString    string `json:"qr_string"`
	Status      string `json:"status"`
	ExpiresAt   string `json:"expires_at"`
}

type xenditInvoiceCreateReq struct {
	ExternalID         string   `json:"external_id"`
	Amount             int64    `json:"amount"`
	Currency           string   `json:"currency"`
	Description        string   `json:"description,omitempty"`
	InvoiceDuration    int      `json:"invoice_duration"`
	PayerEmail         string   `json:"payer_email,omitempty"`
	PaymentMethods     []string `json:"payment_methods,omitempty"`
	SuccessRedirectURL string   `json:"success_redirect_url,omitempty"`
	FailureRedirectURL string   `json:"failure_redirect_url,omitempty"`
}

type xenditInvoiceResp struct {
	ID         string `json:"id"`
	ExternalID string `json:"external_id"`
	Status     string `json:"status"`
	InvoiceURL string `json:"invoice_url"`
	ExpiryDate string `json:"expiry_date"`
}

func (d *XenditDriver) CreateSubscriptionInvoice(
	ctx context.Context,
	env string,
	creds *domain.PaymentGatewayCredentials,
	inv *domain.SubscriptionInvoiceRequest,
) (*domain.CheckoutResponse, error) {
	if err := ValidateXenditCredentials(env, creds); err != nil {
		return nil, err
	}
	if inv == nil || strings.TrimSpace(inv.InvoiceNumber) == "" {
		return nil, errors.New("invoice_number wajib diisi")
	}
	minor := inv.TotalMinor
	if minor == 0 {
		minor = inv.AmountMinor
	}
	amountIDR, err := minorToIDR(minor)
	if err != nil {
		return nil, err
	}

	pm := strings.ToUpper(strings.TrimSpace(inv.PaymentMethod))
	if pm == "QRIS" {
		expiresAt := time.Now().UTC().Add(24 * time.Hour)
		payload := xenditQRCreateReq{
			ReferenceID: inv.InvoiceNumber,
			Type:        "DYNAMIC",
			Currency:    "IDR",
			Amount:      amountIDR,
			ExpiresAt:   expiresAt.Format(time.RFC3339),
		}
		var resp xenditQRResp
		status, raw, reqErr := doJSONRequest(
			ctx,
			d.httpClient,
			http.MethodPost,
			d.baseURL+"/qr_codes",
			strings.TrimSpace(creds.SecretKey),
			map[string]string{"api-version": xenditQRAPIVersion},
			payload,
			&resp,
		)
		if reqErr != nil {
			return nil, reqErr
		}
		if status < 200 || status >= 300 {
			return nil, formatXenditErr(status, raw)
		}
		exp := expiresAt
		if parsed, pErr := time.Parse(time.RFC3339, resp.ExpiresAt); pErr == nil {
			exp = parsed
		}
		ref := resp.ID
		if ref == "" {
			ref = inv.InvoiceNumber
		}
		return &domain.CheckoutResponse{
			GatewayReference: ref,
			Provider:         domain.PaymentProviderXendit,
			QRPayload:        resp.QRString,
			ExpiredAt:        &exp,
		}, nil
	}

	desc := fmt.Sprintf("Langganan %s (%s)", inv.PlanName, inv.InvoiceNumber)
	payload := xenditInvoiceCreateReq{
		ExternalID:         inv.InvoiceNumber,
		Amount:             amountIDR,
		Currency:           "IDR",
		Description:        desc,
		InvoiceDuration:    86400,
		PayerEmail:         strings.TrimSpace(inv.CustomerEmail),
		SuccessRedirectURL: strings.TrimSpace(inv.SuccessRedirectURL),
		FailureRedirectURL: strings.TrimSpace(inv.FailureRedirectURL),
	}
	if pm == "VA" {
		payload.PaymentMethods = []string{"BCA", "BNI", "BRI", "MANDIRI", "PERMATA", "BSI"}
	}

	var resp xenditInvoiceResp
	status, raw, reqErr := doJSONRequest(
		ctx,
		d.httpClient,
		http.MethodPost,
		d.baseURL+"/v2/invoices",
		strings.TrimSpace(creds.SecretKey),
		nil,
		payload,
		&resp,
	)
	if reqErr != nil {
		return nil, reqErr
	}
	if status < 200 || status >= 300 {
		return nil, formatXenditErr(status, raw)
	}

	exp := time.Now().UTC().Add(24 * time.Hour)
	if parsed, pErr := time.Parse(time.RFC3339, resp.ExpiryDate); pErr == nil {
		exp = parsed
	}
	ref := resp.ID
	if ref == "" {
		ref = inv.InvoiceNumber
	}
	return &domain.CheckoutResponse{
		GatewayReference: ref,
		Provider:         domain.PaymentProviderXendit,
		PaymentURL:       resp.InvoiceURL,
		ExpiredAt:        &exp,
	}, nil
}

func (d *XenditDriver) GenerateDynamicQRIS(
	ctx context.Context,
	env string,
	creds *domain.PaymentGatewayCredentials,
	req *domain.QRISRequest,
) (*domain.QRISResponse, error) {
	if err := ValidateXenditCredentials(env, creds); err != nil {
		return nil, err
	}
	if req == nil {
		return nil, errors.New("request QRIS tidak boleh nil")
	}
	amountIDR, err := minorToIDR(req.AmountMinor)
	if err != nil {
		return nil, err
	}

	expiryMins := req.ExpiryMinutes
	if expiryMins <= 0 {
		expiryMins = 15
	}
	expiresAt := time.Now().UTC().Add(time.Duration(expiryMins) * time.Minute)
	refID := strings.TrimSpace(req.TransactionID)
	if refID == "" {
		refID = strings.TrimSpace(req.EntityID)
	}
	if refID == "" {
		return nil, errors.New("transaction_id atau entity_id wajib diisi")
	}

	headers := map[string]string{
		"api-version": xenditQRAPIVersion,
	}
	if sub := strings.TrimSpace(req.SubAccountID); sub != "" {
		headers["for-user-id"] = sub
	}

	payload := xenditQRCreateReq{
		ReferenceID: refID,
		Type:        "DYNAMIC",
		Currency:    "IDR",
		Amount:      amountIDR,
		ExpiresAt:   expiresAt.Format(time.RFC3339),
	}

	var resp xenditQRResp
	status, raw, reqErr := doJSONRequest(
		ctx,
		d.httpClient,
		http.MethodPost,
		d.baseURL+"/qr_codes",
		strings.TrimSpace(creds.SecretKey),
		headers,
		payload,
		&resp,
	)
	if reqErr != nil {
		return nil, reqErr
	}
	if status < 200 || status >= 300 {
		return nil, formatXenditErr(status, raw)
	}

	exp := expiresAt
	if parsed, pErr := time.Parse(time.RFC3339, resp.ExpiresAt); pErr == nil {
		exp = parsed
	}
	gwRef := resp.ID
	if gwRef == "" {
		gwRef = refID
	}
	return &domain.QRISResponse{
		TransactionID:    refID,
		GatewayReference: gwRef,
		Provider:         domain.PaymentProviderXendit,
		QRPayload:        resp.QRString,
		ExpiredAt:        exp,
	}, nil
}

type xenditQRPaymentsResp struct {
	Data []struct {
		ID     string `json:"id"`
		Status string `json:"status"`
	} `json:"data"`
}

func (d *XenditDriver) CheckPaymentStatus(
	ctx context.Context,
	env string,
	creds *domain.PaymentGatewayCredentials,
	referenceID string,
) (*domain.PaymentStatusResult, error) {
	if err := ValidateXenditCredentials(env, creds); err != nil {
		return nil, err
	}
	ref := strings.TrimSpace(referenceID)
	if ref == "" {
		return nil, errors.New("reference_id tidak boleh kosong")
	}

	headers := map[string]string{}
	if sub := subAccountIDFromCtx(ctx); sub != "" {
		headers["for-user-id"] = sub
	}

	if strings.HasPrefix(ref, "qr_") {
		headers["api-version"] = xenditQRAPIVersion
		var paymentsResp xenditQRPaymentsResp
		status, raw, err := doJSONRequest(
			ctx,
			d.httpClient,
			http.MethodGet,
			d.baseURL+"/qr_codes/"+url.PathEscape(ref)+"/payments",
			strings.TrimSpace(creds.SecretKey),
			headers,
			nil,
			&paymentsResp,
		)
		if err != nil {
			return nil, err
		}
		if status >= 200 && status < 300 {
			for _, p := range paymentsResp.Data {
				st := strings.ToUpper(strings.TrimSpace(p.Status))
				if st == "SUCCEEDED" || st == "COMPLETED" {
					return &domain.PaymentStatusResult{ReferenceID: ref, Status: "PAID"}, nil
				}
			}
		} else if status != http.StatusNotFound {
			return nil, formatXenditErr(status, raw)
		}

		var qrResp xenditQRResp
		qrStatus, qrRaw, qrErr := doJSONRequest(
			ctx,
			d.httpClient,
			http.MethodGet,
			d.baseURL+"/qr_codes/"+url.PathEscape(ref),
			strings.TrimSpace(creds.SecretKey),
			headers,
			nil,
			&qrResp,
		)
		if qrErr != nil {
			return nil, qrErr
		}
		if qrStatus < 200 || qrStatus >= 300 {
			return nil, formatXenditErr(qrStatus, qrRaw)
		}
		mapped := "PENDING"
		switch strings.ToUpper(strings.TrimSpace(qrResp.Status)) {
		case "INACTIVE", "EXPIRED":
			mapped = "EXPIRED"
		default:
			if parsed, pErr := time.Parse(time.RFC3339, qrResp.ExpiresAt); pErr == nil && time.Now().After(parsed) {
				mapped = "EXPIRED"
			}
		}
		return &domain.PaymentStatusResult{ReferenceID: ref, Status: mapped}, nil
	}

	var invResp xenditInvoiceResp
	status, raw, err := doJSONRequest(
		ctx,
		d.httpClient,
		http.MethodGet,
		d.baseURL+"/v2/invoices/"+url.PathEscape(ref),
		strings.TrimSpace(creds.SecretKey),
		headers,
		nil,
		&invResp,
	)
	if err != nil {
		return nil, err
	}
	if status < 200 || status >= 300 {
		return nil, formatXenditErr(status, raw)
	}

	mapped := "PENDING"
	switch strings.ToUpper(strings.TrimSpace(invResp.Status)) {
	case "PAID", "SETTLED":
		mapped = "PAID"
	case "EXPIRED":
		mapped = "EXPIRED"
	}
	return &domain.PaymentStatusResult{ReferenceID: ref, Status: mapped}, nil
}

func (d *XenditDriver) CancelPayment(
	ctx context.Context,
	env string,
	creds *domain.PaymentGatewayCredentials,
	referenceID string,
) error {
	if err := ValidateXenditCredentials(env, creds); err != nil {
		return err
	}
	ref := strings.TrimSpace(referenceID)
	if ref == "" {
		return errors.New("reference_id tidak boleh kosong")
	}

	headers := map[string]string{}
	if sub := subAccountIDFromCtx(ctx); sub != "" {
		headers["for-user-id"] = sub
	}

	var endpoint string
	if strings.HasPrefix(ref, "qr_") {
		headers["api-version"] = xenditQRAPIVersion
		endpoint = d.baseURL + "/qr_codes/" + url.PathEscape(ref) + "/deactivate"
	} else {
		endpoint = d.baseURL + "/invoices/" + url.PathEscape(ref) + "/expire!"
	}

	status, raw, err := doJSONRequest(ctx, d.httpClient, http.MethodPost, endpoint, strings.TrimSpace(creds.SecretKey), headers, map[string]any{}, nil)
	if err != nil {
		return err
	}
	if status < 200 || status >= 300 {
		return formatXenditErr(status, raw)
	}
	return nil
}

type xenditWebhookBody struct {
	// QR Payment webhook shape
	Event string `json:"event"`
	Data  *struct {
		ID          string  `json:"id"`
		QRID        string  `json:"qr_id"`
		ReferenceID string  `json:"reference_id"`
		Amount      float64 `json:"amount"`
		Status      string  `json:"status"`
	} `json:"data"`

	// Invoice webhook shape
	ID         string  `json:"id"`
	ExternalID string  `json:"external_id"`
	Status     string  `json:"status"`
	Amount     float64 `json:"amount"`
	PaidAmount float64 `json:"paid_amount"`
}

func (d *XenditDriver) VerifyWebhookSignature(
	_ string,
	creds *domain.PaymentGatewayCredentials,
	r *http.Request,
) (*domain.PaymentHubWebhookPayload, error) {
	body, err := readAndRestoreBody(r)
	if err != nil {
		return nil, err
	}
	if creds == nil || strings.TrimSpace(creds.WebhookToken) == "" {
		return nil, errors.New("webhook_token Xendit belum dikonfigurasi")
	}
	receivedToken := strings.TrimSpace(r.Header.Get("x-callback-token"))
	expectedToken := strings.TrimSpace(creds.WebhookToken)
	if len(receivedToken) == 0 || subtle.ConstantTimeCompare([]byte(receivedToken), []byte(expectedToken)) != 1 {
		return nil, errors.New("x-callback-token Xendit tidak valid")
	}

	var parsed xenditWebhookBody
	if err := json.Unmarshal(body, &parsed); err != nil {
		return nil, fmt.Errorf("payload webhook Xendit tidak valid: %w", err)
	}

	// 1. Xendit QR Payment callback
	if parsed.Data != nil && (strings.EqualFold(parsed.Event, "qr.payment") || parsed.Data.QRID != "") {
		ref := strings.TrimSpace(parsed.Data.QRID)
		extID := strings.TrimSpace(parsed.Data.ReferenceID)
		if ref == "" {
			ref = extID
		}
		rawStatus := strings.ToUpper(strings.TrimSpace(parsed.Data.Status))
		event := "payment.pending"
		switch rawStatus {
		case "SUCCEEDED", "COMPLETED":
			event = "payment.settled"
		case "EXPIRED", "FAILED", "CANCELLED":
			event = "payment.expired"
		}
		return &domain.PaymentHubWebhookPayload{
			Event:       event,
			ReferenceID: ref,
			ExternalID:  extID,
			Provider:    domain.PaymentProviderXendit,
			RawStatus:   rawStatus,
			AmountMinor: idrFloatToMinor(parsed.Data.Amount),
		}, nil
	}

	// 2. Xendit Invoice callback
	ref := strings.TrimSpace(parsed.ID)
	extID := strings.TrimSpace(parsed.ExternalID)
	if ref == "" {
		ref = extID
	}
	if ref == "" {
		return nil, errors.New("payload webhook Xendit tidak memiliki id/external_id")
	}
	amt := parsed.Amount
	if amt <= 0 {
		amt = parsed.PaidAmount
	}
	rawStatus := strings.ToUpper(strings.TrimSpace(parsed.Status))
	event := "payment.pending"
	switch rawStatus {
	case "PAID", "SETTLED":
		event = "payment.settled"
	case "EXPIRED", "FAILED":
		event = "payment.expired"
	}
	return &domain.PaymentHubWebhookPayload{
		Event:       event,
		ReferenceID: ref,
		ExternalID:  extID,
		Provider:    domain.PaymentProviderXendit,
		RawStatus:   rawStatus,
		AmountMinor: idrFloatToMinor(amt),
	}, nil
}
