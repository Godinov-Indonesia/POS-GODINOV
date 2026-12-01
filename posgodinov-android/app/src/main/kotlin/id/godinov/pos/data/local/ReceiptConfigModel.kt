package id.godinov.pos.data.local

import java.util.Locale
import org.json.JSONException
import org.json.JSONObject

enum class ReceiptHeaderAlignment {
    CENTER,
    LEFT,
    ;

    companion object {
        fun fromRaw(raw: String?): ReceiptHeaderAlignment =
            when (raw?.trim()?.uppercase(Locale.US)) {
                "LEFT" -> LEFT
                else -> CENTER
            }
    }
}

enum class ReceiptSeparatorStyle {
    DASHED,
    DOTTED,
    EQUALS,
    CLEAN,
    ;

    companion object {
        fun fromRaw(raw: String?): ReceiptSeparatorStyle =
            when (raw?.trim()?.uppercase(Locale.US)) {
                "DOTTED" -> DOTTED
                "EQUALS" -> EQUALS
                "CLEAN" -> CLEAN
                else -> DASHED
            }
    }
}

/** Normalizes a receipt short-code prefix to 2-6 uppercase A-Z0-9 characters, defaulting to GNV. */
fun normalizePrefix(raw: String): String {
    val cleaned = raw.trim().uppercase(Locale.US).filter { it in 'A'..'Z' || it in '0'..'9' }
    return if (cleaned.length < 2) "GNV" else cleaned.take(6)
}

data class ReceiptConfigState(
    val prefix: String = "GNV",
    val isCustomEnabled: Boolean = false,
    val showWatermark: Boolean = true,
    val logoUrl: String? = null,
    val showLogo: Boolean = false,
    val headerTitle: String = "",
    val headerSubtitle: String = "",
    val showAddress: Boolean = true,
    val phoneOverride: String = "",
    val headerNote: String = "",
    val headerAlignment: ReceiptHeaderAlignment = ReceiptHeaderAlignment.CENTER,
    val separatorStyle: ReceiptSeparatorStyle = ReceiptSeparatorStyle.DASHED,
    val showCashier: Boolean = true,
    val showCustomer: Boolean = true,
    val showItemNotes: Boolean = true,
    val showDiscountBreakdown: Boolean = true,
    val showPaymentDetail: Boolean = true,
    val showQrCode: Boolean = true,
    val footerText: String = DEFAULT_FOOTER_TEXT,
) {
    fun toJson(): String =
        JSONObject()
            .apply {
                put("prefix", normalizePrefix(prefix))
                put("is_custom_enabled", isCustomEnabled)
                put("show_watermark", showWatermark)
                put("logo_url", logoUrl?.takeIf { it.isNotBlank() } ?: JSONObject.NULL)
                put("show_logo", showLogo)
                put("header_title", headerTitle)
                put("header_subtitle", headerSubtitle)
                put("show_address", showAddress)
                put("phone_override", phoneOverride)
                put("header_note", headerNote)
                put("header_alignment", headerAlignment.name)
                put("separator_style", separatorStyle.name)
                put("show_cashier", showCashier)
                put("show_customer", showCustomer)
                put("show_item_notes", showItemNotes)
                put("show_discount_breakdown", showDiscountBreakdown)
                put("show_payment_detail", showPaymentDetail)
                put("show_qr_code", showQrCode)
                put("footer_text", footerText)
            }.toString()

    companion object {
        const val DEFAULT_FOOTER_TEXT = "Terima kasih atas kunjungan Anda!"

        fun fromJson(raw: String): ReceiptConfigState {
            if (raw.isBlank()) return ReceiptConfigState()
            return try {
                fromJsonObject(JSONObject(raw))
            } catch (_: JSONException) {
                ReceiptConfigState()
            }
        }

        fun fromJsonObject(obj: JSONObject?): ReceiptConfigState {
            if (obj == null) return ReceiptConfigState()
            val tpl = obj.optJSONObject("template") ?: obj
            val rawPrefix =
                optStr(obj, "prefix", "prefix", "")
                    .ifBlank { optStr(obj, "receipt_prefix", "receiptPrefix", "") }
                    .ifBlank { optStr(tpl, "prefix", "prefix", "GNV") }
            val rawLogo = optStr(tpl, "logo_url", "logoUrl", "").trim()
            return ReceiptConfigState(
                prefix = normalizePrefix(rawPrefix),
                isCustomEnabled =
                    optFirstBool(
                        false,
                        obj to "is_custom_enabled",
                        obj to "isCustomEnabled",
                        obj to "can_customize_receipt",
                        tpl to "is_custom_enabled",
                        tpl to "isCustomEnabled",
                    ),
                showWatermark =
                    optFirstBool(
                        true,
                        obj to "show_watermark",
                        obj to "showWatermark",
                        obj to "effective_show_watermark",
                        tpl to "show_watermark",
                        tpl to "showWatermark",
                    ),
                logoUrl = rawLogo.takeIf { it.isNotBlank() },
                showLogo = optBool(tpl, "show_logo", "showLogo", false),
                headerTitle = optStr(tpl, "header_title", "headerTitle", "").trim(),
                headerSubtitle = optStr(tpl, "header_subtitle", "headerSubtitle", "").trim(),
                showAddress = optBool(tpl, "show_address", "showAddress", true),
                phoneOverride = optStr(tpl, "phone_override", "phoneOverride", "").trim(),
                headerNote = optStr(tpl, "header_note", "headerNote", "").trim(),
                headerAlignment = ReceiptHeaderAlignment.fromRaw(optStr(tpl, "header_alignment", "headerAlignment", "CENTER")),
                separatorStyle = ReceiptSeparatorStyle.fromRaw(optStr(tpl, "separator_style", "separatorStyle", "DASHED")),
                showCashier = optBool(tpl, "show_cashier", "showCashier", true),
                showCustomer = optBool(tpl, "show_customer", "showCustomer", true),
                showItemNotes = optBool(tpl, "show_item_notes", "showItemNotes", true),
                showDiscountBreakdown = optBool(tpl, "show_discount_breakdown", "showDiscountBreakdown", true),
                showPaymentDetail = optBool(tpl, "show_payment_detail", "showPaymentDetail", true),
                showQrCode = optBool(tpl, "show_qr_code", "showQrCode", true),
                footerText = optStr(tpl, "footer_text", "footerText", DEFAULT_FOOTER_TEXT).trim().ifBlank { DEFAULT_FOOTER_TEXT },
            )
        }

        private fun optFirstBool(defaultValue: Boolean, vararg candidates: Pair<JSONObject, String>): Boolean {
            for ((target, key) in candidates) {
                if (target.has(key) && !target.isNull(key)) {
                    return target.optBoolean(key, defaultValue)
                }
            }
            return defaultValue
        }

        private fun optStr(obj: JSONObject, snake: String, camel: String, defaultValue: String): String =
            when {
                obj.has(snake) && !obj.isNull(snake) -> obj.optString(snake, defaultValue)
                obj.has(camel) && !obj.isNull(camel) -> obj.optString(camel, defaultValue)
                else -> defaultValue
            }

        private fun optBool(obj: JSONObject, snake: String, camel: String, defaultValue: Boolean): Boolean =
            when {
                obj.has(snake) && !obj.isNull(snake) -> obj.optBoolean(snake, defaultValue)
                obj.has(camel) && !obj.isNull(camel) -> obj.optBoolean(camel, defaultValue)
                else -> defaultValue
            }
    }
}
