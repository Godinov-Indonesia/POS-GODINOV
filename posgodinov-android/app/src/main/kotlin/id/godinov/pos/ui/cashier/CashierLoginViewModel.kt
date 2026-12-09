package id.godinov.pos.ui.cashier

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import id.godinov.pos.BuildConfig
import id.godinov.pos.data.crypto.verifyStaffPin
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.data.local.BoundTerminal
import id.godinov.pos.data.local.OutboxEntityType
import id.godinov.pos.data.local.OutboxSyncWorker
import id.godinov.pos.data.local.PosDatabase
import id.godinov.pos.data.local.PosSecurityEventType
import id.godinov.pos.data.local.SecurityEventLogger
import id.godinov.pos.data.local.TerminalStorage
import id.godinov.pos.data.network.MasterDataSnapshot
import id.godinov.pos.data.network.MasterDataSyncResult
import id.godinov.pos.data.network.PosShiftApi
import id.godinov.pos.data.network.ShiftOpenServerRequest
import id.godinov.pos.data.network.ShiftOpenServerResult
import id.godinov.pos.data.network.fetchMasterData
import id.godinov.pos.data.network.isCurrentlyOnline
import id.godinov.pos.ui.dashboard.buildShiftOpenPayloadJson
import id.godinov.pos.ui.dashboard.formatIso8601Utc
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

internal sealed interface CashierEvent {
    data class PersistMasterData(
        val snapshot: MasterDataSnapshot,
    ) : CashierEvent

    data class PersistShift(
        val shift: ActiveShiftSession?,
    ) : CashierEvent

    data class ShowMessage(
        val message: String,
        val isError: Boolean = false,
    ) : CashierEvent
}

internal class CashierLoginViewModel : ViewModel() {
    private val _uiState = MutableStateFlow(CashierLoginUiState())
    val uiState: StateFlow<CashierLoginUiState> = _uiState.asStateFlow()

    private val _events = MutableSharedFlow<CashierEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<CashierEvent> = _events.asSharedFlow()

    private var appContext: Context? = null
    private var boundTerminal: BoundTerminal? = null
    private var initializedTerminalToken: String? = null
    private var failedAttempts = 0
    private var isOpeningShift = false
    private var pendingShiftId: String? = null
    private var lockoutJob: Job? = null

    fun initializeSession(
        terminal: BoundTerminal,
        initialSnapshot: MasterDataSnapshot?,
        initialShift: ActiveShiftSession?,
        context: Context? = null,
    ) {
        boundTerminal = terminal
        if (context != null) {
            appContext = context.applicationContext
        }
        if (initializedTerminalToken == terminal.deviceToken) {
            if (initialSnapshot != null && _uiState.value.lastSyncedEpochMs == null) {
                applySnapshot(initialSnapshot)
            }
            return
        }
        initializedTerminalToken = terminal.deviceToken
        failedAttempts = 0
        pendingShiftId = null
        lockoutJob?.cancel()

        val staffs = initialSnapshot?.staffs.orEmpty()
        _uiState.value =
            CashierLoginUiState(
                businessName = initialSnapshot?.businessName.orEmpty(),
                outletName = initialSnapshot?.outletName.orEmpty(),
                serialBusiness = terminal.serialBusiness,
                serialOutlet = terminal.serialOutlet,
                staffs = staffs,
                selectedStaffId = staffs.firstOrNull()?.id,
                lastSyncedEpochMs = initialSnapshot?.syncedAtEpochMs,
                categoryCount = initialSnapshot?.categoryCount ?: 0,
                productCount = initialSnapshot?.productCount ?: 0,
                activeShift = initialShift,
            )
    }

    fun onSelectCashier(staffId: String) {
        _uiState.update {
            it.copy(
                selectedStaffId = staffId,
                pin = "",
                pinError = null,
            )
        }
    }

    fun onDigitInput(digit: Char) {
        if (!digit.isDigit()) return
        val current = _uiState.value
        if (current.isVerifyingPin || current.isLockedOut) return
        if (current.pin.length >= MAX_CASHIER_PIN_LENGTH) return
        _uiState.update {
            it.copy(
                pin = it.pin + digit,
                pinError = null,
            )
        }
    }

    fun onBackspace() {
        val current = _uiState.value
        if (current.isVerifyingPin || current.pin.isEmpty()) return
        _uiState.update {
            it.copy(
                pin = it.pin.dropLast(1),
                pinError = null,
            )
        }
    }

    fun onResetPin() {
        if (_uiState.value.isVerifyingPin) return
        _uiState.update { it.copy(pin = "", pinError = null) }
    }

