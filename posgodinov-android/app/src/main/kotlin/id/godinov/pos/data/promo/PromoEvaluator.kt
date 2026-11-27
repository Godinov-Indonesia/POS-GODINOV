package id.godinov.pos.data.promo

import id.godinov.pos.data.local.ProductEntity
import id.godinov.pos.data.local.PromoEntity
import id.godinov.pos.data.local.PromoProductEntity
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import kotlin.math.min
import kotlin.math.roundToLong
import org.json.JSONObject

data class PromoEvalCartLine(
    val lineId: String,
    val productId: String?,
    val categoryId: String?,
    val unitPriceRupiah: Long,
    val quantity: Int,
    val packageId: String? = null,
)

data class AppliedPromoSummary(
    val promoId: String,
    val type: String,
    val code: String?,
    val name: String,
    val ruleSnapshotJson: String,
    val discountRupiah: Long,
    val applications: Int,
)

data class PromoEvaluationResult(
    val appliedPromos: List<AppliedPromoSummary> = emptyList(),
    val totalPromoDiscountRupiah: Long = 0L,
    val appliedCode: String? = null,
    val codeError: String? = null,
)

/**
 * Pure Kotlin POS promo evaluator mirroring backend `promo_engine.go` for all 6 promo types
 * (`CODE`, `MIN_QTY`, `BUY_X_GET_Y`, `COMBO`, `PRODUCT_DISCOUNT`, `CATEGORY_DISCOUNT`)
 * with WIB schedule, bitmask weekday, quota, and `maxApplications` checks.
 */
object PromoEvaluator {
    private val WIB_TZ: TimeZone = TimeZone.getTimeZone("Asia/Jakarta")

    fun evaluate(
        cartLines: List<PromoEvalCartLine>,
        promos: List<PromoEntity>,
        promoProducts: List<PromoProductEntity>,
        productsById: Map<String, ProductEntity>,
        enteredCode: String?,
        nowEpochMs: Long = System.currentTimeMillis(),
    ): PromoEvaluationResult {
        if (cartLines.isEmpty()) {
            return PromoEvaluationResult()
        }

        val targetsByPromo = promoProducts.groupBy { it.promoId }
        val sortedPromos = promos.sortedByDescending { it.priority }
        val applied = ArrayList<AppliedPromoSummary>()
        var totalDiscount = 0L
        val nonPackageSubtotal =
            cartLines.filter { it.packageId == null }.sumOf { it.unitPriceRupiah * it.quantity }
        val totalSubtotal = cartLines.sumOf { it.unitPriceRupiah * it.quantity }
        val discountedProductIds = HashSet<String>()

        // 1. Evaluate non-CODE automatic promos in priority order
        for (promo in sortedPromos) {
            if (promo.type == "CODE") continue
            if (!isPromoEligibleNow(promo, nowEpochMs)) continue

            val targets = targetsByPromo[promo.id].orEmpty()
            val (disc, apps, affectedProducts) =
                evaluateAutoPromo(promo, targets, cartLines, productsById)
            if (disc > 0L && apps > 0) {
                applied.add(
                    AppliedPromoSummary(
                        promoId = promo.id,
                        type = promo.type,
                        code = promo.code,
                        name = promo.name,
                        ruleSnapshotJson = promo.ruleJson,
                        discountRupiah = disc,
                        applications = apps,
                    ),
                )
                totalDiscount += disc
                discountedProductIds.addAll(affectedProducts)
            }
        }

        // 2. Evaluate entered voucher CODE (if provided)
        val cleanCode = enteredCode?.trim()?.takeIf { it.isNotEmpty() }
        var matchedCode: String? = null
        var codeError: String? = null

        if (cleanCode != null) {
            val codePromo =
                sortedPromos.firstOrNull { p ->
                    p.type == "CODE" && p.code?.trim().equals(cleanCode, ignoreCase = true)
                }
            when {
                codePromo == null -> {
                    codeError = "Kode promo \"$cleanCode\" tidak ditemukan."
                }
                codePromo.quota != null && codePromo.usedCount >= codePromo.quota -> {
                    codeError = "Kuota promo \"${codePromo.code}\" sudah habis."
                }
                !isScheduleActive(
                    codePromo.startAtIso,
                    codePromo.endAtIso,
                    codePromo.activeDays,
                    codePromo.startTime,
                    codePromo.endTime,
                    nowEpochMs,
                ) -> {
                    codeError = "Promo \"${codePromo.code}\" sedang di luar jadwal aktif."
                }
                else -> {
                    val (disc, apps, err) =
                        evalCodePromo(
                            promo = codePromo,
                            cartLines = cartLines,
                            autoDiscountTotal = totalDiscount,
                            discountedProductIds = discountedProductIds,
                        )
                    if (err != null) {
                        codeError = err
                    } else if (disc > 0L) {
                        matchedCode = codePromo.code ?: cleanCode
                        applied.add(
                            AppliedPromoSummary(
                                promoId = codePromo.id,
                                type = codePromo.type,
                                code = matchedCode,
                                name = codePromo.name,
                                ruleSnapshotJson = codePromo.ruleJson,
                                discountRupiah = disc,
                                applications = apps,
                            ),
                        )
                        totalDiscount += disc
                    }
                }
            }
        }

        val cappedTotal =
            if (nonPackageSubtotal > 0L) totalDiscount.coerceIn(0L, totalSubtotal)
            else totalDiscount.coerceIn(0L, totalSubtotal)

        return PromoEvaluationResult(
            appliedPromos = applied,
            totalPromoDiscountRupiah = cappedTotal,
            appliedCode = matchedCode,
            codeError = codeError,
        )
    }

