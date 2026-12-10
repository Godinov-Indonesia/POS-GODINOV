package main

import (
	"context"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"posgodinov-backend/internal/adapter/payment"
	"posgodinov-backend/internal/config"
	"posgodinov-backend/internal/crypto"
	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/handler"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/repository"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/internal/service/storage"
	"posgodinov-backend/pkg/logger"
	"posgodinov-backend/pkg/token"

	"github.com/golang-migrate/migrate/v4"
	"github.com/golang-migrate/migrate/v4/database/postgres"
	_ "github.com/golang-migrate/migrate/v4/source/file"
)

func main() {
	cfg, err := config.LoadConfig()
	if err != nil {
		logger.Error("failed to load config", "error", err)
		os.Exit(1)
	}

	// Terapkan Log Level dari Environment
	logger.SetupLogger(cfg.LogLevel)

	db, err := database.NewPostgresDB(cfg)
	if err != nil {
		logger.Error("failed to connect to database", "error", err)
		os.Exit(1)
	}
	sqlDB, err := db.DB()
	if err != nil {
		logger.Error("failed to get sql.DB", "error", err)
		os.Exit(1)
	}
	defer sqlDB.Close()

	// Run Database Migrations
	driver, err := postgres.WithInstance(sqlDB, &postgres.Config{})
	if err != nil {
		logger.Error("failed to create migrate driver", "error", err)
		os.Exit(1)
	}
	m, err := migrate.NewWithDatabaseInstance(
		"file://db/migrations/landlord",
		"postgres", driver)
	if err != nil {
		logger.Error("failed to init migrate", "error", err)
		os.Exit(1)
	}
	if ver, dirty, vErr := m.Version(); vErr == nil && dirty && ver > 0 {
		logger.Warn("dirty migration detected, forcing previous version to retry", "dirty_version", ver)
		_ = m.Force(int(ver) - 1)
	}
	if err := m.Up(); err != nil && err != migrate.ErrNoChange {
		logger.Error("failed to run migrate up", "error", err)
		os.Exit(1)
	}
	logger.Info("database migrated successfully")

	// Dedicated Supplier Marketplace Database (posgodinov_supplier)
	supplierDB, err := database.NewSupplierDB(cfg, db, "file://db/migrations/supplier")
	if err != nil {
		logger.Error("failed to initialize supplier database", "error", err)
		os.Exit(1)
	}
	if supSQLDB, sErr := supplierDB.DB(); sErr == nil {
		defer supSQLDB.Close()
	}
	supplierTxManager := database.NewSupplierTransactionManager(supplierDB)
	logger.Info("supplier database migrated successfully", "db", cfg.SupplierDBName)

	// Setup PASETO Token Maker
	tokenMaker, err := token.NewPasetoMaker(cfg.PasetoSymmetricKey)
	if err != nil {
		logger.Error("failed to create token maker", "error", err)
		os.Exit(1)
	}

	// Setup Repositories
	businessRepo := repository.NewBusinessRepository(db)
	outletRepo := repository.NewOutletRepository(db)
	staffRepo := repository.NewStaffRepository(db)
	rawMaterialRepo := repository.NewRawMaterialRepository(db)
	productRepo := repository.NewProductRepository(db)
	wasteLogRepo := repository.NewWasteLogRepository(db)
	restockLogRepo := repository.NewRestockLogRepository(db)
	categoryRepo := repository.NewProductCategoryRepository(db)
	auditRepo := repository.NewAuditRepository(db)
	txManager := database.NewTransactionManager(db)
	businessManager := database.NewBusinessDBManager(cfg, db)

	posRepo := repository.NewPOSRepository(db)
	reportRepo := repository.NewReportRepository(db)

	// Repositori v2 — Fase M11.2 ([11 §4.7])
	paymentRepo := repository.NewTransactionPaymentRepository(db)
	returnRepo := repository.NewReturnRepository(db)
	voidLogRepo := repository.NewVoidLogRepository(db)
	securityEventRepo := repository.NewSecurityEventRepository(db)
	masterVersionRepo := repository.NewMasterVersionRepository(db)

	// Repositori v2 — Fase M15.3 ([11 §4.7])
	shiftReconcileRepo := repository.NewShiftReconcileRepository(db)

	// Repositori v2 — Fase M16.3 ([11 §4.7])
	opnameSessionRepo := repository.NewOpnameSessionRepository(db)

	// Repositori Promo Engine (M20)
	promoRepo := repository.NewPromoRepository(db)
	promoPkgRepo := repository.NewPromoPackageRepository(db)
	promoRevRepo := repository.NewPromoRevisionRepository(db)
	txPromoRepo := repository.NewTransactionPromoRepository(db)

	// Repositori SaaS, Landlord Platform & Dynamic Payment Gateways
	landlordRepo := repository.NewLandlordRepository(db)
	saasRepo := repository.NewSaaSRepository(db)
	pgRepo := repository.NewPaymentGatewayRepository(db)
	posPaymentIntentRepo := repository.NewPosPaymentIntentRepository(db)
	policyEngine := service.NewPolicyEngine(saasRepo)

	secretBox, usedDevFallback, err := crypto.NewSecretBoxFromEnv(cfg.PaymentEncryptionKey, cfg.AppEnv)
	if err != nil {
		logger.Error("failed to initialize payment credential secret box", "error", err)
		os.Exit(1)
	}
	if usedDevFallback {
		logger.Warn("PAYMENT_ENCRYPTION_KEY is empty; using deterministic dev-only encryption key (NEVER use in production)")
	}
	dynamicPaymentRouter := payment.NewDynamicPaymentRouter(pgRepo, secretBox, nil)
	paymentGatewaySvc := service.NewPaymentGatewayService(pgRepo, landlordRepo, secretBox, dynamicPaymentRouter, cfg.PublicAPIBaseURL)
	posPaymentSvc := service.NewPosPaymentService(posPaymentIntentRepo, pgRepo, dynamicPaymentRouter, businessManager)

	// Setup Services
	businessSvc := service.NewBusinessService(businessRepo, tokenMaker, txManager, businessManager,
		cfg.GoogleClientID, cfg.GoogleClientSecret, cfg.GoogleRedirectURL,
		service.WithSaaSRepository(saasRepo))
	outletSvc := service.NewOutletService(outletRepo, businessRepo, txManager,
		service.WithOutletPolicyEngine(policyEngine))
	staffSvc := service.NewStaffService(staffRepo, outletRepo,
		service.WithStaffMasterVersion(txManager, masterVersionRepo),
		service.WithStaffPolicyEngine(policyEngine))
	rawMaterialSvc := service.NewRawMaterialService(rawMaterialRepo, outletRepo,
		service.WithRawMaterialPolicyEngine(policyEngine))
	productSvc := service.NewProductService(productRepo, rawMaterialRepo, outletRepo, txManager,
		service.WithProductMasterVersion(masterVersionRepo),
		service.WithProductPolicyEngine(policyEngine))
	wasteLogSvc := service.NewWasteLogService(wasteLogRepo, rawMaterialRepo, outletRepo, txManager)
	restockLogSvc := service.NewRestockLogService(restockLogRepo, rawMaterialRepo, outletRepo, txManager)
	categorySvc := service.NewProductCategoryService(categoryRepo, outletRepo,
		service.WithCategoryMasterVersion(txManager, masterVersionRepo))
	landlordSvc := service.NewLandlordService(
		landlordRepo, saasRepo, businessRepo, tokenMaker, policyEngine,
		service.WithLandlordPaymentHub(dynamicPaymentRouter),
		service.WithLandlordPaymentGatewayRepo(pgRepo),
		service.WithLandlordTxManager(txManager),
		service.WithLandlordRevalidateConfig(cfg.LandingPageRevalidateURL, cfg.LandingPageRevalidateSecret),
	)
	posAuthSvc := service.NewPOSAuthService(businessRepo, outletRepo, tokenMaker, businessManager, policyEngine)
	// Aturan retur hidup di layanannya sendiri ([11 §M13.6]) dan dipakai DUA
	// pemanggil: jalur sinkronisasi dan endpoint `returnable`. Satu instance
	// untuk keduanya memastikan tidak ada versi aturan yang menyimpang.
	returnSvc := service.NewReturnService(
		returnRepo, posRepo, productRepo, rawMaterialRepo, txManager,
		service.WithReturnStaffRepository(staffRepo),
		service.WithReturnPolicyEngine(policyEngine),
	)

	// Rekonsiliasi shift hidup di layanannya sendiri ([11 §M15.3]): angka
	// ekspektasi dan selisih dihitung SERVER, tidak pernah diterima dari
	// perangkat kasir (aturan R3/R4).
	shiftReconcileSvc := service.NewShiftReconcileService(posRepo, shiftReconcileRepo)

	// Modul Stock Opname (SO) — admin-managed form flow.
	// Admin buat form → publish → kasir submit → admin close → approve/reject.
	opnameSessionSvc := service.NewOpnameSessionService(
		opnameSessionRepo, rawMaterialRepo, outletRepo, txManager,
		service.WithSOStaffRepository(staffRepo),
		service.WithOpnamePolicyEngine(policyEngine),
	)

	posSyncSvc := service.NewPOSSyncService(
		staffRepo, categoryRepo, productRepo, posRepo, rawMaterialRepo, txManager,
		service.WithPaymentRepository(paymentRepo),
		service.WithReturnService(returnSvc),
		service.WithVoidLogRepository(voidLogRepo),
		service.WithSecurityEventRepository(securityEventRepo),
		service.WithMasterVersionRepository(masterVersionRepo),
		service.WithShiftReconcileService(shiftReconcileSvc),
		service.WithPOSPolicyEngine(policyEngine),
		service.WithPOSBusinessRepository(businessRepo),
		service.WithPOSOutletRepository(outletRepo),
		service.WithPOSPromoEngine(promoRepo, promoPkgRepo, promoRevRepo, txPromoRepo),
		service.WithPOSPaymentConfigResolver(paymentGatewaySvc.ResolvePOSPaymentConfig),
	)
	promoSvc := service.NewPromoService(promoRepo, promoRevRepo, outletRepo, productRepo, categoryRepo, txManager, masterVersionRepo, policyEngine)
	promoPkgSvc := service.NewPromoPackageService(promoPkgRepo, promoRevRepo, outletRepo, productRepo, categoryRepo, txManager, masterVersionRepo, policyEngine)
	reportSvc := service.NewReportService(
		reportRepo,
		service.WithReportPolicyEngine(policyEngine),
		service.WithReportWasteLogRepo(wasteLogRepo),
		service.WithReportRestockLogRepo(restockLogRepo),
		service.WithReportOutletRepo(outletRepo),
	)

	// Setup Handlers
	businessHandler := handler.NewBusinessHandler(businessSvc)
	outletHandler := handler.NewOutletHandler(outletSvc)
	staffHandler := handler.NewStaffHandler(staffSvc)
	rawMaterialHandler := handler.NewRawMaterialHandler(rawMaterialSvc)
	productHandler := handler.NewProductHandler(productSvc)
	wasteLogHandler := handler.NewWasteLogHandler(wasteLogSvc)
	restockLogHandler := handler.NewRestockLogHandler(restockLogSvc)
	categoryHandler := handler.NewProductCategoryHandler(categorySvc)
	posAuthHandler := handler.NewPOSAuthHandler(posAuthSvc)
	posSyncHandler := handler.NewPOSSyncHandler(posSyncSvc)
	posReturnHandler := handler.NewPOSReturnHandler(returnSvc)
	reportHandler := handler.NewReportHandler(reportSvc)
	shiftReconcileHandler := handler.NewShiftReconcileHandler(shiftReconcileSvc)
	opnameSessionHandler := handler.NewOpnameSessionHandler(opnameSessionSvc)
	uploadSvc := service.NewUploadService(
		cfg,
		service.WithUploadPolicyEngine(policyEngine),
		service.WithUploadStorageUsage(func(ctx context.Context, businessID string) (int64, error) {
			var usedBytes int64
			err := db.WithContext(ctx).Raw("SELECT COALESCE(storage_used_bytes, 0) FROM businesses WHERE id = ?", businessID).Scan(&usedBytes).Error
			return (usedBytes + (1024*1024 - 1)) / (1024 * 1024), err
		}),
		service.WithUploadStorageAdder(func(ctx context.Context, businessID string, bytes int64) error {
			return db.WithContext(ctx).Exec("UPDATE businesses SET storage_used_bytes = COALESCE(storage_used_bytes, 0) + ? WHERE id = ?", bytes, businessID).Error
		}),
	)
	uploadHandler := handler.NewUploadHandler(uploadSvc)

	// Setup Backup Subsystem
	backupRepo := repository.NewBackupRepository(db)
	localBackupStore := storage.NewLocalStorageProvider(cfg.BackupStoragePath)
	var gdriveBackupStore *storage.GoogleDriveStorageProvider
	if cfg.GDriveOAuthRefreshToken != "" {
		var gErr error
		gdriveBackupStore, gErr = storage.NewGoogleDriveStorageProviderWithOAuth(
			context.Background(),
			cfg.GDriveOAuthClientID,
			cfg.GDriveOAuthClientSecret,
			cfg.GDriveOAuthRefreshToken,
			cfg.GDriveFolderID,
		)
		if gErr != nil {
			logger.Warn("Failed to initialize Google Drive OAuth storage provider", "error", gErr)
		} else {
			logger.Info("Google Drive backup storage provider initialized successfully (OAuth2)")
		}
	} else if cfg.GDriveServiceAccountJSON != "" {
		var gErr error
		gdriveBackupStore, gErr = storage.NewGoogleDriveStorageProvider(context.Background(), cfg.GDriveServiceAccountJSON, cfg.GDriveFolderID)
		if gErr != nil {
			logger.Warn("Failed to initialize Google Drive storage provider", "error", gErr)
		} else {
			logger.Info("Google Drive backup storage provider initialized successfully (Service Account)")
		}
	}
	backupSvc := service.NewBackupService(cfg, backupRepo, localBackupStore, gdriveBackupStore, db)
	landlordHandler := handler.NewLandlordHandler(landlordSvc, backupSvc)
	posMobileCredRepo := repository.NewPOSMobileCredentialRepository(db)
	posMobileCredSvc := service.NewPOSMobileCredentialService(posMobileCredRepo, landlordRepo)
	posMobileCredHandler := handler.NewPOSMobileCredentialHandler(posMobileCredSvc)
	promoHandler := handler.NewPromoHandler(promoSvc, promoPkgSvc)
	menuOrderRepo := repository.NewMenuOrderRepository(db)
	menuOrderSvc := service.NewMenuOrderService(
		businessRepo, outletRepo, categoryRepo, productRepo, promoRepo, promoPkgRepo,
		menuOrderRepo, dynamicPaymentRouter, businessManager, cfg.MenuRootDomain, cfg.MenuQRSigningKey,
		service.WithMenuOrderPaymentGatewayRepo(pgRepo),
	)
	menuOrderHandler := handler.NewMenuOrderHandler(menuOrderSvc)
	paymentGatewayHandler := handler.NewPaymentGatewayHandler(paymentGatewaySvc, landlordSvc)
	paymentWebhookHandler := handler.NewPaymentWebhookHandler(dynamicPaymentRouter, pgRepo, landlordSvc, menuOrderSvc, posPaymentSvc, paymentGatewaySvc)
	posPaymentHandler := handler.NewPosPaymentHandler(posPaymentSvc)
	dunningSvc := service.NewDunningService(
		saasRepo,
		policyEngine,
		service.WithDunningTxManager(txManager),
	)

	receiptSettingsSvc := service.NewReceiptSettingsService(outletRepo, businessRepo, policyEngine, txManager, masterVersionRepo)
	receiptSettingsHandler := handler.NewReceiptSettingsHandler(receiptSettingsSvc)
	bookkeepingRepo := repository.NewBookkeepingRepository(db)
	bookkeepingSvc := service.NewBookkeepingService(bookkeepingRepo, outletRepo, businessRepo, policyEngine)
	bookkeepingHandler := handler.NewBookkeepingHandler(bookkeepingSvc)
	restockRecRepo := repository.NewRestockRecommendationRepository(db)
	restockRecSvc := service.NewRestockRecommendationService(restockRecRepo, outletRepo, businessRepo)
	restockRecHandler := handler.NewRestockRecommendationHandler(restockRecSvc)
	shiftAutoCloseSvc := service.NewShiftAutoCloseService(db, businessManager, shiftReconcileSvc, securityEventRepo)
	posShiftHandler := handler.NewPOSShiftHandler(posRepo, shiftReconcileSvc, shiftAutoCloseSvc, txManager)

	// Setup Router
	mux := handler.SetupRouter(
		businessHandler,
		outletHandler,
		staffHandler,
		rawMaterialHandler,
		productHandler,
		wasteLogHandler,
		restockLogHandler,
		categoryHandler,
		posAuthHandler,
		posSyncHandler,
		posReturnHandler,
		reportHandler,
		shiftReconcileHandler,
		opnameSessionHandler,
		uploadHandler,
		landlordHandler,
		tokenMaker,
		auditRepo,
		businessManager,
		posMobileCredHandler,
		promoHandler,
		menuOrderHandler,
		receiptSettingsHandler,
		bookkeepingHandler,
		restockRecHandler,
		posShiftHandler,
		paymentGatewayHandler,
		paymentWebhookHandler,
		posPaymentHandler,
		policyEngine,
	)

	// Supplier Marketplace & Landlord Moderation Routes
	supplierRepo := repository.NewSupplierRepository(supplierDB)
	supplierSvc := service.NewSupplierService(supplierRepo, supplierTxManager, tokenMaker)
	supplierHandler := handler.NewSupplierHandler(supplierSvc)
	handler.RegisterSupplierRoutes(mux, supplierHandler, tokenMaker)

	supplierProductRepo := repository.NewSupplierProductRepository(supplierDB)
	supplierProductSvc := service.NewSupplierProductService(supplierProductRepo)
	var supplierUploadSigner domain.SupplierUploadSigner
	if signer, ok := uploadSvc.(domain.SupplierUploadSigner); ok {
		supplierUploadSigner = signer
	}
	supplierProductHandler := handler.NewSupplierProductHandler(supplierProductSvc, supplierUploadSigner)
	handler.RegisterSupplierProductRoutes(mux, supplierProductHandler, tokenMaker)

	poRepo := repository.NewPurchaseOrderRepository(supplierDB)
	var poRestockChecker domain.PurchaseOrderRestockChecker
	if chk, ok := restockLogRepo.(domain.PurchaseOrderRestockChecker); ok {
		poRestockChecker = chk
	}
	poSvc := service.NewPurchaseOrderService(
		poRepo, supplierRepo, supplierProductRepo, businessRepo, outletRepo, supplierTxManager,
		service.WithPORestockIntegration(restockLogSvc, poRestockChecker, rawMaterialSvc),
	)
	poHandler := handler.NewPurchaseOrderHandler(poSvc)
	handler.RegisterPurchaseOrderRoutes(mux, poHandler, tokenMaker, businessManager, policyEngine)

	supplierAdRepo := repository.NewSupplierAdRepository(supplierDB)
	supplierAdSvc := service.NewSupplierAdService(supplierAdRepo, supplierRepo, supplierProductRepo, supplierTxManager)
	if setter, ok := landlordSvc.(interface{ SetSupplierCampaignProvider(domain.SupplierCampaignProvider) }); ok {
		setter.SetSupplierCampaignProvider(supplierAdSvc)
	}
	supplierAdHandler := handler.NewSupplierAdHandler(supplierAdSvc)
	handler.RegisterSupplierAdRoutes(mux, supplierAdHandler, tokenMaker, businessManager, policyEngine)

	// Apply Middlewares (Recovery, CORS, Security Headers, and Logger)
	var handlerToServe http.Handler = mux
	handlerToServe = middleware.PanicRecovery(cfg.AppEnv)(handlerToServe)
	handlerToServe = middleware.SecurityHeaders(handlerToServe)
	handlerToServe = middleware.SetupCORS(cfg.AppEnv, cfg.AllowedOrigins, cfg.MenuRootDomain).Handler(handlerToServe)
	handlerToServe = middleware.RequestLogger(handlerToServe)

	srv := &http.Server{
		Addr:              ":" + cfg.AppPort,
		Handler:           handlerToServe,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	// Graceful shutdown setup
	idleConnsClosed := make(chan struct{})
	cronCtx, cronCancel := context.WithCancel(context.Background())

	// Background Cron: Dunning & Grace Period + Stale Shift Auto-Close Runner (1 hour interval)
	go func() {
		ticker := time.NewTicker(1 * time.Hour)
		defer ticker.Stop()
		for {
			select {
			case <-cronCtx.Done():
				return
			case <-ticker.C:
				if err := dunningSvc.RunDunningCheck(cronCtx); err != nil {
					logger.Error("Dunning check error", "error", err)
				}
				if err := shiftAutoCloseSvc.RunSweep(cronCtx); err != nil {
					logger.Error("Shift auto-close sweep error", "error", err)
				}
				if err := middleware.CleanupExpiredIdempotencyKeys(cronCtx, db); err != nil {
					logger.Error("Idempotency key cleanup error", "error", err)
				}
			}
		}
	}()

	go func() {
		sigint := make(chan os.Signal, 1)
		signal.Notify(sigint, os.Interrupt, syscall.SIGTERM)
		<-sigint

		logger.Info("Shutting down server...")
		cronCancel()

		ctx, cancel := context.WithTimeoutCause(context.Background(), 10*time.Second, nil)
		defer cancel()

		if err := srv.Shutdown(ctx); err != nil {
			logger.Error("HTTP server Shutdown error", "error", err)
		}
		close(idleConnsClosed)
	}()

	logger.Info("Server listening", "port", cfg.AppPort)
	if err := srv.ListenAndServe(); err != http.ErrServerClosed {
		logger.Error("HTTP server ListenAndServe error", "error", err)
		os.Exit(1)
	}

	<-idleConnsClosed
	logger.Info("Server gracefully stopped")
}
