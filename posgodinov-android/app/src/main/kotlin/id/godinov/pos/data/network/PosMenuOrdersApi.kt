package id.godinov.pos.data.network

import android.net.Uri
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONException
import org.json.JSONObject

data class MenuOrderItemDto(
    val id: String,
    val productId: String?,
    val packageId: String?,
    val itemName: String,
    val unitPriceRupiah: Long,
    val quantity: Int,
    val subtotalRupiah: Long,
    val notes: String,
)

data class MenuOrderDto(
    val id: String,
    val orderCode: String,
    val tableCode: String,
    val tableLabel: String,
    val customerName: String,
    val notes: String,
    val paymentMethod: String, // QRIS | PAY_AT_COUNTER
    val paymentStatus: String, // PENDING | PAID
    val orderStatus: String,   // NEW | PREPARING
    val subtotalRupiah: Long,
    val discountRupiah: Long,
    val totalRupiah: Long,
    val promoCode: String?,
    val createdAtIso: String,
    val items: List<MenuOrderItemDto>,
)

sealed interface MenuOrdersFetchResult {
    data class Success(val orders: List<MenuOrderDto>) : MenuOrdersFetchResult
    data class Failure(val message: String) : MenuOrdersFetchResult
}

sealed interface MenuOrderAckResult {
    data class Success(val order: MenuOrderDto) : MenuOrderAckResult
    data class Failure(val message: String) : MenuOrderAckResult
}

object PosMenuOrdersApi {
    suspend fun fetchQueue(
        baseUrl: String,
        deviceToken: String,
        shiftId: String? = null,
        deviceId: String? = null,
    ): MenuOrdersFetchResult =
        withContext(Dispatchers.IO) {
            val queryParams =
                buildList {
                    if (!shiftId.isNullOrBlank()) add("shift_id=${Uri.encode(shiftId.trim())}")
                    if (!deviceId.isNullOrBlank()) add("device_id=${Uri.encode(deviceId.trim())}")
                }
            val baseEndpoint = "${baseUrl.trimEnd('/')}/v1/pos/menu-orders"
            val endpoint =
                if (queryParams.isEmpty()) baseEndpoint else "$baseEndpoint?${queryParams.joinToString("&")}"
            var connection: HttpURLConnection? = null
            try {
                val conn =
                    (URL(endpoint).openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 8_000
                        readTimeout = 10_000
                        setRequestProperty("Authorization", "Bearer $deviceToken")
                        setRequestProperty("Accept", "application/json")
                    }
                connection = conn
                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()

                val root = parseJsonOrNull(body)
                if (code !in 200..299) {
                    return@withContext MenuOrdersFetchResult.Failure(
                        root?.optString("message")?.takeIf { it.isNotBlank() }
                            ?: "Gagal memuat order QR (HTTP $code).",
                    )
                }
                if (root == null) {
                    return@withContext MenuOrdersFetchResult.Failure("Respons order QR tidak valid.")
                }

                val arr = root.optJSONArray("data")
                val list =
                    buildList {
                        if (arr != null) {
                            for (i in 0 until arr.length()) {
                                val obj = arr.optJSONObject(i) ?: continue
                                add(parseOrder(obj))
                            }
                        }
                    }
                MenuOrdersFetchResult.Success(list)
            } catch (_: IOException) {
                MenuOrdersFetchResult.Failure("Server tidak terjangkau.")
            } catch (e: JSONException) {
                MenuOrdersFetchResult.Failure(e.message ?: "Gagal membaca order QR.")
            } finally {
                connection?.disconnect()
            }
        }

