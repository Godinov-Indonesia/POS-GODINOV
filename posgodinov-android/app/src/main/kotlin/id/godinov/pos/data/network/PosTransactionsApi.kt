package id.godinov.pos.data.network

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

data class LookupTransactionItem(
    val id: String,
    val productId: String,
    val productName: String,
    val quantity: Int,
    val unitPriceRupiah: Long,
    val discountRupiah: Long,
)

data class LookupTransactionDetail(
    val id: String,
    val shortCode: String,
    val customerName: String,
    val subtotalRupiah: Long,
    val discountRupiah: Long,
    val totalRupiah: Long,
    val paymentMethod: String,
    val status: String,
    val receiptPrinted: Boolean,
    val clientCreatedAtIso: String,
    val items: List<LookupTransactionItem>,
)

sealed interface TransactionLookupResult {
    data class Success(val transaction: LookupTransactionDetail) : TransactionLookupResult
    data class Failure(val message: String) : TransactionLookupResult
}

data class ReturnableItemDto(
    val transactionItemId: String,
    val productId: String,
    val originalQuantity: Int,
    val alreadyReturned: Int,
    val returnable: Int,
    val unitPriceRupiah: Long,
)

data class ReturnableResponseDto(
    val transactionId: String,
    val returnState: String,
    val eligible: Boolean,
    val reason: String,
    val items: List<ReturnableItemDto>,
)

sealed interface ReturnableFetchResult {
    data class Success(val data: ReturnableResponseDto) : ReturnableFetchResult
    data class Failure(val message: String) : ReturnableFetchResult
}

/**
 * Fetches server transaction lookup and authoritative returnable item balances.
 */
object PosTransactionsApi {
    suspend fun lookupTransactionByCode(
        baseUrl: String,
        deviceToken: String,
        code: String,
    ): TransactionLookupResult =
        withContext(Dispatchers.IO) {
            val encoded = URLEncoder.encode(code.trim(), Charsets.UTF_8.name())
            val endpoint = "${baseUrl.trimEnd('/')}/v1/pos/transactions/lookup?code=$encoded"
            try {
                val (httpCode, body) = getJson(endpoint, deviceToken)
                val root = JSONObject(body)
                if (httpCode !in 200..299) {
                    return@withContext TransactionLookupResult.Failure(
                        root.optString("message").ifBlank { "Transaksi tidak ditemukan (HTTP $httpCode)." },
                    )
                }
                val data = root.optJSONObject("data")
                    ?: return@withContext TransactionLookupResult.Failure("Respons server tidak lengkap.")
                val itemsArr = data.optJSONArray("items")
                val items =
                    buildList {
                        if (itemsArr != null) {
                            for (i in 0 until itemsArr.length()) {
                                val obj = itemsArr.optJSONObject(i) ?: continue
                                val productObj = obj.optJSONObject("product")
                                add(
                                    LookupTransactionItem(
                                        id = obj.optString("id"),
                                        productId = obj.optString("product_id"),
                                        productName =
                                            obj.optString("product_name").ifBlank {
                                                productObj?.optString("name").orEmpty()
                                            }.ifBlank { "Produk #${obj.optString("product_id").take(6)}" },
                                        quantity = obj.optInt("quantity", 1),
                                        unitPriceRupiah = obj.optDouble("unit_price", 0.0).toLong(),
                                        discountRupiah = obj.optDouble("discount_amount", 0.0).toLong(),
                                    ),
                                )
                            }
                        }
                    }

                TransactionLookupResult.Success(
                    LookupTransactionDetail(
                        id = data.optString("id"),
                        shortCode = data.optString("short_code"),
                        customerName = data.optString("customer_name").ifBlank { "Umum" },
                        subtotalRupiah = data.optDouble("subtotal_amount", 0.0).toLong(),
                        discountRupiah = data.optDouble("discount_amount", 0.0).toLong(),
                        totalRupiah = data.optDouble("total_amount", 0.0).toLong(),
                        paymentMethod = data.optString("payment_method").ifBlank { "CASH" },
                        status = data.optString("status").ifBlank { "COMPLETED" },
                        receiptPrinted = !data.isNull("receipt_printed_at") && data.optString("receipt_printed_at").isNotBlank(),
                        clientCreatedAtIso = data.optString("client_created_at"),
                        items = items,
                    ),
                )
            } catch (_: IOException) {
                TransactionLookupResult.Failure("Server tidak terjangkau. Periksa koneksi jaringan.")
            } catch (e: Exception) {
                TransactionLookupResult.Failure(e.message ?: "Gagal membaca data transaksi.")
            }
        }

    suspend fun fetchReturnableItems(
        baseUrl: String,
        deviceToken: String,
        transactionId: String,
    ): ReturnableFetchResult =
        withContext(Dispatchers.IO) {
            val endpoint = "${baseUrl.trimEnd('/')}/v1/pos/transactions/${transactionId.trim()}/returnable"
            try {
                val (httpCode, body) = getJson(endpoint, deviceToken)
                val root = JSONObject(body)
                if (httpCode !in 200..299) {
                    return@withContext ReturnableFetchResult.Failure(
                        root.optString("message").ifBlank { "Gagal memeriksa sisa retur (HTTP $httpCode)." },
                    )
                }
                val data = root.optJSONObject("data")
                    ?: return@withContext ReturnableFetchResult.Failure("Respons server tidak lengkap.")
                val itemsArr = data.optJSONArray("items")
                val items =
                    buildList {
                        if (itemsArr != null) {
                            for (i in 0 until itemsArr.length()) {
                                val obj = itemsArr.optJSONObject(i) ?: continue
                                add(
                                    ReturnableItemDto(
                                        transactionItemId = obj.optString("transaction_item_id"),
                                        productId = obj.optString("product_id"),
                                        originalQuantity = obj.optInt("original_quantity", 0),
                                        alreadyReturned = obj.optInt("already_returned", 0),
                                        returnable = obj.optInt("returnable", 0),
                                        unitPriceRupiah = obj.optDouble("unit_price", 0.0).toLong(),
                                    ),
                                )
                            }
                        }
                    }

                ReturnableFetchResult.Success(
                    ReturnableResponseDto(
                        transactionId = data.optString("transaction_id"),
                        returnState = data.optString("return_state"),
                        eligible = data.optBoolean("eligible", false),
                        reason = data.optString("reason"),
                        items = items,
                    ),
                )
            } catch (_: IOException) {
                ReturnableFetchResult.Failure("Server tidak terjangkau.")
            } catch (e: Exception) {
                ReturnableFetchResult.Failure(e.message ?: "Gagal membaca sisa retur.")
            }
        }

    private fun getJson(
        endpoint: String,
        deviceToken: String,
    ): Pair<Int, String> {
        val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 8_000
            readTimeout = 10_000
            setRequestProperty("Authorization", "Bearer $deviceToken")
            setRequestProperty("X-POS-Contract-Version", "2")
            setRequestProperty("Accept", "application/json")
        }
        return try {
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            code to body
        } finally {
            conn.disconnect()
        }
    }
}
