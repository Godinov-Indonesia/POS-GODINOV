package id.godinov.pos.data.local

import android.annotation.SuppressLint
import android.content.Context
import id.godinov.pos.data.crypto.AppStorageCipher
import id.godinov.pos.data.network.MasterDataSnapshot
import id.godinov.pos.data.network.PosStaffMember
import id.godinov.pos.data.network.PosSyncConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

data class BoundTerminal(
    val deviceToken: String,
    val serialBusiness: String,
    val serialOutlet: String,
)

data class ActiveShiftSession(
    val shiftId: String = "",
    val staffId: String,
    val staffName: String,
    val staffRole: String,
    val openingCashRupiah: Long,
    val openedAtEpochMs: Long,
)

data class SavedPrinterConfig(
    val macAddress: String = "",
    val name: String = "",
    val paperWidthMm: Int = 58,
    val autoPrintOnCheckout: Boolean = false,
)

object PrinterConnectionType {
    const val USB = "USB"
    const val BLUETOOTH = "BLUETOOTH"
    const val LAN = "LAN"
    const val WIFI = "WIFI"
}

object PrinterFontDensity {
    const val STANDARD = "STANDARD"
    const val COMPACT = "COMPACT"
    const val LARGE = "LARGE"
}

object PrinterRole {
    const val CASHIER = "CASHIER"
    const val KITCHEN = "KITCHEN"
    const val ALL = "ALL"
}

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
 * Persists one-time terminal activation, permanent device binding, shift state, and the wrapped
 * SQLCipher key inside app-private storage (`MODE_PRIVATE`, `allowBackup = false`).
 * Every value is encrypted with `AndroidKeyStore` AES-256-GCM (AAD bound to preference key) and
 * committed synchronously (`commit()`) on [Dispatchers.IO].
 */
