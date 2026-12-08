package domain

import "time"

// POSMasterStaff adalah Data Transfer Object (DTO) khusus untuk Klien POS
// agar data yang dikirim lebih ramping dan tidak mengekspos field yang tidak perlu.
type POSMasterStaff struct {
	ID              string `json:"id"`
	StaffIdentifier string `json:"staff_identifier"`
	Name            string `json:"name"`
	PINHash         string `json:"pin_hash"` // Diperlukan klien untuk validasi PIN offline

	// ── v2 · butir 4, 12, 14 ────────────────────────────────────────────────
	//
	// Peran dan izin dikirim agar otorisasi dapat diputuskan OFFLINE. Perangkat
	// yang harus bertanya ke server sebelum mengizinkan supervisor menyetujui
	// void akan lumpuh persis saat jaringan mati — yaitu saat kecurangan paling
	// mungkin terjadi.
	Role        StaffRole  `json:"role"`
	Permissions StringList `json:"permissions"`
}

type POSMasterCategory struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
}

// POSMasterProduct HANYA mengekspos data kasir (Nama, Harga, Kategori, Image).
// Data resep (BOM) & bahan mentah (Raw Material) SENGAJA DIHAPUS dari payload klien
// untuk menghemat memori dan mempercepat proses rendering aplikasi POS offline.
type POSMasterProduct struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	SKU        *string `json:"sku,omitempty"`
	Price      float64 `json:"price"`
	ImageURL   string  `json:"image_url"`
	CategoryID *string `json:"category_id"`
}

// POSConfig adalah kebijakan operasional yang dikirim server ([11 §4.4]).
//
// Nilai-nilai ini hidup di server, bukan di kode klien, supaya pemilik dapat
// mengubah ambang batas TANPA merilis ulang tiga aplikasi. Klien WAJIB memiliki
// nilai bawaan hard-coded untuk perangkat yang belum pernah menarik master v2.
type POSConfig struct {
	// Penurunan kuantitas melebihi angka ini wajib lewat alur Void (butir 5).
	VoidThresholdQty         int `json:"void_threshold_qty"`
	MaxQtyDecreaseBeforeVoid int `json:"max_qty_decrease_before_void"`

	HeldOrderMaxCount        int  `json:"held_order_max_count"`
	HeldOrderTTLMinutes      int  `json:"held_order_ttl_minutes"`
	AllowReviewQueueFallback bool `json:"allow_review_queue_fallback"`

	RequireSupervisorForVoid   bool `json:"require_supervisor_for_void"`
	RequireSupervisorForReturn bool `json:"require_supervisor_for_return"`

	BlindCloseEnabled  bool `json:"blind_close_enabled"`  // butir 9
	BlindOpnameEnabled bool `json:"blind_opname_enabled"` // butir 3

	KioskExitPermission string `json:"kiosk_exit_permission"`            // butir 14
	KioskExitPINHash    string `json:"kiosk_exit_pin_hash,omitempty"` // hash PIN keluar kiosk
	HistoryScope        string `json:"history_scope"`                  // butir 16

	MasterDataMaxAgeMinutes int `json:"master_data_max_age_minutes"` // butir 10
}

// DefaultPOSConfig adalah kebijakan bawaan sebelum pemilik menyesuaikannya.
//
// Seluruh nilai sengaja dipilih KETAT. Kebijakan yang longgar secara bawaan
// berarti outlet yang belum pernah membuka layar pengaturan berjalan tanpa
// pengendalian apa pun — dan itulah mayoritas outlet.
func DefaultPOSConfig() POSConfig {
	return POSConfig{
		VoidThresholdQty:           5,
		MaxQtyDecreaseBeforeVoid:   3,
		HeldOrderMaxCount:          3,
		HeldOrderTTLMinutes:        5,
		AllowReviewQueueFallback:   true,
		RequireSupervisorForVoid:   true,
		RequireSupervisorForReturn: true,
		BlindCloseEnabled:          true,
		BlindOpnameEnabled:         true,
		KioskExitPermission:        PermissionKioskExit,
		HistoryScope:               HistoryScopeActiveShift,
		MasterDataMaxAgeMinutes:    720,
	}
}

// Kamus izin ([11 §4.4]).
const (
	PermissionVoidApprove   = "VOID_APPROVE"
	PermissionReturnApprove = "RETURN_APPROVE"
	PermissionKioskExit     = "KIOSK_EXIT"
	PermissionOpnameCount   = "OPNAME_COUNT"
	PermissionForceClose    = "FORCE_CLOSE_SHIFT"

	HistoryScopeActiveShift = "ACTIVE_SHIFT"
	HistoryScopeAll         = "ALL"
)

