package id.godinov.pos.data.local

import android.annotation.SuppressLint
import android.content.Context
import android.content.SharedPreferences
import id.godinov.pos.data.crypto.AppStorageCipher
import id.godinov.pos.data.network.MasterDataSnapshot
import id.godinov.pos.data.network.PosStaffMember
import id.godinov.pos.data.network.PosSyncConfig
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

data class BoundTerminal(val deviceToken: String, val serialBusiness: String, val serialOutlet: String)

data class ActiveShiftSession(
    val shiftId: String = "",
    val staffId: String,
    val staffName: String,
    val staffRole: String,
    val openingCashRupiah: Long,
    val openedAtEpochMs: Long,
)

data class SavedPrinterConfig(val macAddress: String = "", val name: String = "", val paperWidthMm: Int = 58, val autoPrintOnCheckout: Boolean = false)

object PrinterConnectionType { const val USB = "USB"; const val BLUETOOTH = "BLUETOOTH"; const val LAN = "LAN"; const val WIFI = "WIFI" }

object PrinterFontDensity { const val STANDARD = "STANDARD"; const val COMPACT = "COMPACT"; const val LARGE = "LARGE" }

object PrinterRole { const val CASHIER = "CASHIER"; const val KITCHEN = "KITCHEN"; const val ALL = "ALL" }

data class SavedPrinterProfile(
    val id: String,
    val name: String,
    val connectionType: String = PrinterConnectionType.BLUETOOTH,
    val address: String = "",
    val baudRate: Int = 115200,
    val paperWidthMm: Int = 80,
    val fontDensity: String = PrinterFontDensity.STANDARD,
    val copies: Int = 1,
    val role: String = PrinterRole.CASHIER,
    val isEnabled: Boolean = true,
    val isPrimary: Boolean = false,
)

data class StoredTerminalState(
    val isKeyActivated: Boolean,
    val terminal: BoundTerminal?,
    val isWelcomeCompleted: Boolean,
    val masterData: MasterDataSnapshot?,
    val activeShift: ActiveShiftSession?,
)

/**
 * Persists one-time terminal activation, device binding, shift state, receipt config, and wrapped
 * SQLCipher key inside app-private storage (`MODE_PRIVATE`, `allowBackup = false`) using
 * `AndroidKeyStore` AES-256-GCM encryption and synchronous `.commit()` on [Dispatchers.IO].
 */
