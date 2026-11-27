package service

import (
	"context"
	"errors"
	"net/http"
	"testing"
	"time"

	"posgodinov-backend/internal/adapter"
	"posgodinov-backend/internal/domain"
)

type stubMenuBizRepo struct {
	biz     *domain.Business
	updated string
}

func (s *stubMenuBizRepo) Create(context.Context, *domain.Business) error          { return nil }
func (s *stubMenuBizRepo) GetByEmail(context.Context, string) (*domain.Business, error) {
	return nil, errors.New("not found")
}
func (s *stubMenuBizRepo) GetByGoogleID(context.Context, string) (*domain.Business, error) {
	return nil, errors.New("not found")
}
func (s *stubMenuBizRepo) UpsertByGoogle(context.Context, *domain.Business) error { return nil }
func (s *stubMenuBizRepo) GetBySerialBusiness(context.Context, string) (*domain.Business, error) {
	return s.biz, nil
}
func (s *stubMenuBizRepo) GetByID(context.Context, string) (*domain.Business, error) {
	if s.biz == nil {
		return nil, errors.New("not found")
	}
	return s.biz, nil
}
func (s *stubMenuBizRepo) SaveResetToken(context.Context, *domain.PasswordResetToken) error {
	return nil
}
func (s *stubMenuBizRepo) GetResetToken(context.Context, string) (*domain.PasswordResetToken, error) {
	return nil, nil
}
func (s *stubMenuBizRepo) MarkResetTokenUsed(context.Context, int) error     { return nil }
func (s *stubMenuBizRepo) UpdatePassword(context.Context, string, string) error { return nil }
func (s *stubMenuBizRepo) MarkTourCompleted(context.Context, string) error   { return nil }
func (s *stubMenuBizRepo) GetByMenuSubdomain(_ context.Context, sub string) (*domain.Business, error) {
	if s.biz != nil && s.biz.MenuSubdomain != nil && *s.biz.MenuSubdomain == sub {
		return s.biz, nil
	}
	return nil, errors.New("not found")
}
func (s *stubMenuBizRepo) UpdateMenuSubdomain(_ context.Context, _, sub string) error {
	s.updated = sub
	s.biz.MenuSubdomain = &s.updated
	return nil
}

type stubMenuOutletRepo struct{ outlet *domain.Outlet }

func (s *stubMenuOutletRepo) Create(context.Context, *domain.Outlet) error { return nil }
func (s *stubMenuOutletRepo) CountByBusinessID(context.Context, string) (int64, error) {
	return 1, nil
}
func (s *stubMenuOutletRepo) GetAllByBusinessID(context.Context, string) ([]*domain.Outlet, error) {
	return []*domain.Outlet{s.outlet}, nil
}
func (s *stubMenuOutletRepo) GetBySerialOutlet(_ context.Context, _, serial string) (*domain.Outlet, error) {
	if s.outlet != nil && s.outlet.SerialOutlet == serial {
		return s.outlet, nil
	}
	return nil, errors.New("not found")
}
func (s *stubMenuOutletRepo) GetByID(_ context.Context, id string) (*domain.Outlet, error) {
	if s.outlet != nil && s.outlet.ID == id {
		return s.outlet, nil
	}
	return nil, errors.New("not found")
}
func (s *stubMenuOutletRepo) UpdateMenuSettings(_ context.Context, _ string, allow bool) error {
	s.outlet.MenuPayAtCounterEnabled = allow
	return nil
}

type stubMenuCatRepo struct{ cats []*domain.ProductCategory }

func (s *stubMenuCatRepo) Create(context.Context, *domain.ProductCategory) error        { return nil }
func (s *stubMenuCatRepo) CreateBulk(context.Context, []*domain.ProductCategory) error  { return nil }
func (s *stubMenuCatRepo) GetAllByOutletID(context.Context, string) ([]*domain.ProductCategory, error) {
	return s.cats, nil
}
func (s *stubMenuCatRepo) GetByID(context.Context, string) (*domain.ProductCategory, error) {
	return nil, nil
}

type stubMenuProdRepo struct{ prods []*domain.Product }

func (s *stubMenuProdRepo) CreateProductWithRecipes(context.Context, *domain.Product) error { return nil }
func (s *stubMenuProdRepo) CreateBulkProductsWithRecipes(context.Context, []*domain.Product) error {
	return nil
}
func (s *stubMenuProdRepo) GetAllByOutletID(context.Context, string) ([]*domain.Product, error) {
	return s.prods, nil
}
func (s *stubMenuProdRepo) GetByID(context.Context, string) (*domain.Product, error) { return nil, nil }
func (s *stubMenuProdRepo) DeleteProduct(context.Context, string) error              { return nil }
func (s *stubMenuProdRepo) UpdateProductWithRecipes(context.Context, *domain.Product) error {
	return nil
}

type memMenuOrderRepo struct {
	tables []*domain.OutletTable
	orders map[string]*domain.MenuOrder
}

