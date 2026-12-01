package repository

import (
	"context"
	"errors"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

type posRepository struct {
	db *gorm.DB
}

func NewPOSRepository(db *gorm.DB) domain.POSRepository {
	return &posRepository{db: db}
}

// SaveShift meng-upsert shift; pengiriman ulang aman.
//
// ⚠️ Daftar DoUpdates adalah KONTRAK, bukan detail. Shift dikirim DUA KALI —
// sekali saat dibuka (agar transaksi anaknya punya induk di server) dan sekali
// saat ditutup. Kolom yang tidak ada di daftar ini akan membeku pada nilai
// pengiriman PERTAMA, yaitu nol.
//
// Itulah yang terjadi pada `declared_*` sebelum M15.3: ketiga angka deklarasi
// kasir — satu-satunya keluaran Blind Closing — tersimpan sebagai 0 selamanya,
// dan `ShiftReconcileService` menghitung selisih terhadap nol.
//
// `expected_*`, `*_variance`, dan `reconciled_at` sengaja TIDAK ada di sini:
// keduanya milik `UpdateShiftReconciliation`, dan membiarkan jalur sinkronisasi
// menulisnya berarti mengembalikan wewenang itu ke perangkat kasir (R4).
func (r *posRepository) SaveShift(ctx context.Context, shift *domain.Shift) error {
	if shift.Status == domain.ShiftStatusOpen && !shift.BlindClose {
		shift.BlindClose = true
	}
	if shift.Status == domain.ShiftStatusClosed && !shift.BlindClose && shift.DeviceID != domain.LegacyDeviceID {
		shift.BlindClose = true
	}
	if shift.LastHeartbeatAt.IsZero() {
		shift.LastHeartbeatAt = time.Now().UTC()
	}

	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "id"}},
		Where: clause.Where{Exprs: []clause.Expression{
			clause.Expr{SQL: "shifts.outlet_id = EXCLUDED.outlet_id AND (shifts.status <> ? OR EXCLUDED.status = ?)", Vars: []any{domain.ShiftStatusClosed, domain.ShiftStatusClosed}},
		}},
		DoUpdates: clause.Assignments(map[string]any{
			"closing_balance":     gorm.Expr("EXCLUDED.closing_balance"),
			"status":              gorm.Expr("EXCLUDED.status"),
			"client_closed_at":    gorm.Expr("EXCLUDED.client_closed_at"),
			"declared_cash":       gorm.Expr("EXCLUDED.declared_cash"),
			"declared_edc_total":  gorm.Expr("EXCLUDED.declared_edc_total"),
			"declared_qris_total": gorm.Expr("EXCLUDED.declared_qris_total"),
			"blind_close":         gorm.Expr("EXCLUDED.blind_close"),
			"closed_by":           gorm.Expr("COALESCE(EXCLUDED.closed_by, shifts.closed_by)"),
			"master_data_version": gorm.Expr("EXCLUDED.master_data_version"),
			"device_id":           gorm.Expr("EXCLUDED.device_id"),
			"last_heartbeat_at":   gorm.Expr("EXCLUDED.last_heartbeat_at"),
		}),
	}).Create(shift).Error
}

func (r *posRepository) GetShiftByID(ctx context.Context, id string) (*domain.Shift, error) {
	db := database.GetDB(ctx, r.db)
	var s domain.Shift
	if err := db.WithContext(ctx).Where("id = ?", id).First(&s).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("shift not found")
		}
		return nil, err
	}
	return &s, nil
}

func (r *posRepository) TouchShiftHeartbeat(ctx context.Context, shiftID string) error {
	if strings.TrimSpace(shiftID) == "" {
		return nil
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).
		Table("shifts").
		Where("id = ? AND status = ?", shiftID, domain.ShiftStatusOpen).
		Update("last_heartbeat_at", gorm.Expr("NOW()")).Error
}

func (r *posRepository) GetOpenShiftByStaff(ctx context.Context, staffID string) (*domain.Shift, error) {
	db := database.GetDB(ctx, r.db)
	var s domain.Shift
	if err := db.WithContext(ctx).
		Where("staff_id = ? AND status = ?", staffID, domain.ShiftStatusOpen).
		First(&s).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &s, nil
}

func (r *posRepository) GetOpenShiftByDevice(ctx context.Context, outletID, deviceID string) (*domain.Shift, error) {
	db := database.GetDB(ctx, r.db)
	var s domain.Shift
	if err := db.WithContext(ctx).
		Where("outlet_id = ? AND device_id = ? AND status = ?", outletID, deviceID, domain.ShiftStatusOpen).
		First(&s).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &s, nil
}

