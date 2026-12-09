package service

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"math"
	"net/url"
	"regexp"
	"strings"
	"time"

	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/pkg/utils"
)

var validTableCodeRe = regexp.MustCompile(`^[A-Za-z0-9_-]{1,32}$`)

type menuOrderService struct {
	businessRepo    domain.BusinessRepository
	outletRepo      domain.OutletRepository
	categoryRepo    domain.ProductCategoryRepository
	productRepo     domain.ProductRepository
	promoRepo       domain.PromoRepository
	promoPkgRepo    domain.PromoPackageRepository
	menuRepo        domain.MenuOrderRepository
	paymentHub      domain.PaymentHubClient
	pgRepo          domain.PaymentGatewayRepository
	businessManager *database.BusinessDBManager
	menuRootDomain  string
	qrSigningKey    string
}

type MenuOrderOption func(*menuOrderService)

func WithMenuOrderPaymentGatewayRepo(pgRepo domain.PaymentGatewayRepository) MenuOrderOption {
	return func(s *menuOrderService) {
		s.pgRepo = pgRepo
	}
}

func NewMenuOrderService(
	businessRepo domain.BusinessRepository,
	outletRepo domain.OutletRepository,
	categoryRepo domain.ProductCategoryRepository,
	productRepo domain.ProductRepository,
	promoRepo domain.PromoRepository,
	promoPkgRepo domain.PromoPackageRepository,
	menuRepo domain.MenuOrderRepository,
	paymentHub domain.PaymentHubClient,
	businessManager *database.BusinessDBManager,
	menuRootDomain string,
	qrSigningKey string,
	opts ...MenuOrderOption,
) domain.MenuOrderService {
	root := strings.TrimSpace(menuRootDomain)
	if root == "" {
		root = "domainpossaya.id"
	}
	svc := &menuOrderService{
		businessRepo:    businessRepo,
		outletRepo:      outletRepo,
		categoryRepo:    categoryRepo,
		productRepo:     productRepo,
		promoRepo:       promoRepo,
		promoPkgRepo:    promoPkgRepo,
		menuRepo:        menuRepo,
		paymentHub:      paymentHub,
		businessManager: businessManager,
		menuRootDomain:  root,
		qrSigningKey:    qrSigningKey,
	}
	for _, opt := range opts {
		opt(svc)
	}
	return svc
}

func (s *menuOrderService) SignTable(serialOutlet, tableCode string) string {
	mac := hmac.New(sha256.New, []byte(s.qrSigningKey))
	mac.Write([]byte(strings.ToUpper(strings.TrimSpace(serialOutlet)) + ":" + strings.ToUpper(strings.TrimSpace(tableCode))))
	return hex.EncodeToString(mac.Sum(nil))[:16]
}

func (s *menuOrderService) VerifyTableSig(serialOutlet, tableCode, sig string) bool {
	if sig == "" {
		return false
	}
	expected := s.SignTable(serialOutlet, tableCode)
	return hmac.Equal([]byte(strings.ToLower(strings.TrimSpace(sig))), []byte(expected))
}

func (s *menuOrderService) buildTableQRUrl(subdomain *string, serialOutlet, tableCode, sig string) string {
	host := s.menuRootDomain
	if subdomain != nil && *subdomain != "" {
		host = *subdomain + "." + s.menuRootDomain
	}
	q := url.Values{}
	q.Set("table", tableCode)
	q.Set("sig", sig)
	return fmt.Sprintf("https://%s/o/%s?%s", host, url.PathEscape(serialOutlet), q.Encode())
}

// ── Admin (Authenticated Business) ───────────────────────────────────────────

func landlordCtx(ctx context.Context) context.Context {
	return context.WithValue(ctx, database.BusinessDBKey, (*gorm.DB)(nil))
}

func (s *menuOrderService) GetOutletTables(ctx context.Context, businessID, outletID string) (*domain.OutletTablesResponse, error) {
	biz, err := s.businessRepo.GetByID(landlordCtx(ctx), businessID)
	if err != nil {
		return nil, errors.New("bisnis tidak ditemukan")
	}
	outlet, err := s.outletRepo.GetByID(ctx, outletID)
	if err != nil || outlet.BusinessID != businessID {
		return nil, errors.New("outlet tidak ditemukan")
	}
	tables, err := s.menuRepo.ListTablesByOutlet(ctx, outletID)
	if err != nil {
		return nil, err
	}
	for _, t := range tables {
		t.Signature = s.SignTable(outlet.SerialOutlet, t.TableCode)
		t.QRUrl = s.buildTableQRUrl(biz.MenuSubdomain, outlet.SerialOutlet, t.TableCode, t.Signature)
	}
	takeawaySig := s.SignTable(outlet.SerialOutlet, domain.MenuTableTakeawayCode)
	return &domain.OutletTablesResponse{
		Outlet:         outlet,
		MenuSubdomain:  biz.MenuSubdomain,
		MenuRootDomain: s.menuRootDomain,
		TakeawaySig:    takeawaySig,
		TakeawayQRUrl:  s.buildTableQRUrl(biz.MenuSubdomain, outlet.SerialOutlet, domain.MenuTableTakeawayCode, takeawaySig),
		Tables:         tables,
	}, nil
}

