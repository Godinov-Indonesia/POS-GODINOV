package id.godinov.pos.ui.dashboard

import id.godinov.pos.data.local.CartLineItem
import id.godinov.pos.data.local.normalizePrefix
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject

data class TenderInput(
    val id: String,
    val sequence: Int,
    val method: String, // CASH | QRIS | DEBIT | CREDIT
    val amountRupiah: Long,
    val traceNumber: String? = null,
    val cardLast4: String? = null,
)

data class TxItemWireInput(
    val id: String,
    val productId: String?,
    val quantity: Int,
    val unitPriceRupiah: Long,
    val discountRupiah: Long = 0L,
    val promoId: String? = null,
    val packageId: String? = null,
    val parentItemId: String? = null,
)

data class TxPromoWireInput(
    val id: String,
    val promoId: String?,
    val packageId: String?,
    val type: String,
    val code: String?,
    val name: String,
    val ruleSnapshotJson: String,
    val discountRupiah: Long,
    val applications: Int,
)

internal fun formatIso8601Utc(epochMs: Long): String {
    val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    sdf.timeZone = TimeZone.getTimeZone("UTC")
    return sdf.format(Date(epochMs))
}

internal fun generateReceiptShortCode(
    transactionId: String,
    nowMs: Long,
    prefix: String = "GNV",
): String {
    val hexTail =
        transactionId
            .replace("-", "")
            .filter { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }
            .takeLast(4)
            .uppercase(Locale.US)
            .padStart(4, '0')
    val dateStamp = SimpleDateFormat("yyMMdd", Locale.US).format(Date(nowMs))
    return "${normalizePrefix(prefix)}-$dateStamp-$hexTail"
}

internal fun buildShiftOpenPayloadJson(
    shiftId: String,
    staffId: String,
    deviceId: String,
    openingBalanceRupiah: Long,
    masterDataVersion: Long,
    openedAtMs: Long,
): String =
    JSONObject()
        .apply {
            put("id", shiftId)
            put("staff_id", staffId)
            put("device_id", deviceId)
            put("opening_balance", openingBalanceRupiah.toDouble())
            put("status", "OPEN")
            put("client_opened_at", formatIso8601Utc(openedAtMs))
            put("master_data_version", masterDataVersion)
        }.toString()

internal fun buildShiftClosePayloadJson(
    shiftId: String,
    staffId: String,
    deviceId: String,
    openingBalanceRupiah: Long,
    openedAtMs: Long,
    closedAtMs: Long,
    declaredCashRupiah: Long,
    declaredEdcRupiah: Long,
    declaredQrisRupiah: Long,
    blindClose: Boolean,
    closedByStaffId: String,
    masterDataVersion: Long,
): String =
    JSONObject()
        .apply {
            put("id", shiftId)
            put("staff_id", staffId)
            put("device_id", deviceId)
            put("opening_balance", openingBalanceRupiah.toDouble())
            put("closing_balance", declaredCashRupiah.toDouble())
            put("declared_cash", declaredCashRupiah.toDouble())
            put("declared_edc_total", declaredEdcRupiah.toDouble())
            put("declared_qris_total", declaredQrisRupiah.toDouble())
            put("blind_close", blindClose)
            put("closed_by", closedByStaffId)
            put("status", "CLOSED")
            put("client_opened_at", formatIso8601Utc(openedAtMs))
            put("client_closed_at", formatIso8601Utc(closedAtMs))
            put("master_data_version", masterDataVersion)
        }.toString()

