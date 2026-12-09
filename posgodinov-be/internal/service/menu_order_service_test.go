package service

import (
	"context"
	"errors"
	"net/http"
	"testing"
	"time"

	"posgodinov-backend/internal/domain"
)

type stubMenuPaymentHub struct {
	lastQRISReq *domain.QRISRequest
}

func (s *stubMenuPaymentHub) GenerateDynamicQRIS(_ context.Context, req *domain.QRISRequest) (*domain.QRISResponse, error) {
	cp := *req
	s.lastQRISReq = &cp
	return &domain.QRISResponse{
		TransactionID:    req.TransactionID,
		GatewayReference: "gw-qris-" + req.TransactionID,
		GatewayConfigID:  "cfg-merchant-1",
		Provider:         domain.PaymentProviderXendit,
		QRPayload:        "00020101021226TESTQRIS",
		QRImageURL:       "https://api.qrserver.com/v1/create-qr-code/?data=test",
		ExpiredAt:        time.Now().Add(15 * time.Minute),
	}, nil
}
func (s *stubMenuPaymentHub) CreateVirtualAccount(context.Context, *domain.VARequest) (*domain.VAResponse, error) {
	return nil, errors.New("unsupported")
}
func (s *stubMenuPaymentHub) CheckPaymentStatus(_ context.Context, ref string) (*domain.PaymentStatusResult, error) {
	return &domain.PaymentStatusResult{ReferenceID: ref, Status: "PENDING"}, nil
}
func (s *stubMenuPaymentHub) CancelPayment(context.Context, string) error { return nil }
func (s *stubMenuPaymentHub) CreateSubscriptionInvoice(context.Context, *domain.SubscriptionInvoiceRequest) (*domain.CheckoutResponse, error) {
	return nil, errors.New("unsupported")
}
func (s *stubMenuPaymentHub) CreateDisbursement(context.Context, *domain.DisbursementRequest) (*domain.DisbursementResponse, error) {
	return nil, errors.New("unsupported")
}
func (s *stubMenuPaymentHub) CheckDisbursementStatus(context.Context, string) (*domain.DisbursementResult, error) {
	return nil, errors.New("unsupported")
}
func (s *stubMenuPaymentHub) VerifyWebhookSignature(*http.Request) (*domain.PaymentHubWebhookPayload, error) {
	return nil, errors.New("unsupported")
}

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
func (s *stubMenuOutletRepo) UpdateMenuSettings(_ context.Context, _ string, allow *bool, coverImageURL *string, updateCoverImage bool) error {
	if allow != nil {
		s.outlet.MenuPayAtCounterEnabled = *allow
	}
	if updateCoverImage {
		s.outlet.CoverImageURL = coverImageURL
	}
	return nil
}
func (s *stubMenuOutletRepo) UpdateReceiptSettings(_ context.Context, _, prefix string, template domain.JSONB) error {
	if s.outlet != nil {
		s.outlet.ReceiptPrefix = prefix
		s.outlet.ReceiptTemplate = template
	}
	return nil
}
func (s *stubMenuOutletRepo) UpdateAllReceiptSettingsByBusiness(_ context.Context, _, prefix string, template domain.JSONB) error {
	if s.outlet != nil {
		s.outlet.ReceiptPrefix = prefix
		s.outlet.ReceiptTemplate = template
	}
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
	cp := *o
	m.orders[o.ID] = &cp
	return nil
}
func (m *memMenuOrderRepo) GetOrderByID(_ context.Context, id string) (*domain.MenuOrder, error) {
	o, ok := m.orders[id]
	if !ok {
		return nil, errors.New("not found")
	}
	cp := *o
	return &cp, nil
}
func (m *memMenuOrderRepo) GetOrderByGatewayRef(_ context.Context, ref string) (*domain.MenuOrder, error) {
	for _, o := range m.orders {
		if o.GatewayReference != nil && *o.GatewayReference == ref {
			cp := *o
			return &cp, nil
		}
	}
	return nil, errors.New("not found")
}
func (m *memMenuOrderRepo) UpdateOrderStatus(ctx context.Context, o *domain.MenuOrder) error {
	return m.UpdateOrderStatusForShift(ctx, o, "")
}
func (m *memMenuOrderRepo) UpdateOrderStatusForShift(_ context.Context, o *domain.MenuOrder, shiftID string) error {
	existing, ok := m.orders[o.ID]
	if !ok {
		return errors.New("not found")
	}
	if shiftID != "" && existing.AssignedShiftID != nil && *existing.AssignedShiftID != "" && *existing.AssignedShiftID != shiftID {
		return domain.ErrMenuOrderShiftConflict
	}
	cp := *o
	m.orders[o.ID] = &cp
	return nil
}
func (m *memMenuOrderRepo) UpdatePaymentStatusFromPending(_ context.Context, o *domain.MenuOrder) (bool, error) {
	existing, ok := m.orders[o.ID]
	if !ok {
		return false, errors.New("not found")
	}
	if existing.PaymentStatus != domain.MenuPayStatusPending {
		return false, nil
	}
	cp := *o
	m.orders[o.ID] = &cp
	return true, nil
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
func (m *memMenuOrderRepo) AssignLeastLoadedShift(_ context.Context, _ string) (*domain.Shift, error) {
	return nil, nil
}
func (m *memMenuOrderRepo) TouchOpenShiftHeartbeat(_ context.Context, _, _ string) error {
	return nil
}
func (m *memMenuOrderRepo) ClaimAvailablePOSOrders(_ context.Context, _, _, _ string) error {
	return nil
}
func (m *memMenuOrderRepo) ListPOSQueueByShift(_ context.Context, outletID, shiftID string) ([]*domain.MenuOrder, error) {
	var out []*domain.MenuOrder
	for _, o := range m.orders {
		if o.OutletID == outletID && o.AssignedShiftID != nil && *o.AssignedShiftID == shiftID {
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

	paymentStub := &stubMenuPaymentHub{}
	svc := NewMenuOrderService(
		bizRepo, outletRepo, catRepo, prodRepo, nil, nil,
		menuRepo, paymentStub, nil,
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

	// 4. Checkout QRIS + verified webhook -> enters POS queue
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
	if paymentStub.lastQRISReq == nil || paymentStub.lastQRISReq.AmountMinor != 4400000 {
		t.Fatalf("expected QRIS AmountMinor 4400000 sen, got %+v", paymentStub.lastQRISReq)
	}
	if qrisOrder.GatewayConfigID == nil || *qrisOrder.GatewayConfigID != "cfg-merchant-1" ||
		qrisOrder.GatewayProvider == nil || *qrisOrder.GatewayProvider != domain.PaymentProviderXendit ||
		qrisOrder.GatewayReference == nil || *qrisOrder.GatewayReference == "" {
		t.Fatalf("expected gateway metadata persisted on order, got %+v", qrisOrder)
	}
	if q, _ := svc.ListPOSQueue(context.Background(), biz.ID, outlet.ID, "", ""); len(q) != 0 {
		t.Fatalf("unpaid QRIS should not appear in POS queue yet")
	}
	// Amount mismatch rejected
	if err := svc.HandleVerifiedMenuPaymentWebhook(context.Background(), biz.ID, &domain.PaymentHubWebhookPayload{
		Event:       "payment.settled",
		ReferenceID: *qrisOrder.GatewayReference,
		AmountMinor: 100000,
		BusinessID:  biz.ID,
	}); err == nil {
		t.Fatal("expected webhook amount mismatch error")
	}
	// Exact amount settles order
	if err := svc.HandleVerifiedMenuPaymentWebhook(context.Background(), biz.ID, &domain.PaymentHubWebhookPayload{
		Event:       "payment.settled",
		ReferenceID: *qrisOrder.GatewayReference,
		AmountMinor: 4400000,
		BusinessID:  biz.ID,
	}); err != nil {
		t.Fatalf("verified menu payment webhook failed: %v", err)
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
	queue, err := svc.ListPOSQueue(context.Background(), biz.ID, outlet.ID, "", "")
	if err != nil || len(queue) != 2 {
		t.Fatalf("expected 2 orders in POS queue, got %d err=%v", len(queue), err)
	}

	// 6. Update cover_image_url & disable Pay at Counter -> exposes outlet_cover_url and rejects new PAY_AT_COUNTER checkouts
	allowFalse := false
	coverImg := "https://cdn.godinov.id/outlets/kopi-senja-cover.jpg"
	updatedOutlet, err := svc.UpdateOutletMenuSettings(context.Background(), biz.ID, outlet.ID, &domain.UpdateOutletMenuSettingsRequest{
		MenuPayAtCounterEnabled: &allowFalse,
		CoverImageURL:           &coverImg,
	})
	if err != nil {
		t.Fatalf("update settings failed: %v", err)
	}
	if updatedOutlet.CoverImageURL == nil || *updatedOutlet.CoverImageURL != coverImg {
		t.Fatalf("expected updated outlet cover_image_url=%q, got %v", coverImg, updatedOutlet.CoverImageURL)
	}
	resolvedWithCover, err := svc.ResolveMenu(context.Background(), "kopiniku", outlet.SerialOutlet, "M01", m01.Signature)
	if err != nil {
		t.Fatalf("resolve menu after cover update failed: %v", err)
	}
	if resolvedWithCover.OutletCoverURL == nil || *resolvedWithCover.OutletCoverURL != coverImg {
		t.Fatalf("expected outlet_cover_url=%q, got %v", coverImg, resolvedWithCover.OutletCoverURL)
	}
	if resolvedWithCover.Outlet.CoverImageURL == nil || *resolvedWithCover.Outlet.CoverImageURL != coverImg {
		t.Fatalf("expected outlet.cover_image_url=%q, got %v", coverImg, resolvedWithCover.Outlet.CoverImageURL)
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
	if q, _ := svc.ListPOSQueue(context.Background(), biz.ID, outlet.ID, "", ""); len(q) != 0 {
		t.Fatalf("expected empty queue after completion, got %d", len(q))
	}
	_ = http.StatusOK
}

func TestMenuOrderService_AcknowledgeShiftConflict(t *testing.T) {
	biz := &domain.Business{ID: "BIZ00002", Name: "Kopi Shift"}
	outlet := &domain.Outlet{ID: "OUT002", BusinessID: biz.ID, Name: "Cabang 2"}
	menuRepo := &memMenuOrderRepo{orders: make(map[string]*domain.MenuOrder)}
	order := &domain.MenuOrder{
		ID:            "ord-shift-1",
		BusinessID:    biz.ID,
		OutletID:      outlet.ID,
		PaymentMethod: domain.MenuPaymentQRIS,
		PaymentStatus: domain.MenuPayStatusPaid,
		OrderStatus:   domain.MenuOrderStatusNew,
	}
	_ = menuRepo.CreateOrder(context.Background(), order)

	svc := NewMenuOrderService(
		&stubMenuBizRepo{biz: biz}, &stubMenuOutletRepo{outlet: outlet},
		&stubMenuCatRepo{}, &stubMenuProdRepo{}, nil, nil,
		menuRepo, nil, nil, "domainpossaya.id", "secret",
	)

	if _, err := svc.AcknowledgePOSOrder(context.Background(), biz.ID, outlet.ID, order.ID, &domain.AcknowledgeMenuOrderRequest{
		Action:  domain.MenuOrderActionAccept,
		StaffID: "STAFF-A",
		ShiftID: "SHIFT-A",
	}); err != nil {
		t.Fatalf("first shift acknowledge failed: %v", err)
	}

	if _, err := svc.AcknowledgePOSOrder(context.Background(), biz.ID, outlet.ID, order.ID, &domain.AcknowledgeMenuOrderRequest{
		Action:  domain.MenuOrderActionAccept,
		StaffID: "STAFF-B",
		ShiftID: "SHIFT-B",
	}); !errors.Is(err, domain.ErrMenuOrderShiftConflict) {
		t.Fatalf("expected ErrMenuOrderShiftConflict for second shift, got %v", err)
	}
}