func (s *menuOrderService) UpdateOutletMenuSettings(ctx context.Context, businessID, outletID string, req *domain.UpdateOutletMenuSettingsRequest) (*domain.Outlet, error) {
	outlet, err := s.outletRepo.GetByID(ctx, outletID)
	if err != nil || outlet.BusinessID != businessID {
		return nil, errors.New("outlet tidak ditemukan")
	}
	var coverURL *string
	updateCover := false
	if req.CoverImageURL != nil {
		updateCover = true
		trimmed := strings.TrimSpace(*req.CoverImageURL)
		if trimmed != "" {
			coverURL = &trimmed
		}
	}
	if err := s.outletRepo.UpdateMenuSettings(ctx, outletID, req.MenuPayAtCounterEnabled, coverURL, updateCover); err != nil {
		return nil, err
	}
	if req.MenuPayAtCounterEnabled != nil {
		outlet.MenuPayAtCounterEnabled = *req.MenuPayAtCounterEnabled
	}
	if updateCover {
		outlet.CoverImageURL = coverURL
	}
	return outlet, nil
}

func (s *menuOrderService) CreateOutletTable(ctx context.Context, businessID, outletID string, req *domain.CreateOutletTableRequest) ([]*domain.OutletTable, error) {
	biz, err := s.businessRepo.GetByID(landlordCtx(ctx), businessID)
	if err != nil {
		return nil, errors.New("bisnis tidak ditemukan")
	}
	outlet, err := s.outletRepo.GetByID(ctx, outletID)
	if err != nil || outlet.BusinessID != businessID {
		return nil, errors.New("outlet tidak ditemukan")
	}

	var toCreate []*domain.OutletTable
	if req.End > 0 && req.End >= req.Start && req.Start >= 1 {
		if req.End-req.Start > 99 {
			return nil, errors.New("maksimal buat 100 meja sekaligus")
		}
		prefix := strings.ToUpper(strings.TrimSpace(req.Prefix))
		if prefix == "" {
			prefix = "M"
		}
		for i := req.Start; i <= req.End; i++ {
			code := fmt.Sprintf("%s%02d", prefix, i)
			if !validTableCodeRe.MatchString(code) {
				return nil, fmt.Errorf("kode meja %s tidak valid", code)
			}
			toCreate = append(toCreate, &domain.OutletTable{
				ID:         utils.NewUUID(),
				BusinessID: businessID,
				OutletID:   outletID,
				TableCode:  code,
				Label:      fmt.Sprintf("Meja %d", i),
				IsActive:   true,
			})
		}
		if err := s.menuRepo.CreateTablesBulk(ctx, toCreate); err != nil {
			return nil, err
		}
	} else {
		code := strings.ToUpper(strings.TrimSpace(req.TableCode))
		if !validTableCodeRe.MatchString(code) || code == domain.MenuTableTakeawayCode {
			return nil, errors.New("kode meja harus alfanumerik 1-32 karakter (bukan TAKEAWAY)")
		}
		label := strings.TrimSpace(req.Label)
		if label == "" {
			label = code
		}
		tbl := &domain.OutletTable{
			ID:         utils.NewUUID(),
			BusinessID: businessID,
			OutletID:   outletID,
			TableCode:  code,
			Label:      label,
			IsActive:   true,
		}
		if err := s.menuRepo.CreateTable(ctx, tbl); err != nil {
			return nil, errors.New("kode meja sudah ada di outlet ini")
		}
		toCreate = []*domain.OutletTable{tbl}
	}

	for _, t := range toCreate {
		t.Signature = s.SignTable(outlet.SerialOutlet, t.TableCode)
		t.QRUrl = s.buildTableQRUrl(biz.MenuSubdomain, outlet.SerialOutlet, t.TableCode, t.Signature)
	}
	return toCreate, nil
}

