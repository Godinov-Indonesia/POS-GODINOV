package payment

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"strings"
	"time"

	"posgodinov-backend/internal/crypto"
	"posgodinov-backend/internal/domain"
)

const (
	defaultHTTPTimeout = 15 * time.Second
	maxWebhookBodySize = 1 << 20 // 1 MiB
	maxAPIRespBodySize = 2 << 20 // 2 MiB
)

type subAccountCtxKey struct{}

// WithSubAccountID attaches a Xendit xenPlatform sub-account ID to ctx for status/cancel calls.
func WithSubAccountID(ctx context.Context, subAccountID string) context.Context {
	trimmed := strings.TrimSpace(subAccountID)
	if trimmed == "" {
		return ctx
	}
	return context.WithValue(ctx, subAccountCtxKey{}, trimmed)
}

func subAccountIDFromCtx(ctx context.Context) string {
	if v, ok := ctx.Value(subAccountCtxKey{}).(string); ok {
		return v
	}
	return ""
}

// ProviderDriver abstracts real HTTP calls for a single payment gateway provider (Xendit or Midtrans).
type ProviderDriver interface {
	TestConnection(ctx context.Context, env string, creds *domain.PaymentGatewayCredentials) error
	CreateSubscriptionInvoice(ctx context.Context, env string, creds *domain.PaymentGatewayCredentials, inv *domain.SubscriptionInvoiceRequest) (*domain.CheckoutResponse, error)
	GenerateDynamicQRIS(ctx context.Context, env string, creds *domain.PaymentGatewayCredentials, req *domain.QRISRequest) (*domain.QRISResponse, error)
	CheckPaymentStatus(ctx context.Context, env string, creds *domain.PaymentGatewayCredentials, referenceID string) (*domain.PaymentStatusResult, error)
	CancelPayment(ctx context.Context, env string, creds *domain.PaymentGatewayCredentials, referenceID string) error
	VerifyWebhookSignature(env string, creds *domain.PaymentGatewayCredentials, r *http.Request) (*domain.PaymentHubWebhookPayload, error)
}

// ValidateProviderCredentials validates key prefixes and required credential fields for a provider/environment pair.
func ValidateProviderCredentials(provider, env string, creds *domain.PaymentGatewayCredentials) error {
	if creds == nil {
		return fmt.Errorf("%w: kredensial wajib diisi", domain.ErrPaymentGatewayInvalidInput)
	}
	switch strings.ToUpper(strings.TrimSpace(provider)) {
	case domain.PaymentProviderXendit:
		return ValidateXenditCredentials(env, creds)
	case domain.PaymentProviderMidtrans:
		return ValidateMidtransCredentials(env, creds)
	default:
		return fmt.Errorf("%w: provider %q tidak didukung", domain.ErrPaymentGatewayInvalidInput, provider)
	}
}

// BuildCredentialsHint builds a safe masked JSONB hint map (never containing raw secret values).
func BuildCredentialsHint(provider string, creds *domain.PaymentGatewayCredentials) (domain.JSONB, error) {
	hint := make(map[string]string)
	if creds != nil {
		switch strings.ToUpper(strings.TrimSpace(provider)) {
		case domain.PaymentProviderXendit:
			if v := crypto.MaskSecret(creds.SecretKey); v != "" {
				hint["secret_key"] = v
			}
			if v := crypto.MaskSecret(creds.WebhookToken); v != "" {
				hint["webhook_token"] = v
			}
			if v := crypto.MaskSecret(creds.PublicKey); v != "" {
				hint["public_key"] = v
			}
		case domain.PaymentProviderMidtrans:
			if v := crypto.MaskSecret(creds.ServerKey); v != "" {
				hint["server_key"] = v
			}
			if v := crypto.MaskSecret(creds.ClientKey); v != "" {
				hint["client_key"] = v
			}
			if v := strings.TrimSpace(creds.MerchantID); v != "" {
				hint["merchant_id"] = v
			}
		}
	}
	raw, err := json.Marshal(hint)
	if err != nil {
		return nil, err
	}
	return domain.JSONB(raw), nil
}

// minorToIDR converts minor units (sen, 1 IDR = 100 sen) into whole IDR for Xendit/Midtrans APIs.
func minorToIDR(minor int64) (int64, error) {
	if minor < 100 {
		return 0, fmt.Errorf("nominal transaksi tidak valid: minimal Rp 1 (100 sen), diterima %d sen", minor)
	}
	return minor / 100, nil
}

func idrFloatToMinor(idr float64) int64 {
	return int64(math.Round(idr * 100))
}

func ensureHTTPClient(c *http.Client) *http.Client {
	if c != nil {
		return c
	}
	return &http.Client{Timeout: defaultHTTPTimeout}
}

func readAndRestoreBody(r *http.Request) ([]byte, error) {
	if r == nil || r.Body == nil {
		return nil, errors.New("body webhook kosong")
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, maxWebhookBodySize+1))
	if err != nil {
		return nil, fmt.Errorf("gagal membaca body webhook: %w", err)
	}
	if len(body) > maxWebhookBodySize {
		return nil, errors.New("ukuran payload webhook melebihi batas 1 MiB")
	}
	r.Body = io.NopCloser(bytes.NewBuffer(body))
	return body, nil
}

func doJSONRequest(
	ctx context.Context,
	client *http.Client,
	method, endpoint, basicUser string,
	headers map[string]string,
	reqBody any,
	respOut any,
) (int, []byte, error) {
	var bodyReader io.Reader
	if reqBody != nil {
		b, err := json.Marshal(reqBody)
		if err != nil {
			return 0, nil, fmt.Errorf("gagal serialisasi request JSON: %w", err)
		}
		bodyReader = bytes.NewReader(b)
	}

	req, err := http.NewRequestWithContext(ctx, method, endpoint, bodyReader)
	if err != nil {
		return 0, nil, fmt.Errorf("gagal membuat HTTP request: %w", err)
	}
	req.Header.Set("Accept", "application/json")
	if reqBody != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if basicUser != "" {
		req.SetBasicAuth(basicUser, "")
	}
	for k, v := range headers {
		if v != "" {
			req.Header.Set(k, v)
		}
	}

	resp, err := ensureHTTPClient(client).Do(req)
	if err != nil {
		return 0, nil, fmt.Errorf("gagal menghubungi payment gateway: %w", err)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxAPIRespBodySize))
	if err != nil {
		return resp.StatusCode, nil, fmt.Errorf("gagal membaca respons payment gateway: %w", err)
	}

	if respOut != nil && len(raw) > 0 {
		_ = json.Unmarshal(raw, respOut)
	}
	return resp.StatusCode, raw, nil
}
