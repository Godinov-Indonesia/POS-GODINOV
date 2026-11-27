package id.godinov.pos.data.local

import android.content.Context
import id.godinov.pos.ui.dashboard.formatIso8601Utc
import java.util.UUID
import org.json.JSONObject

object PosSecurityEventType {
    const val KIOSK_EXIT_GRANTED = "KIOSK_EXIT_GRANTED"
    const val KIOSK_EXIT_DENIED = "KIOSK_EXIT_DENIED"
    const val LOGOUT_BLOCKED_ACTIVE_SHIFT = "LOGOUT_BLOCKED_ACTIVE_SHIFT"
    const val OPEN_SHIFT_BLOCKED_STALE_MASTER = "OPEN_SHIFT_BLOCKED_STALE_MASTER"
    const val QTY_DECREASE_ESCALATED = "QTY_DECREASE_ESCALATED_TO_VOID"
    const val RECEIPT_REPRINTED = "RECEIPT_REPRINTED"
    const val VOID_AFTER_PRINT_ATTEMPTED = "VOID_AFTER_PRINT_ATTEMPTED"
    const val PIN_FAILED_THRESHOLD = "PIN_FAILED_THRESHOLD"
    const val SELF_OVERRIDE_REVIEW = "SELF_OVERRIDE_REVIEW_QUEUED"
    const val PENDING_EXPIRED_RECALL = "PENDING_EXPIRED_AUTO_RECALLED"
}

object SecurityEventLogger {
    suspend fun log(
        context: Context,
        eventType: String,
        severity: String = "INFO",
        shiftId: String? = null,
        staffId: String? = null,
        details: Map<String, Any?> = emptyMap(),
        masterDataVersion: Long = 0L,
        reviewStatus: String = "NONE",
    ) {
        val storage = TerminalStorage(context.applicationContext)
        val deviceId = storage.getOrCreateDeviceId()
        val id = UUID.randomUUID().toString()
        val nowMs = System.currentTimeMillis()
        val detailsObj = JSONObject()
        for ((k, v) in details) {
            if (v != null) detailsObj.put(k, v)
        }
        val payload =
            JSONObject()
                .apply {
                    put("id", id)
                    put("device_id", deviceId)
                    if (!shiftId.isNullOrBlank()) put("shift_id", shiftId)
                    if (!staffId.isNullOrBlank()) put("staff_id", staffId)
                    put("event_type", eventType)
                    put("severity", severity)
                    put("review_status", reviewStatus)
                    put("details", detailsObj)
                    put("client_created_at", formatIso8601Utc(nowMs))
                }.toString()

        OutboxSyncWorker.enqueueAndSchedule(
            context = context.applicationContext,
            entityType = OutboxEntityType.SECURITY_EVENT,
            entityId = id,
            payloadJson = payload,
            masterDataVersion = masterDataVersion,
        )
    }
}
