package service_test

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/token"
)

type fakeSupplierRepo struct {
	mu          sync.Mutex
	byID        map[string]*domain.Supplier
	byEmail     map[string]*domain.Supplier
	txs         map[string][]*domain.SupplierCreditTransaction
	nextIDCount int
}

func newFakeSupplierRepo() *fakeSupplierRepo {
	return &fakeSupplierRepo{
		byID:    make(map[string]*domain.Supplier),
		byEmail: make(map[string]*domain.Supplier),
		txs:     make(map[string][]*domain.SupplierCreditTransaction),
	}
}

func (r *fakeSupplierRepo) Create(_ context.Context, s *domain.Supplier) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	email := strings.ToLower(s.Email)
	if _, exists := r.byEmail[email]; exists {
		return domain.ErrSupplierEmailExists
	}
	r.nextIDCount++
	if s.ID == "" {
		s.ID = "00000000-0000-0000-0000-00000000000" + string(rune('0'+r.nextIDCount))
	}
	cp := *s
	r.byID[s.ID] = &cp
	r.byEmail[email] = &cp
	return nil
}

func (r *fakeSupplierRepo) FindByEmail(_ context.Context, email string) (*domain.Supplier, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	s, ok := r.byEmail[strings.ToLower(strings.TrimSpace(email))]
	if !ok {
		return nil, domain.ErrSupplierNotFound
	}
	cp := *s
	return &cp, nil
}

func (r *fakeSupplierRepo) FindByID(_ context.Context, id string) (*domain.Supplier, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	s, ok := r.byID[id]
	if !ok {
		return nil, domain.ErrSupplierNotFound
	}
	cp := *s
	return &cp, nil
}

func (r *fakeSupplierRepo) UpdateProfile(_ context.Context, s *domain.Supplier) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.byID[s.ID]; !ok {
		return domain.ErrSupplierNotFound
	}
	cp := *s
	r.byID[s.ID] = &cp
	r.byEmail[strings.ToLower(cp.Email)] = &cp
	return nil
}

func (r *fakeSupplierRepo) ListForLandlord(_ context.Context, filter domain.LandlordSupplierFilter) ([]*domain.Supplier, int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []*domain.Supplier
	for _, s := range r.byID {
		if filter.Status != "" && filter.Status != "ALL" && s.VerificationStatus != filter.Status {
			continue
		}
		cp := *s
		out = append(out, &cp)
	}
	return out, int64(len(out)), nil
}

func (r *fakeSupplierRepo) UpdateVerificationStatus(_ context.Context, id, status, reason, reviewedBy string) (*domain.Supplier, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	s, ok := r.byID[id]
	if !ok {
		return nil, domain.ErrSupplierNotFound
	}
	s.VerificationStatus = status
	s.RejectionReason = reason
	if status == domain.SupplierStatusVerified {
		now := time.Now()
		s.VerifiedAt = &now
		s.VerifiedBy = &reviewedBy
		s.RejectionReason = ""
	}
	cp := *s
	return &cp, nil
}

func (r *fakeSupplierRepo) AdjustCreditsAtomic(_ context.Context, supplierID string, delta int64, txType, refType string, refID *string, note string, createdBy *string) (*domain.SupplierCreditTransaction, int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	s, ok := r.byID[supplierID]
	if !ok {
		return nil, 0, domain.ErrSupplierNotFound
	}
	if s.AdCreditBalance+delta < 0 {
		return nil, 0, domain.ErrInsufficientSupplierCredits
	}
	s.AdCreditBalance += delta
	ledger := &domain.SupplierCreditTransaction{
		ID:            "tx-1",
		SupplierID:    supplierID,
		TxType:        txType,
		Amount:        delta,
		BalanceAfter:  s.AdCreditBalance,
		ReferenceType: refType,
		ReferenceID:   refID,
		Note:          note,
		CreatedBy:     createdBy,
		CreatedAt:     time.Now(),
	}
	r.txs[supplierID] = append(r.txs[supplierID], ledger)
	return ledger, s.AdCreditBalance, nil
}

func (r *fakeSupplierRepo) ListCreditTransactions(_ context.Context, supplierID string, _ int) ([]*domain.SupplierCreditTransaction, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.txs[supplierID], nil
}