internal fun buildTransactionPayloadV2Json(
    transactionId: String,
    shiftId: String,
    deviceId: String,
    shortCode: String,
    customerName: String,
    tenders: List<TenderInput>,
    items: List<TxItemWireInput>,
    promos: List<TxPromoWireInput>,
    promoCode: String?,
    subtotalRupiah: Long,
    discountRupiah: Long,
    totalRupiah: Long,
    masterDataVersion: Long,
    status: String = "COMPLETED",
    receiptPrintedAtMs: Long? = null,
    reprintCount: Int = 0,
    voidedBy: String? = null,
    voidReasonCode: String? = null,
    cancelNotes: String = "",
    nowMs: Long,
): String {
    val itemsArray = JSONArray()
    for (item in items) {
        itemsArray.put(
            JSONObject().apply {
                put("id", item.id)
                put("transaction_id", transactionId)
                if (item.productId != null) put("product_id", item.productId)
                put("quantity", item.quantity)
                put("unit_price", item.unitPriceRupiah.toDouble())
                put("discount_amount", item.discountRupiah.toDouble())
                if (item.promoId != null) put("promo_id", item.promoId)
                if (item.packageId != null) put("package_id", item.packageId)
                if (item.parentItemId != null) put("parent_item_id", item.parentItemId)
            },
        )
    }

    val paymentsArray = JSONArray()
    for (t in tenders) {
        paymentsArray.put(
            JSONObject().apply {
                put("id", t.id)
                put("sequence", t.sequence)
                put("method", t.method)
                put("amount", t.amountRupiah.toDouble())
                if (!t.traceNumber.isNullOrBlank()) put("trace_number", t.traceNumber)
                if (!t.cardLast4.isNullOrBlank()) put("card_last4", t.cardLast4)
            },
        )
    }

    val promosArray = JSONArray()
    for (p in promos) {
        promosArray.put(
            JSONObject().apply {
                put("id", p.id)
                if (p.promoId != null) put("promo_id", p.promoId)
                if (p.packageId != null) put("package_id", p.packageId)
                put("type", p.type)
                if (!p.code.isNullOrBlank()) put("code", p.code)
                put("name", p.name)
                put("rule_snapshot", JSONObject(p.ruleSnapshotJson))
                put("discount_amount", p.discountRupiah.toDouble())
                put("applications", p.applications)
            },
        )
    }

    val summaryMethod =
        when {
            tenders.size > 1 -> "SPLIT"
            tenders.size == 1 -> tenders.first().method
            else -> "CASH"
        }

    return JSONObject()
        .apply {
            put("id", transactionId)
            put("shift_id", shiftId)
            put("device_id", deviceId)
            put("short_code", shortCode)
            put("customer_name", customerName)
            put("subtotal_amount", subtotalRupiah.toDouble())
            put("discount_amount", discountRupiah.toDouble())
            put("total_amount", totalRupiah.toDouble())
            if (!promoCode.isNullOrBlank()) put("promo_code", promoCode)
            if (masterDataVersion > 0L) put("master_data_version", masterDataVersion)
            put("payment_method", summaryMethod)
            put("payments", paymentsArray)
            put("status", status)
            put("cancel_notes", cancelNotes)
            put("reprint_count", reprintCount)
            if (receiptPrintedAtMs != null) put("receipt_printed_at", formatIso8601Utc(receiptPrintedAtMs))
            if (voidedBy != null) {
                put("voided_by", voidedBy)
                put("voided_at", formatIso8601Utc(nowMs))
            }
            if (voidReasonCode != null) put("void_reason_code", voidReasonCode)
            put("client_created_at", formatIso8601Utc(nowMs))
            put("items", itemsArray)
            if (promosArray.length() > 0) put("promos", promosArray)
        }.toString()
}