    fun submitPin() {
        val current = _uiState.value
        if (current.isVerifyingPin || current.isLockedOut) return
        val staff = current.selectedStaff
        if (staff == null) {
            val msg = "Pilih kasir terlebih dahulu atau unduh ulang data master."
            _uiState.update { it.copy(pinError = msg) }
            emitMessage(msg, isError = true)
            return
        }
        if (current.pin.length !in MIN_CASHIER_PIN_LENGTH..MAX_CASHIER_PIN_LENGTH) {
            val msg = "PIN kasir terdiri dari $MIN_CASHIER_PIN_LENGTH sampai $MAX_CASHIER_PIN_LENGTH digit."
            _uiState.update { it.copy(pinError = msg) }
            return
        }

        val candidatePin = current.pin
        _uiState.update { it.copy(isVerifyingPin = true, pinError = null) }
        viewModelScope.launch {
            val verified = verifyStaffPin(pin = candidatePin, pinHash = staff.pinHash)
            if (verified) {
                failedAttempts = 0
                pendingShiftId = UUID.randomUUID().toString()
                _uiState.update {
                    it.copy(
                        isVerifyingPin = false,
                        pin = "",
                        pinError = null,
                        isPettyCashSheetOpen = true,
                        pettyCashStaff = staff,
                        pettyCashDigits = "0",
                    )
                }
            } else {
                failedAttempts += 1
                if (failedAttempts >= MAX_PIN_ATTEMPTS) {
                    failedAttempts = 0
                    startLockoutCountdown()
                    appContext?.let { ctx ->
                        SecurityEventLogger.log(
                            context = ctx,
                            eventType = PosSecurityEventType.PIN_FAILED_THRESHOLD,
                            severity = "WARN",
                            staffId = staff.id,
                            details = mapOf("attempts" to MAX_PIN_ATTEMPTS, "staff_name" to staff.name),
                        )
                    }
                    val msg = "Terlalu banyak percobaan gagal. Terminal dikunci $PIN_LOCKOUT_SECONDS detik."
                    _uiState.update { it.copy(isVerifyingPin = false, pin = "", pinError = msg) }
                    emitMessage(msg, isError = true)
                } else {
                    val remaining = MAX_PIN_ATTEMPTS - failedAttempts
                    val msg = "PIN kasir salah. Sisa $remaining percobaan sebelum dikunci."
                    _uiState.update { it.copy(isVerifyingPin = false, pin = "", pinError = msg) }
                    emitMessage(msg, isError = true)
                }
            }
        }
    }

    fun refreshMasterData(
        baseUrl: String,
        deviceToken: String,
    ) {
        if (_uiState.value.isSyncingMaster) return
        _uiState.update { it.copy(isSyncingMaster = true) }
        viewModelScope.launch {
            when (val result = fetchMasterData(baseUrl = baseUrl, deviceToken = deviceToken)) {
                is MasterDataSyncResult.Success -> {
                    applySnapshot(result.snapshot)
                    _events.tryEmit(CashierEvent.PersistMasterData(result.snapshot))
                    emitMessage(
                        "Data master diperbarui (${result.snapshot.staffs.size} kasir, " +
                            "${result.snapshot.productCount} produk).",
                    )
                }
                is MasterDataSyncResult.Rejected -> {
                    _uiState.update { it.copy(isSyncingMaster = false) }
                    val msg =
                        result.serverMessage
                            ?: "Gagal mengunduh data master (HTTP ${result.httpCode})."
                    emitMessage(msg, isError = true)
                }
                MasterDataSyncResult.Unreachable -> {
                    _uiState.update { it.copy(isSyncingMaster = false) }
                    emitMessage("Server POS tidak terjangkau. Menggunakan data master tersimpan.", isError = true)
                }
            }
        }
    }

    fun onPettyCashDigitsChange(raw: String) {
        _uiState.update { it.copy(pettyCashDigits = sanitizeRupiahDigits(raw)) }
    }

    fun onSelectPettyCashPreset(amount: Long) {
        _uiState.update { it.copy(pettyCashDigits = amount.coerceAtLeast(0L).toString()) }
    }