@SuppressLint("ApplySharedPref")
class TerminalStorage(context: Context) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences(ENCRYPTED_PREFS_NAME, Context.MODE_PRIVATE)

    suspend fun loadState(): StoredTerminalState =
        withContext(Dispatchers.IO) {
            migrateLegacyPlaintextIfNeeded()
            val token = readEncryptedString(KEY_DEVICE_TOKEN)?.takeIf { it.isNotBlank() }
            val terminal = token?.let {
                BoundTerminal(it, readEncryptedString(KEY_SERIAL_BUSINESS).orEmpty(), readEncryptedString(KEY_SERIAL_OUTLET).orEmpty())
            }
            StoredTerminalState(
                isKeyActivated = readEncryptedBoolean(KEY_IS_ACTIVATED) || terminal != null,
                terminal = terminal,
                isWelcomeCompleted = readEncryptedBoolean(KEY_WELCOME_COMPLETED),
                masterData = if (terminal != null) loadMasterSummaryFromRoom() else null,
                activeShift = readActiveShift(),
            )
        }

    suspend fun saveKeyActivated() {
        withContext(Dispatchers.IO) {
            prefs.edit().putSealed(KEY_IS_ACTIVATED, "1").putSealed(KEY_ACTIVATED_AT, System.currentTimeMillis().toString()).commit()
        }
    }

    suspend fun saveBoundTerminal(terminal: BoundTerminal) {
        withContext(Dispatchers.IO) {
            prefs.edit()
                .putSealed(KEY_IS_ACTIVATED, "1")
                .putSealed(KEY_DEVICE_TOKEN, terminal.deviceToken)
                .putSealed(KEY_SERIAL_BUSINESS, terminal.serialBusiness)
                .putSealed(KEY_SERIAL_OUTLET, terminal.serialOutlet)
                .putSealed(KEY_BOUND_AT, System.currentTimeMillis().toString())
                .commit()
        }
    }

    suspend fun saveWelcomeCompleted() {
        withContext(Dispatchers.IO) { prefs.edit().putSealed(KEY_WELCOME_COMPLETED, "1").commit() }
    }

    suspend fun saveMasterData(snapshot: MasterDataSnapshot) {
        withContext(Dispatchers.IO) {
            val catalogDao = PosDatabase.getInstance(appContext).catalogDao()
            val meta = SyncMetaEntity(
                version = snapshot.version, businessName = snapshot.businessName.ifBlank { getBusinessName() },
                outletName = snapshot.outletName.ifBlank { getOutletName() }, syncedAtEpochMs = snapshot.syncedAtEpochMs,
                masterDataMaxAgeMinutes = snapshot.config.masterDataMaxAgeMinutes, voidThresholdQty = snapshot.config.voidThresholdQty,
                maxQtyDecreaseBeforeVoid = snapshot.config.maxQtyDecreaseBeforeVoid, heldOrderMaxCount = snapshot.config.heldOrderMaxCount,
                heldOrderTtlMinutes = snapshot.config.heldOrderTtlMinutes, allowReviewQueueFallback = snapshot.config.allowReviewQueueFallback,
                requireSupervisorForVoid = snapshot.config.requireSupervisorForVoid, requireSupervisorForReturn = snapshot.config.requireSupervisorForReturn,
                blindCloseEnabled = snapshot.config.blindCloseEnabled, kioskExitPermission = snapshot.config.kioskExitPermission,
                kioskExitPinHash = snapshot.config.kioskExitPinHash, historyScope = snapshot.config.historyScope,
            )
            catalogDao.replaceMasterCatalog(
                categories = snapshot.categories.map { CategoryEntity(it.id, it.name, it.description) },
                products = snapshot.products.map { ProductEntity(it.id, it.name, it.sku, it.priceRupiah, it.imageUrl, it.categoryId) },
                staffs = snapshot.staffs.map { StaffEntity(it.id, it.staffIdentifier, it.name, it.pinHash, it.role, it.permissions.joinToString(",")) },
                meta = meta,
            )
            catalogDao.replacePromosAndPackages(
                promos = snapshot.promos.map {
                    PromoEntity(
                        it.id, it.name, it.type, it.code, it.ruleJson, it.priority, it.maxApplications, it.quota,
                        it.usedCount, it.startAtIso, it.endAtIso, it.activeDays, it.startTime, it.endTime, it.currentRevision,
                    )
                },
                promoProducts = snapshot.promos.flatMap { p ->
                    p.products.map { pp -> PromoProductEntity(promoId = p.id, productId = pp.productId, categoryId = pp.categoryId, role = pp.role, qty = pp.qty) }
                },
                packages = snapshot.packages.map {
                    PromoPackageEntity(
                        it.id, it.name, it.priceRupiah, it.imageUrl, it.categoryId, it.startAtIso, it.endAtIso,
                        it.activeDays, it.startTime, it.endTime, it.currentRevision,
                    )
                },
                packageItems = snapshot.packages.flatMap { pkg ->
                    pkg.items.map { item -> PromoPackageItemEntity(packageId = pkg.id, productId = item.productId, qty = item.qty) }
                },
            )
            prefs.edit().apply {
                if (snapshot.businessName.isNotBlank()) putSealed(KEY_BUSINESS_NAME, snapshot.businessName)
                if (snapshot.outletName.isNotBlank()) putSealed(KEY_OUTLET_NAME, snapshot.outletName)
                putSealed(KEY_OUTLET_ADDRESS, snapshot.outletAddress)
                putSealed(KEY_RECEIPT_CONFIG_JSON, snapshot.receiptConfig.toJson())
                putSealed(KEY_PAYMENT_CONFIG_JSON, snapshot.paymentConfig.toJson())
            }.commit()
        }
    }

    suspend fun saveActiveShift(shift: ActiveShiftSession?) {
        withContext(Dispatchers.IO) {
            val editor = prefs.edit()
            if (shift == null) {
                editor.remove(KEY_SHIFT_ID).remove(KEY_SHIFT_STAFF_ID).remove(KEY_SHIFT_STAFF_NAME)
                    .remove(KEY_SHIFT_STAFF_ROLE).remove(KEY_SHIFT_OPENING_CASH).remove(KEY_SHIFT_OPENED_AT)
            } else {
                val resolvedShiftId = shift.shiftId.ifBlank { UUID.randomUUID().toString() }
                editor.putSealed(KEY_SHIFT_ID, resolvedShiftId).putSealed(KEY_SHIFT_STAFF_ID, shift.staffId)
                    .putSealed(KEY_SHIFT_STAFF_NAME, shift.staffName).putSealed(KEY_SHIFT_STAFF_ROLE, shift.staffRole)
                    .putSealed(KEY_SHIFT_OPENING_CASH, shift.openingCashRupiah.toString())
                    .putSealed(KEY_SHIFT_OPENED_AT, shift.openedAtEpochMs.toString())
            }
            editor.commit()
        }
    }

    /** Returns the unwrapped 256-bit SQLCipher key, creating and sealing it on first call. */
    internal fun getOrCreateDatabaseKeySync(): ByteArray =
        synchronized(dbKeyLock) {
            val existing = prefs.getString(KEY_DB_WRAPPED_SECRET, null)?.let { AppStorageCipher.decryptBytes(KEY_DB_WRAPPED_SECRET, it) }
            if (existing != null && existing.size == 32) return@synchronized existing
            val generated = AppStorageCipher.generateRandomKeyBytes(32)
            prefs.edit().putString(KEY_DB_WRAPPED_SECRET, AppStorageCipher.encryptBytes(KEY_DB_WRAPPED_SECRET, generated)).commit()
            generated
        }

    private suspend fun loadMasterSummaryFromRoom(): MasterDataSnapshot? {
        val catalogDao = PosDatabase.getInstance(appContext).catalogDao()
        val meta = catalogDao.getSyncMeta() ?: return null
        val staffs = catalogDao.getAllStaffs().map { row ->
            PosStaffMember(row.id, row.staffIdentifier, row.name, row.pinHash, row.role, row.permissionsCsv.split(',').filter { it.isNotBlank() })
        }
        return MasterDataSnapshot(
            version = meta.version,
            businessName = meta.businessName.ifBlank { getBusinessName() },
            outletName = meta.outletName.ifBlank { getOutletName() },
            staffs = staffs,
            categories = emptyList(),
            products = emptyList(),
            categoryCount = catalogDao.countCategories(),
            productCount = catalogDao.countProducts(),
            config = PosSyncConfig(
                voidThresholdQty = meta.voidThresholdQty,
                maxQtyDecreaseBeforeVoid = meta.maxQtyDecreaseBeforeVoid,
                heldOrderMaxCount = meta.heldOrderMaxCount,
                heldOrderTtlMinutes = meta.heldOrderTtlMinutes,
                allowReviewQueueFallback = meta.allowReviewQueueFallback,
                masterDataMaxAgeMinutes = meta.masterDataMaxAgeMinutes,
                requireSupervisorForVoid = meta.requireSupervisorForVoid,
                requireSupervisorForReturn = meta.requireSupervisorForReturn,
                blindCloseEnabled = meta.blindCloseEnabled,
                kioskExitPermission = meta.kioskExitPermission,
                kioskExitPinHash = meta.kioskExitPinHash,
                historyScope = meta.historyScope,
            ),
            syncedAtEpochMs = meta.syncedAtEpochMs,
            outletAddress = getOutletAddress(),
            receiptConfig = getReceiptConfig(),
            paymentConfig = getPaymentConfig(),
        )
    }

    fun getBusinessName(): String = readEncryptedString(KEY_BUSINESS_NAME).orEmpty()

    fun getOutletName(): String = readEncryptedString(KEY_OUTLET_NAME).orEmpty()

    fun getOutletAddress(): String = readEncryptedString(KEY_OUTLET_ADDRESS).orEmpty()

    fun getReceiptConfig(): ReceiptConfigState =
        readEncryptedString(KEY_RECEIPT_CONFIG_JSON)?.let { ReceiptConfigState.fromJson(it) } ?: ReceiptConfigState()

    fun saveReceiptConfig(config: ReceiptConfigState) {
        prefs.edit().putSealed(KEY_RECEIPT_CONFIG_JSON, config.toJson()).commit()
    }

    fun getPaymentConfig(): PaymentConfigState =
        readEncryptedString(KEY_PAYMENT_CONFIG_JSON)?.let { PaymentConfigState.fromJson(it) } ?: PaymentConfigState()

    fun savePaymentConfig(config: PaymentConfigState) {
        prefs.edit().putSealed(KEY_PAYMENT_CONFIG_JSON, config.toJson()).commit()
    }

    fun getCachedReceiptLogoUrl(): String = readEncryptedString(KEY_RECEIPT_LOGO_CACHED_URL).orEmpty()

    fun saveCachedReceiptLogoUrl(url: String) {
        val editor = prefs.edit()
        if (url.isBlank()) editor.remove(KEY_RECEIPT_LOGO_CACHED_URL) else editor.putSealed(KEY_RECEIPT_LOGO_CACHED_URL, url)
        editor.commit()
    }

    fun saveBusinessAndOutletNames(businessName: String, outletName: String) {
        if (businessName.isBlank() && outletName.isBlank()) return
        prefs.edit().putSealed(KEY_BUSINESS_NAME, businessName).putSealed(KEY_OUTLET_NAME, outletName).commit()
    }

    fun getOrCreateDeviceId(): String {
        readEncryptedString(KEY_DEVICE_ID)?.takeIf { it.isNotBlank() }?.let { return it }
        return UUID.randomUUID().toString().also { prefs.edit().putSealed(KEY_DEVICE_ID, it).commit() }
    }

    fun getPrinterConfig(): SavedPrinterConfig =
        SavedPrinterConfig(
            macAddress = readEncryptedString(KEY_PRINTER_MAC).orEmpty(),
            name = readEncryptedString(KEY_PRINTER_NAME).orEmpty(),
            paperWidthMm = readEncryptedLong(KEY_PRINTER_PAPER_MM).toInt().let { if (it == 80) 80 else 58 },
            autoPrintOnCheckout = readEncryptedBoolean(KEY_PRINTER_AUTO),
        )

    fun savePrinterConfig(cfg: SavedPrinterConfig) {
        prefs.edit()
            .putSealed(KEY_PRINTER_MAC, cfg.macAddress)
            .putSealed(KEY_PRINTER_NAME, cfg.name)
            .putSealed(KEY_PRINTER_PAPER_MM, cfg.paperWidthMm.toString())
            .putSealed(KEY_PRINTER_AUTO, if (cfg.autoPrintOnCheckout) "1" else "0")
            .commit()
    }

    fun getPrinterProfiles(): List<SavedPrinterProfile> {
        val raw = readEncryptedString(KEY_PRINTER_PROFILES_JSON)
        if (!raw.isNullOrBlank()) {
            try {
                val arr = JSONArray(raw)
                return (0 until arr.length()).map { idx ->
                    val obj = arr.getJSONObject(idx)
                    SavedPrinterProfile(
                        id = obj.optString("id"), name = obj.optString("name"),
                        connectionType = obj.optString("connectionType", PrinterConnectionType.BLUETOOTH),
                        address = obj.optString("address"), baudRate = obj.optInt("baudRate", 115200),
                        paperWidthMm = obj.optInt("paperWidthMm", 80).let { if (it == 58) 58 else 80 },
                        fontDensity = obj.optString("fontDensity", PrinterFontDensity.STANDARD),
                        copies = obj.optInt("copies", 1).coerceIn(1, 5), role = obj.optString("role", PrinterRole.CASHIER),
                        isEnabled = obj.optBoolean("isEnabled", true), isPrimary = obj.optBoolean("isPrimary", false),
                    )
                }
            } catch (_: JSONException) {
                // Fall back to legacy migration below if stored JSON was corrupted.
            }
        }
        val legacy = getPrinterConfig()
        if (legacy.macAddress.isBlank()) return emptyList()
        return listOf(
            SavedPrinterProfile(
                id = "legacy-bt-1", name = legacy.name.ifBlank { "Printer Bluetooth" },
                connectionType = PrinterConnectionType.BLUETOOTH, address = legacy.macAddress,
                paperWidthMm = legacy.paperWidthMm, isEnabled = true, isPrimary = true,
            ),
        )
    }

    fun savePrinterProfiles(profiles: List<SavedPrinterProfile>) {
        val arr = JSONArray()
        profiles.forEach { p ->
            arr.put(
                JSONObject().apply {
                    put("id", p.id); put("name", p.name); put("connectionType", p.connectionType); put("address", p.address)
                    put("baudRate", p.baudRate); put("paperWidthMm", p.paperWidthMm); put("fontDensity", p.fontDensity)
                    put("copies", p.copies.coerceIn(1, 5)); put("role", p.role); put("isEnabled", p.isEnabled); put("isPrimary", p.isPrimary)
                },
            )
        }
        val primary = profiles.firstOrNull { it.isEnabled && it.isPrimary } ?: profiles.firstOrNull { it.isEnabled }
        prefs.edit()
            .putSealed(KEY_PRINTER_PROFILES_JSON, arr.toString())
            .putSealed(KEY_PRINTER_MAC, primary?.address.orEmpty())
            .putSealed(KEY_PRINTER_NAME, primary?.name.orEmpty())
            .putSealed(KEY_PRINTER_PAPER_MM, (primary?.paperWidthMm ?: 80).toString())
            .putSealed(KEY_PRINTER_AUTO, if (primary != null) "1" else "0")
            .commit()
    }

    private fun readActiveShift(): ActiveShiftSession? {
        val staffId = readEncryptedString(KEY_SHIFT_STAFF_ID)?.takeIf { it.isNotBlank() } ?: return null
        val shiftId = readEncryptedString(KEY_SHIFT_ID)?.takeIf { it.isNotBlank() }
            ?: UUID.randomUUID().toString().also { prefs.edit().putSealed(KEY_SHIFT_ID, it).commit() }
        return ActiveShiftSession(
            shiftId = shiftId, staffId = staffId, staffName = readEncryptedString(KEY_SHIFT_STAFF_NAME).orEmpty(),
            staffRole = readEncryptedString(KEY_SHIFT_STAFF_ROLE).orEmpty(),
            openingCashRupiah = readEncryptedLong(KEY_SHIFT_OPENING_CASH), openedAtEpochMs = readEncryptedLong(KEY_SHIFT_OPENED_AT),
        )
    }

    private fun migrateLegacyPlaintextIfNeeded() {
        val legacy = appContext.getSharedPreferences(LEGACY_PREFS_NAME, Context.MODE_PRIVATE)
        if (legacy.all.isEmpty()) return
        val editor = prefs.edit()
        if (legacy.getBoolean(KEY_IS_ACTIVATED, false)) editor.putSealed(KEY_IS_ACTIVATED, "1")
        legacy.getString(KEY_DEVICE_TOKEN, null)?.takeIf { it.isNotBlank() }?.let { editor.putSealed(KEY_DEVICE_TOKEN, it).putSealed(KEY_IS_ACTIVATED, "1") }
        legacy.getString(KEY_SERIAL_BUSINESS, null)?.let { editor.putSealed(KEY_SERIAL_BUSINESS, it) }
        legacy.getString(KEY_SERIAL_OUTLET, null)?.let { editor.putSealed(KEY_SERIAL_OUTLET, it) }
        if (legacy.getBoolean(KEY_WELCOME_COMPLETED, false)) editor.putSealed(KEY_WELCOME_COMPLETED, "1")
        editor.commit()
        legacy.edit().clear().commit()
        appContext.deleteSharedPreferences(LEGACY_PREFS_NAME)
    }

    private fun SharedPreferences.Editor.putSealed(key: String, value: String): SharedPreferences.Editor =
        putString(key, AppStorageCipher.encryptString(key, value))

    private fun readEncryptedString(key: String): String? =
        prefs.getString(key, null)?.let { AppStorageCipher.decryptString(key, it) }

    private fun readEncryptedBoolean(key: String): Boolean = readEncryptedString(key) == "1"

    private fun readEncryptedLong(key: String): Long = readEncryptedString(key)?.toLongOrNull() ?: 0L

    private companion object {
        val dbKeyLock = Any()
        const val LEGACY_PREFS_NAME = "godinov_pos_terminal"
        const val ENCRYPTED_PREFS_NAME = "godinov_pos_terminal_v2"
        const val KEY_DB_WRAPPED_SECRET = "db_sqlcipher_key_v1"
        const val KEY_IS_ACTIVATED = "key_activated"
        const val KEY_ACTIVATED_AT = "key_activated_at_ms"
        const val KEY_DEVICE_TOKEN = "device_token"
        const val KEY_SERIAL_BUSINESS = "serial_business"
        const val KEY_SERIAL_OUTLET = "serial_outlet"
        const val KEY_BUSINESS_NAME = "business_name"
        const val KEY_OUTLET_NAME = "outlet_name"
        const val KEY_OUTLET_ADDRESS = "outlet_address"
        const val KEY_RECEIPT_CONFIG_JSON = "receipt_config_json_v1"
        const val KEY_PAYMENT_CONFIG_JSON = "payment_config_json_v1"
        const val KEY_RECEIPT_LOGO_CACHED_URL = "receipt_logo_cached_url_v1"
        const val KEY_BOUND_AT = "device_bound_at_ms"
        const val KEY_WELCOME_COMPLETED = "welcome_completed"
        const val KEY_SHIFT_ID = "shift_id"
        const val KEY_SHIFT_STAFF_ID = "shift_staff_id"
        const val KEY_SHIFT_STAFF_NAME = "shift_staff_name"
        const val KEY_SHIFT_STAFF_ROLE = "shift_staff_role"
        const val KEY_SHIFT_OPENING_CASH = "shift_opening_cash"
        const val KEY_SHIFT_OPENED_AT = "shift_opened_at_ms"
        const val KEY_DEVICE_ID = "terminal_device_id"
        const val KEY_PRINTER_MAC = "printer_mac"
        const val KEY_PRINTER_NAME = "printer_name"
        const val KEY_PRINTER_PAPER_MM = "printer_paper_mm"
        const val KEY_PRINTER_AUTO = "printer_auto_print"
        const val KEY_PRINTER_PROFILES_JSON = "printer_profiles_json_v1"
    }
}
