package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
	"golang.org/x/oauth2"
	"golang.org/x/oauth2/google"
	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/pkg/logger"
	"posgodinov-backend/pkg/token"
	"posgodinov-backend/pkg/utils"
)

type businessService struct {
	repo          domain.BusinessRepository
	tokenMaker    token.TokenMaker
	txManager     database.TransactionManager
	tenantManager *database.BusinessDBManager
	oauthCfg      *oauth2.Config
	saasRepo      domain.SaaSRepository
}

type BusinessServiceOption func(*businessService)

func WithSaaSRepository(saasRepo domain.SaaSRepository) BusinessServiceOption {
	return func(s *businessService) {
		s.saasRepo = saasRepo
	}
}

func NewBusinessService(
	repo domain.BusinessRepository,
	tokenMaker token.TokenMaker,
	txManager database.TransactionManager,
	tenantManager *database.BusinessDBManager,
	googleClientID, googleClientSecret, googleRedirectURL string,
	opts ...BusinessServiceOption,
) domain.BusinessService {
	oauthCfg := &oauth2.Config{
		ClientID:     googleClientID,
		ClientSecret: googleClientSecret,
		RedirectURL:  googleRedirectURL,
		Scopes:       []string{"openid", "email", "profile"},
		Endpoint:     google.Endpoint,
	}
	svc := &businessService{
		repo:          repo,
		tokenMaker:    tokenMaker,
		txManager:     txManager,
		tenantManager: tenantManager,
		oauthCfg:      oauthCfg,
	}
	for _, opt := range opts {
		opt(svc)
	}
	return svc
}

