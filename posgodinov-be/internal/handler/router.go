package handler

import (
	"net/http"
	"strings"

	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/pkg/token"
)

func SetupRouter(
	businessHandler *BusinessHandler,
	outletHandler *OutletHandler,
	staffHandler *StaffHandler,
	rawMaterialHandler *RawMaterialHandler,
	productHandler *ProductHandler,
	wasteLogHandler *WasteLogHandler,
	restockLogHandler *RestockLogHandler,
	categoryHandler *ProductCategoryHandler,
	posAuthHandler *POSAuthHandler,
	posSyncHandler *POSSyncHandler,
	posReturnHandler *POSReturnHandler,
	reportHandler *ReportHandler,
	shiftReconcileHandler *ShiftReconcileHandler,
	opnameSessionHandler *OpnameSessionHandler,
	uploadHandler *UploadHandler,
	landlordHandler *LandlordHandler,
	tokenMaker token.TokenMaker,
	auditRepo domain.AuditRepository,
	tenantManager *database.BusinessDBManager,
	posMobileCredHandler *POSMobileCredentialHandler,
	promoHandler *PromoHandler,
	menuOrderHandler *MenuOrderHandler,
	receiptSettingsHandler *ReceiptSettingsHandler,
	bookkeepingHandler *BookkeepingHandler,
	restockRecHandler *RestockRecommendationHandler,
	posShiftHandler *POSShiftHandler,
	paymentGatewayHandler *PaymentGatewayHandler,
	paymentWebhookHandler *PaymentWebhookHandler,
	posPaymentHandler *PosPaymentHandler,
	policyEngines ...domain.PolicyEngine,
) *http.ServeMux {
	mux := http.NewServeMux()

	authMiddleware := middleware.AuthMiddleware(tokenMaker, policyEngines...)
	landlordMiddleware := middleware.LandlordAuthMiddleware(tokenMaker)
	deviceMiddleware := middleware.POSDeviceMiddleware(tokenMaker)
	auditMiddleware := middleware.AuditMiddleware(auditRepo)
	tenantMiddleware := middleware.BusinessMiddleware(tenantManager, policyEngines...)
	
	var landlordDB *gorm.DB
	if tenantManager != nil {
		landlordDB = tenantManager.LandlordDB()
	}

	authScopeFn := func(r *http.Request) string {
		actor := "anon"
		if p, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload); ok && p != nil {
			if p.ID != "" {
				actor = p.ID
			}
		}
		return "biz:" + actor + ":" + r.Method + ":" + r.URL.Path
	}
	landlordScopeFn := func(r *http.Request) string {
		actor := "admin"
		if p, ok := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload); ok && p != nil && p.ID != "" {
			actor = p.ID
		}
		return "ll:" + actor + ":" + r.Method + ":" + r.URL.Path
	}
	publicMenuScopeFn := func(r *http.Request) string {
		tenant := strings.TrimSpace(r.URL.Query().Get("tenant"))
		if tenant == "" {
			tenant = strings.TrimSpace(r.Header.Get("X-Tenant"))
		}
		if tenant == "" {
			tenant = strings.TrimSpace(r.Host)
		}
		return "menu:" + tenant + ":" + r.Method + ":" + r.URL.Path
	}

	idemLandlordAuth := middleware.IdempotencyMiddleware(landlordDB, false, authScopeFn)
	idemLandlordAdmin := middleware.IdempotencyMiddleware(landlordDB, false, landlordScopeFn)
	idemPublicMenu := middleware.IdempotencyMiddleware(landlordDB, false, publicMenuScopeFn)
	idemTenant := middleware.IdempotencyMiddleware(landlordDB, true, authScopeFn)

	// Helper to chain middlewares: Auth first, then Tenant, then Audit
	chain := func(handler http.HandlerFunc) http.HandlerFunc {
		return authMiddleware(tenantMiddleware(auditMiddleware(handler)))
	}
	chainIdem := func(handler http.HandlerFunc) http.HandlerFunc {
		return chain(idemTenant(handler))
	}
	landlordChain := func(handler http.HandlerFunc) http.HandlerFunc {
		return landlordMiddleware(handler)
	}
	landlordIdem := func(handler http.HandlerFunc) http.HandlerFunc {
		return landlordMiddleware(idemLandlordAdmin(handler))
	}
	deviceChain := func(handler http.HandlerFunc) http.HandlerFunc {
		return deviceMiddleware(tenantMiddleware(handler))
	}

	// ── BUTIR 4 — pemisahan tugas kasir vs gudang ([11 §M16.1]) ─────────────
	//
	// Dua rantai perangkat, dibedakan oleh klaim `scope` di dalam device token:
	//
	//   posDevice    → hanya perangkat KASIR
	//   opnameDevice → hanya perangkat GUDANG
	//
	// Ditegakkan di lapisan transport, bukan di UI. Menyembunyikan tombolnya
	// saja tidak cukup: siapa pun yang memegang device token dapat memanggil
	// endpoint-nya dengan `curl`, dan pemisahan tugas yang dapat dilewati
	// dengan satu perintah bukan pemisahan tugas.
	posDevice := func(handler http.HandlerFunc) http.HandlerFunc {
		return deviceChain(middleware.RequireDeviceScope(token.ScopePOS)(handler))
	}
	posDeviceIdem := func(handler http.HandlerFunc) http.HandlerFunc {
		return posDevice(idemTenant(handler))
	}
	opnameDevice := func(handler http.HandlerFunc) http.HandlerFunc {
		return deviceChain(middleware.RequireDeviceScope(token.ScopeOpname)(handler))
	}

	// Business Routes
	mux.HandleFunc("POST /v1/auth/business/register", middleware.RateLimitRegistration(businessHandler.Register))
	mux.HandleFunc("POST /v1/auth/business/login", middleware.RateLimitRegistration(businessHandler.Login))
	mux.HandleFunc("POST /v1/auth/business/refresh", businessHandler.RefreshToken)
	mux.HandleFunc("GET /v1/auth/business/oauth/google", businessHandler.GoogleOAuthRedirect)
	mux.HandleFunc("GET /v1/auth/business/oauth/google/callback", businessHandler.GoogleOAuthCallback)
	mux.HandleFunc("POST /v1/auth/business/oauth/google/exchange", middleware.RateLimitRegistration(businessHandler.GoogleOAuthExchange))
	mux.HandleFunc("POST /v1/auth/business/forgot-password", middleware.RateLimitRegistration(businessHandler.ForgotPassword))
	mux.HandleFunc("POST /v1/auth/business/reset-password", middleware.RateLimitRegistration(businessHandler.ResetPassword))
	mux.HandleFunc("GET /v1/auth/business/me", authMiddleware(businessHandler.GetMe))
	mux.HandleFunc("GET /v1/business/bootstrap", authMiddleware(businessHandler.GetBootstrap))
	mux.HandleFunc("POST /v1/auth/business/tour-complete", authMiddleware(businessHandler.CompleteTour))
	mux.HandleFunc("PATCH /v1/business/menu-subdomain", authMiddleware(businessHandler.UpdateMenuSubdomain))

	// Landlord Public & Auth Routes
	mux.HandleFunc("GET /v1/public/landing-page", landlordHandler.GetPublicLandingPage)
	mux.HandleFunc("POST /v1/landlord/auth/login", middleware.RateLimitRegistration(landlordHandler.Login))

	// Landlord Admin Protected Routes
	mux.HandleFunc("GET /v1/landlord/auth/me", landlordChain(landlordHandler.GetMe))
	mux.HandleFunc("POST /v1/landlord/businesses/{id}/impersonate", landlordChain(landlordHandler.Impersonate))
	mux.HandleFunc("GET /v1/landlord/features", landlordChain(landlordHandler.ListFeatures))
	mux.HandleFunc("GET /v1/landlord/plans", landlordChain(landlordHandler.ListPlans))
	mux.HandleFunc("PUT /v1/landlord/plans/{id}", landlordChain(landlordHandler.UpdatePlan))
	mux.HandleFunc("PUT /v1/landlord/plans/{id}/features/{feature_key}", landlordChain(landlordHandler.UpdatePlanFeature))
	mux.HandleFunc("GET /v1/landlord/businesses/{id}/overrides", landlordChain(landlordHandler.ListOverrides))
	mux.HandleFunc("POST /v1/landlord/businesses/{id}/overrides", landlordChain(landlordHandler.CreateOverride))
	mux.HandleFunc("DELETE /v1/landlord/businesses/{id}/overrides/{override_id}", landlordChain(landlordHandler.DeleteOverride))
	mux.HandleFunc("GET /v1/landlord/campaigns", landlordChain(landlordHandler.ListCampaigns))
	mux.HandleFunc("POST /v1/landlord/campaigns", landlordChain(landlordHandler.CreateCampaign))
	mux.HandleFunc("GET /v1/landlord/campaigns/{id}", landlordChain(landlordHandler.GetCampaign))
	mux.HandleFunc("PUT /v1/landlord/campaigns/{id}", landlordChain(landlordHandler.UpdateCampaign))
	mux.HandleFunc("DELETE /v1/landlord/campaigns/{id}", landlordChain(landlordHandler.DeleteCampaign))
	mux.HandleFunc("GET /v1/landlord/landing/settings", landlordChain(landlordHandler.GetLandingSettings))
	mux.HandleFunc("PUT /v1/landlord/landing/settings/{key}", landlordChain(landlordHandler.UpdateLandingSetting))
	mux.HandleFunc("POST /v1/landlord/landing/revalidate", landlordChain(landlordHandler.RevalidateLandingPage))
	mux.HandleFunc("GET /v1/landlord/businesses", landlordChain(landlordHandler.ListBusinesses))
	mux.HandleFunc("GET /v1/landlord/businesses/{id}", landlordChain(landlordHandler.GetBusinessDetail))
	mux.HandleFunc("PUT /v1/landlord/businesses/{id}/subscription", landlordIdem(landlordHandler.UpdateBusinessSubscription))
	mux.HandleFunc("POST /v1/landlord/businesses/{id}/suspend", landlordChain(landlordHandler.SuspendBusiness))
	mux.HandleFunc("POST /v1/landlord/businesses/{id}/unsuspend", landlordChain(landlordHandler.UnsuspendBusiness))
	mux.HandleFunc("GET /v1/landlord/metrics/overview", landlordChain(landlordHandler.GetMetricsOverview))
	mux.HandleFunc("GET /v1/landlord/audit-logs", landlordChain(landlordHandler.ListAuditLogs))

	// Landlord POS Mobile Credentials Routes
	if posMobileCredHandler != nil {
		mux.HandleFunc("GET /v1/landlord/pos-credentials", landlordChain(posMobileCredHandler.List))
		mux.HandleFunc("POST /v1/landlord/pos-credentials", landlordChain(posMobileCredHandler.Create))
		mux.HandleFunc("GET /v1/landlord/pos-credentials/{id}", landlordChain(posMobileCredHandler.Get))
		mux.HandleFunc("PUT /v1/landlord/pos-credentials/{id}", landlordChain(posMobileCredHandler.Update))
		mux.HandleFunc("DELETE /v1/landlord/pos-credentials/{id}", landlordChain(posMobileCredHandler.Delete))
	}

	// Landlord Backup Management Routes
	mux.HandleFunc("POST /v1/landlord/backups/trigger", landlordChain(landlordHandler.TriggerBackup))
	mux.HandleFunc("GET /v1/landlord/backups/jobs", landlordChain(landlordHandler.ListBackupJobs))
	mux.HandleFunc("GET /v1/landlord/backups/jobs/{id}", landlordChain(landlordHandler.GetBackupJob))
	mux.HandleFunc("GET /v1/landlord/backups/files", landlordChain(landlordHandler.ListBackupFiles))
	mux.HandleFunc("GET /v1/landlord/backups/files/{id}/download", landlordChain(landlordHandler.DownloadBackupFile))
	mux.HandleFunc("DELETE /v1/landlord/backups/files/{id}", landlordChain(landlordHandler.DeleteBackupFile))

	// Landlord Dynamic Payment Gateway Management Routes
	if paymentGatewayHandler != nil {
		mux.HandleFunc("GET /v1/landlord/payment-gateways", landlordChain(paymentGatewayHandler.ListPlatformConfigs))
		mux.HandleFunc("POST /v1/landlord/payment-gateways", landlordIdem(paymentGatewayHandler.CreatePlatformConfig))
		mux.HandleFunc("PUT /v1/landlord/payment-gateways/{id}", landlordChain(paymentGatewayHandler.UpdatePlatformConfig))
		mux.HandleFunc("DELETE /v1/landlord/payment-gateways/{id}", landlordChain(paymentGatewayHandler.DeletePlatformConfig))
		mux.HandleFunc("POST /v1/landlord/payment-gateways/{id}/test", landlordChain(paymentGatewayHandler.TestPlatformConfig))
		mux.HandleFunc("POST /v1/landlord/payment-gateways/{id}/activate", landlordChain(paymentGatewayHandler.ActivatePlatformConfig))
		mux.HandleFunc("POST /v1/landlord/payment-gateways/{id}/deactivate", landlordChain(paymentGatewayHandler.DeactivatePlatformConfig))
		mux.HandleFunc("PUT /v1/landlord/businesses/{id}/payment-config", landlordChain(paymentGatewayHandler.UpdateBusinessPaymentConfig))
		mux.HandleFunc("POST /v1/landlord/businesses/{id}/payment-config/refresh", landlordChain(paymentGatewayHandler.RefreshBusinessPaymentConfig))
	}

	// Merchant SaaS & In-App Ads Routes
	mux.HandleFunc("GET /v1/business/subscription", authMiddleware(landlordHandler.GetTenantSubscription))
	mux.HandleFunc("POST /v1/business/subscription/checkout", authMiddleware(idemLandlordAuth(landlordHandler.CheckoutSubscription)))
	if paymentGatewayHandler != nil {
		mux.HandleFunc("GET /v1/business/payment-status", authMiddleware(paymentGatewayHandler.GetBusinessPaymentStatus))
		mux.HandleFunc("POST /v1/business/payment-account/onboard", authMiddleware(idemLandlordAuth(paymentGatewayHandler.OnboardBusinessXenditManaged)))
		mux.HandleFunc("POST /v1/business/payment-account/refresh", authMiddleware(paymentGatewayHandler.RefreshBusinessXenditStatus))
		mux.HandleFunc("GET /v1/business/subscription/invoices", authMiddleware(paymentGatewayHandler.ListBusinessInvoices))
		mux.HandleFunc("GET /v1/business/subscription/invoices/{invoice_number}", authMiddleware(paymentGatewayHandler.GetBusinessInvoice))
	}
	mux.HandleFunc("GET /v1/business/campaigns", authMiddleware(landlordHandler.GetTenantCampaigns))
	mux.HandleFunc("POST /v1/business/campaigns/{id}/click", authMiddleware(landlordHandler.RecordCampaignClick))
	if posMobileCredHandler != nil {
		mux.HandleFunc("GET /v1/business/pos-credentials", authMiddleware(posMobileCredHandler.GetBusinessCredentials))
	}

	// Unified Payment Gateway Webhook (Public, verified per gateway config ID)
	if paymentWebhookHandler != nil {
		mux.HandleFunc("POST /v1/webhooks/payment/{config_id}", paymentWebhookHandler.HandleWebhook)
	}
	if menuOrderHandler != nil {
		mux.HandleFunc("GET /v1/public/menu/resolve", menuOrderHandler.ResolvePublicMenu)
		mux.HandleFunc("POST /v1/public/menu/checkout", idemPublicMenu(menuOrderHandler.CheckoutPublicOrder))
		mux.HandleFunc("GET /v1/public/menu/orders/{order_id}", menuOrderHandler.GetPublicOrderStatus)
	}
	
	// POS Device Routes
	if posMobileCredHandler != nil {
		mux.HandleFunc("POST /v1/auth/pos-mobile/verify", middleware.RateLimitRegistration(posMobileCredHandler.Verify))
		mux.HandleFunc("POST /v1/auth/device/verify-key", middleware.RateLimitRegistration(posMobileCredHandler.Verify))
	}
	mux.HandleFunc("POST /v1/auth/device/bind", middleware.RateLimitRegistration(posAuthHandler.BindDevice))
	// POS Sync Routes (Mobile / Cashier Device)
	//
	// `posDevice`, bukan `deviceMiddleware` telanjang: perangkat gudang yang
	// memanggil jalur ini mendapat `403 SCOPE_FORBIDDEN` (DoD M16 butir 2).
	//
	// `master-data` DIKECUALIKAN dengan sengaja — ia dipakai KEDUA jenis
	// perangkat. Petugas gudang membutuhkan katalog bahan baku dan daftar staff
	// untuk login offline, sama seperti kasir. Payloadnya sudah tidak memuat
	// stok maupun resep ([03 §2.2]), sehingga tidak ada yang bocor dengan
	// membukanya.
	// 
	// NOTE: deviceMiddleware is replaced with deviceChain to enforce multi-tenant isolation
	mux.HandleFunc("GET /v1/pos/sync/master-data", deviceChain(posSyncHandler.GetMasterData))
	mux.HandleFunc("POST /v1/pos/sync", posDevice(posSyncHandler.SyncUp))
	mux.HandleFunc("GET /v1/pos/transactions", posDevice(posSyncHandler.GetTransactions))
	// Sisa yang masih boleh diretur per baris ([11 §4.5], butir 15).
	//
	// Didaftarkan SEBELUM pola yang lebih umum tidak menjadi masalah di
	// `http.ServeMux` Go 1.22+: pencocokannya berbasis kekhususan pola, bukan
	// urutan pendaftaran.
	mux.HandleFunc("GET /v1/pos/transactions/{id}/returnable", posDevice(posReturnHandler.Returnable))

	// Butir 16 — satu-satunya jalan kasir menuju transaksi LAMPAU ([11 §M17.3]).
	//
	// Layar Riwayat hanya menampilkan shift berjalan; endpoint ini melayani
	// pencarian kode struk. Satu kode, satu transaksi — bukan daftar.
	mux.HandleFunc("GET /v1/pos/transactions/lookup", posDevice(posSyncHandler.LookupTransaction))
	if menuOrderHandler != nil {
		mux.HandleFunc("GET /v1/pos/menu-orders", posDevice(menuOrderHandler.ListPOSQueue))
		mux.HandleFunc("POST /v1/pos/menu-orders/{order_id}/acknowledge", posDevice(menuOrderHandler.AcknowledgePOSOrder))
	}
	if posShiftHandler != nil {
		mux.HandleFunc("POST /v1/pos/shifts/open", posDeviceIdem(posShiftHandler.OpenShift))
		mux.HandleFunc("GET /v1/pos/shifts/{shift_id}/reconcile-summary", posDevice(posShiftHandler.GetReconcileSummary))
	}
	if posPaymentHandler != nil {
		mux.HandleFunc("POST /v1/pos/payments/qris", posDeviceIdem(posPaymentHandler.CreateQRISIntent))
		mux.HandleFunc("GET /v1/pos/payments/qris/{intent_id}", posDevice(posPaymentHandler.GetQRISIntentStatus))
		mux.HandleFunc("POST /v1/pos/payments/qris/{intent_id}/cancel", posDevice(posPaymentHandler.CancelQRISIntent))
	}

	// ── Modul SO — perangkat SO App (device token scope OPNAME) ─────────────
	//
	// Endpoint untuk app mobile SO (posgodinov-so). Kasir melihat form SO yang
	// tersedia, submit hitungan, dan lihat hitungan sendiri. Tidak ada endpoint
	// di sini yang mengembalikan system_stock — prinsip blind opname tetap.
	mux.HandleFunc("GET /v1/so/available", opnameDevice(opnameSessionHandler.ListAvailable))
	mux.HandleFunc("GET /v1/so/{form_id}", opnameDevice(opnameSessionHandler.GetFormForCounting))
	mux.HandleFunc("PUT /v1/so/{form_id}/counts", opnameDevice(opnameSessionHandler.SubmitCounts))
	mux.HandleFunc("GET /v1/so/{form_id}/my-counts", opnameDevice(opnameSessionHandler.GetMyCounts))
	mux.HandleFunc("GET /v1/so/sync/staff-data", opnameDevice(opnameSessionHandler.GetStaffData))
	
	// Reports Routes
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/dashboard", chain(reportHandler.GetDashboard))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/transactions", chain(reportHandler.GetTransactions))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/transactions/export", chain(reportHandler.ExportTransactions))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/waste/export", chain(reportHandler.ExportWaste))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/restock/export", chain(reportHandler.ExportRestock))
	if bookkeepingHandler != nil {
		mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/bookkeeping", chain(bookkeepingHandler.GetSummary))
		mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/bookkeeping/export", chain(bookkeepingHandler.ExportExcel))
	}

	// Rekonsiliasi shift — butir 9 ([11 §M15.3]).
	//
	// ⚠️ Sengaja berada di bawah `chain` (autentikasi Business), BUKAN
	// `deviceMiddleware`. Ini satu-satunya endpoint yang mengeluarkan angka
	// `expected_*` dan `*_variance`, dan aturan R3 melarang angka itu mencapai
	// perangkat berperan kasir. Memindahkannya ke rute device akan membatalkan
	// seluruh Blind Closing dengan satu baris.
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/shift-reconciliation", chain(shiftReconcileHandler.List))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/shift-reconciliation/{shift_id}", chain(shiftReconcileHandler.GetDetail))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/reports/shift-reconciliation/{shift_id}/review", chain(shiftReconcileHandler.ReviewEvent))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/shifts/{shift_id}/emergency-close", chainIdem(shiftReconcileHandler.EmergencyClose))

	// ── Modul SO — ADMIN (token bisnis) ─────────────────────────────────────
	//
	// Admin membuat form SO, pilih material, publish, tutup, approve/reject.
	// Di sinilah angka selisih dan system_stock boleh terlihat (setelah close).
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/so/forms", chainIdem(opnameSessionHandler.CreateForm))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/so/forms", chain(opnameSessionHandler.ListForms))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/so/forms/{form_id}", chain(opnameSessionHandler.GetFormDetail))
	mux.HandleFunc("PUT /v1/business/outlets/{outlet_id}/so/forms/{form_id}/items", chain(opnameSessionHandler.UpdateFormItems))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/so/forms/{form_id}/publish", chain(opnameSessionHandler.PublishForm))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/so/forms/{form_id}/close", chain(opnameSessionHandler.CloseForm))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/so/forms/{form_id}/approve", chainIdem(opnameSessionHandler.ApproveForm))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/so/forms/{form_id}/reject", chain(opnameSessionHandler.RejectForm))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/so/forms/{form_id}/recount", chainIdem(opnameSessionHandler.RecountForm))

	// Protected Routes (Butuh Token)
	
	// Outlet Routes
	mux.HandleFunc("POST /v1/business/outlets", chain(outletHandler.Register))
	mux.HandleFunc("GET /v1/business/outlets", chain(outletHandler.GetAll))
	if receiptSettingsHandler != nil {
		mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/receipt-settings", chain(receiptSettingsHandler.Get))
		mux.HandleFunc("PATCH /v1/business/outlets/{outlet_id}/receipt-settings", chain(receiptSettingsHandler.Update))
		mux.HandleFunc("PUT /v1/business/outlets/{outlet_id}/receipt-settings", chain(receiptSettingsHandler.Update))
	}
	if restockRecHandler != nil {
		mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/restock-recommendations", chain(restockRecHandler.GetRecommendations))
	}
	if menuOrderHandler != nil {
		mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/tables", chain(menuOrderHandler.GetOutletTables))
		mux.HandleFunc("PATCH /v1/business/outlets/{outlet_id}/menu-settings", chain(menuOrderHandler.UpdateOutletMenuSettings))
		mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/tables", chain(menuOrderHandler.CreateOutletTable))
		mux.HandleFunc("PATCH /v1/business/outlets/{outlet_id}/tables/{table_id}", chain(menuOrderHandler.UpdateOutletTable))
		mux.HandleFunc("DELETE /v1/business/outlets/{outlet_id}/tables/{table_id}", chain(menuOrderHandler.DeleteOutletTable))
	}
	
	// Staff Routes
	mux.HandleFunc("POST /v1/business/staff", chain(staffHandler.RegisterStaff))
	mux.HandleFunc("GET /v1/business/staff", chain(staffHandler.GetAllByBusiness))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/staff", chain(staffHandler.GetAll))
	mux.HandleFunc("PUT /v1/business/staff/{staff_id}", chain(staffHandler.Update))
	mux.HandleFunc("POST /v1/business/staff/{staff_id}/transfer", chain(staffHandler.Transfer))
	mux.HandleFunc("DELETE /v1/business/staff/{staff_id}", chain(staffHandler.Delete))
	
	// Raw Material Routes
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/raw-materials", chain(rawMaterialHandler.Create))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/raw-materials/bulk", chain(rawMaterialHandler.CreateBulk))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/raw-materials", chain(rawMaterialHandler.GetAll))
	mux.HandleFunc("PUT /v1/business/outlets/{outlet_id}/raw-materials/{raw_material_id}", chain(rawMaterialHandler.Update))
	mux.HandleFunc("DELETE /v1/business/outlets/{outlet_id}/raw-materials/{raw_material_id}", chain(rawMaterialHandler.Delete))

	// Product Routes
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/products", chain(productHandler.Create))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/products/bulk", chain(productHandler.CreateBulk))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/products", chain(productHandler.GetAll))
	mux.HandleFunc("PUT /v1/business/outlets/{outlet_id}/products/{product_id}", chain(productHandler.Update))
	mux.HandleFunc("DELETE /v1/business/outlets/{outlet_id}/products/{product_id}", chain(productHandler.Delete))
	
	// Waste Routes
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/raw-materials/{raw_material_id}/waste", chainIdem(wasteLogHandler.Record))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/waste/bulk", chainIdem(wasteLogHandler.RecordBulk))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/waste", chain(wasteLogHandler.GetAll))
	

	// Restock Routes
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/raw-materials/{raw_material_id}/restock", chainIdem(restockLogHandler.Record))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/restock/bulk", chainIdem(restockLogHandler.RecordBulk))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/reports/restock", chain(restockLogHandler.GetAll))
	
	// Category Routes
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/categories", chain(categoryHandler.Create))
	mux.HandleFunc("POST /v1/business/outlets/{outlet_id}/categories/bulk", chain(categoryHandler.CreateBulk))
	mux.HandleFunc("GET /v1/business/outlets/{outlet_id}/categories", chain(categoryHandler.GetAll))
	
	// Upload Routes (Cloudinary Signed Upload)
	mux.HandleFunc("POST /v1/business/uploads/signature", chain(uploadHandler.GetUploadSignature))

	// Promo & Package Routes (Pro & Enterprise)
	if promoHandler != nil {
		mux.HandleFunc("POST /v1/business/promos", chain(promoHandler.CreatePromo))
		mux.HandleFunc("GET /v1/business/promos", chain(promoHandler.ListPromos))
		mux.HandleFunc("GET /v1/business/promos/{id}", chain(promoHandler.GetPromo))
		mux.HandleFunc("PUT /v1/business/promos/{id}", chain(promoHandler.UpdatePromo))
		mux.HandleFunc("DELETE /v1/business/promos/{id}", chain(promoHandler.DeletePromo))
		mux.HandleFunc("PATCH /v1/business/promos/{id}/status", chain(promoHandler.UpdatePromoStatus))
		mux.HandleFunc("GET /v1/business/promos/{id}/revisions", chain(promoHandler.ListPromoRevisions))

		mux.HandleFunc("POST /v1/business/promo-packages", chain(promoHandler.CreatePackage))
		mux.HandleFunc("GET /v1/business/promo-packages", chain(promoHandler.ListPackages))
		mux.HandleFunc("GET /v1/business/promo-packages/{id}", chain(promoHandler.GetPackage))
		mux.HandleFunc("PUT /v1/business/promo-packages/{id}", chain(promoHandler.UpdatePackage))
		mux.HandleFunc("DELETE /v1/business/promo-packages/{id}", chain(promoHandler.DeletePackage))
		mux.HandleFunc("PATCH /v1/business/promo-packages/{id}/status", chain(promoHandler.UpdatePackageStatus))
		mux.HandleFunc("GET /v1/business/promo-packages/{id}/revisions", chain(promoHandler.ListPackageRevisions))
	}

	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte("OK"))
	})

	return mux
}
