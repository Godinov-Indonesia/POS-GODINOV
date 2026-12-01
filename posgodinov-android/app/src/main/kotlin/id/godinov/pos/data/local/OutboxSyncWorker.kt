package id.godinov.pos.data.local

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import id.godinov.pos.BuildConfig
import id.godinov.pos.data.network.OutboxPushResult
import id.godinov.pos.data.network.isCurrentlyOnline
import id.godinov.pos.data.network.pushOutboxBatch
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

internal enum class FlushOutcome {
    SUCCESS,
    RETRY,
    PERMANENT_FAILURE,
}

/**
 * Crash-resilient sync engine & WorkManager worker that drains encrypted [OutboxItemEntity] batches
 * immediately when online and keeps them stacked in Room while offline.
 */
class OutboxSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters,
) : CoroutineWorker(appContext, workerParams) {
    override suspend fun doWork(): Result =
        when (flushPendingNow(applicationContext)) {
            FlushOutcome.SUCCESS -> Result.success()
            FlushOutcome.RETRY -> Result.retry()
            FlushOutcome.PERMANENT_FAILURE -> Result.failure()
        }

    companion object {
        private const val BATCH_SIZE = 50
        private const val UNIQUE_ONE_TIME_WORK = "godinov_pos_outbox_immediate_sync"
        private const val UNIQUE_PERIODIC_WORK = "godinov_pos_outbox_periodic_sync"
        private val flushMutex = Mutex()

        private fun connectedConstraints(): Constraints =
            Constraints
                .Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

        internal suspend fun flushPendingNow(context: Context): FlushOutcome =
            withContext(Dispatchers.IO) {
                flushMutex.withLock {
                    val appCtx = context.applicationContext
                    val storage = TerminalStorage(appCtx)
                    val terminal = storage.loadState().terminal ?: return@withLock FlushOutcome.SUCCESS
                    if (!isCurrentlyOnline(appCtx)) {
                        return@withLock FlushOutcome.RETRY
                    }
                    val deviceId = storage.getOrCreateDeviceId()
                    val outboxDao = PosDatabase.getInstance(appCtx).outboxDao()

                    outboxDao.recoverInterruptedSyncing(System.currentTimeMillis())

                    var shouldRetryLater = false
                    var hasPermanentFailure = false
                    while (true) {
                        val batch = outboxDao.getPendingBatch(limit = BATCH_SIZE)
                        if (batch.isEmpty()) break

                        val batchIds = batch.map { it.id }
                        val startedMs = System.currentTimeMillis()
                        outboxDao.markSyncing(batchIds, startedMs)

                        val bodyJson = buildSyncUpV2Body(deviceId, batch)
                        when (val push = pushOutboxBatch(BuildConfig.API_BASE_URL, terminal.deviceToken, bodyJson)) {
                            is OutboxPushResult.Success -> {
                                val nowMs = System.currentTimeMillis()
                                val failedPairs = HashSet<String>(push.errors.size)
                                val retryableIds = ArrayList<Long>()

                                for (err in push.errors) {
                                    val normalizedType = normalizeServerEntityType(err.entity)
                                    failedPairs.add("$normalizedType|${err.id}")
                                    if (err.retryable) {
                                        batch
                                            .firstOrNull { it.entityType == normalizedType && it.entityId == err.id }
                                            ?.let { retryableIds.add(it.id) }
                                    } else {
                                        hasPermanentFailure = true
                                        outboxDao.markPermanentFailure(
                                            entityType = normalizedType,
                                            entityId = err.id,
                                            errorCode = err.code,
                                            errorMessage = err.message,
                                            nowMs = nowMs,
                                        )
                                    }
                                }

                                if (retryableIds.isNotEmpty()) {
                                    outboxDao.markRetryableFailure(retryableIds, "Menunggu percobaan ulang server.", nowMs)
                                    shouldRetryLater = true
                                }

                                val syncedIds =
                                    batch
                                        .filterNot { failedPairs.contains("${it.entityType}|${it.entityId}") }
                                        .map { it.id }
                                if (syncedIds.isNotEmpty()) {
                                    outboxDao.deleteByIds(syncedIds)
                                }
                                if (shouldRetryLater) break
                            }

                            is OutboxPushResult.Rejected -> {
                                val nowMs = System.currentTimeMillis()
                                val message = push.serverMessage ?: "Ditolak server (HTTP ${push.httpCode})."
                                if (push.retryable) {
                                    outboxDao.markRetryableFailure(batchIds, message, nowMs)
                                    return@withLock FlushOutcome.RETRY
                                }
                                outboxDao.markBatchPermanentFailure(
                                    ids = batchIds,
                                    errorCode = "HTTP_${push.httpCode}",
                                    errorMessage = message,
                                    nowMs = nowMs,
                                )
                                return@withLock FlushOutcome.PERMANENT_FAILURE
                            }

                            OutboxPushResult.Unreachable -> {
                                outboxDao.markRetryableFailure(
                                    batchIds,
                                    "Jaringan belum tersedia.",
                                    System.currentTimeMillis(),
                                )
                                return@withLock FlushOutcome.RETRY
                            }
                        }
                    }

                    when {
                        shouldRetryLater -> FlushOutcome.RETRY
                        hasPermanentFailure -> FlushOutcome.PERMANENT_FAILURE
                        else -> FlushOutcome.SUCCESS
                    }
                }
            }

        /** Writes an entity into encrypted Room first, flushes immediately if online, or stacks offline. */
        internal suspend fun enqueueAndSchedule(
            context: Context,
            entityType: String,
            entityId: String,
            payloadJson: String,
            masterDataVersion: Long,
        ): FlushOutcome {
            val nowMs = System.currentTimeMillis()
            withContext(Dispatchers.IO) {
                PosDatabase
                    .getInstance(context)
                    .outboxDao()
                    .enqueue(
                        OutboxItemEntity(
                            entityType = entityType,
                            entityId = entityId,
                            payloadJson = payloadJson,
                            masterDataVersion = masterDataVersion,
                            createdAtEpochMs = nowMs,
                            updatedAtEpochMs = nowMs,
                        ),
                    )
            }
            return if (isCurrentlyOnline(context)) {
                val outcome = flushPendingNow(context)
                if (outcome == FlushOutcome.RETRY) {
                    triggerImmediateSync(context)
                }
                outcome
            } else {
                triggerImmediateSync(context)
                FlushOutcome.RETRY
            }
        }

        fun triggerImmediateSync(context: Context) {
            val request =
                OneTimeWorkRequestBuilder<OutboxSyncWorker>()
                    .setConstraints(connectedConstraints())
                    .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15L, TimeUnit.SECONDS)
                    .build()
            WorkManager
                .getInstance(context.applicationContext)
                .enqueueUniqueWork(UNIQUE_ONE_TIME_WORK, ExistingWorkPolicy.REPLACE, request)
        }

        fun ensurePeriodicSyncScheduled(context: Context) {
            val request =
                PeriodicWorkRequestBuilder<OutboxSyncWorker>(15L, TimeUnit.MINUTES)
                    .setConstraints(connectedConstraints())
                    .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30L, TimeUnit.SECONDS)
                    .build()
            WorkManager
                .getInstance(context.applicationContext)
                .enqueueUniquePeriodicWork(UNIQUE_PERIODIC_WORK, ExistingPeriodicWorkPolicy.KEEP, request)
        }

        private fun buildSyncUpV2Body(
            deviceId: String,
            batch: List<OutboxItemEntity>,
        ): String {
            val shifts = JSONArray()
            val transactions = JSONArray()
            val wastes = JSONArray()
            val returns = JSONArray()
            val voidLogs = JSONArray()
            val securityEvents = JSONArray()
            var maxMasterVersion = 0L

            for (item in batch) {
                if (item.masterDataVersion > maxMasterVersion) {
                    maxMasterVersion = item.masterDataVersion
                }
                val parsed = parseJsonPayload(item.payloadJson) ?: continue
                when (item.entityType) {
                    OutboxEntityType.SHIFT -> shifts.put(parsed)
                    OutboxEntityType.TRANSACTION -> transactions.put(parsed)
                    OutboxEntityType.WASTE -> wastes.put(parsed)
                    OutboxEntityType.RETURN -> returns.put(parsed)
                    OutboxEntityType.VOID_LOG -> voidLogs.put(parsed)
                    OutboxEntityType.SECURITY_EVENT -> securityEvents.put(parsed)
                }
            }

            return JSONObject()
                .apply {
                    put("device_id", deviceId)
                    put("shifts", shifts)
                    put("transactions", transactions)
                    put("wastes", wastes)
                    put("returns", returns)
                    put("void_logs", voidLogs)
                    put("security_events", securityEvents)
                    if (maxMasterVersion > 0L) {
                        put("master_data_version", maxMasterVersion)
                    }
                }.toString()
        }

        private fun parseJsonPayload(raw: String): JSONObject? =
            try {
                JSONObject(raw)
            } catch (_: JSONException) {
                null
            }

        private fun normalizeServerEntityType(raw: String): String =
            when (raw.trim().uppercase()) {
                "SHIFT", "SHIFTS" -> OutboxEntityType.SHIFT
                "TRANSACTION", "TRANSACTIONS" -> OutboxEntityType.TRANSACTION
                "WASTE", "WASTES" -> OutboxEntityType.WASTE
                "RETURN", "RETURNS" -> OutboxEntityType.RETURN
                "VOID_LOG", "VOID_LOGS" -> OutboxEntityType.VOID_LOG
                "SECURITY_EVENT", "SECURITY_EVENTS" -> OutboxEntityType.SECURITY_EVENT
                else -> raw.trim().uppercase()
            }
    }
}
