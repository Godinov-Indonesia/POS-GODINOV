package database

import (
	"fmt"
	"log"
	"regexp"

	"github.com/golang-migrate/migrate/v4"
	migrate_postgres "github.com/golang-migrate/migrate/v4/database/postgres"
	_ "github.com/golang-migrate/migrate/v4/source/file"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"posgodinov-backend/internal/config"
)

var validDBIdent = regexp.MustCompile(`^[a-zA-Z0-9_]+$`)

func NewPostgresDB(cfg *config.Config) (*gorm.DB, error) {
	return openPostgresDB(cfg.DBHost, cfg.DBPort, cfg.DBUser, cfg.DBPassword, cfg.DBName, cfg.DBSSLMode)
}

func openPostgresDB(host, port, user, password, dbName, sslMode string) (*gorm.DB, error) {
	dsn := fmt.Sprintf("host=%s port=%s user=%s password=%s dbname=%s sslmode=%s",
		host, port, user, password, dbName, sslMode)

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Info),
	})
	if err != nil {
		return nil, err
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, err
	}

	sqlDB.SetMaxOpenConns(25)
	sqlDB.SetMaxIdleConns(25)

	log.Printf("Successfully connected to PostgreSQL database %q via GORM\n", dbName)
	return db, nil
}

// NewSupplierDB memastikan database khusus supplier tersedia, membuka pool GORM terpisah,
// dan menjalankan migrasi dari migrationsPath (default "file://db/migrations/supplier").
func NewSupplierDB(cfg *config.Config, landlordDB *gorm.DB, migrationsPath string) (*gorm.DB, error) {
	if !validDBIdent.MatchString(cfg.SupplierDBName) {
		return nil, fmt.Errorf("invalid SUPPLIER_DB_NAME: %q", cfg.SupplierDBName)
	}

	var exists int64
	if err := landlordDB.Raw("SELECT COUNT(1) FROM pg_database WHERE datname = ?", cfg.SupplierDBName).Scan(&exists).Error; err != nil {
		return nil, fmt.Errorf("check supplier database existence: %w", err)
	}
	if exists == 0 {
		if err := landlordDB.Exec(fmt.Sprintf("CREATE DATABASE %s", cfg.SupplierDBName)).Error; err != nil {
			return nil, fmt.Errorf("create supplier database %s: %w", cfg.SupplierDBName, err)
		}
	}

	supplierDB, err := openPostgresDB(cfg.DBHost, cfg.DBPort, cfg.DBUser, cfg.DBPassword, cfg.SupplierDBName, cfg.DBSSLMode)
	if err != nil {
		return nil, err
	}

	if migrationsPath != "" {
		if err := RunSupplierMigrations(supplierDB, migrationsPath); err != nil {
			return nil, err
		}
	}

	return supplierDB, nil
}

func RunSupplierMigrations(supplierDB *gorm.DB, migrationsPath string) error {
	sqlDB, err := supplierDB.DB()
	if err != nil {
		return err
	}
	driver, err := migrate_postgres.WithInstance(sqlDB, &migrate_postgres.Config{})
	if err != nil {
		return err
	}
	m, err := migrate.NewWithDatabaseInstance(migrationsPath, "postgres", driver)
	if err != nil {
		return err
	}
	if ver, dirty, vErr := m.Version(); vErr == nil && dirty && ver > 0 {
		_ = m.Force(int(ver) - 1)
	}
	if err := m.Up(); err != nil && err != migrate.ErrNoChange {
		return err
	}
	return nil
}
