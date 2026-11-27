package id.godinov.pos.data.local

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Fts4
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "categories")
data class CategoryEntity(
    @PrimaryKey
    @ColumnInfo(name = "id")
    val id: String,
    @ColumnInfo(name = "name")
    val name: String,
    @ColumnInfo(name = "description")
    val description: String,
)

@Entity(
    tableName = "products",
    indices = [
        Index(value = ["sku"]),
        Index(value = ["category_id"]),
    ],
)
data class ProductEntity(
    @PrimaryKey
    @ColumnInfo(name = "id")
    val id: String,
    @ColumnInfo(name = "name")
    val name: String,
    @ColumnInfo(name = "sku")
    val sku: String?,
    @ColumnInfo(name = "price_rupiah")
    val priceRupiah: Long,
    @ColumnInfo(name = "image_url")
    val imageUrl: String,
    @ColumnInfo(name = "category_id")
    val categoryId: String?,
)

/** Full-text search index synced automatically by Room triggers on [ProductEntity]. */
@Fts4(contentEntity = ProductEntity::class)
@Entity(tableName = "products_fts")
data class ProductFtsEntity(
    @ColumnInfo(name = "name")
    val name: String,
    @ColumnInfo(name = "sku")
    val sku: String?,
)

@Entity(tableName = "staffs")
data class StaffEntity(
    @PrimaryKey
    @ColumnInfo(name = "id")
    val id: String,
    @ColumnInfo(name = "staff_identifier")
    val staffIdentifier: String,
    @ColumnInfo(name = "name")
    val name: String,
    @ColumnInfo(name = "pin_hash")
    val pinHash: String,
    @ColumnInfo(name = "role")
    val role: String,
    @ColumnInfo(name = "permissions_csv")
    val permissionsCsv: String,
)

@Entity(tableName = "sync_meta")
data class SyncMetaEntity(
    @PrimaryKey
    @ColumnInfo(name = "singleton_id")
    val singletonId: Int = 1,
    @ColumnInfo(name = "version")
    val version: Long,
    @ColumnInfo(name = "business_name")
    val businessName: String = "",
    @ColumnInfo(name = "outlet_name")
    val outletName: String = "",
    @ColumnInfo(name = "synced_at_ms")
    val syncedAtEpochMs: Long,
    @ColumnInfo(name = "master_data_max_age_minutes")
    val masterDataMaxAgeMinutes: Int,
    @ColumnInfo(name = "void_threshold_qty")
    val voidThresholdQty: Int = 5,
    @ColumnInfo(name = "max_qty_decrease_before_void")
    val maxQtyDecreaseBeforeVoid: Int = 3,
    @ColumnInfo(name = "held_order_max_count")
    val heldOrderMaxCount: Int = 3,
    @ColumnInfo(name = "held_order_ttl_minutes")
    val heldOrderTtlMinutes: Int = 5,
    @ColumnInfo(name = "allow_review_queue_fallback")
    val allowReviewQueueFallback: Boolean = true,
    @ColumnInfo(name = "require_supervisor_for_void")
    val requireSupervisorForVoid: Boolean,
    @ColumnInfo(name = "require_supervisor_for_return")
    val requireSupervisorForReturn: Boolean,
    @ColumnInfo(name = "blind_close_enabled")
    val blindCloseEnabled: Boolean,
    @ColumnInfo(name = "kiosk_exit_permission")
    val kioskExitPermission: String = "KIOSK_EXIT",
    @ColumnInfo(name = "kiosk_exit_pin_hash")
    val kioskExitPinHash: String = "",
    @ColumnInfo(name = "history_scope")
    val historyScope: String = "ACTIVE_SHIFT",
)

@Entity(tableName = "promos")
data class PromoEntity(
    @PrimaryKey
    @ColumnInfo(name = "id")
    val id: String,
    @ColumnInfo(name = "name")
    val name: String,
    @ColumnInfo(name = "type")
    val type: String,
    @ColumnInfo(name = "code")
    val code: String?,
    @ColumnInfo(name = "rule_json")
    val ruleJson: String,
    @ColumnInfo(name = "priority")
    val priority: Int,
    @ColumnInfo(name = "max_applications")
    val maxApplications: Int?,
    @ColumnInfo(name = "quota")
    val quota: Int?,
    @ColumnInfo(name = "used_count")
    val usedCount: Int,
    @ColumnInfo(name = "start_at_iso")
    val startAtIso: String,
    @ColumnInfo(name = "end_at_iso")
    val endAtIso: String?,
    @ColumnInfo(name = "active_days")
    val activeDays: Int,
    @ColumnInfo(name = "start_time")
    val startTime: String?,
    @ColumnInfo(name = "end_time")
    val endTime: String?,
    @ColumnInfo(name = "current_revision")
    val currentRevision: Int,
)

@Entity(
    tableName = "promo_products",
    indices = [Index(value = ["promo_id"])],
)
data class PromoProductEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0L,
    @ColumnInfo(name = "promo_id")
    val promoId: String,
    @ColumnInfo(name = "product_id")
    val productId: String?,
    @ColumnInfo(name = "category_id")
    val categoryId: String?,
    @ColumnInfo(name = "role")
    val role: String,
    @ColumnInfo(name = "qty")
    val qty: Int,
)

@Entity(tableName = "promo_packages")
data class PromoPackageEntity(
    @PrimaryKey
    @ColumnInfo(name = "id")
    val id: String,
    @ColumnInfo(name = "name")
    val name: String,
    @ColumnInfo(name = "price_rupiah")
    val priceRupiah: Long,
    @ColumnInfo(name = "image_url")
    val imageUrl: String?,
    @ColumnInfo(name = "category_id")
    val categoryId: String?,
    @ColumnInfo(name = "start_at_iso")
    val startAtIso: String,
    @ColumnInfo(name = "end_at_iso")
    val endAtIso: String?,
    @ColumnInfo(name = "active_days")
    val activeDays: Int,
    @ColumnInfo(name = "start_time")
    val startTime: String?,
    @ColumnInfo(name = "end_time")
    val endTime: String?,
    @ColumnInfo(name = "current_revision")
    val currentRevision: Int,
)

@Entity(
    tableName = "promo_package_items",
    indices = [Index(value = ["package_id"])],
)
data class PromoPackageItemEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0L,
    @ColumnInfo(name = "package_id")
    val packageId: String,
    @ColumnInfo(name = "product_id")
    val productId: String,
    @ColumnInfo(name = "qty")
    val qty: Int,
)
