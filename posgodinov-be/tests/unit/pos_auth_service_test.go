package unit

import (
	"context"
	"errors"
	"testing"

	"golang.org/x/crypto/bcrypt"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/token"
)

type MockBusinessRepositoryForAuth struct {
	businesses []*domain.Business
}

func (m *MockBusinessRepositoryForAuth) Create(ctx context.Context, b *domain.Business) error { return nil }
func (m *MockBusinessRepositoryForAuth) GetByEmail(ctx context.Context, email string) (*domain.Business, error) { return nil, nil }
func (m *MockBusinessRepositoryForAuth) GetByID(ctx context.Context, id string) (*domain.Business, error) { return nil, nil }
func (m *MockBusinessRepositoryForAuth) LockByID(ctx context.Context, id string) (*domain.Business, error) { return nil, nil }

func (m *MockBusinessRepositoryForAuth) GetBySerialBusiness(ctx context.Context, serial string) (*domain.Business, error) {
	for _, b := range m.businesses {
		if b.SerialBusiness == serial {
			return b, nil
		}
	}
	return nil, errors.New("business not found")
}

func (m *MockBusinessRepositoryForAuth) GetByGoogleID(ctx context.Context, googleID string) (*domain.Business, error) {
	return nil, errors.New("not found")
}

func (m *MockBusinessRepositoryForAuth) UpsertByGoogle(ctx context.Context, b *domain.Business) error {
	return nil
}

func (m *MockBusinessRepositoryForAuth) SaveResetToken(_ context.Context, _ *domain.PasswordResetToken) error {
	return nil
}

func (m *MockBusinessRepositoryForAuth) GetResetToken(_ context.Context, _ string) (*domain.PasswordResetToken, error) {
	return nil, errors.New("not found")
}

func (m *MockBusinessRepositoryForAuth) MarkResetTokenUsed(_ context.Context, _ int) error {
	return nil
}

func (m *MockBusinessRepositoryForAuth) UpdatePassword(_ context.Context, _, _ string) error {
	return nil
}

func (m *MockBusinessRepositoryForAuth) MarkTourCompleted(_ context.Context, _ string) error {
	return nil
}

func (m *MockBusinessRepositoryForAuth) GetByMenuSubdomain(_ context.Context, _ string) (*domain.Business, error) {
	return nil, errors.New("business not found")
}

func (m *MockBusinessRepositoryForAuth) UpdateMenuSubdomain(_ context.Context, _, _ string) error {
	return nil
}

type MockOutletRepositoryForAuth struct {
	outlets []*domain.Outlet
}

func (m *MockOutletRepositoryForAuth) Create(ctx context.Context, o *domain.Outlet) error { return nil }
func (m *MockOutletRepositoryForAuth) CountByBusinessID(ctx context.Context, businessID string) (int64, error) { return 0, nil }
func (m *MockOutletRepositoryForAuth) GetAllByBusinessID(ctx context.Context, businessID string) ([]*domain.Outlet, error) { return nil, nil }
func (m *MockOutletRepositoryForAuth) GetByID(ctx context.Context, id string) (*domain.Outlet, error) { return nil, nil }
func (m *MockOutletRepositoryForAuth) UpdateMenuSettings(_ context.Context, _ string, _ *bool, _ *string, _ bool) error { return nil }
func (m *MockOutletRepositoryForAuth) UpdateReceiptSettings(_ context.Context, _, _ string, _ domain.JSONB) error {
	return nil
}
func (m *MockOutletRepositoryForAuth) UpdateAllReceiptSettingsByBusiness(_ context.Context, _, _ string, _ domain.JSONB) error {
	return nil
}

func (m *MockOutletRepositoryForAuth) GetBySerialOutlet(ctx context.Context, businessID, serial string) (*domain.Outlet, error) {
	for _, o := range m.outlets {
		if o.BusinessID == businessID && o.SerialOutlet == serial {
			return o, nil
		}
	}
	return nil, errors.New("outlet not found")
}

func TestBindDevice(t *testing.T) {
	ctx := context.Background()

	mockBusinessRepo := &MockBusinessRepositoryForAuth{}
	mockOutletRepo := &MockOutletRepositoryForAuth{}
	tokenMaker, _ := token.NewPasetoMaker("01234567890123456789012345678901")

	svc := service.NewPOSAuthService(mockBusinessRepo, mockOutletRepo, tokenMaker, nil)

	hashedPass, _ := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.DefaultCost)
	hashedStr := string(hashedPass)
	mockBusinessRepo.businesses = append(mockBusinessRepo.businesses, &domain.Business{
		ID:             "biz-1",
		SerialBusiness: "BIZ-001",
		Password:       &hashedStr,
	})

	mockOutletRepo.outlets = append(mockOutletRepo.outlets, &domain.Outlet{
		ID:           "out-1",
		BusinessID:   "biz-1",
		SerialOutlet: "OUT-001",
	})

	// 1. Success case
	req := &domain.DeviceBindRequest{
		SerialBusiness: "BIZ-001",
		SerialOutlet:   "OUT-001",
		Password:       "password123",
	}

	res, err := svc.BindDevice(ctx, req)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if res.DeviceToken == "" {
		t.Error("expected valid device token")
	}

	// 2. Invalid Business Serial
	reqInvalidBiz := &domain.DeviceBindRequest{
		SerialBusiness: "BIZ-002",
		SerialOutlet:   "OUT-001",
		Password:       "password123",
	}
	_, err = svc.BindDevice(ctx, reqInvalidBiz)
	if err == nil {
		t.Error("expected error for invalid business serial")
	}

	// 3. Invalid Password
	reqInvalidPass := &domain.DeviceBindRequest{
		SerialBusiness: "BIZ-001",
		SerialOutlet:   "OUT-001",
		Password:       "wrongpass",
	}
	_, err = svc.BindDevice(ctx, reqInvalidPass)
	if err == nil {
		t.Error("expected error for invalid password")
	}

	// 4. Invalid Outlet Serial
	reqInvalidOut := &domain.DeviceBindRequest{
		SerialBusiness: "BIZ-001",
		SerialOutlet:   "OUT-002",
		Password:       "password123",
	}
	_, err = svc.BindDevice(ctx, reqInvalidOut)
	if err == nil {
		t.Error("expected error for invalid outlet serial")
	}
}