    private fun isPromoEligibleNow(promo: PromoEntity, nowMs: Long): Boolean {
        if (promo.quota != null && promo.usedCount >= promo.quota) return false
        return isScheduleActive(
            promo.startAtIso,
            promo.endAtIso,
            promo.activeDays,
            promo.startTime,
            promo.endTime,
            nowMs,
        )
    }

    internal fun isScheduleActive(
        startAtIso: String,
        endAtIso: String?,
        activeDays: Int,
        startTime: String?,
        endTime: String?,
        nowMs: Long,
    ): Boolean {
        val startMs = parseIsoTimestampMs(startAtIso) ?: return true
        if (nowMs < startMs) return false
        if (!endAtIso.isNullOrBlank()) {
            val endMs = parseIsoTimestampMs(endAtIso)
            if (endMs != null && nowMs > endMs) return false
        }

        val cal = Calendar.getInstance(WIB_TZ).apply { timeInMillis = nowMs }
        // Calendar.DAY_OF_WEEK: Sun=1, Mon=2..Sat=7 -> Mon=0..Sun=6
        val dayBitIndex = (cal.get(Calendar.DAY_OF_WEEK) - Calendar.MONDAY + 7) % 7
        val dayMask = 1 shl dayBitIndex
        if (activeDays > 0 && (activeDays and dayMask) == 0) return false

        if (!startTime.isNullOrBlank() && !endTime.isNullOrBlank()) {
            val startMin = parseClockMinutes(startTime) ?: return true
            val endMin = parseClockMinutes(endTime) ?: return true
            val curMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
            val inside =
                if (startMin <= endMin) {
                    curMin in startMin..endMin
                } else {
                    curMin >= startMin || curMin <= endMin
                }
            if (!inside) return false
        }
        return true
    }

