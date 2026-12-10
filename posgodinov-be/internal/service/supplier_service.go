package service

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/pkg/token"
)

const (
	supplierAccessTokenTTL  = 8 * time.Hour
	supplierRefreshTokenTTL = 7 * 24 * time.Hour
	defaultVAInstructions   = "Transfer sesuai total tagihan ke nomor Virtual Account di atas, lalu klik tombol Saya Sudah Bayar pada halaman Purchase Order."
)

type supplierService struct {
	repo       domain.SupplierRepository
	txManager  database.TransactionManager
	tokenMaker token.TokenMaker
}

func NewSupplierService(
	repo domain.SupplierRepository,
	txManager database.TransactionManager,
	tokenMaker token.TokenMaker,
) domain.SupplierService {
	return &supplierService{
		repo:       repo,
		txManager:  txManager,
		tokenMaker: tokenMaker,
	}
}

func generateMockStaticVA() string {
	n, err := rand.Int(rand.Reader, big.NewInt(10_000_000_000))
	if err != nil {
		return fmt.Sprintf("8808%010d", time.Now().UnixNano()%10_000_000_000)
	}
	return fmt.Sprintf("8808%010d", n.Int64())
}

func (s *supplierService) issueTokens(sup *domain.Supplier) (*domain.SupplierAuthResponse, error) {
	accessToken, err := s.tokenMaker.CreateToken(token.Payload{
		ID:    sup.ID,
		Email: sup.Email,
		Type:  "supplier",
		Role:  "SUPPLIER",
	}, supplierAccessTokenTTL)
	if err != nil {
		return nil, err
	}

	refreshToken, err := s.tokenMaker.CreateToken(token.Payload{
		ID:    sup.ID,
		Email: sup.Email,
		Type:  "supplier_refresh",
		Role:  "SUPPLIER",
	}, supplierRefreshTokenTTL)
	if err != nil {
		return nil, err
	}

	return &domain.SupplierAuthResponse{
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
		Supplier:     sup,
	}, nil
}

func (s *supplierService) Register(ctx context.Context, req *domain.SupplierRegisterRequest) (*domain.SupplierAuthResponse, error) {
	email := strings.ToLower(strings.TrimSpace(req.Email))
	companyName := strings.TrimSpace(req.CompanyName)
	picName := strings.TrimSpace(req.PICName)
	phone := strings.TrimSpace(req.Phone)

	if email == "" || !strings.Contains(email, "@") || len(req.Password) < 8 || companyName == "" || picName == "" || phone == "" {
		return nil, fmt.Errorf("%w: email, password (min 8 karakter), nama perusahaan, PIC, dan nomor telepon wajib diisi", domain.ErrInvalidSupplierInput)
	}

	if _, err := s.repo.FindByEmail(ctx, email); err == nil {
		return nil, domain.ErrSupplierEmailExists
	} else if !errors.Is(err, domain.ErrSupplierNotFound) {
		return nil, err
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	bank := strings.ToUpper(strings.TrimSpace(req.StaticVABank))
	if bank == "" {
		bank = "BCA"
	}

	supplier := &domain.Supplier{
		Email:               email,
		PasswordHash:        string(hash),
		CompanyName:         companyName,
		PICName:             picName,
		Phone:               phone,
		Address:             strings.TrimSpace(req.Address),
		City:                strings.TrimSpace(req.City),
		Description:         strings.TrimSpace(req.Description),
		VerificationStatus:  domain.SupplierStatusPendingVerification,
		StaticVABank:        bank,
		StaticVANumber:      generateMockStaticVA(),
		StaticVAAccountName: companyName,
		PaymentInstructions: defaultVAInstructions,
	}

	if err := s.repo.Create(ctx, supplier); err != nil {
		return nil, err
	}

	return s.issueTokens(supplier)
}

func (s *supplierService) Login(ctx context.Context, req *domain.SupplierLoginRequest) (*domain.SupplierAuthResponse, error) {
	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" || req.Password == "" {
		return nil, domain.ErrSupplierInvalidCredentials
	}

	supplier, err := s.repo.FindByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, domain.ErrSupplierNotFound) {
			return nil, domain.ErrSupplierInvalidCredentials
		}
		return nil, err
	}

	if err := bcrypt.CompareHashAndPassword([]byte(supplier.PasswordHash), []byte(req.Password)); err != nil {
		return nil, domain.ErrSupplierInvalidCredentials
	}

	if supplier.VerificationStatus == domain.SupplierStatusSuspended {
		return nil, domain.ErrSupplierSuspended
	}

	return s.issueTokens(supplier)
}

func (s *supplierService) RefreshToken(ctx context.Context, req *domain.SupplierRefreshRequest) (*domain.SupplierAuthResponse, error) {
	if strings.TrimSpace(req.RefreshToken) == "" {
		return nil, domain.ErrSupplierInvalidCredentials
	}

	payload, err := s.tokenMaker.VerifyToken(req.RefreshToken)
	if err != nil || payload.Type != "supplier_refresh" {
		return nil, domain.ErrSupplierInvalidCredentials
	}

	supplier, err := s.repo.FindByID(ctx, payload.ID)
	if err != nil {
		return nil, err
	}
	if supplier.VerificationStatus == domain.SupplierStatusSuspended {
		return nil, domain.ErrSupplierSuspended
	}

	return s.issueTokens(supplier)
}

func (s *supplierService) GetProfile(ctx context.Context, supplierID string) (*domain.Supplier, error) {
	return s.repo.FindByID(ctx, supplierID)
}

