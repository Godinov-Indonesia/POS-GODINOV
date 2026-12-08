package id.godinov.pos.data.network

import id.godinov.pos.data.local.PaymentConfigState
import id.godinov.pos.data.local.ReceiptConfigState
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.roundToLong
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

data class PosStaffMember(
    val id: String,
    val staffIdentifier: String,
    val name: String,
    val pinHash: String,
    val role: String,
    val permissions: List<String>,
)

data class PosMasterCategory(val id: String, val name: String, val description: String)

data class PosMasterProduct(
    val id: String,
    val name: String,
    val sku: String?,
    val priceRupiah: Long,
    val imageUrl: String,
    val categoryId: String?,
)

data class PosSyncConfig(
    val voidThresholdQty: Int = 5,
    val maxQtyDecreaseBeforeVoid: Int = 3,
    val heldOrderMaxCount: Int = 3,
    val heldOrderTtlMinutes: Int = 5,
    val allowReviewQueueFallback: Boolean = true,
    val masterDataMaxAgeMinutes: Int,
    val requireSupervisorForVoid: Boolean,
    val requireSupervisorForReturn: Boolean,
    val blindCloseEnabled: Boolean,
    val kioskExitPermission: String = "KIOSK_EXIT",
    val kioskExitPinHash: String = "",
    val historyScope: String = "ACTIVE_SHIFT",
)

data class PosMasterPromoProduct(val productId: String?, val categoryId: String?, val role: String, val qty: Int)

data class PosMasterPromo(
    val id: String,
    val name: String,
    val type: String,
    val code: String?,
    val ruleJson: String,
    val priority: Int,
    val maxApplications: Int?,
    val quota: Int?,
    val usedCount: Int,
    val startAtIso: String,
    val endAtIso: String?,
    val activeDays: Int,
    val startTime: String?,
    val endTime: String?,
    val currentRevision: Int,
    val products: List<PosMasterPromoProduct>,
)

data class PosMasterPackageItem(val productId: String, val qty: Int)

data class PosMasterPackage(
    val id: String,
    val name: String,
    val priceRupiah: Long,
    val imageUrl: String?,
    val categoryId: String?,
    val startAtIso: String,
    val endAtIso: String?,
    val activeDays: Int,
    val startTime: String?,
    val endTime: String?,
    val currentRevision: Int,
    val items: List<PosMasterPackageItem>,
)

data class MasterDataSnapshot(
    val version: Long,
    val businessName: String = "",
    val outletName: String = "",
    val staffs: List<PosStaffMember>,
    val categories: List<PosMasterCategory>,
    val products: List<PosMasterProduct>,
    val promos: List<PosMasterPromo> = emptyList(),
    val packages: List<PosMasterPackage> = emptyList(),
    val categoryCount: Int,
    val productCount: Int,
    val config: PosSyncConfig,
    val syncedAtEpochMs: Long,
    val outletAddress: String = "",
    val receiptConfig: ReceiptConfigState = ReceiptConfigState(),
    val paymentConfig: PaymentConfigState = PaymentConfigState(),
) {
    /** Releases transient catalog lists from heap once persisted into Room + FTS4. */
    fun slimForMemory(): MasterDataSnapshot =
        if (categories.isEmpty() && products.isEmpty() && promos.isEmpty() && packages.isEmpty()) {
            this
        } else {
            copy(categories = emptyList(), products = emptyList(), promos = emptyList(), packages = emptyList())
        }
}

sealed interface MasterDataSyncResult {
    data class Success(val snapshot: MasterDataSnapshot, val serverMessage: String?) : MasterDataSyncResult
    data class Rejected(val httpCode: Int, val serverMessage: String?) : MasterDataSyncResult
    data object Unreachable : MasterDataSyncResult
}

/** Downloads outlet master data via `GET /v1/pos/sync/master-data` using the bound device JWT. */
suspend fun fetchMasterData(baseUrl: String, deviceToken: String): MasterDataSyncResult =
    withContext(Dispatchers.IO) {
        var connection: HttpURLConnection? = null
        try {
            val conn =
                (URL("$baseUrl/v1/pos/sync/master-data").openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 10000
                    readTimeout = 15000
                    setRequestProperty("Accept", "application/json")
                    setRequestProperty("Authorization", "Bearer $deviceToken")
                }
            connection = conn
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val rawBody = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val root = parseObjectOrNull(rawBody)
            val message = root?.optString("message")?.takeIf { it.isNotBlank() }

            if (code in 200..299) {
                val snapshot = root?.optJSONObject("data")?.let { parseMasterDataObject(it, System.currentTimeMillis()) }
                if (snapshot != null) {
                    MasterDataSyncResult.Success(snapshot = snapshot, serverMessage = message)
                } else {
                    MasterDataSyncResult.Rejected(httpCode = code, serverMessage = message)
                }
            } else {
                MasterDataSyncResult.Rejected(httpCode = code, serverMessage = message)
            }
        } catch (_: IOException) {
            MasterDataSyncResult.Unreachable
        } finally {
            connection?.disconnect()
        }
    }

