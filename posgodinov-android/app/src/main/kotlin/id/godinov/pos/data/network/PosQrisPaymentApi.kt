package id.godinov.pos.data.network

import android.net.Uri
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONException
import org.json.JSONObject

data class PosQrisIntentDto(
    val id: String,
    val provider: String,
    val gatewayReference: String,
    val amountMinor: Long,
    val qrPayload: String,
    val qrImageUrl: String?,
    val status: String, // PENDING | PAID | EXPIRED | CANCELLED
    val expiresAtIso: String,
    val paidAtIso: String?,
) {
    val amountRupiah: Long
        get() = amountMinor / 100L
}

sealed interface PosQrisApiResult {
    data class Success(val intent: PosQrisIntentDto) : PosQrisApiResult
    data class Failure(val httpCode: Int, val message: String) : PosQrisApiResult
    data object Unreachable : PosQrisApiResult
}

/** Handles dynamic QRIS payment intent creation, polling, and cancellation via POS contract v2. */
object PosQrisPaymentApi {
    suspend fun createQrisIntent(
        baseUrl: String,
        deviceToken: String,
        amountRupiah: Long,
        shiftId: String,
        transactionId: String,
        expiryMinutes: Int = 15,
    ): PosQrisApiResult {
        val cleanTxId = transactionId.trim()
        val body =
            JSONObject()
                .apply {
                    put("amount_minor", amountRupiah.coerceAtLeast(0L) * 100L)
                    if (shiftId.isNotBlank()) put("shift_id", shiftId.trim())
                    if (cleanTxId.isNotEmpty()) put("transaction_id", cleanTxId)
                    put("expiry_minutes", expiryMinutes.coerceIn(1, 60))
                }.toString()
        return executeRequest(
            method = "POST",
            endpoint = "${baseUrl.trimEnd('/')}/v1/pos/payments/qris",
            deviceToken = deviceToken,
            bodyJson = body,
            fallbackError = "Gagal membuat pembayaran QRIS dinamis.",
            idempotencyKey = cleanTxId.takeIf { it.isNotEmpty() }?.let { "pos-qris-$it" },
        )
    }

    suspend fun pollQrisIntent(
        baseUrl: String,
        deviceToken: String,
        intentId: String,
    ): PosQrisApiResult {
        val encodedId = Uri.encode(intentId.trim())
        return executeRequest(
            method = "GET",
            endpoint = "${baseUrl.trimEnd('/')}/v1/pos/payments/qris/$encodedId",
            deviceToken = deviceToken,
            bodyJson = null,
            fallbackError = "Gagal memeriksa status pembayaran QRIS.",
        )
    }

    suspend fun cancelQrisIntent(
        baseUrl: String,
        deviceToken: String,
        intentId: String,
    ): PosQrisApiResult {
        val encodedId = Uri.encode(intentId.trim())
        return executeRequest(
            method = "POST",
            endpoint = "${baseUrl.trimEnd('/')}/v1/pos/payments/qris/$encodedId/cancel",
            deviceToken = deviceToken,
            bodyJson = "{}",
            fallbackError = "Gagal membatalkan pembayaran QRIS.",
        )
    }

    private suspend fun executeRequest(
        method: String,
        endpoint: String,
        deviceToken: String,
        bodyJson: String?,
        fallbackError: String,
        idempotencyKey: String? = null,
    ): PosQrisApiResult =
        withContext(Dispatchers.IO) {
            var connection: HttpURLConnection? = null
            try {
                val payloadBytes = bodyJson?.toByteArray(Charsets.UTF_8)
                val conn =
                    (URL(endpoint).openConnection() as HttpURLConnection).apply {
                        requestMethod = method
                        connectTimeout = 10_000
                        readTimeout = 15_000
                        setRequestProperty("Authorization", "Bearer $deviceToken")
                        setRequestProperty("X-POS-Contract-Version", "2")
                        if (!idempotencyKey.isNullOrBlank()) {
                            setRequestProperty("Idempotency-Key", idempotencyKey)
                        }
                        setRequestProperty("Accept", "application/json")
                        if (payloadBytes != null) {
                            doOutput = true
                            setFixedLengthStreamingMode(payloadBytes.size)
                            setRequestProperty("Content-Type", "application/json; charset=utf-8")
                        }
                    }
                connection = conn
                if (payloadBytes != null) {
                    conn.outputStream.use { it.write(payloadBytes) }
                }

                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val rawBody = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                val root = parseJsonOrNull(rawBody)

                if (code !in 200..299) {
                    val message = root?.optNonBlankString("message") ?: "$fallbackError (HTTP $code)"
                    return@withContext PosQrisApiResult.Failure(httpCode = code, message = message)
                }

                val data = root?.optJSONObject("data") ?: root
                val parsed = data?.let(::parseIntent)
                if (parsed == null) {
                    return@withContext PosQrisApiResult.Failure(
                        httpCode = code,
                        message = "Respons pembayaran QRIS tidak lengkap.",
                    )
                }
                PosQrisApiResult.Success(parsed)
            } catch (_: IOException) {
                PosQrisApiResult.Unreachable
            } finally {
                connection?.disconnect()
            }
        }

    private fun parseIntent(obj: JSONObject): PosQrisIntentDto? {
        val id = obj.optNonBlankString("id") ?: return null
        return PosQrisIntentDto(
            id = id,
            provider = obj.optNonBlankString("provider")?.uppercase(Locale.US).orEmpty(),
            gatewayReference = obj.optNonBlankString("gateway_reference").orEmpty(),
            amountMinor = obj.optLong("amount_minor", 0L).coerceAtLeast(0L),
            qrPayload = obj.optNonBlankString("qr_payload").orEmpty(),
            qrImageUrl = obj.optNonBlankString("qr_image_url"),
            status = obj.optNonBlankString("status")?.uppercase(Locale.US) ?: "PENDING",
            expiresAtIso = obj.optNonBlankString("expires_at").orEmpty(),
            paidAtIso = obj.optNonBlankString("paid_at"),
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
}