func (s *supplierService) UpdateProfile(ctx context.Context, supplierID string, req *domain.UpdateSupplierProfileRequest) (*domain.Supplier, error) {
	supplier, err := s.repo.FindByID(ctx, supplierID)
	if err != nil {
		return nil, err
	}

	if req.CompanyName != nil {
		v := strings.TrimSpace(*req.CompanyName)
		if v == "" {
			return nil, fmt.Errorf("%w: nama perusahaan tidak boleh kosong", domain.ErrInvalidSupplierInput)
		}
		supplier.CompanyName = v
	}
	if req.PICName != nil {
		v := strings.TrimSpace(*req.PICName)
		if v == "" {
			return nil, fmt.Errorf("%w: nama PIC tidak boleh kosong", domain.ErrInvalidSupplierInput)
		}
		supplier.PICName = v
	}
	if req.Phone != nil {
		v := strings.TrimSpace(*req.Phone)
		if v == "" {
			return nil, fmt.Errorf("%w: nomor telepon tidak boleh kosong", domain.ErrInvalidSupplierInput)
		}
		supplier.Phone = v
	}
	if req.Address != nil {
		supplier.Address = strings.TrimSpace(*req.Address)
	}
	if req.City != nil {
		supplier.City = strings.TrimSpace(*req.City)
	}
	if req.LogoURL != nil {
		supplier.LogoURL = strings.TrimSpace(*req.LogoURL)
	}
	if req.Description != nil {
		supplier.Description = strings.TrimSpace(*req.Description)
	}
	if req.StaticVABank != nil {
		v := strings.ToUpper(strings.TrimSpace(*req.StaticVABank))
		if v == "" || len(v) > 30 {
			return nil, fmt.Errorf("%w: nama bank VA tidak valid", domain.ErrInvalidSupplierInput)
		}
		supplier.StaticVABank = v
	}
	if req.StaticVANumber != nil {
		v := strings.TrimSpace(*req.StaticVANumber)
		if v == "" || len(v) > 40 {
			return nil, fmt.Errorf("%w: nomor VA statis tidak valid", domain.ErrInvalidSupplierInput)
		}
		supplier.StaticVANumber = v
	}
	if req.StaticVAAccountName != nil {
		v := strings.TrimSpace(*req.StaticVAAccountName)
		if v == "" || len(v) > 120 {
			return nil, fmt.Errorf("%w: nama penerima VA tidak valid", domain.ErrInvalidSupplierInput)
		}
		supplier.StaticVAAccountName = v
	}
	if req.PaymentInstructions != nil {
		supplier.PaymentInstructions = strings.TrimSpace(*req.PaymentInstructions)
	}

	if err := s.repo.UpdateProfile(ctx, supplier); err != nil {
		return nil, err
	}
	return supplier, nil
}

func (s *supplierService) ListForLandlord(ctx context.Context, filter domain.LandlordSupplierFilter) ([]*domain.Supplier, int64, error) {
	return s.repo.ListForLandlord(ctx, filter)
}

func (s *supplierService) GetDetailForLandlord(ctx context.Context, supplierID string) (*domain.SupplierDetailResponse, error) {
	supplier, err := s.repo.FindByID(ctx, supplierID)
	if err != nil {
		return nil, err
	}
	txs, err := s.repo.ListCreditTransactions(ctx, supplierID, 30)
	if err != nil {
		return nil, err
	}
	return &domain.SupplierDetailResponse{
		Supplier:           supplier,
		CreditTransactions: txs,
	}, nil
}

func (s *supplierService) VerifySupplier(ctx context.Context, supplierID, landlordID string) (*domain.Supplier, error) {
	return s.repo.UpdateVerificationStatus(ctx, supplierID, domain.SupplierStatusVerified, "", landlordID)
}

func (s *supplierService) RejectSupplier(ctx context.Context, supplierID, landlordID, reason string) (*domain.Supplier, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return nil, fmt.Errorf("%w: alasan penolakan wajib diisi", domain.ErrInvalidSupplierInput)
	}
	return s.repo.UpdateVerificationStatus(ctx, supplierID, domain.SupplierStatusRejected, reason, landlordID)
}

func (s *supplierService) SuspendSupplier(ctx context.Context, supplierID, landlordID, reason string) (*domain.Supplier, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return nil, fmt.Errorf("%w: alasan penangguhan wajib diisi", domain.ErrInvalidSupplierInput)
	}
	return s.repo.UpdateVerificationStatus(ctx, supplierID, domain.SupplierStatusSuspended, reason, landlordID)
}

func (s *supplierService) GrantCredits(ctx context.Context, supplierID, landlordID string, req *domain.LandlordGrantCreditsRequest) (*domain.SupplierCreditTransaction, int64, error) {
	if req.Amount == 0 {
		return nil, 0, fmt.Errorf("%w: jumlah credits tidak boleh 0", domain.ErrInvalidSupplierInput)
	}

	txType := domain.CreditTxLandlordGrant
	if req.Amount < 0 {
		txType = domain.CreditTxAdjustment
	}
	note := strings.TrimSpace(req.Note)
	if note == "" {
		if req.Amount > 0 {
			note = "Grant Ad Credits oleh Landlord"
		} else {
			note = "Penyesuaian Ad Credits oleh Landlord"
		}
	}

	var ledger *domain.SupplierCreditTransaction
	var newBalance int64
	err := s.txManager.WithTransaction(ctx, func(txCtx context.Context) error {
		var adjErr error
		var actor *string
		if landlordID != "" {
			actor = &landlordID
		}
		ledger, newBalance, adjErr = s.repo.AdjustCreditsAtomic(txCtx, supplierID, req.Amount, txType, "LANDLORD", nil, note, actor)
		return adjErr
	})
	if err != nil {
		return nil, 0, err
	}
	return ledger, newBalance, nil
}
