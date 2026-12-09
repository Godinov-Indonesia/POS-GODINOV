package payment

import (
	"context"
	"crypto/sha512"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"posgodinov-backend/internal/domain"
)

const (
	midtransSandboxCoreURL = "https://api.sandbox.midtrans.com"
	midtransProdCoreURL    = "https://api.midtrans.com"
	midtransSandboxSnapURL = "https://app.sandbox.midtrans.com"
	midtransProdSnapURL    = "https://app.midtrans.com"
)

// MidtransDriver executes real Midtrans Core API v2 & Snap calls and verifies SHA-512 webhook signatures.
type MidtransDriver struct {
	httpClient          *http.Client
	coreBaseURLOverride string
	snapBaseURLOverride string
}

func NewMidtransDriver(client *http.Client, coreBaseURL, snapBaseURL string) *MidtransDriver {
	return &MidtransDriver{
		httpClient:          ensureHTTPClient(client),
		coreBaseURLOverride: strings.TrimRight(strings.TrimSpace(coreBaseURL), "/"),
		snapBaseURLOverride: strings.TrimRight(strings.TrimSpace(snapBaseURL), "/"),
	}
}

var _ ProviderDriver = (*MidtransDriver)(nil)

func (d *MidtransDriver) coreBaseURL(env string) string {
	if d.coreBaseURLOverride != "" {
		return d.coreBaseURLOverride
	}
	if strings.EqualFold(strings.TrimSpace(env), domain.PaymentEnvProduction) {
		return midtransProdCoreURL
	}
	return midtransSandboxCoreURL
}

func (d *MidtransDriver) snapBaseURL(env string) string {
	if d.snapBaseURLOverride != "" {
		return d.snapBaseURLOverride
	}
	if strings.EqualFold(strings.TrimSpace(env), domain.PaymentEnvProduction) {
		return midtransProdSnapURL
	}
	return midtransSandboxSnapURL
}

// ValidateMidtransCredentials enforces Midtrans server key prefix alignment with SANDBOX/PRODUCTION environment.
func ValidateMidtransCredentials(env string, creds *domain.PaymentGatewayCredentials) error {
	if creds == nil {
		return fmt.Errorf("%w: kredensial Midtrans wajib diisi", domain.ErrPaymentGatewayInvalidInput)
	}
	serverKey := strings.TrimSpace(creds.ServerKey)
	if serverKey == "" {
		return fmt.Errorf("%w: server_key Midtrans wajib diisi", domain.ErrPaymentGatewayInvalidInput)
	}
	switch strings.ToUpper(strings.TrimSpace(env)) {
	case domain.PaymentEnvSandbox:
		if !strings.HasPrefix(serverKey, "SB-Mid-server-") {
			return fmt.Errorf("%w: server_key Midtrans SANDBOX harus diawali 'SB-Mid-server-'", domain.ErrPaymentGatewayInvalidInput)
		}
	case domain.PaymentEnvProduction:
		if !strings.HasPrefix(serverKey, "Mid-server-") {
			return fmt.Errorf("%w: server_key Midtrans PRODUCTION harus diawali 'Mid-server-'", domain.ErrPaymentGatewayInvalidInput)
		}
	default:
		return fmt.Errorf("%w: environment %q tidak valid", domain.ErrPaymentGatewayInvalidInput, env)
	}
	return nil
}

type midtransStatusResp struct {
	StatusCode        string `json:"status_code"`
	StatusMessage     string `json:"status_message"`
	OrderID           string `json:"order_id"`
	TransactionStatus string `json:"transaction_status"`
	FraudStatus       string `json:"fraud_status"`
}

func (d *MidtransDriver) TestConnection(ctx context.Context, env string, creds *domain.PaymentGatewayCredentials) error {
	if err := ValidateMidtransCredentials(env, creds); err != nil {
		return err
	}
	var resp midtransStatusResp
	endpoint := d.coreBaseURL(env) + "/v2/godinov-ping-check/status"
	status, raw, err := doJSONRequest(ctx, d.httpClient, http.MethodGet, endpoint, strings.TrimSpace(creds.ServerKey), nil, nil, &resp)
	if err != nil {
		return err
	}
	if status == http.StatusUnauthorized || resp.StatusCode == "401" {
		return errors.New("Server Key Midtrans tidak valid (401 Unauthorized)")
	}
	// Midtrans returns HTTP 200 or 404 with JSON status_code "404" when credentials are valid and dummy order doesn't exist.
	if status == http.StatusNotFound || resp.StatusCode == "404" || (status >= 200 && status < 300 && resp.StatusCode != "") {
		return nil
	}
	return fmt.Errorf("Midtrans HTTP %d (%s): %s", status, resp.StatusCode, strings.TrimSpace(cmpMidtransMsg(resp.StatusMessage, raw)))
}

