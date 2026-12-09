package id.godinov.pos.data.local

import java.util.Locale
import org.json.JSONException
import org.json.JSONObject

data class PaymentConfigState(
    val dynamicQrisEnabled: Boolean = false,
    val activeProvider: String = "",
    val allowManualQrisFallback: Boolean = true,
) {
    fun toJson(): String =
        JSONObject()
            .apply {
                put("dynamic_qris_enabled", dynamicQrisEnabled)
                put("active_provider", activeProvider)
                put("allow_manual_qris_fallback", allowManualQrisFallback)
            }.toString()

    companion object {
        fun fromJson(raw: String): PaymentConfigState {
            if (raw.isBlank()) return PaymentConfigState()
            return try {
                fromJsonObject(JSONObject(raw))
            } catch (_: JSONException) {
                PaymentConfigState()
            }
        }

        fun fromJsonObject(obj: JSONObject?): PaymentConfigState {
            if (obj == null) return PaymentConfigState()
            val provider =
                when {
                    obj.has("active_provider") && !obj.isNull("active_provider") -> obj.optString("active_provider", "")
                    obj.has("activeProvider") && !obj.isNull("activeProvider") -> obj.optString("activeProvider", "")
                    else -> ""
                }.trim().uppercase(Locale.US)
            return PaymentConfigState(
                dynamicQrisEnabled = optBool(obj, "dynamic_qris_enabled", "dynamicQrisEnabled", false),
                activeProvider = provider,
                allowManualQrisFallback = optBool(obj, "allow_manual_qris_fallback", "allowManualQrisFallback", true),
            )
        }

        private fun optBool(
            obj: JSONObject,
            snake: String,
            camel: String,
            defaultValue: Boolean,
        ): Boolean =
            when {
                obj.has(snake) && !obj.isNull(snake) -> obj.optBoolean(snake, defaultValue)
                obj.has(camel) && !obj.isNull(camel) -> obj.optBoolean(camel, defaultValue)
                else -> defaultValue
            }
    }
}