private fun parseMasterDataObject(dataObj: JSONObject, syncedAtEpochMs: Long): MasterDataSnapshot {
    val businessName = optNonNullString(dataObj, "business_name").ifBlank {
        dataObj.optJSONObject("business")?.let { optNonNullString(it, "name") }.orEmpty()
    }
    val outletObj = dataObj.optJSONObject("outlet")
    val outletName = optNonNullString(dataObj, "outlet_name").ifBlank {
        outletObj?.let { optNonNullString(it, "name") }.orEmpty()
    }
    val outletAddress = optNonNullString(dataObj, "outlet_address").ifBlank {
        outletObj?.let { optNonNullString(it, "address") }.orEmpty()
    }
    val receiptObj = dataObj.optJSONObject("receipt_config") ?: dataObj.optJSONObject("receipt_settings")
    val receiptConfig =
        receiptObj?.let { ReceiptConfigState.fromJsonObject(it) }
            ?: optNonNullString(dataObj, "receipt_config").takeIf { it.isNotBlank() }?.let { ReceiptConfigState.fromJson(it) }
            ?: optNonNullString(dataObj, "receipt_settings").takeIf { it.isNotBlank() }?.let { ReceiptConfigState.fromJson(it) }
            ?: ReceiptConfigState()
    val paymentConfig =
        dataObj.optJSONObject("payment_config")?.let { PaymentConfigState.fromJsonObject(it) }
            ?: optNonNullString(dataObj, "payment_config").takeIf { it.isNotBlank() }?.let { PaymentConfigState.fromJson(it) }
            ?: PaymentConfigState()

    val staffs = buildStaffList(dataObj.optJSONArray("staffs"))
    val categories = buildCategoryList(dataObj.optJSONArray("categories"))
    val products = buildProductList(dataObj.optJSONArray("products"))
    val promos = buildPromoList(dataObj.optJSONArray("promos"))
    val packages = buildPackageList(dataObj.optJSONArray("packages"))
    val cfg = dataObj.optJSONObject("config")
    val config = PosSyncConfig(
        voidThresholdQty = cfg?.optInt("void_threshold_qty", 5) ?: 5,
        maxQtyDecreaseBeforeVoid = cfg?.optInt("max_qty_decrease_before_void", 3) ?: 3,
        heldOrderMaxCount = cfg?.optInt("held_order_max_count", 3) ?: 3,
        heldOrderTtlMinutes = cfg?.optInt("held_order_ttl_minutes", 5) ?: 5,
        allowReviewQueueFallback = cfg?.optBoolean("allow_review_queue_fallback", true) ?: true,
        masterDataMaxAgeMinutes = cfg?.optInt("master_data_max_age_minutes", 720) ?: 720,
        requireSupervisorForVoid = cfg?.optBoolean("require_supervisor_for_void", true) ?: true,
        requireSupervisorForReturn = cfg?.optBoolean("require_supervisor_for_return", true) ?: true,
        blindCloseEnabled = cfg?.optBoolean("blind_close_enabled", true) ?: true,
        kioskExitPermission = cfg?.optString("kiosk_exit_permission", "KIOSK_EXIT") ?: "KIOSK_EXIT",
        kioskExitPinHash = cfg?.optString("kiosk_exit_pin_hash").orEmpty(),
        historyScope = cfg?.optString("history_scope", "ACTIVE_SHIFT") ?: "ACTIVE_SHIFT",
    )

    return MasterDataSnapshot(
        version = dataObj.optLong("version", 0L),
        businessName = businessName,
        outletName = outletName,
        staffs = staffs,
        categories = categories,
        products = products,
        promos = promos,
        packages = packages,
        categoryCount = categories.size,
        productCount = products.size,
        config = config,
        syncedAtEpochMs = syncedAtEpochMs,
        outletAddress = outletAddress,
        receiptConfig = receiptConfig,
        paymentConfig = paymentConfig,
    )
}

private fun buildStaffList(array: JSONArray?): List<PosStaffMember> {
    if (array == null || array.length() == 0) return emptyList()
    return buildList(array.length()) {
        for (i in 0 until array.length()) {
            val item = array.optJSONObject(i) ?: continue
            val id = item.optString("id")
            val name = item.optString("name")
            if (id.isBlank() || name.isBlank()) continue
            add(
                PosStaffMember(
                    id = id, staffIdentifier = item.optString("staff_identifier"), name = name,
                    pinHash = item.optString("pin_hash"), role = item.optString("role", "CASHIER").ifBlank { "CASHIER" },
                    permissions = buildStringList(item.optJSONArray("permissions")),
                ),
            )
        }
    }
}

private fun buildCategoryList(array: JSONArray?): List<PosMasterCategory> {
    if (array == null || array.length() == 0) return emptyList()
    return buildList(array.length()) {
        for (i in 0 until array.length()) {
            val item = array.optJSONObject(i) ?: continue
            val id = item.optString("id")
            val name = item.optString("name")
            if (id.isBlank() || name.isBlank()) continue
            add(PosMasterCategory(id = id, name = name, description = item.optString("description")))
        }
    }
}