func TestSupplierLifecycleAndCredits(t *testing.T) {
	tm, err := token.NewPasetoMaker("12345678901234567890123456789012")
	if err != nil {
		t.Fatalf("token maker: %v", err)
	}
	repo := newFakeSupplierRepo()
	svc := service.NewSupplierService(repo, database.NewMockTransactionManager(), tm)
	ctx := context.Background()

	// 1. Register
	reg, err := svc.Register(ctx, &domain.SupplierRegisterRequest{
		Email:       "PT.Susu@Example.com",
		Password:    "strongpass123",
		CompanyName: "PT Susu Nusantara",
		PICName:     "Budi",
		Phone:       "08123456789",
		City:        "Bandung",
	})
	if err != nil {
		t.Fatalf("register failed: %v", err)
	}
	if reg.Supplier.VerificationStatus != domain.SupplierStatusPendingVerification {
		t.Fatalf("expected PENDING_VERIFICATION, got %s", reg.Supplier.VerificationStatus)
	}
	if !strings.HasPrefix(reg.Supplier.StaticVANumber, "8808") {
		t.Fatalf("expected static VA prefix 8808, got %s", reg.Supplier.StaticVANumber)
	}
	payload, err := tm.VerifyToken(reg.AccessToken)
	if err != nil || payload.Type != "supplier" {
		t.Fatalf("expected supplier access token, err=%v payload=%+v", err, payload)
	}

	// 2. Duplicate email rejected
	if _, err := svc.Register(ctx, &domain.SupplierRegisterRequest{
		Email:       "pt.susu@example.com",
		Password:    "strongpass123",
		CompanyName: "Dup",
		PICName:     "A",
		Phone:       "0811",
	}); !errors.Is(err, domain.ErrSupplierEmailExists) {
		t.Fatalf("expected ErrSupplierEmailExists, got %v", err)
	}

	// 3. Refresh rejects access token, accepts refresh token
	if _, err := svc.RefreshToken(ctx, &domain.SupplierRefreshRequest{RefreshToken: reg.AccessToken}); !errors.Is(err, domain.ErrSupplierInvalidCredentials) {
		t.Fatalf("expected refresh to reject access token, got %v", err)
	}
	refreshed, err := svc.RefreshToken(ctx, &domain.SupplierRefreshRequest{RefreshToken: reg.RefreshToken})
	if err != nil || refreshed.AccessToken == "" {
		t.Fatalf("refresh failed: %v", err)
	}

	// 4. Update Static VA profile
	newBank := "mandiri"
	newVA := "88089999000011"
	updated, err := svc.UpdateProfile(ctx, reg.Supplier.ID, &domain.UpdateSupplierProfileRequest{
		StaticVABank:   &newBank,
		StaticVANumber: &newVA,
	})
	if err != nil || updated.StaticVABank != "MANDIRI" || updated.StaticVANumber != newVA {
		t.Fatalf("update profile failed: err=%v sup=%+v", err, updated)
	}

	// 5. Landlord Verify & Grant Credits
	verified, err := svc.VerifySupplier(ctx, reg.Supplier.ID, "landlord-1")
	if err != nil || verified.VerificationStatus != domain.SupplierStatusVerified {
		t.Fatalf("verify failed: err=%v sup=%+v", err, verified)
	}
	tx, bal, err := svc.GrantCredits(ctx, reg.Supplier.ID, "landlord-1", &domain.LandlordGrantCreditsRequest{
		Amount: 500,
		Note:   "Bonus onboarding",
	})
	if err != nil || bal != 500 || tx.TxType != domain.CreditTxLandlordGrant {
		t.Fatalf("grant credits failed: err=%v bal=%d tx=%+v", err, bal, tx)
	}
	// Over-deduct blocked
	if _, _, err := svc.GrantCredits(ctx, reg.Supplier.ID, "landlord-1", &domain.LandlordGrantCreditsRequest{
		Amount: -600,
	}); !errors.Is(err, domain.ErrInsufficientSupplierCredits) {
		t.Fatalf("expected ErrInsufficientSupplierCredits, got %v", err)
	}

	// 6. Suspend blocks Login
	if _, err := svc.SuspendSupplier(ctx, reg.Supplier.ID, "landlord-1", ""); !errors.Is(err, domain.ErrInvalidSupplierInput) {
		t.Fatalf("expected empty suspend reason to fail, got %v", err)
	}
	if _, err := svc.SuspendSupplier(ctx, reg.Supplier.ID, "landlord-1", "Pelanggaran"); err != nil {
		t.Fatalf("suspend failed: %v", err)
	}
	if _, err := svc.Login(ctx, &domain.SupplierLoginRequest{
		Email:    "pt.susu@example.com",
		Password: "strongpass123",
	}); !errors.Is(err, domain.ErrSupplierSuspended) {
		t.Fatalf("expected ErrSupplierSuspended on login, got %v", err)
	}
}