    /** Records the opened shift after checking server conflict; sheet visibility clears via [onPettyCashSheetDismissed]. */
    fun confirmOpenShift() {
        val current = _uiState.value
        val staff = current.pettyCashStaff ?: return
        if (isOpeningShift) return
        isOpeningShift = true
        val openingCash = current.parsedPettyCashRupiah
        val ctx = appContext
        val terminal = boundTerminal
        _uiState.update { it.copy(isVerifyingPin = true, pinError = null) }

        viewModelScope.launch {
            try {
                val nowMs = System.currentTimeMillis()
                val syncMeta = ctx?.let { withContext(Dispatchers.IO) { PosDatabase.getInstance(it).catalogDao().getSyncMeta() } }
                if (ctx != null && syncMeta != null && syncMeta.masterDataMaxAgeMinutes > 0) {
                    val ageMinutes = ((nowMs - syncMeta.syncedAtEpochMs) / 60_000L).coerceAtLeast(0L)
                    if (ageMinutes > syncMeta.masterDataMaxAgeMinutes) {
                        SecurityEventLogger.log(
                            context = ctx,
                            eventType = PosSecurityEventType.OPEN_SHIFT_BLOCKED_STALE_MASTER,
                            severity = "WARN",
                            staffId = staff.id,
                            details = mapOf("age_minutes" to ageMinutes, "max_age_minutes" to syncMeta.masterDataMaxAgeMinutes),
                            masterDataVersion = syncMeta.version,
                        )
                        pendingShiftId = null
                        _uiState.update { it.copy(isPettyCashSheetOpen = false, pettyCashStaff = null) }
                        emitMessage("Data master kedaluwarsa (${ageMinutes} menit). Unduh ulang data master sebelum buka shift.", isError = true)
                        return@launch
                    }
                }

                var shiftId = pendingShiftId ?: UUID.randomUUID().toString().also { pendingShiftId = it }
                val masterVersion = syncMeta?.version ?: 1L
                val deviceId = ctx?.let { withContext(Dispatchers.IO) { TerminalStorage(it).getOrCreateDeviceId() } }.orEmpty()
                var shouldEnqueueOutbox = ctx != null

                if (ctx != null && terminal != null && isCurrentlyOnline(ctx)) {
                    val req = ShiftOpenServerRequest(shiftId, staff.id, deviceId, openingCash, masterVersion, formatIso8601Utc(nowMs))
                    when (val res = PosShiftApi.openShiftOnServer(BuildConfig.API_BASE_URL, terminal.deviceToken, req)) {
                        is ShiftOpenServerResult.Opened -> {
                            shiftId = res.shiftId.ifBlank { shiftId }
                            shouldEnqueueOutbox = false
                        }
                        is ShiftOpenServerResult.Conflict -> { rejectShiftOpen(res.message); return@launch }
                        is ShiftOpenServerResult.Rejected -> { rejectShiftOpen(res.message); return@launch }
                        is ShiftOpenServerResult.OfflineFallback -> shouldEnqueueOutbox = true
                    }
                }

                val shift = ActiveShiftSession(shiftId, staff.id, staff.name, staff.role, openingCash, nowMs)
                if (ctx != null && shouldEnqueueOutbox) {
                    val payload = buildShiftOpenPayloadJson(shiftId, staff.id, deviceId, openingCash, masterVersion, nowMs)
                    OutboxSyncWorker.enqueueAndSchedule(ctx, OutboxEntityType.SHIFT, shiftId, payload, masterVersion)
                }

                pendingShiftId = null
                _uiState.update { it.copy(isPettyCashSheetOpen = false, pettyCashStaff = null, activeShift = shift) }
                _events.tryEmit(CashierEvent.PersistShift(shift))
                emitMessage("Shift ${staff.name} dibuka dengan modal awal ${formatRupiah(openingCash)}.")
            } finally {
                isOpeningShift = false
                _uiState.update { it.copy(isVerifyingPin = false) }
            }
        }
    }

    fun onPettyCashSheetDismissed() {
        if (isOpeningShift) return
        pendingShiftId = null
        _uiState.update {
            it.copy(
                isPettyCashSheetOpen = false,
                pettyCashStaff = null,
            )
        }
    }

    fun closeActiveShift() {
        emitMessage("Tutup shift dilakukan melalui menu Tutup Shift pada layar Kasir.", isError = true)
    }

    private fun applySnapshot(snapshot: MasterDataSnapshot) {
        _uiState.update { current ->
            val preservedSelection =
                current.selectedStaffId?.takeIf { id -> snapshot.staffs.any { it.id == id } }
                    ?: snapshot.staffs.firstOrNull()?.id
            current.copy(
                businessName = snapshot.businessName.ifBlank { current.businessName },
                outletName = snapshot.outletName.ifBlank { current.outletName },
                isSyncingMaster = false,
                staffs = snapshot.staffs,
                selectedStaffId = preservedSelection,
                lastSyncedEpochMs = snapshot.syncedAtEpochMs,
                categoryCount = snapshot.categoryCount,
                productCount = snapshot.productCount,
            )
        }
    }

    private fun startLockoutCountdown() {
        lockoutJob?.cancel()
        lockoutJob =
            viewModelScope.launch {
                for (sec in PIN_LOCKOUT_SECONDS downTo 1) {
                    _uiState.update { it.copy(lockoutRemainingSec = sec) }
                    delay(1000L)
                }
                _uiState.update { it.copy(lockoutRemainingSec = 0, pinError = null) }
            }
    }

    private fun rejectShiftOpen(message: String) {
        pendingShiftId = null
        _uiState.update { it.copy(pin = "", pinError = message, isPettyCashSheetOpen = false, pettyCashStaff = null) }
        emitMessage(message, isError = true)
    }

    private fun emitMessage(
        message: String,
        isError: Boolean = false,
    ) {
        _events.tryEmit(CashierEvent.ShowMessage(message = message, isError = isError))
    }
}
