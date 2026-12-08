package id.godinov.pos.data.network

import android.net.Uri
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.roundToLong
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONException
import org.json.JSONObject

data class ShiftOpenServerRequest(
    val shiftId: String,
    val staffId: String,
    val deviceId: String,
    val openingBalanceRupiah: Long,
    val masterDataVersion: Long,
    val openedAtIso: String,
)

sealed interface ShiftOpenServerResult {
    data class Opened(
        val shiftId: String,
        val serverMessage: String? = null,
    ) : ShiftOpenServerResult

    data class Conflict(
        val code: String,
        val message: String,
        val activeDeviceId: String? = null,
        val activeDeviceName: String? = null,
        val activeStaffName: String? = null,
    ) : ShiftOpenServerResult

    data class Rejected(
        val httpCode: Int,
        val code: String,
        val message: String,
    ) : ShiftOpenServerResult

    data class OfflineFallback(
        val reason: String,
    ) : ShiftOpenServerResult
}

data class ShiftReconcileSummaryDto(
    val shiftId: String,
    val status: String,
    val reconciled: Boolean,
    val reconciledAtIso: String?,
    val openingBalanceRupiah: Long,
    val declaredCashRupiah: Long,
    val declaredEdcRupiah: Long,
    val declaredQrisRupiah: Long,
    val expectedCashRupiah: Long?,
    val expectedEdcRupiah: Long?,
    val expectedQrisRupiah: Long?,
    val cashVarianceRupiah: Long?,
    val edcVarianceRupiah: Long?,
    val qrisVarianceRupiah: Long?,
    val expectedCashNote: String?,
    val flagged: Boolean,
    val pendingReviewCount: Int,
)

sealed interface ShiftReconcileSummaryResult {
    data class Success(val summary: ShiftReconcileSummaryDto) : ShiftReconcileSummaryResult
    data class Failure(val httpCode: Int, val message: String) : ShiftReconcileSummaryResult
    data object Unreachable : ShiftReconcileSummaryResult
}

/**
 * Coordinates real-time POS shift open conflict enforcement and post-close reconciliation lookup.
 */
object PosShiftApi {
    suspend fun openShiftOnServer(
        baseUrl: String,
        deviceToken: String,
        req: ShiftOpenServerRequest,
    ): ShiftOpenServerResult =
        withContext(Dispatchers.IO) {
            var connection: HttpURLConnection? = null
            try {
                val payload =
                    JSONObject()
                        .apply {
                            put("id", req.shiftId)
                            put("shift_id", req.shiftId)
                            put("staff_id", req.staffId)
                            put("device_id", req.deviceId)
                            put("opening_balance", req.openingBalanceRupiah.toDouble())
                            put("status", "OPEN")
                            put("client_opened_at", req.openedAtIso)
                            put("master_data_version", req.masterDataVersion)
                        }.toString()
                        .toByteArray(Charsets.UTF_8)

                val endpoint = "${baseUrl.trimEnd('/')}/v1/pos/shifts/open"
                val conn =
                    (URL(endpoint).openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 8_000
                        readTimeout = 10_000
                        doOutput = true
                        setFixedLengthStreamingMode(payload.size)
                        setRequestProperty("Authorization", "Bearer $deviceToken")
                        setRequestProperty("X-POS-Contract-Version", "2")
                        val cleanShiftId = req.shiftId.trim()
                        if (cleanShiftId.isNotEmpty()) {
                            setRequestProperty("Idempotency-Key", "pos-shift-$cleanShiftId")
                        }
                        setRequestProperty("Content-Type", "application/json; charset=utf-8")
                        setRequestProperty("Accept", "application/json")
                    }
                connection = conn
                conn.outputStream.use { it.write(payload) }

                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val rawBody = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                val root = parseJsonOrNull(rawBody)
                val serverMessage = root?.optNonBlankString("message")

                when {
                    code in 200..299 -> {
                        val data = root?.optJSONObject("data")
                        val resolvedId =
                            data?.optNonBlankString("shift_id")
                                ?: data?.optNonBlankString("id")
                                ?: req.shiftId
                        ShiftOpenServerResult.Opened(
                            shiftId = resolvedId,
                            serverMessage = serverMessage,
                        )
                    }
                    code == HttpURLConnection.HTTP_CONFLICT -> {
                        parseConflict(
                            root = root,
                            fallbackMessage = "Shift aktif terdeteksi di kasir atau perangkat lain.",
                        )
                    }
                    code == 408 || code == 429 || code in 500..599 -> {
                        ShiftOpenServerResult.OfflineFallback(
                            reason = serverMessage ?: "Server sedang sibuk (HTTP $code).",
                        )
                    }
                    else -> {
                        val errCode =
                            root?.optJSONObject("errors")?.optNonBlankString("code")
                                ?: root?.optNonBlankString("code")
                                ?: "SHIFT_OPEN_REJECTED"
                        ShiftOpenServerResult.Rejected(
                            httpCode = code,
                            code = errCode,
                            message = serverMessage ?: "Gagal membuka shift di server (HTTP $code).",
                        )
                    }
                }
            } catch (e: IOException) {
                ShiftOpenServerResult.OfflineFallback(
                    reason = e.message ?: "Server tidak terjangkau.",
                )
            } finally {
                connection?.disconnect()
            }
        }