type midtransChargeReq struct {
	PaymentType        string                     `json:"payment_type"`
	TransactionDetails midtransTransactionDetails `json:"transaction_details"`
	CustomExpiry       *midtransCustomExpiry      `json:"custom_expiry,omitempty"`
}

type midtransTransactionDetails struct {
	OrderID     string `json:"order_id"`
	GrossAmount int64  `json:"gross_amount"`
}

type midtransCustomExpiry struct {
	ExpiryDuration int    `json:"expiry_duration"`
	Unit           string `json:"unit"`
}

type midtransChargeResp struct {
	StatusCode    string `json:"status_code"`
	StatusMessage string `json:"status_message"`
	OrderID       string `json:"order_id"`
	QRString      string `json:"qr_string"`
	ExpiryTime    string `json:"expiry_time"`
	Actions       []struct {
		Name string `json:"name"`
		URL  string `json:"url"`
	} `json:"actions"`
}

type midtransSnapReq struct {
	TransactionDetails midtransTransactionDetails `json:"transaction_details"`
	Expiry             *struct {
		Duration int    `json:"duration"`
		Unit     string `json:"unit"`
	} `json:"expiry,omitempty"`
	Callbacks *struct {
		Finish string `json:"finish,omitempty"`
	} `json:"callbacks,omitempty"`
	CustomerDetails *struct {
		Email string `json:"email,omitempty"`
	} `json:"customer_details,omitempty"`
}

type midtransSnapResp struct {
	Token         string   `json:"token"`
	RedirectURL   string   `json:"redirect_url"`
	ErrorMessages []string `json:"error_messages"`
}

func (d *MidtransDriver) CreateSubscriptionInvoice(
	ctx context.Context,
	env string,
	creds *domain.PaymentGatewayCredentials,
	inv *domain.SubscriptionInvoiceRequest,
) (*domain.CheckoutResponse, error) {
	if err := ValidateMidtransCredentials(env, creds); err != nil {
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
		qrisResp, qErr := d.chargeQRIS(ctx, env, creds, inv.InvoiceNumber, amountIDR, 1440)
		if qErr != nil {
			return nil, qErr
		}
		exp := qrisResp.ExpiredAt
		return &domain.CheckoutResponse{
			GatewayReference: qrisResp.GatewayReference,
			Provider:         domain.PaymentProviderMidtrans,
			QRPayload:        qrisResp.QRPayload,
			QRImageURL:       qrisResp.QRImageURL,
			ExpiredAt:        &exp,
		}, nil
	}

	payload := midtransSnapReq{
		TransactionDetails: midtransTransactionDetails{
			OrderID:     inv.InvoiceNumber,
			GrossAmount: amountIDR,
		},
		Expiry: &struct {
			Duration int    `json:"duration"`
			Unit     string `json:"unit"`
		}{
			Duration: 24,
			Unit:     "hour",
		},
	}
	if finish := strings.TrimSpace(inv.SuccessRedirectURL); finish != "" {
		payload.Callbacks = &struct {
			Finish string `json:"finish,omitempty"`
		}{Finish: finish}
	}
	if email := strings.TrimSpace(inv.CustomerEmail); email != "" {
		payload.CustomerDetails = &struct {
			Email string `json:"email,omitempty"`
		}{Email: email}
	}

	var resp midtransSnapResp
	endpoint := d.snapBaseURL(env) + "/snap/v1/transactions"
	status, raw, reqErr := doJSONRequest(ctx, d.httpClient, http.MethodPost, endpoint, strings.TrimSpace(creds.ServerKey), nil, payload, &resp)
	if reqErr != nil {
		return nil, reqErr
	}
	if status < 200 || status >= 300 || resp.RedirectURL == "" {
		msg := strings.Join(resp.ErrorMessages, "; ")
		if msg == "" {
			msg = strings.TrimSpace(string(raw))
		}
		return nil, fmt.Errorf("Midtrans Snap HTTP %d: %s", status, msg)
	}

	exp := time.Now().UTC().Add(24 * time.Hour)
	return &domain.CheckoutResponse{
		GatewayReference: inv.InvoiceNumber,
		Provider:         domain.PaymentProviderMidtrans,
		PaymentURL:       resp.RedirectURL,
		ExpiredAt:        &exp,
	}, nil
}

func (d *MidtransDriver) GenerateDynamicQRIS(
	ctx context.Context,
	env string,
	creds *domain.PaymentGatewayCredentials,
	req *domain.QRISRequest,
) (*domain.QRISResponse, error) {
	if err := ValidateMidtransCredentials(env, creds); err != nil {
		return nil, err
	}
	if req == nil {
		return nil, errors.New("request QRIS tidak boleh nil")
	}
	amountIDR, err := minorToIDR(req.AmountMinor)
	if err != nil {
		return nil, err
	}
	orderID := strings.TrimSpace(req.TransactionID)
	if orderID == "" {
		orderID = strings.TrimSpace(req.EntityID)
	}
	if orderID == "" {
		return nil, errors.New("transaction_id atau entity_id wajib diisi")
	}
	expiryMins := req.ExpiryMinutes
	if expiryMins <= 0 {
		expiryMins = 15
	}
	return d.chargeQRIS(ctx, env, creds, orderID, amountIDR, expiryMins)
}

