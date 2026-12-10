package config

import (
	"cmp"
	"errors"
	"fmt"
	"os"
	"strings"

	"github.com/joho/godotenv"

	"posgodinov-backend/internal/crypto"
)

type Config struct {
	AppEnv         string
	AppPort        string
	AllowedOrigins string
	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName             string
	SupplierDBName     string
	DBSSLMode          string
	LogLevel           string
	PasetoSymmetricKey string

	// Google OAuth
	GoogleClientID     string
	GoogleClientSecret string
	GoogleRedirectURL  string

	// Cloudinary
	CloudinaryCloudName string
	CloudinaryAPIKey    string
	CloudinaryAPISecret string
	CloudinaryFolder    string

	// Landing Page Revalidation
	LandingPageRevalidateURL    string
	LandingPageRevalidateSecret string

	// Payment Gateway & Public Webhook URL
	PaymentEncryptionKey string
	PublicAPIBaseURL     string

	// Customer Self-Order Menu (posgodinov-menu)
	MenuRootDomain   string
	MenuQRSigningKey string

	// Database Backup & Restore
	BackupStoragePath        string
	BackupRetentionDays      int
	GDriveServiceAccountJSON string
	GDriveOAuthClientID      string
	GDriveOAuthClientSecret  string
	GDriveOAuthRefreshToken  string
	GDriveFolderID           string
	RestoreSource            string
}

func LoadConfig() (*Config, error) {
	// Load .env file if it exists, ignore error if it doesn't
	_ = godotenv.Load()

	cfg := &Config{
		AppEnv:         cmp.Or(os.Getenv("APP_ENV"), "local"),
		AppPort:        cmp.Or(os.Getenv("APP_PORT"), "8080"),
		AllowedOrigins: cmp.Or(os.Getenv("ALLOWED_ORIGINS"), "http://localhost:3000"),
		DBHost:     cmp.Or(os.Getenv("DB_HOST"), "localhost"),
		DBPort:     cmp.Or(os.Getenv("DB_PORT"), "5432"),
		DBUser:     cmp.Or(os.Getenv("DB_USER"), "posgodinov"),
		DBPassword: cmp.Or(os.Getenv("DB_PASSWORD"), "secret"),
		DBName:             cmp.Or(os.Getenv("DB_NAME"), "posgodinov"),
		SupplierDBName:     cmp.Or(os.Getenv("SUPPLIER_DB_NAME"), "posgodinov_supplier"),
		DBSSLMode:          cmp.Or(os.Getenv("DB_SSLMODE"), "disable"),
		LogLevel:           cmp.Or(os.Getenv("LOG_LEVEL"), "info"),
		PasetoSymmetricKey: cmp.Or(os.Getenv("PASETO_SYMMETRIC_KEY"), "12345678901234567890123456789012"),

		GoogleClientID:     os.Getenv("GOOGLE_CLIENT_ID"),
		GoogleClientSecret: os.Getenv("GOOGLE_CLIENT_SECRET"),
		GoogleRedirectURL:  os.Getenv("GOOGLE_REDIRECT_URL"),

		CloudinaryCloudName: os.Getenv("CLOUDINARY_CLOUD_NAME"),
		CloudinaryAPIKey:    os.Getenv("CLOUDINARY_API_KEY"),
		CloudinaryAPISecret: os.Getenv("CLOUDINARY_API_SECRET"),
		CloudinaryFolder:    cmp.Or(os.Getenv("CLOUDINARY_FOLDER"), "posgodinov"),

		LandingPageRevalidateURL:    os.Getenv("LANDING_PAGE_REVALIDATE_URL"),
		LandingPageRevalidateSecret: os.Getenv("LANDING_PAGE_REVALIDATE_SECRET"),
		PaymentEncryptionKey:        os.Getenv("PAYMENT_ENCRYPTION_KEY"),
		PublicAPIBaseURL:            strings.TrimRight(cmp.Or(os.Getenv("PUBLIC_API_BASE_URL"), "http://localhost:"+cmp.Or(os.Getenv("APP_PORT"), "8080")), "/"),

		MenuRootDomain:   cmp.Or(os.Getenv("MENU_ROOT_DOMAIN"), "domainpossaya.id"),
		MenuQRSigningKey: cmp.Or(os.Getenv("MENU_QR_SIGNING_KEY"), cmp.Or(os.Getenv("PASETO_SYMMETRIC_KEY"), "12345678901234567890123456789012")),

		BackupStoragePath:        cmp.Or(os.Getenv("BACKUP_STORAGE_PATH"), "./backups"),
		BackupRetentionDays:      30,
		GDriveServiceAccountJSON: os.Getenv("GDRIVE_SERVICE_ACCOUNT_JSON"),
		GDriveOAuthClientID:      cmp.Or(os.Getenv("GDRIVE_OAUTH_CLIENT_ID"), os.Getenv("GOOGLE_CLIENT_ID")),
		GDriveOAuthClientSecret:  cmp.Or(os.Getenv("GDRIVE_OAUTH_CLIENT_SECRET"), os.Getenv("GOOGLE_CLIENT_SECRET")),
		GDriveOAuthRefreshToken:  os.Getenv("GDRIVE_OAUTH_REFRESH_TOKEN"),
		GDriveFolderID:           os.Getenv("GDRIVE_FOLDER_ID"),
		RestoreSource:            cmp.Or(os.Getenv("RESTORE_SOURCE"), "local"),
	}

	if cfg.AppEnv == "production" {
		if cfg.PasetoSymmetricKey == "12345678901234567890123456789012" || len(cfg.PasetoSymmetricKey) < 32 {
			return nil, errors.New("PASETO_SYMMETRIC_KEY wajib diatur minimal 32 byte dan bukan default di production")
		}
		if strings.TrimSpace(cfg.PaymentEncryptionKey) == "" {
			return nil, errors.New("PAYMENT_ENCRYPTION_KEY wajib diatur (32 byte hex/base64/raw) di production")
		}
		if _, err := crypto.ParseKey32(cfg.PaymentEncryptionKey); err != nil {
			return nil, fmt.Errorf("PAYMENT_ENCRYPTION_KEY tidak valid di production: %w", err)
		}
	} else if strings.TrimSpace(cfg.PaymentEncryptionKey) != "" {
		if _, err := crypto.ParseKey32(cfg.PaymentEncryptionKey); err != nil {
			return nil, fmt.Errorf("PAYMENT_ENCRYPTION_KEY tidak valid: %w", err)
		}
	}

	return cfg, nil
}