    suspend fun fetchShiftReconcileSummary(
        baseUrl: String,
        deviceToken: String,
        shiftId: String,
    ): ShiftReconcileSummaryResult =
        withContext(Dispatchers.IO) {
            var connection: HttpURLConnection? = null
            try {
                val encodedId = Uri.encode(shiftId.trim())
                val endpoint = "${baseUrl.trimEnd('/')}/v1/pos/shifts/$encodedId/reconcile-summary"
                val conn =
                    (URL(endpoint).openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 8_000
                        readTimeout = 10_000
                        setRequestProperty("Authorization", "Bearer $deviceToken")
                        setRequestProperty("X-POS-Contract-Version", "2")
                        setRequestProperty("Accept", "application/json")
                    }
                connection = conn

                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val rawBody = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                val root = parseJsonOrNull(rawBody)

                if (code !in 200..299) {
                    val message =
                        root?.optNonBlankString("message")
                            ?: "Gagal memuat ringkasan rekonsiliasi shift (HTTP $code)."
                    return@withContext ShiftReconcileSummaryResult.Failure(httpCode = code, message = message)
                }

                val data = root?.optJSONObject("data") ?: root
                if (data == null) {
                    return@withContext ShiftReconcileSummaryResult.Failure(
                        httpCode = code,
                        message = "Respons rekonsiliasi shift tidak lengkap.",
                    )
                }

                val cashObj = data.optJSONObject("cash")
                val edcObj = data.optJSONObject("edc")
                val qrisObj = data.optJSONObject("qris")
                val reconciledAtIso = data.optNonBlankString("reconciled_at")
                val reconciled =
                    if (data.has("reconciled") && !data.isNull("reconciled")) {
                        data.optBoolean("reconciled", false)
                    } else {
                        reconciledAtIso != null
                    }

                ShiftReconcileSummaryResult.Success(
                    ShiftReconcileSummaryDto(
                        shiftId = data.optNonBlankString("shift_id") ?: data.optNonBlankString("id") ?: shiftId,
                        status = data.optNonBlankString("status") ?: "CLOSED",
                        reconciled = reconciled,
                        reconciledAtIso = reconciledAtIso,
                        openingBalanceRupiah = data.optRupiah("opening_balance") ?: 0L,
                        declaredCashRupiah = data.optRupiah("declared_cash") ?: cashObj?.optRupiah("declared") ?: 0L,
                        declaredEdcRupiah =
                            data.optRupiah("declared_edc_total", "declared_edc")
                                ?: edcObj?.optRupiah("declared")
                                ?: 0L,
                        declaredQrisRupiah =
                            data.optRupiah("declared_qris_total", "declared_qris")
                                ?: qrisObj?.optRupiah("declared")
                                ?: 0L,
                        expectedCashRupiah = data.optRupiah("expected_cash") ?: cashObj?.optRupiah("expected"),
                        expectedEdcRupiah =
                            data.optRupiah("expected_edc_total", "expected_edc")
                                ?: edcObj?.optRupiah("expected"),
                        expectedQrisRupiah =
                            data.optRupiah("expected_qris_total", "expected_qris")
                                ?: qrisObj?.optRupiah("expected"),
                        cashVarianceRupiah = data.optRupiah("cash_variance") ?: cashObj?.optRupiah("variance"),
                        edcVarianceRupiah = data.optRupiah("edc_variance") ?: edcObj?.optRupiah("variance"),
                        qrisVarianceRupiah = data.optRupiah("qris_variance") ?: qrisObj?.optRupiah("variance"),
                        expectedCashNote =
                            data.optNonBlankString("expected_cash_note")
                                ?: data.optNonBlankString("cash_note")
                                ?: data.optNonBlankString("note"),
                        flagged = data.optBoolean("flagged", false),
                        pendingReviewCount = data.optInt("pending_review_count", 0),
                    ),
                )
            } catch (_: IOException) {
                ShiftReconcileSummaryResult.Unreachable
            } finally {
                connection?.disconnect()
            }
        }