func (d *MidtransDriver) chargeQRIS(
	ctx context.Context,
	env string,
	creds *domain.PaymentGatewayCredentials,
	orderID string,
	amountIDR int64,
	expiryMins int,
) (*domain.QRISResponse, error) {
	payload := midtransChargeReq{
		PaymentType: "qris",
		TransactionDetails: midtransTransactionDetails{
			OrderID:     orderID,
			GrossAmount: amountIDR,
		},
		CustomExpiry: &midtransCustomExpiry{
			ExpiryDuration: expiryMins,
			Unit:           "minute",
		},
	}

	var resp midtransChargeResp
	endpoint := d.coreBaseURL(env) + "/v2/charge"
	status, raw, err := doJSONRequest(ctx, d.httpClient, http.MethodPost, endpoint, strings.TrimSpace(creds.ServerKey), nil, payload, &resp)
	if err != nil {
		return nil, err
	}
	if status < 200 || status >= 300 || strings.HasPrefix(resp.StatusCode, "4") || strings.HasPrefix(resp.StatusCode, "5") {
		return nil, fmt.Errorf("Midtrans Core QRIS HTTP %d (%s): %s", status, resp.StatusCode, cmpMidtransMsg(resp.StatusMessage, raw))
	}

	var qrImageURL string
	for _, a := range resp.Actions {
		if a.Name == "generate-qr-code" || a.Name == "generate-qr-code-v2" {
			qrImageURL = a.URL
			if a.Name == "generate-qr-code" {
				break
			}
		}
	}

	exp := parseMidtransTime(resp.ExpiryTime, time.Now().UTC().Add(time.Duration(expiryMins)*time.Minute))
	gwRef := strings.TrimSpace(resp.OrderID)
	if gwRef == "" {
		gwRef = orderID
	}
	return &domain.QRISResponse{
		TransactionID:    orderID,
		GatewayReference: gwRef,
		Provider:         domain.PaymentProviderMidtrans,
		QRPayload:        resp.QRString,
		QRImageURL:       qrImageURL,
		ExpiredAt:        exp,
	}, nil
}

func (d *MidtransDriver) CheckPaymentStatus(
	ctx context.Context,
	env string,
	creds *domain.PaymentGatewayCredentials,
	referenceID string,
) (*domain.PaymentStatusResult, error) {
	if err := ValidateMidtransCredentials(env, creds); err != nil {
		return nil, err
	}
	ref := strings.TrimSpace(referenceID)
	if ref == "" {
		return nil, errors.New("reference_id tidak boleh kosong")
	}

	var resp midtransStatusResp
	endpoint := d.coreBaseURL(env) + "/v2/" + url.PathEscape(ref) + "/status"
	status, raw, err := doJSONRequest(ctx, d.httpClient, http.MethodGet, endpoint, strings.TrimSpace(creds.ServerKey), nil, nil, &resp)
	if err != nil {
		return nil, err
	}
	if status == http.StatusUnauthorized || resp.StatusCode == "401" {
		return nil, errors.New("Server Key Midtrans tidak valid (401 Unauthorized)")
	}
	if status < 200 || status >= 300 {
		return nil, fmt.Errorf("Midtrans status HTTP %d (%s): %s", status, resp.StatusCode, cmpMidtransMsg(resp.StatusMessage, raw))
	}

	mapped := mapMidtransTxStatus(resp.TransactionStatus, resp.FraudStatus)
	return &domain.PaymentStatusResult{ReferenceID: ref, Status: mapped}, nil
}