func (s *menuOrderService) UpdateOutletTable(ctx context.Context, businessID, outletID, tableID string, req *domain.UpdateOutletTableRequest) (*domain.OutletTable, error) {
	biz, err := s.businessRepo.GetByID(landlordCtx(ctx), businessID)
	if err != nil {
		return nil, errors.New("bisnis tidak ditemukan")
	}
	outlet, err := s.outletRepo.GetByID(ctx, outletID)
	if err != nil || outlet.BusinessID != businessID {
		return nil, errors.New("outlet tidak ditemukan")
	}
	tbl, err := s.menuRepo.GetTableByID(ctx, outletID, tableID)
	if err != nil {
		return nil, err
	}
	if req.Label != nil && strings.TrimSpace(*req.Label) != "" {
		tbl.Label = strings.TrimSpace(*req.Label)
	}
	if req.IsActive != nil {
		tbl.IsActive = *req.IsActive
	}
	tbl.UpdatedAt = time.Now()
	if err := s.menuRepo.UpdateTable(ctx, tbl); err != nil {
		return nil, err
	}
	tbl.Signature = s.SignTable(outlet.SerialOutlet, tbl.TableCode)
	tbl.QRUrl = s.buildTableQRUrl(biz.MenuSubdomain, outlet.SerialOutlet, tbl.TableCode, tbl.Signature)
	return tbl, nil
}

func (s *menuOrderService) DeleteOutletTable(ctx context.Context, businessID, outletID, tableID string) error {
	outlet, err := s.outletRepo.GetByID(ctx, outletID)
	if err != nil || outlet.BusinessID != businessID {
		return errors.New("outlet tidak ditemukan")
	}
	return s.menuRepo.DeleteTable(ctx, outletID, tableID)
}

// ── Multi-Tenant Public Resolution Helper ────────────────────────────────────

func (s *menuOrderService) resolveTenantCtx(ctx context.Context, subdomain string) (context.Context, *domain.Business, error) {
	slug := strings.ToLower(strings.TrimSpace(subdomain))
	if slug == "" {
		return nil, nil, errors.New("subdomain bisnis tidak ditemukan")
	}
	biz, err := s.businessRepo.GetByMenuSubdomain(ctx, slug)
	if err != nil {
		return nil, nil, errors.New("toko dengan subdomain tersebut tidak ditemukan")
	}
	if s.businessManager == nil {
		return ctx, biz, nil
	}
	tenantDB, err := s.businessManager.GetBusinessDB(ctx, biz.ID)
	if err != nil {
		return nil, nil, errors.New("gagal membuka database tenant")
	}
	return context.WithValue(ctx, database.BusinessDBKey, tenantDB), biz, nil
}

func (s *menuOrderService) validateOutletAndTable(
	tenantCtx context.Context,
	biz *domain.Business,
	serialOutlet, tableCode, sig string,
) (*domain.Outlet, *domain.PublicTableInfo, error) {
	outlet, err := s.outletRepo.GetBySerialOutlet(tenantCtx, biz.ID, strings.TrimSpace(serialOutlet))
	if err != nil {
		return nil, nil, errors.New("outlet tidak ditemukan")
	}
	code := strings.ToUpper(strings.TrimSpace(tableCode))
	if code == "" {
		return nil, nil, errors.New("nomor meja QR tidak valid")
	}
	if !s.VerifyTableSig(outlet.SerialOutlet, code, sig) {
		return nil, nil, errors.New("tanda tangan QR meja tidak valid atau telah dimodifikasi")
	}
	if code == domain.MenuTableTakeawayCode {
		return outlet, &domain.PublicTableInfo{
			TableCode: domain.MenuTableTakeawayCode,
			Label:     "Takeaway / Bawa Pulang",
		}, nil
	}
	tbl, err := s.menuRepo.GetTableByCode(tenantCtx, outlet.ID, code)
	if err != nil || !tbl.IsActive {
		return nil, nil, errors.New("meja tidak aktif atau tidak terdaftar")
	}
	return outlet, &domain.PublicTableInfo{
		TableCode: tbl.TableCode,
		Label:     tbl.Label,
	}, nil
}

// ── Public Self-Order Customer Endpoints ─────────────────────────────────────