func (m *memMenuOrderRepo) CreateTable(_ context.Context, t *domain.OutletTable) error {
	m.tables = append(m.tables, t)
	return nil
}
func (m *memMenuOrderRepo) CreateTablesBulk(_ context.Context, ts []*domain.OutletTable) error {
	m.tables = append(m.tables, ts...)
	return nil
}
func (m *memMenuOrderRepo) ListTablesByOutlet(context.Context, string) ([]*domain.OutletTable, error) {
	return m.tables, nil
}
func (m *memMenuOrderRepo) GetTableByCode(_ context.Context, _, code string) (*domain.OutletTable, error) {
	for _, t := range m.tables {
		if t.TableCode == code {
			return t, nil
		}
	}
	return nil, errors.New("not found")
}
func (m *memMenuOrderRepo) GetTableByID(_ context.Context, _, id string) (*domain.OutletTable, error) {
	for _, t := range m.tables {
		if t.ID == id {
			return t, nil
		}
	}
	return nil, errors.New("not found")
}
func (m *memMenuOrderRepo) UpdateTable(context.Context, *domain.OutletTable) error { return nil }
func (m *memMenuOrderRepo) DeleteTable(context.Context, string, string) error      { return nil }
func (m *memMenuOrderRepo) CreateOrder(_ context.Context, o *domain.MenuOrder) error {
	o.CreatedAt = time.Now()
	m.orders[o.ID] = o
	return nil
}
func (m *memMenuOrderRepo) GetOrderByID(_ context.Context, id string) (*domain.MenuOrder, error) {
	o, ok := m.orders[id]
	if !ok {
		return nil, errors.New("not found")
	}
	return o, nil
}
func (m *memMenuOrderRepo) GetOrderByGatewayRef(_ context.Context, ref string) (*domain.MenuOrder, error) {
	for _, o := range m.orders {
		if o.GatewayReference != nil && *o.GatewayReference == ref {
			return o, nil
		}
	}
	return nil, errors.New("not found")
}
func (m *memMenuOrderRepo) UpdateOrderStatus(_ context.Context, o *domain.MenuOrder) error {
	m.orders[o.ID] = o
	return nil
}
func (m *memMenuOrderRepo) ListPOSQueueByOutlet(_ context.Context, outletID string) ([]*domain.MenuOrder, error) {
	var out []*domain.MenuOrder
	for _, o := range m.orders {
		if o.OutletID == outletID && ((o.PaymentMethod == domain.MenuPaymentQRIS && o.PaymentStatus == domain.MenuPayStatusPaid && (o.OrderStatus == domain.MenuOrderStatusNew || o.OrderStatus == domain.MenuOrderStatusPreparing)) ||
			(o.PaymentMethod == domain.MenuPaymentPayAtCounter && o.PaymentStatus == domain.MenuPayStatusPending && o.OrderStatus != domain.MenuOrderStatusCancelled)) {
			out = append(out, o)
		}
	}
	return out, nil
}