internal fun buildVoidLogPayloadJson(
    voidLogId: String,
    shiftId: String,
    deviceId: String,
    staffId: String,
    authorizedBy: String?,
    scope: String, // CART_LINE | HELD_ORDER | TRANSACTION
    transactionId: String? = null,
    heldCartId: String? = null,
    productId: String? = null,
    qtyBefore: Int,
    qtyAfter: Int,
    valueAmountRupiah: Long,
    reasonCode: String,
    reasonNotes: String = "",
    itemsSnapshot: List<CartLineItem> = emptyList(),
    reviewStatus: String = "NONE",
    nowMs: Long,
): String {
    val snapArr = JSONArray()
    for (it in itemsSnapshot) {
        snapArr.put(
            JSONObject().apply {
                put("product_id", it.productId)
                put("product_name", it.productName)
                put("quantity", it.quantity)
                put("unit_price", it.unitPriceRupiah.toDouble())
            },
        )
    }
    return JSONObject()
        .apply {
            put("id", voidLogId)
            put("shift_id", shiftId)
            put("device_id", deviceId)
            put("staff_id", staffId)
            if (!authorizedBy.isNullOrBlank()) put("authorized_by", authorizedBy)
            put("scope", scope)
            if (!transactionId.isNullOrBlank()) put("transaction_id", transactionId)
            if (!heldCartId.isNullOrBlank()) put("held_cart_id", heldCartId)
            if (!productId.isNullOrBlank()) put("product_id", productId)
            put("quantity_before", qtyBefore)
            put("quantity_after", qtyAfter)
            put("value_amount", valueAmountRupiah.toDouble())
            put("reason_code", reasonCode)
            put("reason_notes", reasonNotes)
            put("review_status", reviewStatus)
            put("receipt_printed", false)
            if (snapArr.length() > 0) put("items_snapshot", snapArr)
            put("client_created_at", formatIso8601Utc(nowMs))
        }.toString()
}

internal fun buildWastePayloadV2Json(
    wasteId: String,
    shiftId: String,
    deviceId: String,
    staffId: String,
    productId: String,
    quantity: Int,
    reasonCode: String,
    reason: String,
    nowMs: Long,
): String =
    JSONObject()
        .apply {
            put("id", wasteId)
            put("shift_id", shiftId)
            put("device_id", deviceId)
            put("staff_id", staffId)
            put("product_id", productId)
            put("quantity", quantity)
            put("reason_code", reasonCode)
            put("reason", reason)
            put("receipt_printed", false)
            put("client_created_at", formatIso8601Utc(nowMs))
        }.toString()

internal fun buildReturnPayloadJson(
    returnId: String,
    originalTransactionId: String,
    shiftId: String,
    deviceId: String,
    staffId: String,
    authorizedBy: String?,
    returnType: String, // FULL | PARTIAL
    refundMethod: String, // CASH | CARD_REVERSAL | QRIS_REVERSAL | EXCHANGE | STORE_CREDIT
    refundAmountRupiah: Long,
    reasonCode: String,
    reasonNotes: String,
    shortCode: String,
    items: List<ReturnItemInput>,
    receiptPrinted: Boolean = false,
    reviewStatus: String = "NONE",
    nowMs: Long,
): String {
    val itemsArr = JSONArray()
    for (it in items) {
        itemsArr.put(
            JSONObject().apply {
                put("id", it.id)
                put("transaction_item_id", it.transactionItemId)
                put("product_id", it.productId)
                put("quantity", it.quantity)
                put("unit_price", it.unitPriceRupiah.toDouble())
                put("restock", it.restock)
                if (!it.restock && !it.wasteReasonCode.isNullOrBlank()) {
                    put("waste_reason_code", it.wasteReasonCode)
                }
            },
        )
    }
    return JSONObject()
        .apply {
            put("id", returnId)
            put("original_transaction_id", originalTransactionId)
            put("shift_id", shiftId)
            put("device_id", deviceId)
            put("staff_id", staffId)
            if (!authorizedBy.isNullOrBlank()) put("authorized_by", authorizedBy)
            put("return_type", returnType)
            put("refund_method", refundMethod)
            put("refund_amount", refundAmountRupiah.toDouble())
            put("reason_code", reasonCode)
            put("reason_notes", reasonNotes)
            put("receipt_printed", receiptPrinted)
            put("review_status", reviewStatus)
            if (receiptPrinted) put("receipt_printed_at", formatIso8601Utc(nowMs))
            put("short_code", shortCode)
            put("client_created_at", formatIso8601Utc(nowMs))
            put("items", itemsArr)
        }.toString()
}

data class ReturnItemInput(
    val id: String,
    val transactionItemId: String,
    val productId: String,
    val quantity: Int,
    val unitPriceRupiah: Long,
    val restock: Boolean,
    val wasteReasonCode: String? = null,
)

internal fun formatRupiahNumber(number: Long): String =
    NumberFormat.getIntegerInstance(Locale.GERMANY).format(number)