func (s *menuOrderService) ResolveMenu(ctx context.Context, subdomain, serialOutlet, tableCode, sig string) (*domain.PublicMenuResolveResponse, error) {
	tenantCtx, biz, err := s.resolveTenantCtx(ctx, subdomain)
	if err != nil {
		return nil, err
	}
	outlet, tableInfo, err := s.validateOutletAndTable(tenantCtx, biz, serialOutlet, tableCode, sig)
	if err != nil {
		return nil, err
	}

	categories, err := s.categoryRepo.GetAllByOutletID(tenantCtx, outlet.ID)
	if err != nil {
		return nil, err
	}
	products, err := s.productRepo.GetAllByOutletID(tenantCtx, outlet.ID)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	catDTOs := make([]domain.PublicCategoryDTO, 0, len(categories))
	for _, c := range categories {
		catDTOs = append(catDTOs, domain.PublicCategoryDTO{
			ID:          c.ID,
			Name:        c.Name,
			Description: c.Description,
		})
	}

	productNameByID := make(map[string]string, len(products))
	prodDTOs := make([]domain.PublicProductDTO, 0, len(products))
	for _, p := range products {
		productNameByID[p.ID] = p.Name
		prodDTOs = append(prodDTOs, domain.PublicProductDTO{
			ID:         p.ID,
			Name:       p.Name,
			Price:      p.Price,
			ImageURL:   p.ImageURL,
			CategoryID: p.CategoryID,
		})
	}

	pkgDTOs := []domain.PublicPackageDTO{}
	if s.promoPkgRepo != nil {
		if pkgs, pErr := s.promoPkgRepo.GetActiveForOutlet(tenantCtx, biz.ID, outlet.ID, now); pErr == nil {
			for _, pkg := range pkgs {
				if !IsScheduleActive(pkg.StartAt, pkg.EndAt, pkg.ActiveDays, pkg.StartTime, pkg.EndTime, now) {
					continue
				}
				items := make([]domain.PublicPackageItemDTO, 0, len(pkg.Items))
				for _, it := range pkg.Items {
					items = append(items, domain.PublicPackageItemDTO{
						ProductID: it.ProductID,
						Name:      productNameByID[it.ProductID],
						Qty:       it.Qty,
					})
				}
				pkgDTOs = append(pkgDTOs, domain.PublicPackageDTO{
					ID:         pkg.ID,
					Name:       pkg.Name,
					Price:      pkg.Price,
					ImageURL:   pkg.ImageURL,
					CategoryID: pkg.CategoryID,
					Items:      items,
				})
			}
		}
	}

	promoDTOs := []domain.PublicPromoSummaryDTO{}
	if s.promoRepo != nil {
		if promos, prErr := s.promoRepo.GetActiveForOutlet(tenantCtx, biz.ID, outlet.ID, now); prErr == nil {
			for _, pr := range promos {
				if !IsScheduleActive(pr.StartAt, pr.EndAt, pr.ActiveDays, pr.StartTime, pr.EndTime, now) {
					continue
				}
				promoDTOs = append(promoDTOs, domain.PublicPromoSummaryDTO{
					ID:      pr.ID,
					Name:    pr.Name,
					Type:    pr.Type,
					HasCode: pr.Code != nil && *pr.Code != "",
				})
			}
		}
	}

	bizSub := ""
	if biz.MenuSubdomain != nil {
		bizSub = *biz.MenuSubdomain
	}

	return &domain.PublicMenuResolveResponse{
		Business: domain.PublicBusinessInfo{
			ID:            biz.ID,
			Name:          biz.Name,
			MenuSubdomain: bizSub,
		},
		Outlet: domain.PublicOutletInfo{
			ID:                      outlet.ID,
			SerialOutlet:            outlet.SerialOutlet,
			Name:                    outlet.Name,
			Address:                 outlet.Address,
			CoverImageURL:           outlet.CoverImageURL,
			MenuPayAtCounterEnabled: outlet.MenuPayAtCounterEnabled,
		},
		OutletCoverURL: outlet.CoverImageURL,
		Table:      *tableInfo,
		Categories: catDTOs,
		Products:   prodDTOs,
		Packages:   pkgDTOs,
		Promos:     promoDTOs,
	}, nil
}