    private fun parseConflict(
        root: JSONObject?,
        fallbackMessage: String,
    ): ShiftOpenServerResult.Conflict {
        val errors = root?.optJSONObject("errors")
        val data = root?.optJSONObject("data")
        val code =
            errors?.optNonBlankString("code")
                ?: data?.optNonBlankString("code")
                ?: root?.optNonBlankString("code")
                ?: "SHIFT_CONFLICT"
        val activeDeviceId =
            errors?.optNonBlankString("active_device_id")
                ?: data?.optNonBlankString("active_device_id")
                ?: errors?.optNonBlankString("device_id")
                ?: data?.optNonBlankString("device_id")
        val activeDeviceName =
            errors?.optNonBlankString("active_device_name")
                ?: data?.optNonBlankString("active_device_name")
                ?: errors?.optNonBlankString("device_name")
                ?: data?.optNonBlankString("device_name")
                ?: activeDeviceId
        val activeStaffName =
            errors?.optNonBlankString("active_staff_name")
                ?: data?.optNonBlankString("active_staff_name")
                ?: errors?.optNonBlankString("staff_name")
                ?: data?.optNonBlankString("staff_name")
        val serverMessage = root?.optNonBlankString("message")
        val deviceLabel = activeDeviceName ?: "perangkat lain"
        val staffLabel = activeStaffName ?: "kasir lain"
        val finalMessage =
            when {
                !serverMessage.isNullOrBlank() -> {
                    if (
                        code == "SHIFT_STAFF_ACTIVE" &&
                        !activeDeviceName.isNullOrBlank() &&
                        !serverMessage.contains(activeDeviceName, ignoreCase = true)
                    ) {
                        "$serverMessage (Perangkat aktif: $activeDeviceName)"
                    } else if (
                        code == "SHIFT_DEVICE_ACTIVE" &&
                        !activeStaffName.isNullOrBlank() &&
                        !serverMessage.contains(activeStaffName, ignoreCase = true)
                    ) {
                        "$serverMessage (Kasir aktif: $activeStaffName)"
                    } else {
                        serverMessage
                    }
                }
                code == "SHIFT_STAFF_ACTIVE" ->
                    "Kasir ini sudah memiliki shift aktif di perangkat $deviceLabel. Tutup shift sebelumnya terlebih dahulu."
                code == "SHIFT_DEVICE_ACTIVE" ->
                    "Perangkat ini masih memiliki shift aktif atas nama $staffLabel. Tutup shift tersebut terlebih dahulu."
                else -> fallbackMessage
            }
        return ShiftOpenServerResult.Conflict(
            code = code,
            message = finalMessage,
            activeDeviceId = activeDeviceId,
            activeDeviceName = activeDeviceName,
            activeStaffName = activeStaffName,
        )
    }

    private fun parseJsonOrNull(raw: String): JSONObject? =
        if (raw.isBlank()) {
            null
        } else {
            try {
                JSONObject(raw)
            } catch (_: JSONException) {
                null
            }
        }

    private fun JSONObject.optNonBlankString(key: String): String? {
        if (!has(key) || isNull(key)) return null
        return optString(key).trim().takeIf { it.isNotEmpty() && !it.equals("null", ignoreCase = true) }
    }

    private fun JSONObject.optRupiah(vararg keys: String): Long? {
        for (key in keys) {
            if (!has(key) || isNull(key)) continue
            val value = optDouble(key, Double.NaN)
            if (!value.isNaN()) return value.roundToLong()
        }
        return null
    }
}