    private fun evaluateAutoPromo(
        promo: PromoEntity,
        targets: List<PromoProductEntity>,
        cartLines: List<PromoEvalCartLine>,
        productsById: Map<String, ProductEntity>,
    ): Triple<Long, Int, Set<String>> {
        val ruleObj = runCatching { JSONObject(promo.ruleJson) }.getOrNull() ?: return Triple(0L, 0, emptySet())
        val eligibleLines = cartLines.filter { it.packageId == null && it.productId != null && it.quantity > 0 }
        if (eligibleLines.isEmpty()) return Triple(0L, 0, emptySet())

        return when (promo.type) {
            "PRODUCT_DISCOUNT", "CATEGORY_DISCOUNT", "MIN_QTY" -> {
                val minQty = if (promo.type == "MIN_QTY") ruleObj.optInt("min_qty", 1).coerceAtLeast(1) else 1
                val rewardObj = ruleObj.optJSONObject("reward") ?: return Triple(0L, 0, emptySet())
                val triggers = targets.filter { it.role == "TRIGGER" }
                if (triggers.isEmpty()) return Triple(0L, 0, emptySet())

                val unitPrices = ArrayList<Long>()
                val touchedProducts = HashSet<String>()
                for (line in eligibleLines) {
                    if (lineMatchesTargets(line, triggers, productsById)) {
                        repeat(line.quantity) { unitPrices.add(line.unitPriceRupiah) }
                        line.productId?.let { touchedProducts.add(it) }
                    }
                }
                if (unitPrices.size < minQty) return Triple(0L, 0, emptySet())

                var limitUnits = unitPrices.size
                val maxApps = promo.maxApplications
                if (maxApps != null && maxApps > 0) {
                    val maxUnits = if (minQty > 1) maxApps * minQty else maxApps
                    if (maxUnits < limitUnits) limitUnits = maxUnits
                }
                var disc = 0.0
                for (i in 0 until limitUnits) {
                    disc += rewardDiscountPerUnit(rewardObj, unitPrices[i].toDouble())
                }
                val rounded = disc.roundToLong().coerceAtLeast(0L)
                if (rounded <= 0L) return Triple(0L, 0, emptySet())
                val apps = if (minQty > 1) (limitUnits / minQty).coerceAtLeast(1) else limitUnits
                Triple(rounded, apps, touchedProducts)
            }

            "BUY_X_GET_Y" -> {
                val buyQty = ruleObj.optInt("buy_qty", 0)
                val getQty = ruleObj.optInt("get_qty", 0)
                val rewardObj = ruleObj.optJSONObject("reward") ?: return Triple(0L, 0, emptySet())
                if (buyQty < 1 || getQty < 1) return Triple(0L, 0, emptySet())

                val triggers = targets.filter { it.role == "TRIGGER" }
                val rewards = targets.filter { it.role == "REWARD" }
                if (triggers.isEmpty()) return Triple(0L, 0, emptySet())

                val sameTarget = rewards.isEmpty()
                var triggerQty = 0
                val rewardPrices = ArrayList<Long>()
                val touchedProducts = HashSet<String>()

                for (line in eligibleLines) {
                    if (lineMatchesTargets(line, triggers, productsById)) {
                        triggerQty += line.quantity
                        line.productId?.let { touchedProducts.add(it) }
                        if (sameTarget) {
                            repeat(line.quantity) { rewardPrices.add(line.unitPriceRupiah) }
                        }
                    }
                    if (!sameTarget && lineMatchesTargets(line, rewards, productsById)) {
                        line.productId?.let { touchedProducts.add(it) }
                        repeat(line.quantity) { rewardPrices.add(line.unitPriceRupiah) }
                    }
                }

                var sets =
                    if (sameTarget) {
                        triggerQty / (buyQty + getQty)
                    } else {
                        min(triggerQty / buyQty, rewardPrices.size / getQty)
                    }
                val maxApps = promo.maxApplications
                if (maxApps != null && maxApps > 0 && sets > maxApps) sets = maxApps
                if (sets <= 0 || rewardPrices.isEmpty()) return Triple(0L, 0, emptySet())

                rewardPrices.sort()
                val rewardCount = min(sets * getQty, rewardPrices.size)
                var disc = 0.0
                for (i in 0 until rewardCount) {
                    disc += rewardDiscountPerUnit(rewardObj, rewardPrices[i].toDouble())
                }
                val rounded = disc.roundToLong().coerceAtLeast(0L)
                if (rounded <= 0L) Triple(0L, 0, emptySet()) else Triple(rounded, sets, touchedProducts)
            }

            "COMBO" -> {
                val rewardObj = ruleObj.optJSONObject("reward") ?: return Triple(0L, 0, emptySet())
                val triggers = targets.filter { it.role == "TRIGGER" }
                if (triggers.isEmpty()) return Triple(0L, 0, emptySet())

                var sets = -1
                var comboBasePrice = 0.0
                val touchedProducts = HashSet<String>()

                for (trig in triggers) {
                    val reqQty = trig.qty.coerceAtLeast(1)
                    var matchedQty = 0
                    var unitSum = 0.0
                    for (line in eligibleLines) {
                        if (lineMatchesTarget(line, trig, productsById)) {
                            matchedQty += line.quantity
                            unitSum += line.quantity.toDouble() * line.unitPriceRupiah.toDouble()
                            line.productId?.let { touchedProducts.add(it) }
                        }
                    }
                    val possible = matchedQty / reqQty
                    if (possible <= 0) return Triple(0L, 0, emptySet())
                    if (sets == -1 || possible < sets) sets = possible
                    comboBasePrice += (unitSum / matchedQty.toDouble()) * reqQty.toDouble()
                }

                val maxApps = promo.maxApplications
                if (maxApps != null && maxApps > 0 && sets > maxApps) sets = maxApps
                if (sets <= 0 || comboBasePrice <= 0.0) return Triple(0L, 0, emptySet())

                val rounded = (rewardDiscountPerUnit(rewardObj, comboBasePrice) * sets).roundToLong().coerceAtLeast(0L)
                if (rounded <= 0L) Triple(0L, 0, emptySet()) else Triple(rounded, sets, touchedProducts)
            }

            else -> Triple(0L, 0, emptySet())
        }
    }