func (s *menuOrderService) CheckoutPublicOrder(ctx context.Context, req *domain.CreatePublicMenuOrderRequest) (*domain.MenuOrder, error) {
	custName := strings.TrimSpace(req.CustomerName)
	if custName == "" {
		return nil, errors.New("nama pemesan wajib diisi")
	}
	if len(req.Items) == 0 {
		return nil, errors.New("keranjang belanja masih kosong")
	}
	payMethod := strings.ToUpper(strings.TrimSpace(req.PaymentMethod))
	if payMethod != domain.MenuPaymentQRIS && payMethod != domain.MenuPaymentPayAtCounter {
		return nil, errors.New("metode pembayaran tidak valid")
	}

	tenantCtx, biz, err := s.resolveTenantCtx(ctx, req.Tenant)
	if err != nil {
		return nil, err
	}
	outlet, tableInfo, err := s.validateOutletAndTable(tenantCtx, biz, req.SerialOutlet, req.TableCode, req.Sig)
	if err != nil {
		return nil, err
	}
	if payMethod == domain.MenuPaymentPayAtCounter && !outlet.MenuPayAtCounterEnabled {
		return nil, errors.New("pembayaran di kasir tidak diaktifkan untuk outlet ini")
	}

	now := time.Now()
	products, err := s.productRepo.GetAllByOutletID(tenantCtx, outlet.ID)
	if err != nil {
		return nil, err
	}
	prodByID := make(map[string]*domain.Product, len(products))
	prodCats := make(map[string]string, len(products))
	for _, p := range products {
		prodByID[p.ID] = p
		if p.CategoryID != nil {
			prodCats[p.ID] = *p.CategoryID
		}
	}

	pkgByID := make(map[string]*domain.PromoPackage)
	if s.promoPkgRepo != nil {
		if pkgs, pErr := s.promoPkgRepo.GetActiveForOutlet(tenantCtx, biz.ID, outlet.ID, now); pErr == nil {
			for _, pk := range pkgs {
				pkgByID[pk.ID] = pk
			}
		}
	}

	orderID := utils.NewUUID()
	var orderItems []*domain.MenuOrderItem
	var promoEvalItems []*domain.TransactionItem
	pkgItemIDs := make(map[string]bool)
	subtotal := 0.0

	for _, it := range req.Items {
		if it.Quantity < 1 || it.Quantity > 99 {
			return nil, errors.New("jumlah item harus antara 1 sampai 99")
		}
		if it.ProductID != nil && *it.ProductID != "" {
			prod, ok := prodByID[*it.ProductID]
			if !ok {
				return nil, errors.New("terdapat produk yang tidak tersedia di outlet ini")
			}
			lineSub := roundIDR(prod.Price * float64(it.Quantity))
			subtotal += lineSub
			itemID := utils.NewUUID()
			orderItems = append(orderItems, &domain.MenuOrderItem{
				ID:          itemID,
				MenuOrderID: orderID,
				ProductID:   &prod.ID,
				ItemName:    prod.Name,
				UnitPrice:   prod.Price,
				Quantity:    it.Quantity,
				Subtotal:    lineSub,
				Notes:       strings.TrimSpace(it.Notes),
			})
			pid := prod.ID
			promoEvalItems = append(promoEvalItems, &domain.TransactionItem{
				ID:        itemID,
				ProductID: &pid,
				Quantity:  it.Quantity,
				UnitPrice: prod.Price,
			})
		} else if it.PackageID != nil && *it.PackageID != "" {
			pkg, ok := pkgByID[*it.PackageID]
			if !ok || !IsScheduleActive(pkg.StartAt, pkg.EndAt, pkg.ActiveDays, pkg.StartTime, pkg.EndTime, now) {
				return nil, errors.New("paket promo tidak tersedia atau sudah berakhir")
			}
			lineSub := roundIDR(pkg.Price * float64(it.Quantity))
			subtotal += lineSub
			itemID := utils.NewUUID()
			pkID := pkg.ID
			orderItems = append(orderItems, &domain.MenuOrderItem{
				ID:          itemID,
				MenuOrderID: orderID,
				PackageID:   &pkID,
				ItemName:    pkg.Name,
				UnitPrice:   pkg.Price,
				Quantity:    it.Quantity,
				Subtotal:    lineSub,
				Notes:       strings.TrimSpace(it.Notes),
			})
			pkgItemIDs[itemID] = true
			promoEvalItems = append(promoEvalItems, &domain.TransactionItem{
				ID:        itemID,
				PackageID: &pkID,
				Quantity:  it.Quantity,
				UnitPrice: pkg.Price,
			})
		} else {
			return nil, errors.New("item pesanan tidak valid")
		}
	}

	// Hitung diskon promo otomatis + kode voucher secara otoritatif di server
	discount := 0.0
	var appliedPromoCode *string
	if s.promoRepo != nil {
		if req.PromoCode != nil && strings.TrimSpace(*req.PromoCode) != "" {
			code := strings.ToUpper(strings.TrimSpace(*req.PromoCode))
			promo, cErr := s.promoRepo.GetByCode(tenantCtx, biz.ID, code)
			if cErr != nil || promo == nil || promo.Status != domain.PromoStatusActive ||
				!promoAppliesToOutlet(promo, outlet.ID) ||
				!IsScheduleActive(promo.StartAt, promo.EndAt, promo.ActiveDays, promo.StartTime, promo.EndTime, now) {
				return nil, errors.New("kode promo tidak valid atau tidak berlaku saat ini")
			}
			d, _ := CalculatePromoDiscount(promo, promoEvalItems, prodCats, pkgItemIDs)
			discount += d
			appliedPromoCode = &code
		}
		if promos, prErr := s.promoRepo.GetActiveForOutlet(tenantCtx, biz.ID, outlet.ID, now); prErr == nil {
			for _, pr := range promos {
				if pr.Type == domain.PromoTypeCode || !IsScheduleActive(pr.StartAt, pr.EndAt, pr.ActiveDays, pr.StartTime, pr.EndTime, now) {
					continue
				}
				d, _ := CalculatePromoDiscount(pr, promoEvalItems, prodCats, pkgItemIDs)
				discount += d
			}
		}
	}
	if discount > subtotal {
		discount = subtotal
	}
	total := roundIDR(subtotal - discount)
	if payMethod == domain.MenuPaymentQRIS && total < 1000 && total > 0 {
		total = roundIDR(total)
	}

	order := &domain.MenuOrder{
		ID:             orderID,
		OrderCode:      "QR-" + strings.ToUpper(utils.GenerateRandomString(5)),
		BusinessID:     biz.ID,
		OutletID:       outlet.ID,
		TableCode:      tableInfo.TableCode,
		TableLabel:     tableInfo.Label,
		CustomerName:   custName,
		Notes:          strings.TrimSpace(req.Notes),
		PaymentMethod:  payMethod,
		PaymentStatus:  domain.MenuPayStatusPending,
		OrderStatus:    domain.MenuOrderStatusNew,
		SubtotalAmount: roundIDR(subtotal),
		DiscountAmount: roundIDR(discount),
		TotalAmount:    total,
		PromoCode:      appliedPromoCode,
		Items:          orderItems,
	}

	if payMethod == domain.MenuPaymentPayAtCounter {
		s.assignOrderToLeastLoadedShift(tenantCtx, outlet.ID, order)
	}

	if payMethod == domain.MenuPaymentQRIS {
		order.OrderStatus = domain.MenuOrderStatusPendingPayment
		if s.paymentHub == nil {
			return nil, errors.New("layanan pembayaran QRIS belum aktif")
		}
		qrisResp, qErr := s.paymentHub.GenerateDynamicQRIS(tenantCtx, &domain.QRISRequest{
			TransactionID: order.ID,
			BusinessID:    biz.ID,
			OutletID:      outlet.ID,
			AmountMinor:   int64(math.Round(total * 100)),
			ExpiryMinutes: 15,
			EntityType:    domain.WebhookEntityMenuOrder,
			EntityID:      order.ID,
			Metadata: map[string]string{
				"type":        "menu_order",
				"business_id": biz.ID,
				"outlet_id":   outlet.ID,
				"order_id":    order.ID,
				"order_code":  order.OrderCode,
			},
		})
		if qErr != nil {
			return nil, fmt.Errorf("gagal membuat QRIS pembayaran: %w", qErr)
		}
		ref := strings.TrimSpace(qrisResp.GatewayReference)
		if ref == "" {
			ref = strings.TrimSpace(qrisResp.TransactionID)
		}
		if ref == "" {
			ref = order.ID
		}
		exp := qrisResp.ExpiredAt
		order.GatewayReference = &ref
		if cfgID := strings.TrimSpace(qrisResp.GatewayConfigID); cfgID != "" {
			order.GatewayConfigID = &cfgID
		}
		if provider := strings.TrimSpace(qrisResp.Provider); provider != "" {
			order.GatewayProvider = &provider
		}
		order.QRPayload = qrisResp.QRPayload
		order.QRImageURL = qrisResp.QRImageURL
		order.PaymentExpiresAt = &exp
	}

	if err := s.menuRepo.CreateOrder(tenantCtx, order); err != nil {
		return nil, fmt.Errorf("gagal menyimpan pesanan: %w", err)
	}
	return order, nil
}