    suspend fun acknowledge(
        baseUrl: String,
        deviceToken: String,
        orderId: String,
        action: String,
        staffId: String,
        shiftId: String? = null,
        deviceId: String? = null,
    ): MenuOrderAckResult =
        withContext(Dispatchers.IO) {
            val encodedOrderId = Uri.encode(orderId.trim())
            val endpoint = "${baseUrl.trimEnd('/')}/v1/pos/menu-orders/$encodedOrderId/acknowledge"
            var connection: HttpURLConnection? = null
            try {
                val payload =
                    JSONObject()
                        .apply {
                            put("action", action)
                            put("staff_id", staffId)
                            if (!shiftId.isNullOrBlank()) put("shift_id", shiftId.trim())
                            if (!deviceId.isNullOrBlank()) put("device_id", deviceId.trim())
                        }.toString()
                        .toByteArray(Charsets.UTF_8)
                val conn =
                    (URL(endpoint).openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        doOutput = true
                        connectTimeout = 8_000
                        readTimeout = 10_000
                        setFixedLengthStreamingMode(payload.size)
                        setRequestProperty("Authorization", "Bearer $deviceToken")
                        setRequestProperty("Content-Type", "application/json; charset=utf-8")
                        setRequestProperty("Accept", "application/json")
                    }
                connection = conn
                conn.outputStream.use { it.write(payload) }

                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()

                val root = parseJsonOrNull(body)
                if (code == HttpURLConnection.HTTP_CONFLICT) {
                    val conflictMessage =
                        root?.optString("message")?.takeIf { it.isNotBlank() }
                            ?: "Order QR sudah diproses oleh perangkat kasir lain."
                    return@withContext MenuOrderAckResult.Failure(conflictMessage)
                }
                if (code !in 200..299) {
                    return@withContext MenuOrderAckResult.Failure(
                        root?.optString("message")?.takeIf { it.isNotBlank() }
                            ?: "Gagal memperbarui order QR (HTTP $code).",
                    )
                }
                val data =
                    root?.optJSONObject("data")
                        ?: return@withContext MenuOrderAckResult.Failure("Respons server tidak lengkap.")
                MenuOrderAckResult.Success(parseOrder(data))
            } catch (_: IOException) {
                MenuOrderAckResult.Failure("Server tidak terjangkau.")
            } catch (e: JSONException) {
                MenuOrderAckResult.Failure(e.message ?: "Gagal memperbarui order QR.")
            } finally {
                connection?.disconnect()
            }
        }

    private fun parseOrder(obj: JSONObject): MenuOrderDto {
        val itemsArr = obj.optJSONArray("items")
        val items =
            buildList {
                if (itemsArr != null) {
                    for (j in 0 until itemsArr.length()) {
                        val it = itemsArr.optJSONObject(j) ?: continue
                        add(
                            MenuOrderItemDto(
                                id = it.optString("id"),
                                productId = it.optString("product_id").ifBlank { null },
                                packageId = it.optString("package_id").ifBlank { null },
                                itemName = it.optString("item_name"),
                                unitPriceRupiah = it.optDouble("unit_price", 0.0).toLong(),
                                quantity = it.optInt("quantity", 1),
                                subtotalRupiah = it.optDouble("subtotal", 0.0).toLong(),
                                notes = it.optString("notes"),
                            ),
                        )
                    }
                }
            }
        return MenuOrderDto(
            id = obj.optString("id"),
            orderCode = obj.optString("order_code"),
            tableCode = obj.optString("table_code"),
            tableLabel = obj.optString("table_label"),
            customerName = obj.optString("customer_name"),
            notes = obj.optString("notes"),
            paymentMethod = obj.optString("payment_method"),
            paymentStatus = obj.optString("payment_status"),
            orderStatus = obj.optString("order_status"),
            subtotalRupiah = obj.optDouble("subtotal_amount", 0.0).toLong(),
            discountRupiah = obj.optDouble("discount_amount", 0.0).toLong(),
            totalRupiah = obj.optDouble("total_amount", 0.0).toLong(),
            promoCode = obj.optString("promo_code").ifBlank { null },
            createdAtIso = obj.optString("created_at"),
            items = items,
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
}