private fun buildProductList(array: JSONArray?): List<PosMasterProduct> {
    if (array == null || array.length() == 0) return emptyList()
    return buildList(array.length()) {
        for (i in 0 until array.length()) {
            val item = array.optJSONObject(i) ?: continue
            val id = item.optString("id")
            val name = item.optString("name")
            if (id.isBlank() || name.isBlank()) continue
            val rawPrice = item.optDouble("price", 0.0)
            val priceRupiah = if (rawPrice.isFinite() && rawPrice > 0.0) rawPrice.roundToLong() else 0L
            add(
                PosMasterProduct(
                    id = id, name = name, sku = optNullableString(item, "sku"),
                    priceRupiah = priceRupiah, imageUrl = item.optString("image_url"),
                    categoryId = optNullableString(item, "category_id"),
                ),
            )
        }
    }
}

private fun buildPromoList(array: JSONArray?): List<PosMasterPromo> {
    if (array == null || array.length() == 0) return emptyList()
    return buildList(array.length()) {
        for (i in 0 until array.length()) {
            val obj = array.optJSONObject(i) ?: continue
            val id = obj.optString("id")
            val name = obj.optString("name")
            val type = obj.optString("type")
            if (id.isBlank() || name.isBlank() || type.isBlank()) continue
            val productsArr = obj.optJSONArray("products")
            val targets = buildList(productsArr?.length() ?: 0) {
                if (productsArr != null) {
                    for (j in 0 until productsArr.length()) {
                        val po = productsArr.optJSONObject(j) ?: continue
                        add(
                            PosMasterPromoProduct(
                                productId = optNullableString(po, "product_id"),
                                categoryId = optNullableString(po, "category_id"),
                                role = po.optString("role", "TRIGGER"),
                                qty = po.optInt("qty", 1).coerceAtLeast(1),
                            ),
                        )
                    }
                }
            }
            add(
                PosMasterPromo(
                    id = id, name = name, type = type, code = optNullableString(obj, "code"),
                    ruleJson = obj.optJSONObject("rule")?.toString() ?: "{}", priority = obj.optInt("priority", 0),
                    maxApplications = if (obj.has("max_applications") && !obj.isNull("max_applications")) obj.optInt("max_applications") else null,
                    quota = if (obj.has("quota") && !obj.isNull("quota")) obj.optInt("quota") else null,
                    usedCount = obj.optInt("used_count", 0), startAtIso = obj.optString("start_at"),
                    endAtIso = optNullableString(obj, "end_at"), activeDays = obj.optInt("active_days", 127),
                    startTime = optNullableString(obj, "start_time"), endTime = optNullableString(obj, "end_time"),
                    currentRevision = obj.optInt("current_revision", 1), products = targets,
                ),
            )
        }
    }
}

private fun buildPackageList(array: JSONArray?): List<PosMasterPackage> {
    if (array == null || array.length() == 0) return emptyList()
    return buildList(array.length()) {
        for (i in 0 until array.length()) {
            val obj = array.optJSONObject(i) ?: continue
            val id = obj.optString("id")
            val name = obj.optString("name")
            if (id.isBlank() || name.isBlank()) continue
            val rawPrice = obj.optDouble("price", 0.0)
            val priceRupiah = if (rawPrice.isFinite() && rawPrice > 0.0) rawPrice.roundToLong() else 0L
            val itemsArr = obj.optJSONArray("items")
            val items = buildList(itemsArr?.length() ?: 0) {
                if (itemsArr != null) {
                    for (j in 0 until itemsArr.length()) {
                        val itObj = itemsArr.optJSONObject(j) ?: continue
                        val pid = itObj.optString("product_id")
                        if (pid.isNotBlank()) add(PosMasterPackageItem(productId = pid, qty = itObj.optInt("qty", 1).coerceAtLeast(1)))
                    }
                }
            }
            add(
                PosMasterPackage(
                    id = id, name = name, priceRupiah = priceRupiah, imageUrl = optNullableString(obj, "image_url"),
                    categoryId = optNullableString(obj, "category_id"), startAtIso = obj.optString("start_at"),
                    endAtIso = optNullableString(obj, "end_at"), activeDays = obj.optInt("active_days", 127),
                    startTime = optNullableString(obj, "start_time"), endTime = optNullableString(obj, "end_time"),
                    currentRevision = obj.optInt("current_revision", 1), items = items,
                ),
            )
        }
    }
}

private fun buildStringList(array: JSONArray?): List<String> {
    if (array == null || array.length() == 0) return emptyList()
    return buildList(array.length()) {
        for (i in 0 until array.length()) {
            val value = array.optString(i)
            if (value.isNotBlank()) add(value)
        }
    }
}

private fun optNonNullString(obj: JSONObject, key: String): String =
    if (obj.has(key) && !obj.isNull(key)) obj.optString(key).trim() else ""

private fun optNullableString(obj: JSONObject, key: String): String? =
    if (obj.has(key) && !obj.isNull(key)) obj.optString(key).takeIf { it.isNotBlank() } else null

private fun parseObjectOrNull(raw: String): JSONObject? =
    if (raw.isBlank()) null else try { JSONObject(raw) } catch (_: JSONException) { null }