func (s *menuOrderService) GetPublicOrderStatus(ctx context.Context, subdomain, orderID string) (*domain.MenuOrder, error) {
	tenantCtx, _, err := s.resolveTenantCtx(ctx, subdomain)
	if err != nil {
		return nil, err
	}
	order, err := s.menuRepo.GetOrderByID(tenantCtx, orderID)
	if err != nil {
		return nil, err
	}
	// Sinkronkan status QRIS ke payment gateway aktif/historis jika masih PENDING.
	if order.PaymentMethod == domain.MenuPaymentQRIS &&
		order.PaymentStatus == domain.MenuPayStatusPending &&
		s.paymentHub != nil && order.GatewayReference != nil {
		var (
			st   *domain.PaymentStatusResult
			sErr error
		)
		if router, ok := s.paymentHub.(domain.PaymentHubRouter); ok && order.GatewayConfigID != nil && strings.TrimSpace(*order.GatewayConfigID) != "" {
			st, sErr = router.CheckPaymentStatusWithConfig(tenantCtx, *order.GatewayConfigID, *order.GatewayReference)
		} else {
			st, sErr = s.paymentHub.CheckPaymentStatus(tenantCtx, *order.GatewayReference)
		}
		if sErr == nil && st != nil {
			switch st.Status {
			case "PAID":
				now := time.Now()
				order.PaymentStatus = domain.MenuPayStatusPaid
				if order.OrderStatus == domain.MenuOrderStatusPendingPayment {
					order.OrderStatus = domain.MenuOrderStatusNew
				}
				order.PaidAt = &now
				order.UpdatedAt = now
				s.assignOrderToLeastLoadedShift(tenantCtx, order.OutletID, order)
				if updated, uErr := s.menuRepo.UpdatePaymentStatusFromPending(tenantCtx, order); uErr == nil {
					if updated {
						if s.pgRepo != nil {
							_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, *order.GatewayReference, domain.MenuPayStatusPaid)
						}
					} else if fresh, fErr := s.menuRepo.GetOrderByID(tenantCtx, orderID); fErr == nil && fresh != nil {
						order = fresh
					}
				}
			case "EXPIRED", "CANCELLED":
				order.PaymentStatus = st.Status
				order.UpdatedAt = time.Now()
				if updated, uErr := s.menuRepo.UpdatePaymentStatusFromPending(tenantCtx, order); uErr == nil {
					if updated {
						if s.pgRepo != nil {
							_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, *order.GatewayReference, st.Status)
						}
					} else if fresh, fErr := s.menuRepo.GetOrderByID(tenantCtx, orderID); fErr == nil && fresh != nil {
						order = fresh
					}
				}
			}
		}
	}
	return order, nil
}