func (d *MidtransDriver) CancelPayment(
	ctx context.Context,
	env string,
	creds *domain.PaymentGatewayCredentials,
	referenceID string,
) error {
	if err := ValidateMidtransCredentials(env, creds); err != nil {
		return err
	}
	ref := strings.TrimSpace(referenceID)
	if ref == "" {
		return errors.New("reference_id tidak boleh kosong")
	}

	var resp midtransStatusResp
	cancelURL := d.coreBaseURL(env) + "/v2/" + url.PathEscape(ref) + "/cancel"
	status, raw, err := doJSONRequest(ctx, d.httpClient, http.MethodPost, cancelURL, strings.TrimSpace(creds.ServerKey), nil, nil, &resp)
	if err != nil {
		return err
	}
	if status >= 200 && status < 300 && (resp.StatusCode == "200" || resp.StatusCode == "412" || resp.StatusCode == "") {
		return nil
	}

	// Fallback to /expire (for pending QRIS transactions where Midtrans prefers expire)
	var expResp midtransStatusResp
	expireURL := d.coreBaseURL(env) + "/v2/" + url.PathEscape(ref) + "/expire"
	expStatus, expRaw, expErr := doJSONRequest(ctx, d.httpClient, http.MethodPost, expireURL, strings.TrimSpace(creds.ServerKey), nil, nil, &expResp)
	if expErr != nil {
		return expErr
	}
	if expStatus >= 200 && expStatus < 300 && (expResp.StatusCode == "200" || expResp.StatusCode == "412" || expResp.StatusCode == "") {
		return nil
	}
	return fmt.Errorf("gagal membatalkan transaksi Midtrans: cancel=%d (%s), expire=%d (%s)",
		status, cmpMidtransMsg(resp.StatusMessage, raw),
		expStatus, cmpMidtransMsg(expResp.StatusMessage, expRaw))
}

type midtransWebhookBody struct {
	OrderID           string `json:"order_id"`
	StatusCode        string `json:"status_code"`
	GrossAmount       string `json:"gross_amount"`
	SignatureKey      string `json:"signature_key"`
	TransactionStatus string `json:"transaction_status"`
	FraudStatus       string `json:"fraud_status"`
}

func (d *MidtransDriver) VerifyWebhookSignature(
	_ string,
	creds *domain.PaymentGatewayCredentials,
	r *http.Request,
) (*domain.PaymentHubWebhookPayload, error) {
	body, err := readAndRestoreBody(r)
	if err != nil {
		return nil, err
	}
	if creds == nil || strings.TrimSpace(creds.ServerKey) == "" {
		return nil, errors.New("server_key Midtrans belum dikonfigurasi")
	}

	var parsed midtransWebhookBody
	if err := json.Unmarshal(body, &parsed); err != nil {
		return nil, fmt.Errorf("payload webhook Midtrans tidak valid: %w", err)
	}
	if parsed.OrderID == "" || parsed.StatusCode == "" || parsed.GrossAmount == "" || parsed.SignatureKey == "" {
		return nil, errors.New("field wajib webhook Midtrans tidak lengkap")
	}

	sum := sha512.Sum512([]byte(parsed.OrderID + parsed.StatusCode + parsed.GrossAmount + strings.TrimSpace(creds.ServerKey)))
	expectedSig := hex.EncodeToString(sum[:])
	receivedSig := strings.ToLower(strings.TrimSpace(parsed.SignatureKey))
	if subtle.ConstantTimeCompare([]byte(receivedSig), []byte(expectedSig)) != 1 {
		return nil, errors.New("signature_key Midtrans tidak valid")
	}

	grossIDR, err := strconv.ParseFloat(strings.TrimSpace(parsed.GrossAmount), 64)
	if err != nil {
		return nil, fmt.Errorf("gross_amount Midtrans tidak valid: %w", err)
	}

	mappedStatus := mapMidtransTxStatus(parsed.TransactionStatus, parsed.FraudStatus)
	event := "payment.pending"
	switch mappedStatus {
	case "PAID":
		event = "payment.settled"
	case "EXPIRED", "CANCELLED":
		event = "payment.expired"
	}

	return &domain.PaymentHubWebhookPayload{
		Event:       event,
		ReferenceID: parsed.OrderID,
		ExternalID:  parsed.OrderID,
		Provider:    domain.PaymentProviderMidtrans,
		RawStatus:   parsed.TransactionStatus,
		AmountMinor: idrFloatToMinor(grossIDR),
	}, nil
}

func mapMidtransTxStatus(txStatus, fraudStatus string) string {
	switch strings.ToLower(strings.TrimSpace(txStatus)) {
	case "settlement":
		return "PAID"
	case "capture":
		if strings.EqualFold(strings.TrimSpace(fraudStatus), "challenge") {
			return "PENDING"
		}
		return "PAID"
	case "expire":
		return "EXPIRED"
	case "cancel", "deny":
		return "CANCELLED"
	default:
		return "PENDING"
	}
}

func parseMidtransTime(raw string, fallback time.Time) time.Time {
	s := strings.TrimSpace(raw)
	if s == "" {
		return fallback
	}
	if t, err := time.Parse(time.RFC3339, s); err == nil {
		return t
	}
	wib := time.FixedZone("WIB", 7*3600)
	if t, err := time.ParseInLocation("2006-01-02 15:04:05", s, wib); err == nil {
		return t
	}
	return fallback
}

func cmpMidtransMsg(msg string, raw []byte) string {
	if strings.TrimSpace(msg) != "" {
		return msg
	}
	return strings.TrimSpace(string(raw))
}