func TestMenuOrderFlow_QRISAndPayAtCounterAndSubdomain(t *testing.T) {
	sub := "kopiniku"
	biz := &domain.Business{ID: "BIZ00001", Name: "Kopi Niku", MenuSubdomain: &sub}
	outlet := &domain.Outlet{
		ID: "OUT001", BusinessID: biz.ID, SerialOutlet: "OUTLET-01",
		Name: "Cabang Utama", MenuPayAtCounterEnabled: true,
	}
	prodID := "11111111-1111-1111-1111-111111111111"
	catID := "22222222-2222-2222-2222-222222222222"

	bizRepo := &stubMenuBizRepo{biz: biz}
	outletRepo := &stubMenuOutletRepo{outlet: outlet}
	catRepo := &stubMenuCatRepo{cats: []*domain.ProductCategory{{ID: catID, OutletID: outlet.ID, Name: "Kopi"}}}
	prodRepo := &stubMenuProdRepo{prods: []*domain.Product{{ID: prodID, OutletID: outlet.ID, Name: "Es Kopi Susu", Price: 22000, CategoryID: &catID}}}
	menuRepo := &memMenuOrderRepo{orders: make(map[string]*domain.MenuOrder)}

	// Validasi update subdomain
	bizSvc := NewBusinessService(bizRepo, nil, nil, nil, "", "", "")
	if _, err := bizSvc.UpdateMenuSubdomain(context.Background(), biz.ID, "api"); err == nil {
		t.Fatal("expected reserved subdomain to fail")
	}
	if _, err := bizSvc.UpdateMenuSubdomain(context.Background(), biz.ID, "kopiniku"); err != nil {
		t.Fatalf("unexpected subdomain error: %v", err)
	}

	svc := NewMenuOrderService(
		bizRepo, outletRepo, catRepo, prodRepo, nil, nil,
		menuRepo, adapter.NewMockPaymentHubAdapter(), nil,
		"domainpossaya.id", "secret-key-for-hmac-table-qr-signing",
	)

	// 1. Admin generate tables M01..M02
	tables, err := svc.CreateOutletTable(context.Background(), biz.ID, outlet.ID, &domain.CreateOutletTableRequest{
		Prefix: "M", Start: 1, End: 2,
	})
	if err != nil || len(tables) != 2 {
		t.Fatalf("expected 2 tables, got %d err=%v", len(tables), err)
	}
	m01 := tables[0]
	if m01.Signature == "" || m01.QRUrl == "" {
		t.Fatalf("expected signature and QRUrl populated")
	}

	// 2. Reject tampered QR signature
	if _, err := svc.ResolveMenu(context.Background(), "kopiniku", outlet.SerialOutlet, "M01", "tampered"); err == nil {
		t.Fatal("expected invalid sig rejection")
	}

	// 3. Valid QR resolve
	resolved, err := svc.ResolveMenu(context.Background(), "kopiniku", outlet.SerialOutlet, "M01", m01.Signature)
	if err != nil {
		t.Fatalf("expected valid resolve, got %v", err)
	}
	if resolved.Table.TableCode != "M01" || len(resolved.Products) != 1 {
		t.Fatalf("unexpected resolved payload: %+v", resolved)
	}

	// 4. Checkout QRIS + simulate payment -> enters POS queue
	qrisOrder, err := svc.CheckoutPublicOrder(context.Background(), &domain.CreatePublicMenuOrderRequest{
		Tenant:        "kopiniku",
		SerialOutlet:  outlet.SerialOutlet,
		TableCode:     "M01",
		Sig:           m01.Signature,
		CustomerName:  "Budi",
		PaymentMethod: domain.MenuPaymentQRIS,
		Items:         []domain.PublicCheckoutItemRequest{{ProductID: &prodID, Quantity: 2}},
	})
	if err != nil {
		t.Fatalf("QRIS checkout failed: %v", err)
	}
	if qrisOrder.TotalAmount != 44000 || qrisOrder.QRPayload == "" {
		t.Fatalf("unexpected QRIS order: %+v", qrisOrder)
	}
	if q, _ := svc.ListPOSQueue(context.Background(), biz.ID, outlet.ID); len(q) != 0 {
		t.Fatalf("unpaid QRIS should not appear in POS queue yet")
	}
	if _, err := svc.SimulateMockPayment(context.Background(), "kopiniku", qrisOrder.ID); err != nil {
		t.Fatalf("simulate payment failed: %v", err)
	}

	// 5. Checkout PAY_AT_COUNTER -> immediately in POS queue
	cashOrder, err := svc.CheckoutPublicOrder(context.Background(), &domain.CreatePublicMenuOrderRequest{
		Tenant:        "kopiniku",
		SerialOutlet:  outlet.SerialOutlet,
		TableCode:     "M01",
		Sig:           m01.Signature,
		CustomerName:  "Siti",
		PaymentMethod: domain.MenuPaymentPayAtCounter,
		Items:         []domain.PublicCheckoutItemRequest{{ProductID: &prodID, Quantity: 1}},
	})
	if err != nil {
		t.Fatalf("PAY_AT_COUNTER checkout failed: %v", err)
	}
	queue, err := svc.ListPOSQueue(context.Background(), biz.ID, outlet.ID)
	if err != nil || len(queue) != 2 {
		t.Fatalf("expected 2 orders in POS queue, got %d err=%v", len(queue), err)
	}

	// 6. Disable Pay at Counter -> rejects new PAY_AT_COUNTER checkouts
	if _, err := svc.UpdateOutletMenuSettings(context.Background(), biz.ID, outlet.ID, &domain.UpdateOutletMenuSettingsRequest{
		MenuPayAtCounterEnabled: false,
	}); err != nil {
		t.Fatalf("update settings failed: %v", err)
	}
	if _, err := svc.CheckoutPublicOrder(context.Background(), &domain.CreatePublicMenuOrderRequest{
		Tenant: "kopiniku", SerialOutlet: outlet.SerialOutlet, TableCode: "M01", Sig: m01.Signature,
		CustomerName: "Siti", PaymentMethod: domain.MenuPaymentPayAtCounter,
		Items: []domain.PublicCheckoutItemRequest{{ProductID: &prodID, Quantity: 1}},
	}); err == nil {
		t.Fatal("expected disabled PAY_AT_COUNTER to fail")
	}

	// 7. Acknowledge/complete both orders
	if _, err := svc.AcknowledgePOSOrder(context.Background(), biz.ID, outlet.ID, qrisOrder.ID, &domain.AcknowledgeMenuOrderRequest{
		Action: domain.MenuOrderActionComplete, StaffID: "STAFF01",
	}); err != nil {
		t.Fatalf("complete QRIS failed: %v", err)
	}
	if _, err := svc.AcknowledgePOSOrder(context.Background(), biz.ID, outlet.ID, cashOrder.ID, &domain.AcknowledgeMenuOrderRequest{
		Action: domain.MenuOrderActionComplete, StaffID: "STAFF01",
	}); err != nil {
		t.Fatalf("complete counter failed: %v", err)
	}
	if q, _ := svc.ListPOSQueue(context.Background(), biz.ID, outlet.ID); len(q) != 0 {
		t.Fatalf("expected empty queue after completion, got %d", len(q))
	}
	_ = http.StatusOK
}