func (s *menuOrderService) HandleVerifiedMenuPaymentWebhook(ctx context.Context, businessID string, payload *domain.PaymentHubWebhookPayload) error {
	if payload == nil {
		return errors.New("payload webhook tidak boleh nil")
	}
	bizID := strings.TrimSpace(businessID)
	if bizID == "" {
		bizID = strings.TrimSpace(payload.BusinessID)
	}
	if bizID == "" {
		return errors.New("business_id webhook tidak tersedia")
	}
	tenantCtx := ctx
	if s.businessManager != nil {
		tenantDB, dbErr := s.businessManager.GetBusinessDB(ctx, bizID)
		if dbErr != nil {
			return dbErr
		}
		tenantCtx = context.WithValue(ctx, database.BusinessDBKey, tenantDB)
	}

	order, err := s.menuRepo.GetOrderByGatewayRef(tenantCtx, payload.ReferenceID)
	if err != nil && payload.ExternalID != "" && payload.ExternalID != payload.ReferenceID {
		order, err = s.menuRepo.GetOrderByGatewayRef(tenantCtx, payload.ExternalID)
	}
	if err != nil {
		return err
	}

	routeRef := payload.ReferenceID
	if order.GatewayReference != nil && strings.TrimSpace(*order.GatewayReference) != "" {
		routeRef = *order.GatewayReference
	}

	if order.PaymentStatus == domain.MenuPayStatusPaid {
		if s.pgRepo != nil && routeRef != "" {
			_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, routeRef, domain.MenuPayStatusPaid)
		}
		return nil
	}

	now := time.Now()
	switch payload.Event {
	case "payment.settled":
		expectedMinor := int64(math.Round(order.TotalAmount * 100))
		if payload.AmountMinor > 0 && payload.AmountMinor != expectedMinor {
			return fmt.Errorf("nominal pembayaran webhook (%d sen) tidak cocok dengan total pesanan (%d sen)", payload.AmountMinor, expectedMinor)
		}
		order.PaymentStatus = domain.MenuPayStatusPaid
		if order.OrderStatus == domain.MenuOrderStatusPendingPayment {
			order.OrderStatus = domain.MenuOrderStatusNew
		}
		order.PaidAt = &now
		s.assignOrderToLeastLoadedShift(tenantCtx, order.OutletID, order)
	case "payment.expired":
		order.PaymentStatus = domain.MenuPayStatusExpired
	default:
		return nil
	}
	order.UpdatedAt = now
	updated, err := s.menuRepo.UpdatePaymentStatusFromPending(tenantCtx, order)
	if err != nil {
		return err
	}
	if updated && s.pgRepo != nil && routeRef != "" {
		_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, routeRef, order.PaymentStatus)
	}
	return nil
}

func (s *menuOrderService) assignOrderToLeastLoadedShift(ctx context.Context, outletID string, order *domain.MenuOrder) {
	if order == nil || (order.AssignedShiftID != nil && *order.AssignedShiftID != "") {
		return
	}
	shift, err := s.menuRepo.AssignLeastLoadedShift(ctx, outletID)
	if err != nil || shift == nil || shift.ID == "" {
		return
	}
	now := time.Now().UTC()
	shiftID := shift.ID
	order.AssignedShiftID = &shiftID
	if shift.DeviceID != "" {
		devID := shift.DeviceID
		order.AssignedDeviceID = &devID
	}
	if shift.StaffID != "" {
		staffID := shift.StaffID
		order.AssignedStaffID = &staffID
	}
	order.AssignedAt = &now
}

// ── POS Cashier Queue Endpoints ──────────────────────────────────────────────