func (r *posRepository) SaveTransaction(ctx context.Context, trx *domain.Transaction) (bool, error) {
	db := database.GetDB(ctx, r.db)
	// Insert parent row without associations so RowsAffected counts only `transactions`
	// and ON CONFLICT DO NOTHING leaves child rows untouched on concurrent duplicates.
	res := db.WithContext(ctx).
		Omit(clause.Associations).
		Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "id"}},
			DoNothing: true,
		}).
		Create(trx)
	if res.Error != nil {
		return false, res.Error
	}
	if res.RowsAffected == 0 {
		return false, nil
	}
	if len(trx.Items) > 0 {
		for _, item := range trx.Items {
			if item != nil {
				item.TransactionID = trx.ID
			}
		}
		if err := db.WithContext(ctx).
			Clauses(clause.OnConflict{
				Columns:   []clause.Column{{Name: "id"}},
				DoNothing: true,
			}).
			Create(&trx.Items).Error; err != nil {
			return false, err
		}
	}
	return true, nil
}

func (r *posRepository) GetTransactionByID(ctx context.Context, id string) (*domain.Transaction, error) {
	db := database.GetDB(ctx, r.db)
	var t domain.Transaction
	if err := db.WithContext(ctx).Preload("Items").Preload("Promos").Where("id = ?", id).First(&t).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("transaction not found")
		}
		return nil, err
	}
	return &t, nil
}

func (r *posRepository) GetTransactions(ctx context.Context, outletID string, limit, offset int) ([]*domain.Transaction, error) {
	db := database.GetDB(ctx, r.db)
	var transactions []*domain.Transaction
	
	err := db.WithContext(ctx).
		Where("outlet_id = ?", outletID).
		Preload("Items").
		Preload("Promos").
		Order("created_at DESC").
		Limit(limit).
		Offset(offset).
		Find(&transactions).Error
		
	return transactions, err
}

func (r *posRepository) UpdateTransactionStatus(ctx context.Context, id, status, cancelNotes string) (bool, error) {
	db := database.GetDB(ctx, r.db)
	res := db.WithContext(ctx).
		Model(&domain.Transaction{}).
		Where("id = ? AND status = ?", id, domain.TxStatusCompleted).
		Updates(map[string]interface{}{
			"status":       status,
			"cancel_notes": cancelNotes,
		})
	return res.RowsAffected > 0, res.Error
}

func (r *posRepository) SaveProductWaste(ctx context.Context, waste *domain.ProductWaste) (bool, error) {
	db := database.GetDB(ctx, r.db)
	res := db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "id"}},
		DoNothing: true,
	}).Create(waste)
	return res.RowsAffected > 0, res.Error
}

func (r *posRepository) GetProductWasteByID(ctx context.Context, id string) (*domain.ProductWaste, error) {
	db := database.GetDB(ctx, r.db)
	var w domain.ProductWaste
	if err := db.WithContext(ctx).Where("id = ?", id).First(&w).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("product waste not found")
		}
		return nil, err
	}
	return &w, nil
}

// LookupTransaction mencari SATU transaksi lewat kode struk atau UUID penuh —
// butir 16 ([11 §M17.3]).
//
// ═══════════════════════════════════════════════════════════════════════════
// SATU BARIS, BUKAN DAFTAR — DAN ITU INTI BUTIR 16
// ═══════════════════════════════════════════════════════════════════════════
//
// `First`, bukan `Find`. Endpoint yang mengembalikan daftar adalah penelusuran
// massal dengan nama lain: kasir dapat mengetik dua karakter dan memperoleh
// seluruh riwayat outlet, yang persis keadaan yang butir 16 tutup.
//
// Pencocokan bersifat EKSAK (`=`), bukan `LIKE '%kode%'`. Pencarian sebagian
// mengubah kolom terindeks menjadi pemindaian tabel penuh, DAN mengembalikan
// transaksi yang tidak dicari siapa pun.
//
// `outlet_id` selalu menjadi syarat. Kode yang tidak ada dan kode milik outlet
// lain menghasilkan galat yang SAMA — membedakannya akan membocorkan
// keberadaan transaksi cabang lain lewat pesan galat.
func (r *posRepository) LookupTransaction(ctx context.Context, outletID, code string) (*domain.Transaction, error) {
	db := database.GetDB(ctx, r.db)

	trimmed := strings.TrimSpace(code)
	if trimmed == "" {
		return nil, errors.New("kode transaksi kosong")
	}

	var t domain.Transaction
	err := db.WithContext(ctx).
		Preload("Items").
		Preload("Payments").
		Preload("Promos").
		Where("outlet_id = ?", outletID).
		// `short_code` diterbitkan huruf besar; kasir mengetiknya dari kertas
		// tanpa memperhatikan kapitalisasi. UUID dicocokkan apa adanya.
		Where("short_code = ? OR id = ?", strings.ToUpper(trimmed), trimmed).
		First(&t).Error

	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("transaksi tidak ditemukan")
		}
		return nil, err
	}
	return &t, nil
}