    private fun evalCodePromo(
        promo: PromoEntity,
        cartLines: List<PromoEvalCartLine>,
        autoDiscountTotal: Long,
        discountedProductIds: Set<String>,
    ): Triple<Long, Int, String?> {
        val ruleObj = runCatching { JSONObject(promo.ruleJson) }.getOrNull()
            ?: return Triple(0L, 0, "Format aturan promo tidak valid.")
        val discountType = ruleObj.optString("discount_type")
        val value = ruleObj.optDouble("value", 0.0)
        val hasMaxDiscount = !ruleObj.isNull("max_discount")
        val maxDiscount = if (hasMaxDiscount) ruleObj.optDouble("max_discount", 0.0) else 0.0
        val hasMinPurchase = !ruleObj.isNull("min_purchase")
        val minPurchase = if (hasMinPurchase) ruleObj.optDouble("min_purchase", 0.0) else 0.0
        val excludePackages = ruleObj.optBoolean("exclude_packages", false)
        val excludeDiscounted = ruleObj.optBoolean("exclude_discounted_items", false)

        var eligibleSubtotal = 0.0
        for (line in cartLines) {
            if (excludePackages && line.packageId != null) continue
            if (excludeDiscounted && line.productId != null && discountedProductIds.contains(line.productId)) continue
            eligibleSubtotal += line.quantity.toDouble() * line.unitPriceRupiah.toDouble()
        }
        if (!excludeDiscounted) {
            eligibleSubtotal = (eligibleSubtotal - autoDiscountTotal.toDouble()).coerceAtLeast(0.0)
        }

        if (eligibleSubtotal <= 0.0) {
            return Triple(0L, 0, "Tidak ada item yang memenuhi syarat voucher.")
        }
        if (hasMinPurchase && eligibleSubtotal < minPurchase) {
            return Triple(0L, 0, "Minimum belanja voucher ini Rp ${minPurchase.roundToLong()}.")
        }

        var disc =
            if (discountType == "PERCENT") {
                val raw = eligibleSubtotal * (value / 100.0)
                if (hasMaxDiscount && raw > maxDiscount) maxDiscount else raw
            } else {
                value
            }
        if (disc > eligibleSubtotal) disc = eligibleSubtotal
        val rounded = disc.roundToLong().coerceAtLeast(0L)
        return if (rounded <= 0L) Triple(0L, 0, "Nominal diskon voucher 0.") else Triple(rounded, 1, null)
    }

    private fun lineMatchesTargets(
        line: PromoEvalCartLine,
        targets: List<PromoProductEntity>,
        productsById: Map<String, ProductEntity>,
    ): Boolean = targets.any { lineMatchesTarget(line, it, productsById) }

    private fun lineMatchesTarget(
        line: PromoEvalCartLine,
        target: PromoProductEntity,
        productsById: Map<String, ProductEntity>,
    ): Boolean {
        val pid = line.productId ?: return false
        if (target.productId != null && target.productId == pid) return true
        val catId = line.categoryId ?: productsById[pid]?.categoryId
        if (target.categoryId != null && !catId.isNullOrBlank() && target.categoryId == catId) return true
        return false
    }

    private fun rewardDiscountPerUnit(rewardObj: JSONObject, price: Double): Double {
        if (price <= 0.0) return 0.0
        val value = rewardObj.optDouble("value", 0.0)
        val raw =
            when (rewardObj.optString("type")) {
                "FREE" -> price
                "PERCENT" -> price * (value / 100.0)
                "AMOUNT" -> value
                "FIXED_PRICE" -> if (price > value) price - value else 0.0
                else -> 0.0
            }
        return raw.coerceIn(0.0, price)
    }

    private fun parseIsoTimestampMs(raw: String): Long? {
        val cleaned = raw.trim()
        if (cleaned.isEmpty()) return null
        val patterns =
            arrayOf(
                "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
                "yyyy-MM-dd'T'HH:mm:ss'Z'",
                "yyyy-MM-dd'T'HH:mm:ssXXX",
                "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
            )
        for (pattern in patterns) {
            runCatching {
                val sdf = SimpleDateFormat(pattern, Locale.US)
                if (pattern.endsWith("'Z'")) sdf.timeZone = TimeZone.getTimeZone("UTC")
                sdf.parse(cleaned)?.time
            }.getOrNull()?.let { return it }
        }
        return null
    }

    private fun parseClockMinutes(raw: String): Int? {
        val parts = raw.trim().split(":")
        if (parts.size < 2) return null
        val h = parts[0].toIntOrNull() ?: return null
        val m = parts[1].toIntOrNull() ?: return null
        if (h !in 0..23 || m !in 0..59) return null
        return h * 60 + m
    }
}