// POSMasterReceiptConfig membawa konfigurasi struk efektif untuk klien POS offline.
type POSMasterReceiptConfig struct {
	Prefix          string                `json:"prefix"`
	IsCustomEnabled bool                  `json:"is_custom_enabled"`
	ShowWatermark   bool                  `json:"show_watermark"`
	Template        ReceiptTemplateConfig `json:"template"`
}

// POSMasterPaymentConfig membawa status ketersediaan QRIS dinamis bagi klien POS.
type POSMasterPaymentConfig struct {
	DynamicQRISEnabled      bool   `json:"dynamic_qris_enabled"`
	ActiveProvider          string `json:"active_provider,omitempty"`
	AllowManualQRISFallback bool   `json:"allow_manual_qris_fallback"`
}

// SyncMasterDataResponse adalah kerangka utama yang akan di-parsing oleh Frontend
//
// ⛔ TIDAK BOLEH menumbuhkan `products[].stock` atau `raw_materials[].stock`.
// Butir 3 gugur seketika bila stok sistem hadir di payload yang dipegang
// perangkat kasir atau opname — DevTools dan `adb logcat` membuat
// "disembunyikan di UI" menjadi tidak berarti ([11 §4.4]).
type SyncMasterDataResponse struct {
	// Versi monotonik per outlet. Gerbang Buka Shift membandingkannya dengan
	// versi yang dipegang perangkat (butir 10).
	Version int64 `json:"version"`

	BusinessName  string                  `json:"business_name,omitempty"`
	OutletName    string                  `json:"outlet_name,omitempty"`
	OutletAddress string                  `json:"outlet_address"`
	ReceiptConfig *POSMasterReceiptConfig `json:"receipt_config,omitempty"`
	PaymentConfig *POSMasterPaymentConfig `json:"payment_config,omitempty"`

	Staffs     []*POSMasterStaff    `json:"staffs"`
	Categories []*POSMasterCategory `json:"categories"`
	Products   []*POSMasterProduct  `json:"products"`
	Promos     []*POSMasterPromo    `json:"promos,omitempty"`
	Packages   []*POSMasterPackage  `json:"packages,omitempty"`

	Config POSConfig `json:"config"`
}

// POSMasterPromoProduct merepresentasikan target produk/kategori promo untuk POS offline.
type POSMasterPromoProduct struct {
	ProductID  *string `json:"product_id,omitempty"`
	CategoryID *string `json:"category_id,omitempty"`
	Role       string  `json:"role"`
	Qty        int     `json:"qty"`
}

// POSMasterPromo merepresentasikan aturan promo aktif untuk kalkulasi di klien POS offline.
type POSMasterPromo struct {
	ID              string                   `json:"id"`
	Name            string                   `json:"name"`
	Type            string                   `json:"type"`
	Code            *string                  `json:"code,omitempty"`
	Rule            JSONB                    `json:"rule"`
	Priority        int                      `json:"priority"`
	MaxApplications *int                     `json:"max_applications,omitempty"`
	Quota           *int                     `json:"quota,omitempty"`
	UsedCount       int                      `json:"used_count"`
	StartAt         time.Time                `json:"start_at"`
	EndAt           *time.Time               `json:"end_at,omitempty"`
	ActiveDays      int16                    `json:"active_days"`
	StartTime       *string                  `json:"start_time,omitempty"`
	EndTime         *string                  `json:"end_time,omitempty"`
	CurrentRevision int                      `json:"current_revision"`
	Products        []*POSMasterPromoProduct `json:"products,omitempty"`
}

// POSMasterPackageItem merepresentasikan item penyusun paket bundling untuk POS offline.
type POSMasterPackageItem struct {
	ProductID string `json:"product_id"`
	Qty       int    `json:"qty"`
}

// POSMasterPackage merepresentasikan menu paket bundling aktif untuk POS offline.
type POSMasterPackage struct {
	ID              string                  `json:"id"`
	Name            string                  `json:"name"`
	Price           float64                 `json:"price"`
	ImageURL        *string                 `json:"image_url,omitempty"`
	CategoryID      *string                 `json:"category_id,omitempty"`
	StartAt         time.Time               `json:"start_at"`
	EndAt           *time.Time              `json:"end_at,omitempty"`
	ActiveDays      int16                   `json:"active_days"`
	StartTime       *string                 `json:"start_time,omitempty"`
	EndTime         *string                 `json:"end_time,omitempty"`
	CurrentRevision int                     `json:"current_revision"`
	Items           []*POSMasterPackageItem `json:"items,omitempty"`
}