func (s *businessService) Register(ctx context.Context, req *domain.RegisterBusinessRequest) (*domain.RegisterBusinessResponse, error) {
	if req.Password == "" {
		return nil, errors.New("password wajib diisi")
	}

	if req.Password != req.ConfirmationPassword {
		return nil, errors.New("password dan konfirmasi password tidak cocok")
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, errors.New("gagal mengenkripsi password")
	}

	id := utils.GenerateRandomString(8)
	serialBusiness := buildSerialBusiness(req.Name, req.OwnerName)

	hashed := string(hashedPassword)
	business := &domain.Business{
		ID:             id,
		SerialBusiness: serialBusiness,
		Email:          req.Email,
		Password:       &hashed,
		Name:           req.Name,
		OwnerName:      req.OwnerName,
	}

	err = s.txManager.WithTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.Create(txCtx, business); err != nil {
			return err
		}
		if s.saasRepo != nil {
			sub := &domain.Subscription{
				BusinessID: business.ID,
				PlanID:     "plan_free",
				Status:     "ACTIVE",
				StartedAt:  time.Now(),
			}
			if err := s.saasRepo.CreateSubscription(txCtx, sub); err != nil {
				return fmt.Errorf("gagal membuat langganan default: %w", err)
			}
			wallet := &domain.MerchantWallet{
				BusinessID: business.ID,
			}
			if err := s.saasRepo.CreateWallet(txCtx, wallet); err != nil {
				return fmt.Errorf("gagal membuat dompet merchant: %w", err)
			}
		}
		if s.tenantManager != nil {
			if err := s.tenantManager.CreateNewTenantDatabase(business.ID); err != nil {
				return fmt.Errorf("gagal membuat database tenant: %w", err)
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	return s.buildAuthResponse(business)
}

func (s *businessService) Login(ctx context.Context, req *domain.LoginBusinessRequest) (*domain.LoginBusinessResponse, error) {
	if req.Password == "" {
		return nil, errors.New("password wajib diisi")
	}

	business, err := s.repo.GetByEmail(ctx, req.Email)
	if err != nil {
		return nil, errors.New("email atau password salah")
	}

	// Akun yang dibuat via Google tidak punya password.
	if business.Password == nil {
		return nil, errors.New("akun ini terdaftar via Google, gunakan login Google")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(*business.Password), []byte(req.Password)); err != nil {
		return nil, errors.New("email atau password salah")
	}

	if err := s.assertNotSuspended(ctx, business.ID); err != nil {
		return nil, err
	}

	resp, err := s.buildAuthResponse(business)
	if err != nil {
		return nil, err
	}
	return &domain.LoginBusinessResponse{
		Business:     resp.Business,
		AccessToken:  resp.AccessToken,
		RefreshToken: resp.RefreshToken,
	}, nil
}

func (s *businessService) RefreshToken(ctx context.Context, req *domain.RefreshTokenRequest) (*domain.RefreshTokenResponse, error) {
	payload, err := s.tokenMaker.VerifyToken(req.RefreshToken)
	if err != nil {
		return nil, errors.New("refresh token tidak valid atau sudah kadaluarsa")
	}

	if payload.Type != "refresh" {
		return nil, errors.New("jenis token tidak valid")
	}

	business, err := s.repo.GetByEmail(ctx, payload.Email)
	if err != nil {
		return nil, errors.New("bisnis tidak ditemukan")
	}

	if !payload.IsImpersonated {
		if err := s.assertNotSuspended(ctx, business.ID); err != nil {
			return nil, err
		}
	}

	accessToken, err := s.tokenMaker.CreateToken(token.Payload{
		ID:             business.ID,
		Email:          business.Email,
		Type:           "access",
		BusinessID:     business.ID,
		IsImpersonated: payload.IsImpersonated,
		ImpersonatedBy: payload.ImpersonatedBy,
	}, 24*time.Hour)
	if err != nil {
		return nil, errors.New("gagal membuat access token baru")
	}

	return &domain.RefreshTokenResponse{AccessToken: accessToken}, nil
}

func (s *businessService) assertNotSuspended(ctx context.Context, businessID string) error {
	if s.saasRepo == nil {
		return nil
	}
	sub, err := s.saasRepo.GetSubscriptionByBusinessID(ctx, businessID)
	if err == nil && sub != nil && sub.Status == "SUSPENDED" {
		return errors.New("akun bisnis Anda ditangguhkan (SUSPENDED), silakan hubungi customer support")
	}
	return nil
}

func (s *businessService) GoogleOAuthURL(_ context.Context, state string) string {
	return s.oauthCfg.AuthCodeURL(state, oauth2.AccessTypeOffline)
}

func (s *businessService) GoogleOAuthURLWithRedirect(_ context.Context, state, redirectURI string) string {
	if trimmed := strings.TrimSpace(redirectURI); trimmed != "" {
		return s.oauthCfg.AuthCodeURL(state, oauth2.AccessTypeOffline, oauth2.SetAuthURLParam("redirect_uri", trimmed))
	}
	return s.oauthCfg.AuthCodeURL(state, oauth2.AccessTypeOffline)
}

func (s *businessService) GetMe(ctx context.Context, businessID string) (*domain.Business, error) {
	return s.repo.GetByID(ctx, businessID)
}

func (s *businessService) GetBootstrap(ctx context.Context, businessID string) (*domain.BusinessBootstrapDTO, error) {
	if err := s.assertNotSuspended(ctx, businessID); err != nil {
		return nil, err
	}

	business, err := s.repo.GetByID(ctx, businessID)
	if err != nil {
		return nil, err
	}

	var tenantDB *gorm.DB
	if s.tenantManager != nil {
		tenantDB, err = s.tenantManager.GetBusinessDB(ctx, businessID)
		if err != nil {
			return nil, fmt.Errorf("gagal mengakses database bisnis: %w", err)
		}
	} else {
		tenantDB = database.GetDB(ctx, nil)
	}

	outlets := make([]*domain.Outlet, 0)
	steps := domain.OnboardingStepsStatus{}
	var defaultCategoryID *string

	if tenantDB != nil {
		if err := tenantDB.WithContext(ctx).
			Where("business_id = ? AND COALESCE(is_deleted, false) = false", businessID).
			Order("created_at asc").
			Find(&outlets).Error; err != nil {
			return nil, fmt.Errorf("gagal mengambil daftar outlet: %w", err)
		}
		steps.Outlet = len(outlets) > 0

		if steps.Outlet {
			var flags struct {
				HasStaff       bool `gorm:"column:has_staff"`
				HasCategory    bool `gorm:"column:has_category"`
				HasRawMaterial bool `gorm:"column:has_raw_material"`
				HasProduct     bool `gorm:"column:has_product"`
			}
			const existsSQL = `
SELECT
	EXISTS(
		SELECT 1 FROM users u
		INNER JOIN outlets o ON o.id = u.outlet_id
		WHERE o.business_id = ? AND COALESCE(o.is_deleted, false) = false AND COALESCE(u.is_deleted, false) = false
	) AS has_staff,
	EXISTS(
		SELECT 1 FROM product_categories c
		INNER JOIN outlets o ON o.id = c.outlet_id
		WHERE o.business_id = ? AND COALESCE(o.is_deleted, false) = false AND COALESCE(c.is_deleted, false) = false
	) AS has_category,
	EXISTS(
		SELECT 1 FROM raw_materials r
		INNER JOIN outlets o ON o.id = r.outlet_id
		WHERE o.business_id = ? AND COALESCE(o.is_deleted, false) = false AND COALESCE(r.is_deleted, false) = false
	) AS has_raw_material,
	EXISTS(
		SELECT 1 FROM products p
		INNER JOIN outlets o ON o.id = p.outlet_id
		WHERE o.business_id = ? AND COALESCE(o.is_deleted, false) = false AND COALESCE(p.is_deleted, false) = false
	) AS has_product
`
			if err := tenantDB.WithContext(ctx).Raw(existsSQL, businessID, businessID, businessID, businessID).Scan(&flags).Error; err != nil {
				return nil, fmt.Errorf("gagal memeriksa status onboarding: %w", err)
			}
			steps.Staff = flags.HasStaff
			steps.Category = flags.HasCategory
			steps.RawMaterial = flags.HasRawMaterial
			steps.Product = flags.HasProduct

			if steps.Category && !steps.Product {
				var cat struct {
					ID string `gorm:"column:id"`
				}
				if err := tenantDB.WithContext(ctx).
					Table("product_categories").
					Select("id").
					Where("outlet_id = ? AND COALESCE(is_deleted, false) = false", outlets[0].ID).
					Order("name asc").
					Limit(1).
					Scan(&cat).Error; err == nil && cat.ID != "" {
					idCopy := cat.ID
					defaultCategoryID = &idCopy
				}
			}
		}
	}

	completed := steps.Outlet && steps.Staff && steps.Category && steps.RawMaterial && steps.Product
	return &domain.BusinessBootstrapDTO{
		Business: business,
		Outlets:  outlets,
		Onboarding: domain.BusinessOnboardingStatus{
			Completed:         completed,
			Steps:             steps,
			DefaultCategoryID: defaultCategoryID,
		},
	}, nil
}

func (s *businessService) CompleteTour(ctx context.Context, businessID string) (*domain.Business, error) {
	if err := s.repo.MarkTourCompleted(ctx, businessID); err != nil {
		return nil, err
	}
	return s.repo.GetByID(ctx, businessID)
}

var validMenuSubdomainRe = regexp.MustCompile(`^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$`)

var reservedMenuSubdomains = map[string]bool{
	"www": true, "api": true, "admin": true, "app": true, "pos": true,
	"menu": true, "mail": true, "ftp": true, "cdn": true, "static": true,
	"staging": true, "dev": true, "billing": true, "support": true, "auth": true,
}

func (s *businessService) UpdateMenuSubdomain(ctx context.Context, businessID, subdomain string) (*domain.Business, error) {
	slug := strings.ToLower(strings.TrimSpace(subdomain))
	if !validMenuSubdomainRe.MatchString(slug) {
		return nil, errors.New("subdomain hanya boleh huruf kecil, angka, dan tanda hubung (3-63 karakter)")
	}
	if reservedMenuSubdomains[slug] {
		return nil, errors.New("subdomain tersebut dicadangkan oleh sistem")
	}
	if existing, err := s.repo.GetByMenuSubdomain(ctx, slug); err == nil && existing != nil && existing.ID != businessID {
		return nil, errors.New("subdomain sudah digunakan bisnis lain")
	}
	if err := s.repo.UpdateMenuSubdomain(ctx, businessID, slug); err != nil {
		return nil, errors.New("gagal menyimpan subdomain menu")
	}
	return s.repo.GetByID(ctx, businessID)
}

func (s *businessService) GoogleOAuthCallback(ctx context.Context, code, _ string) (*domain.LoginBusinessResponse, error) {
	return s.exchangeGoogleCodeAndLogin(ctx, code, "")
}

func (s *businessService) GoogleOAuthExchange(ctx context.Context, code, redirectURI string) (*domain.LoginBusinessResponse, error) {
	return s.exchangeGoogleCodeAndLogin(ctx, code, redirectURI)
}

func (s *businessService) exchangeGoogleCodeAndLogin(ctx context.Context, code, redirectURI string) (*domain.LoginBusinessResponse, error) {
	var opts []oauth2.AuthCodeOption
	if trimmed := strings.TrimSpace(redirectURI); trimmed != "" {
		opts = append(opts, oauth2.SetAuthURLParam("redirect_uri", trimmed))
	}
	oauthToken, err := s.oauthCfg.Exchange(ctx, code, opts...)
	if err != nil {
		return nil, errors.New("gagal menukar kode OAuth")
	}

	info, err := fetchGoogleUserInfo(ctx, oauthToken.AccessToken)
	if err != nil {
		return nil, err
	}

	googleID := info.Sub
	business, err := s.repo.GetByGoogleID(ctx, googleID)
	if err != nil {
		// Not found — upsert (link ke akun lama via email, atau buat baru).
		id := utils.GenerateRandomString(8)
		serialBusiness := buildSerialBusiness(info.Name, "")
		business = &domain.Business{
			ID:             id,
			SerialBusiness: serialBusiness,
			Email:          info.Email,
			GoogleID:       &googleID,
			Name:           info.Name,
			OwnerName:      info.Name,
		}

		if err := s.txManager.WithTransaction(ctx, func(txCtx context.Context) error {
			if err := s.repo.UpsertByGoogle(txCtx, business); err != nil {
				return err
			}
			// Fetch setelah upsert agar ID dan SerialBusiness konsisten dengan yang
			// tersimpan (conflict case: email sudah ada, ID-nya berbeda dari yang kita buat).
			fetched, err := s.repo.GetByEmail(txCtx, info.Email)
			if err != nil {
				return err
			}
			*business = *fetched

			if s.saasRepo != nil {
				if _, err := s.saasRepo.GetSubscriptionByBusinessID(txCtx, business.ID); err != nil {
					sub := &domain.Subscription{
						BusinessID: business.ID,
						PlanID:     "plan_free",
						Status:     "ACTIVE",
						StartedAt:  time.Now(),
					}
					_ = s.saasRepo.CreateSubscription(txCtx, sub)
				}
				if _, err := s.saasRepo.GetWalletByBusinessID(txCtx, business.ID); err != nil {
					wallet := &domain.MerchantWallet{
						BusinessID: business.ID,
					}
					_ = s.saasRepo.CreateWallet(txCtx, wallet)
				}
			}

			if s.tenantManager != nil {
				// CreateNewTenantDatabase idempotent — aman dipanggil untuk akun lama.
				if err := s.tenantManager.CreateNewTenantDatabase(business.ID); err != nil {
					return fmt.Errorf("gagal membuat database tenant: %w", err)
				}
			}
			return nil
		}); err != nil {
			return nil, err
		}
	}

	if err := s.assertNotSuspended(ctx, business.ID); err != nil {
		return nil, err
	}

	resp, err := s.buildAuthResponse(business)
	if err != nil {
		return nil, err
	}
	return &domain.LoginBusinessResponse{
		Business:     resp.Business,
		AccessToken:  resp.AccessToken,
		RefreshToken: resp.RefreshToken,
	}, nil
}

// buildAuthResponse membuat pasangan access+refresh token untuk business.
func (s *businessService) buildAuthResponse(business *domain.Business) (*domain.RegisterBusinessResponse, error) {
	accessToken, err := s.tokenMaker.CreateToken(token.Payload{
		ID:    business.ID,
		Email: business.Email,
		Type:  "access",
	}, 24*time.Hour)
	if err != nil {
		return nil, errors.New("gagal membuat access token")
	}

	refreshToken, err := s.tokenMaker.CreateToken(token.Payload{
		ID:    business.ID,
		Email: business.Email,
		Type:  "refresh",
	}, 7*24*time.Hour)
	if err != nil {
		return nil, errors.New("gagal membuat refresh token")
	}

	return &domain.RegisterBusinessResponse{
		Business:     business,
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
	}, nil
}

// buildSerialBusiness menghasilkan kode serial unik dari nama bisnis + pemilik + tanggal + suffix acak.
func buildSerialBusiness(name, ownerName string) string {
	nameRunes := []rune(strings.TrimSpace(name))
	namePrefix := "XXX"
	if len(nameRunes) >= 3 {
		namePrefix = strings.ToUpper(string(nameRunes[:3]))
	} else if len(nameRunes) > 0 {
		namePrefix = strings.ToUpper(string(nameRunes))
	}

	ownerRunes := []rune(strings.TrimSpace(ownerName))
	ownerPrefix := "XX"
	if len(ownerRunes) >= 2 {
		ownerPrefix = strings.ToUpper(string(ownerRunes[:2]))
	} else if len(ownerRunes) > 0 {
		ownerPrefix = strings.ToUpper(string(ownerRunes))
	}

	return fmt.Sprintf("%s%s%s%s", namePrefix, ownerPrefix, time.Now().Format("020106"), utils.GenerateRandomString(4))
}

type googleUserInfo struct {
	ID    string `json:"id"`
	Sub   string `json:"sub"`
	Email string `json:"email"`
	Name  string `json:"name"`
}

func fetchGoogleUserInfo(ctx context.Context, accessToken string) (*googleUserInfo, error) {
	// oauth2/v2/userinfo mengembalikan `id`, sedangkan openidconnect v1 mengembalikan `sub` — dukung keduanya
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://www.googleapis.com/oauth2/v2/userinfo", nil)
	if err != nil {
		return nil, errors.New("gagal membuat request ke Google")
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, errors.New("gagal mengambil info pengguna dari Google")
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, errors.New("Google menolak access token")
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, errors.New("gagal membaca respons Google")
	}

	var info googleUserInfo
	if err := json.Unmarshal(body, &info); err != nil {
		return nil, errors.New("gagal memproses data pengguna dari Google")
	}

	if info.Sub == "" {
		info.Sub = info.ID
	}
	if strings.TrimSpace(info.Name) == "" {
		info.Name = info.Email
	}

	if info.Sub == "" || info.Email == "" {
		return nil, errors.New("data pengguna Google tidak lengkap")
	}

	return &info, nil
}

func (s *businessService) ForgotPassword(ctx context.Context, req *domain.ForgotPasswordRequest) error {
	// Selalu kembalikan nil agar tidak bisa enumerate email (timing-safe).
	business, err := s.repo.GetByEmail(ctx, req.Email)
	if err != nil {
		// Email tidak ditemukan — diam saja.
		return nil
	}

	// Buat token acak 32 byte = 64 hex char.
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return errors.New("gagal membuat token reset")
	}
	resetToken := hex.EncodeToString(b)
	tokenHash := sha256.Sum256([]byte(resetToken))

	rt := &domain.PasswordResetToken{
		BusinessID: business.ID,
		Token:      hex.EncodeToString(tokenHash[:]),
		ExpiresAt:  time.Now().Add(15 * time.Minute),
	}
	if err := s.repo.SaveResetToken(ctx, rt); err != nil {
		return errors.New("gagal menyimpan token reset")
	}

	// Hanya log link reset di environment local/dev.
	if env := os.Getenv("APP_ENV"); env == "" || env == "local" {
		frontendURL := os.Getenv("FRONTEND_URL")
		if frontendURL == "" {
			frontendURL = "http://localhost:3000"
		}
		logger.Info("[DEV] Password reset link",
			"url", fmt.Sprintf("%s/reset-password?token=%s", frontendURL, resetToken),
			"email", req.Email,
		)
	}
	return nil
}

func (s *businessService) ResetPassword(ctx context.Context, req *domain.ResetPasswordRequest) error {
	if req.NewPassword != req.ConfirmationPassword {
		return errors.New("password tidak cocok")
	}
	if len(req.NewPassword) < 8 {
		return errors.New("password minimal 8 karakter")
	}

	tokenHash := sha256.Sum256([]byte(req.Token))
	rt, err := s.repo.GetResetToken(ctx, hex.EncodeToString(tokenHash[:]))
	if err != nil {
		return errors.New("token tidak valid")
	}
	if rt.UsedAt != nil {
		return errors.New("token sudah digunakan")
	}
	if time.Now().After(rt.ExpiresAt) {
		return errors.New("token sudah kadaluwarsa")
	}

	hashed, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		return errors.New("gagal mengenkripsi password")
	}

	if err := s.repo.UpdatePassword(ctx, rt.BusinessID, string(hashed)); err != nil {
		return errors.New("gagal memperbarui password")
	}
	if err := s.repo.MarkResetTokenUsed(ctx, rt.ID); err != nil {
		logger.Error("gagal mark token used", "error", err)
	}
	return nil
}