func (s *menuOrderService) ListPOSQueue(ctx context.Context, businessID, outletID, shiftID, deviceID string) ([]*domain.MenuOrder, error) {
	if outletID == "" || businessID == "" {
		return nil, errors.New("kredensial outlet tidak valid")
	}
	cleanShiftID := strings.TrimSpace(shiftID)
	cleanDeviceID := strings.TrimSpace(deviceID)
	if cleanShiftID == "" {
		return s.menuRepo.ListPOSQueueByOutlet(ctx, outletID)
	}
	if err := s.menuRepo.TouchOpenShiftHeartbeat(ctx, outletID, cleanShiftID); err != nil {
		return nil, err
	}
	if err := s.menuRepo.ClaimAvailablePOSOrders(ctx, outletID, cleanShiftID, cleanDeviceID); err != nil {
		return nil, err
	}
	return s.menuRepo.ListPOSQueueByShift(ctx, outletID, cleanShiftID)
}

func (s *menuOrderService) AcknowledgePOSOrder(ctx context.Context, businessID, outletID, orderID string, req *domain.AcknowledgeMenuOrderRequest) (*domain.MenuOrder, error) {
	order, err := s.menuRepo.GetOrderByID(ctx, orderID)
	if err != nil || order.OutletID != outletID || order.BusinessID != businessID {
		return nil, errors.New("order QR tidak ditemukan di outlet ini")
	}
	now := time.Now()
	reqShiftID := strings.TrimSpace(req.ShiftID)
	if reqShiftID != "" {
		if order.AssignedShiftID != nil && *order.AssignedShiftID != "" && *order.AssignedShiftID != reqShiftID {
			return nil, domain.ErrMenuOrderShiftConflict
		}
		if order.AssignedShiftID == nil || *order.AssignedShiftID == "" {
			order.AssignedShiftID = &reqShiftID
			order.AssignedAt = &now
			if dev := strings.TrimSpace(req.DeviceID); dev != "" {
				order.AssignedDeviceID = &dev
			}
			if st := strings.TrimSpace(req.StaffID); st != "" {
				order.AssignedStaffID = &st
			}
		}
	}

	action := strings.ToUpper(strings.TrimSpace(req.Action))
	if staff := strings.TrimSpace(req.StaffID); staff != "" {
		order.AcknowledgedBy = &staff
		order.AcknowledgedAt = &now
	}

	switch action {
	case domain.MenuOrderActionAccept:
		if order.OrderStatus == domain.MenuOrderStatusCancelled {
			return nil, domain.ErrMenuOrderInvalidTransition
		}
		if order.OrderStatus == domain.MenuOrderStatusCompleted {
			return order, nil
		}
		if order.OrderStatus == domain.MenuOrderStatusNew {
			order.OrderStatus = domain.MenuOrderStatusPreparing
		}
	case domain.MenuOrderActionMarkPaid:
		if order.OrderStatus == domain.MenuOrderStatusCancelled {
			return nil, domain.ErrMenuOrderInvalidTransition
		}
		order.PaymentStatus = domain.MenuPayStatusPaid
		if order.PaidAt == nil {
			order.PaidAt = &now
		}
		if order.OrderStatus == domain.MenuOrderStatusPendingPayment {
			order.OrderStatus = domain.MenuOrderStatusNew
		}
		s.assignOrderToLeastLoadedShift(ctx, outletID, order)
	case domain.MenuOrderActionComplete:
		if order.OrderStatus == domain.MenuOrderStatusCancelled {
			return nil, domain.ErrMenuOrderInvalidTransition
		}
		if order.OrderStatus == domain.MenuOrderStatusCompleted {
			return order, nil
		}
		if order.PaymentMethod == domain.MenuPaymentPayAtCounter && order.PaymentStatus != domain.MenuPayStatusPaid {
			order.PaymentStatus = domain.MenuPayStatusPaid
			order.PaidAt = &now
		}
		order.OrderStatus = domain.MenuOrderStatusCompleted
	case domain.MenuOrderActionCancel:
		if order.OrderStatus == domain.MenuOrderStatusCompleted {
			return nil, domain.ErrMenuOrderInvalidTransition
		}
		if order.OrderStatus == domain.MenuOrderStatusCancelled {
			return order, nil
		}
		order.OrderStatus = domain.MenuOrderStatusCancelled
		if order.PaymentStatus == domain.MenuPayStatusPending {
			order.PaymentStatus = domain.MenuPayStatusCancelled
		}
	default:
		return nil, errors.New("aksi status order tidak dikenal")
	}

	order.UpdatedAt = now
	if err := s.menuRepo.UpdateOrderStatusForShift(ctx, order, reqShiftID); err != nil {
		return nil, err
	}
	return order, nil
}