@SuppressLint("ApplySharedPref")
class TerminalStorage(context: Context) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences(ENCRYPTED_PREFS_NAME, Context.MODE_PRIVATE)

    suspend fun loadState(): StoredTerminalState =
        withContext(Dispatchers.IO) {
            migrateLegacyPlaintextIfNeeded()

            val token = readEncryptedString(KEY_DEVICE_TOKEN)?.takeIf { it.isNotBlank() }
            val business = readEncryptedString(KEY_SERIAL_BUSINESS).orEmpty()
            val outlet = readEncryptedString(KEY_SERIAL_OUTLET).orEmpty()
            val terminal =
                if (token != null) {
                    BoundTerminal(deviceToken = token, serialBusiness = business, serialOutlet = outlet)
                } else {
                    null
                }

            val keyActivated = readEncryptedBoolean(KEY_IS_ACTIVATED) || terminal != null
            val welcomeCompleted = readEncryptedBoolean(KEY_WELCOME_COMPLETED)
            val activeShift = readActiveShift()
            val masterData = if (terminal != null) loadMasterSummaryFromRoom() else null

            StoredTerminalState(
                isKeyActivated = keyActivated,
                terminal = terminal,
                isWelcomeCompleted = welcomeCompleted,
                masterData = masterData,
                activeShift = activeShift,
            )
        }

    suspend fun saveKeyActivated() {
        withContext(Dispatchers.IO) {
            prefs
                .edit()
                .putString(KEY_IS_ACTIVATED, AppStorageCipher.encryptString(KEY_IS_ACTIVATED, "1"))
                .putString(
                    KEY_ACTIVATED_AT,
                    AppStorageCipher.encryptString(KEY_ACTIVATED_AT, System.currentTimeMillis().toString()),
                ).commit()
        }
    }

    suspend fun saveBoundTerminal(terminal: BoundTerminal) {
        withContext(Dispatchers.IO) {
            prefs
                .edit()
                .putString(KEY_IS_ACTIVATED, AppStorageCipher.encryptString(KEY_IS_ACTIVATED, "1"))
                .putString(KEY_DEVICE_TOKEN, AppStorageCipher.encryptString(KEY_DEVICE_TOKEN, terminal.deviceToken))
                .putString(
                    KEY_SERIAL_BUSINESS,
                    AppStorageCipher.encryptString(KEY_SERIAL_BUSINESS, terminal.serialBusiness),
                ).putString(
                    KEY_SERIAL_OUTLET,
                    AppStorageCipher.encryptString(KEY_SERIAL_OUTLET, terminal.serialOutlet),
                ).putString(
                    KEY_BOUND_AT,
                    AppStorageCipher.encryptString(KEY_BOUND_AT, System.currentTimeMillis().toString()),
                ).commit()
        }
    }

    suspend fun saveWelcomeCompleted() {
        withContext(Dispatchers.IO) {
            prefs
                .edit()
                .putString(KEY_WELCOME_COMPLETED, AppStorageCipher.encryptString(KEY_WELCOME_COMPLETED, "1"))
                .commit()
        }
    }

    suspend fun saveMasterData(snapshot: MasterDataSnapshot) {
        withContext(Dispatchers.IO) {
            val catalogDao = PosDatabase.getInstance(appContext).catalogDao()
            val categoryEntities =
                snapshot.categories.map {
                    CategoryEntity(id = it.id, name = it.name, description = it.description)
                }
            val productEntities =
                snapshot.products.map {
                    ProductEntity(
                        id = it.id,
                        name = it.name,
                        sku = it.sku,
                        priceRupiah = it.priceRupiah,
                        imageUrl = it.imageUrl,
                        categoryId = it.categoryId,
                    )
                }
            val staffEntities =
                snapshot.staffs.map {
                    StaffEntity(
                        id = it.id,
                        staffIdentifier = it.staffIdentifier,
                        name = it.name,
                        pinHash = it.pinHash,
                        role = it.role,
                        permissionsCsv = it.permissions.joinToString(separator = ","),
                    )
                }
            val resolvedBusinessName = snapshot.businessName.ifBlank { getBusinessName() }
            val resolvedOutletName = snapshot.outletName.ifBlank { getOutletName() }
            val meta =
                SyncMetaEntity(
                    version = snapshot.version,
                    businessName = resolvedBusinessName,
                    outletName = resolvedOutletName,
                    syncedAtEpochMs = snapshot.syncedAtEpochMs,
                    masterDataMaxAgeMinutes = snapshot.config.masterDataMaxAgeMinutes,
                    voidThresholdQty = snapshot.config.voidThresholdQty,
                    maxQtyDecreaseBeforeVoid = snapshot.config.maxQtyDecreaseBeforeVoid,
                    heldOrderMaxCount = snapshot.config.heldOrderMaxCount,
                    heldOrderTtlMinutes = snapshot.config.heldOrderTtlMinutes,
                    allowReviewQueueFallback = snapshot.config.allowReviewQueueFallback,
                    requireSupervisorForVoid = snapshot.config.requireSupervisorForVoid,
                    requireSupervisorForReturn = snapshot.config.requireSupervisorForReturn,
                    blindCloseEnabled = snapshot.config.blindCloseEnabled,
                    kioskExitPermission = snapshot.config.kioskExitPermission,
                    kioskExitPinHash = snapshot.config.kioskExitPinHash,
                    historyScope = snapshot.config.historyScope,
                )
            catalogDao.replaceMasterCatalog(categoryEntities, productEntities, staffEntities, meta)
            val promoEntities =
                snapshot.promos.map {
                    PromoEntity(
                        id = it.id,
                        name = it.name,
                        type = it.type,
                        code = it.code,
                        ruleJson = it.ruleJson,
                        priority = it.priority,
                        maxApplications = it.maxApplications,
                        quota = it.quota,
                        usedCount = it.usedCount,
                        startAtIso = it.startAtIso,
                        endAtIso = it.endAtIso,
                        activeDays = it.activeDays,
                        startTime = it.startTime,
                        endTime = it.endTime,
                        currentRevision = it.currentRevision,
                    )
                }
            val promoProductEntities =
                snapshot.promos.flatMap { p ->
                    p.products.map { pp ->
                        PromoProductEntity(
                            promoId = p.id,
                            productId = pp.productId,
                            categoryId = pp.categoryId,
                            role = pp.role,
                            qty = pp.qty,
                        )
                    }
                }
            val packageEntities =
                snapshot.packages.map {
                    PromoPackageEntity(
                        id = it.id,
                        name = it.name,
                        priceRupiah = it.priceRupiah,
                        imageUrl = it.imageUrl,
                        categoryId = it.categoryId,
                        startAtIso = it.startAtIso,
                        endAtIso = it.endAtIso,
                        activeDays = it.activeDays,
                        startTime = it.startTime,
                        endTime = it.endTime,
                        currentRevision = it.currentRevision,
                    )
                }
            val packageItemEntities =
                snapshot.packages.flatMap { pkg ->
                    pkg.items.map { item ->
                        PromoPackageItemEntity(
                            packageId = pkg.id,
                            productId = item.productId,
                            qty = item.qty,
                        )
                    }
                }
            catalogDao.replacePromosAndPackages(
                promoEntities,
                promoProductEntities,
                packageEntities,
                packageItemEntities,
            )
            if (snapshot.businessName.isNotBlank() || snapshot.outletName.isNotBlank()) {
                val editor = prefs.edit()
                if (snapshot.businessName.isNotBlank()) {
                    editor.putString(KEY_BUSINESS_NAME, AppStorageCipher.encryptString(KEY_BUSINESS_NAME, snapshot.businessName))
                }
                if (snapshot.outletName.isNotBlank()) {
                    editor.putString(KEY_OUTLET_NAME, AppStorageCipher.encryptString(KEY_OUTLET_NAME, snapshot.outletName))
                }
                editor.commit()
            }
        }
    }

    suspend fun saveActiveShift(shift: ActiveShiftSession?) {
        withContext(Dispatchers.IO) {
            val editor = prefs.edit()
            if (shift == null) {
                editor
                    .remove(KEY_SHIFT_ID)
                    .remove(KEY_SHIFT_STAFF_ID)
                    .remove(KEY_SHIFT_STAFF_NAME)
                    .remove(KEY_SHIFT_STAFF_ROLE)
                    .remove(KEY_SHIFT_OPENING_CASH)
                    .remove(KEY_SHIFT_OPENED_AT)
            } else {
                val resolvedShiftId = shift.shiftId.ifBlank { java.util.UUID.randomUUID().toString() }
                editor
                    .putString(KEY_SHIFT_ID, AppStorageCipher.encryptString(KEY_SHIFT_ID, resolvedShiftId))
                    .putString(KEY_SHIFT_STAFF_ID, AppStorageCipher.encryptString(KEY_SHIFT_STAFF_ID, shift.staffId))
                    .putString(
                        KEY_SHIFT_STAFF_NAME,
                        AppStorageCipher.encryptString(KEY_SHIFT_STAFF_NAME, shift.staffName),
                    ).putString(
                        KEY_SHIFT_STAFF_ROLE,
                        AppStorageCipher.encryptString(KEY_SHIFT_STAFF_ROLE, shift.staffRole),
                    ).putString(
                        KEY_SHIFT_OPENING_CASH,
                        AppStorageCipher.encryptString(KEY_SHIFT_OPENING_CASH, shift.openingCashRupiah.toString()),
                    ).putString(
                        KEY_SHIFT_OPENED_AT,
                        AppStorageCipher.encryptString(KEY_SHIFT_OPENED_AT, shift.openedAtEpochMs.toString()),
                    )
            }
            editor.commit()
        }
    }

    /** Returns the unwrapped 256-bit SQLCipher key, creating and sealing it on first call. */
    internal fun getOrCreateDatabaseKeySync(): ByteArray =
        synchronized(dbKeyLock) {
            val wrapped = prefs.getString(KEY_DB_WRAPPED_SECRET, null)
            val existing = wrapped?.let { AppStorageCipher.decryptBytes(KEY_DB_WRAPPED_SECRET, it) }
            if (existing != null && existing.size == 32) return@synchronized existing

            val generated = AppStorageCipher.generateRandomKeyBytes(32)
            val sealed = AppStorageCipher.encryptBytes(KEY_DB_WRAPPED_SECRET, generated)
            prefs.edit().putString(KEY_DB_WRAPPED_SECRET, sealed).commit()
            generated
        }

    private suspend fun loadMasterSummaryFromRoom(): MasterDataSnapshot? {
        val catalogDao = PosDatabase.getInstance(appContext).catalogDao()
        val meta = catalogDao.getSyncMeta() ?: return null
        val staffs =
            catalogDao.getAllStaffs().map { row ->
                PosStaffMember(
                    id = row.id,
                    staffIdentifier = row.staffIdentifier,
                    name = row.name,
                    pinHash = row.pinHash,
                    role = row.role,
                    permissions = row.permissionsCsv.split(',').filter { it.isNotBlank() },
                )
            }
        return MasterDataSnapshot(
            version = meta.version,
            businessName = meta.businessName.ifBlank { readEncryptedString(KEY_BUSINESS_NAME).orEmpty() },
            outletName = meta.outletName.ifBlank { readEncryptedString(KEY_OUTLET_NAME).orEmpty() },
            staffs = staffs,
            categories = emptyList(),
            products = emptyList(),
            categoryCount = catalogDao.countCategories(),
            productCount = catalogDao.countProducts(),
            config =
                PosSyncConfig(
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
        )
    }

    fun getBusinessName(): String = readEncryptedString(KEY_BUSINESS_NAME).orEmpty()

    fun getOutletName(): String = readEncryptedString(KEY_OUTLET_NAME).orEmpty()

    fun saveBusinessAndOutletNames(businessName: String, outletName: String) {
        if (businessName.isBlank() && outletName.isBlank()) return
        prefs
            .edit()
            .putString(KEY_BUSINESS_NAME, AppStorageCipher.encryptString(KEY_BUSINESS_NAME, businessName))
            .putString(KEY_OUTLET_NAME, AppStorageCipher.encryptString(KEY_OUTLET_NAME, outletName))
            .commit()
    }

    fun getOrCreateDeviceId(): String {
        val existing = readEncryptedString(KEY_DEVICE_ID)?.takeIf { it.isNotBlank() }
        if (existing != null) return existing
        val created = java.util.UUID.randomUUID().toString()
        prefs.edit().putString(KEY_DEVICE_ID, AppStorageCipher.encryptString(KEY_DEVICE_ID, created)).commit()
        return created
    }

    fun getPrinterConfig(): SavedPrinterConfig {
        val mac = readEncryptedString(KEY_PRINTER_MAC).orEmpty()
        val name = readEncryptedString(KEY_PRINTER_NAME).orEmpty()
        val width = readEncryptedLong(KEY_PRINTER_PAPER_MM).toInt().let { if (it == 80) 80 else 58 }
        val autoPrint = readEncryptedBoolean(KEY_PRINTER_AUTO)
        return SavedPrinterConfig(
            macAddress = mac,
            name = name,
            paperWidthMm = width,
            autoPrintOnCheckout = autoPrint,
        )
    }

    fun savePrinterConfig(cfg: SavedPrinterConfig) {
        prefs
            .edit()
            .putString(KEY_PRINTER_MAC, AppStorageCipher.encryptString(KEY_PRINTER_MAC, cfg.macAddress))
            .putString(KEY_PRINTER_NAME, AppStorageCipher.encryptString(KEY_PRINTER_NAME, cfg.name))
            .putString(
                KEY_PRINTER_PAPER_MM,
                AppStorageCipher.encryptString(KEY_PRINTER_PAPER_MM, cfg.paperWidthMm.toString()),
            ).putString(
                KEY_PRINTER_AUTO,
                AppStorageCipher.encryptString(KEY_PRINTER_AUTO, if (cfg.autoPrintOnCheckout) "1" else "0"),
            ).commit()
    }

    fun getPrinterProfiles(): List<SavedPrinterProfile> {
        val raw = readEncryptedString(KEY_PRINTER_PROFILES_JSON)
        if (!raw.isNullOrBlank()) {
            try {
                val arr = JSONArray(raw)
                return (0 until arr.length()).map { idx ->
                    val obj = arr.getJSONObject(idx)
                    SavedPrinterProfile(
                        id = obj.optString("id"),
                        name = obj.optString("name"),
                        connectionType = obj.optString("connectionType", PrinterConnectionType.BLUETOOTH),
                        address = obj.optString("address"),
                        baudRate = obj.optInt("baudRate", 115200),
                        paperWidthMm = obj.optInt("paperWidthMm", 80).let { if (it == 58) 58 else 80 },
                        fontDensity = obj.optString("fontDensity", PrinterFontDensity.STANDARD),
                        copies = obj.optInt("copies", 1).coerceIn(1, 5),
                        role = obj.optString("role", PrinterRole.CASHIER),
                        isEnabled = obj.optBoolean("isEnabled", true),
                        isPrimary = obj.optBoolean("isPrimary", false),
                    )
                }
            } catch (_: JSONException) {
                // Fall back to legacy migration below if stored JSON was corrupted.
            }
        }
        val legacy = getPrinterConfig()
        if (legacy.macAddress.isNotBlank()) {
            return listOf(
                SavedPrinterProfile(
                    id = "legacy-bt-1",
                    name = legacy.name.ifBlank { "Printer Bluetooth" },
                    connectionType = PrinterConnectionType.BLUETOOTH,
                    address = legacy.macAddress,
                    paperWidthMm = legacy.paperWidthMm,
                    isEnabled = true,
                    isPrimary = true,
                ),
            )
        }
        return emptyList()
    }

    fun savePrinterProfiles(profiles: List<SavedPrinterProfile>) {
        val arr = JSONArray()
        profiles.forEach { p ->
            arr.put(
                JSONObject().apply {
                    put("id", p.id)
                    put("name", p.name)
                    put("connectionType", p.connectionType)
                    put("address", p.address)
                    put("baudRate", p.baudRate)
                    put("paperWidthMm", p.paperWidthMm)
                    put("fontDensity", p.fontDensity)
                    put("copies", p.copies.coerceIn(1, 5))
                    put("role", p.role)
                    put("isEnabled", p.isEnabled)
                    put("isPrimary", p.isPrimary)
                },
            )
        }
        val primary = profiles.firstOrNull { it.isEnabled && it.isPrimary } ?: profiles.firstOrNull { it.isEnabled }
        val editor = prefs.edit()
        editor.putString(KEY_PRINTER_PROFILES_JSON, AppStorageCipher.encryptString(KEY_PRINTER_PROFILES_JSON, arr.toString()))
        editor.putString(KEY_PRINTER_MAC, AppStorageCipher.encryptString(KEY_PRINTER_MAC, primary?.address.orEmpty()))
        editor.putString(KEY_PRINTER_NAME, AppStorageCipher.encryptString(KEY_PRINTER_NAME, primary?.name.orEmpty()))
        editor.putString(KEY_PRINTER_PAPER_MM, AppStorageCipher.encryptString(KEY_PRINTER_PAPER_MM, (primary?.paperWidthMm ?: 80).toString()))
        editor.putString(KEY_PRINTER_AUTO, AppStorageCipher.encryptString(KEY_PRINTER_AUTO, if (primary != null) "1" else "0"))
        editor.commit()
    }

    private fun readActiveShift(): ActiveShiftSession? {
        val staffId = readEncryptedString(KEY_SHIFT_STAFF_ID)?.takeIf { it.isNotBlank() } ?: return null
        val shiftId =
            readEncryptedString(KEY_SHIFT_ID)?.takeIf { it.isNotBlank() }
                ?: java.util.UUID.randomUUID().toString().also { generated ->
                    prefs.edit().putString(KEY_SHIFT_ID, AppStorageCipher.encryptString(KEY_SHIFT_ID, generated)).commit()
                }
        return ActiveShiftSession(
            shiftId = shiftId,
            staffId = staffId,
            staffName = readEncryptedString(KEY_SHIFT_STAFF_NAME).orEmpty(),
            staffRole = readEncryptedString(KEY_SHIFT_STAFF_ROLE).orEmpty(),
            openingCashRupiah = readEncryptedLong(KEY_SHIFT_OPENING_CASH),
            openedAtEpochMs = readEncryptedLong(KEY_SHIFT_OPENED_AT),
        )
    }

    private fun migrateLegacyPlaintextIfNeeded() {
        val legacy = appContext.getSharedPreferences(LEGACY_PREFS_NAME, Context.MODE_PRIVATE)
        if (legacy.all.isEmpty()) return

        val editor = prefs.edit()
        if (legacy.getBoolean(KEY_IS_ACTIVATED, false)) {
            editor.putString(KEY_IS_ACTIVATED, AppStorageCipher.encryptString(KEY_IS_ACTIVATED, "1"))
        }
        legacy.getString(KEY_DEVICE_TOKEN, null)?.takeIf { it.isNotBlank() }?.let { token ->
            editor.putString(KEY_DEVICE_TOKEN, AppStorageCipher.encryptString(KEY_DEVICE_TOKEN, token))
            editor.putString(KEY_IS_ACTIVATED, AppStorageCipher.encryptString(KEY_IS_ACTIVATED, "1"))
        }
        legacy.getString(KEY_SERIAL_BUSINESS, null)?.let { biz ->
            editor.putString(KEY_SERIAL_BUSINESS, AppStorageCipher.encryptString(KEY_SERIAL_BUSINESS, biz))
        }
        legacy.getString(KEY_SERIAL_OUTLET, null)?.let { out ->
            editor.putString(KEY_SERIAL_OUTLET, AppStorageCipher.encryptString(KEY_SERIAL_OUTLET, out))
        }
        if (legacy.getBoolean(KEY_WELCOME_COMPLETED, false)) {
            editor.putString(KEY_WELCOME_COMPLETED, AppStorageCipher.encryptString(KEY_WELCOME_COMPLETED, "1"))
        }
        editor.commit()
        legacy.edit().clear().commit()
        appContext.deleteSharedPreferences(LEGACY_PREFS_NAME)
    }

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
