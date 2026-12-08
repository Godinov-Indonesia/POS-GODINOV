package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.LocalTransactionEntity
import id.godinov.pos.data.local.LocalTransactionItemEntity
import id.godinov.pos.data.network.LookupTransactionDetail
import id.godinov.pos.ui.theme.JetBrainsMonoFontFamily
import java.text.ParseException
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONException

internal sealed interface SelectedHistoryItem {
    data class Local(val id: String) : SelectedHistoryItem
    data class Server(val id: String) : SelectedHistoryItem
}

@Composable
internal fun TransactionHistoryListColumn(
    historyTransactions: List<LocalTransactionEntity>,
    lookupResult: LookupTransactionDetail?,
    selectedItem: SelectedHistoryItem?,
    onSelectLocal: (LocalTransactionEntity) -> Unit,
    onSelectServer: (LookupTransactionDetail) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    LazyColumn(
        contentPadding = PaddingValues(bottom = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = modifier,
    ) {
        if (lookupResult != null) {
            item(key = "server-header") {
                Text(
                    text = "Hasil Pencarian Server",
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                    color = colorScheme.primary,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
            item(key = "server-${lookupResult.id}") {
                ServerLookupCard(
                    tx = lookupResult,
                    isSelected = selectedItem is SelectedHistoryItem.Server && selectedItem.id == lookupResult.id,
                    onClick = { onSelectServer(lookupResult) },
                )
            }
        }
        item(key = "local-header") {
            Text(
                text = "Transaksi Shift (${historyTransactions.size})",
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
                modifier = Modifier.padding(top = if (lookupResult != null) 6.dp else 2.dp),
            )
        }
        if (historyTransactions.isEmpty()) {
            item(key = "empty-local") {
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = colorScheme.surfaceContainerLowest,
                    border = BorderStroke(1.dp, colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Belum ada transaksi tersimpan untuk shift ini.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(20.dp),
                    )
                }
            }
        } else {
            items(historyTransactions, key = { it.id }) { tx ->
                LocalHistoryCard(
                    tx = tx,
                    isSelected = selectedItem is SelectedHistoryItem.Local && selectedItem.id == tx.id,
                    onClick = { onSelectLocal(tx) },
                )
            }
        }
    }
}

@Composable
private fun ServerLookupCard(tx: LookupTransactionDetail, isSelected: Boolean, onClick: () -> Unit) {
    val colorScheme = MaterialTheme.colorScheme
    val interactionSource = remember { MutableInteractionSource() }
    val isFocused by interactionSource.collectIsFocusedAsState()
    val isVoided = tx.status == "VOIDED"

    Surface(
        onClick = onClick,
        interactionSource = interactionSource,
        shape = MaterialTheme.shapes.large,
        color = if (isSelected) colorScheme.primaryContainer else colorScheme.surfaceContainerLowest,
        border = BorderStroke(if (isSelected || isFocused) 2.dp else 1.dp, if (isSelected || isFocused) colorScheme.primary else colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = tx.shortCode,
                    style = MaterialTheme.typography.titleSmall.copy(fontFamily = JetBrainsMonoFontFamily, fontWeight = FontWeight.Bold),
                    color = if (isSelected) colorScheme.onPrimaryContainer else colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                HistoryStatusBadge(label = humanizePosCode(tx.status), isError = isVoided, isHighlight = !isVoided)
            }
            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = "${humanizePosCode(tx.paymentMethod)} - ${tx.items.size} item",
                    style = MaterialTheme.typography.bodySmall,
                    color = if (isSelected) colorScheme.onPrimaryContainer else colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f).padding(end = 8.dp),
                )
                Text(
                    text = "Rp ${formatRupiahNumber(tx.totalRupiah)}",
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    color = if (isSelected) colorScheme.onPrimaryContainer else colorScheme.onSurface,
                )
            }
        }
    }
}

@Composable
private fun LocalHistoryCard(tx: LocalTransactionEntity, isSelected: Boolean, onClick: () -> Unit) {
    val colorScheme = MaterialTheme.colorScheme
    val interactionSource = remember { MutableInteractionSource() }
    val isFocused by interactionSource.collectIsFocusedAsState()
    val printed = tx.receiptPrintedAtMs != null
    val voided = tx.status == "VOIDED"
    val statusLabel = when {
        voided -> "Dibatalkan"
        tx.returnState != "NONE" -> "Retur (${humanizePosCode(tx.returnState)})"
        printed && tx.reprintCount > 0 -> "Cetak Ulang ${tx.reprintCount}x"
        printed -> "Tercetak"
        else -> "Belum Cetak"
    }

    Surface(
        onClick = onClick,
        interactionSource = interactionSource,
        shape = MaterialTheme.shapes.large,
        color = if (isSelected) colorScheme.secondaryContainer else colorScheme.surfaceContainerLowest,
        border = BorderStroke(if (isSelected || isFocused) 2.dp else 1.dp, if (isSelected || isFocused) colorScheme.primary else colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = "${tx.shortCode} - ${SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(tx.clientCreatedAtMs))}",
                    style = MaterialTheme.typography.titleSmall.copy(fontFamily = JetBrainsMonoFontFamily, fontWeight = FontWeight.Bold),
                    color = if (isSelected) colorScheme.onSecondaryContainer else colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f).padding(end = 8.dp),
                )
                HistoryStatusBadge(label = statusLabel, isError = voided, isHighlight = printed && !voided && tx.returnState == "NONE")
            }
            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = "${humanizePosCode(tx.paymentMethod)} - ${tx.customerName}",
                    style = MaterialTheme.typography.bodySmall,
                    color = if (isSelected) colorScheme.onSecondaryContainer else colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f).padding(end = 8.dp),
                )
                Text(
                    text = "Rp ${formatRupiahNumber(tx.totalRupiah)}",
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    color = if (isSelected) colorScheme.onSecondaryContainer else colorScheme.onSurface,
                )
            }
        }
    }
}

@Composable
private fun HistoryStatusBadge(label: String, isError: Boolean, isHighlight: Boolean) {
    val colorScheme = MaterialTheme.colorScheme
    val container = when {
        isError -> colorScheme.errorContainer
        isHighlight -> colorScheme.primaryContainer
        else -> colorScheme.surfaceContainerHigh
    }
    val content = when {
        isError -> colorScheme.onErrorContainer
        isHighlight -> colorScheme.onPrimaryContainer
        else -> colorScheme.onSurfaceVariant
    }
    Surface(shape = RoundedCornerShape(50), color = container) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
            color = content,
            maxLines = 1,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
        )
    }
}

internal fun LocalTransactionEntity.toReceiptPreviewModel(
    items: List<LocalTransactionItemEntity>,
    businessName: String,
    outletName: String,
    outletAddress: String,
    terminalSerial: String,
): ReceiptPreviewModel {
    val promoItems = parsePromosFromJson(promosJson)
    val remainderDiscount = (discountRupiah - promoItems.sumOf { it.amountRupiah }).coerceAtLeast(0L)
    val allDiscounts =
        if (remainderDiscount > 0L) promoItems + ReceiptPreviewDiscountItem("Diskon Tambahan", remainderDiscount, isPromo = false) else promoItems
    val tendered = if (paymentMethod == "CASH" && cashReceivedRupiah > 0L) cashReceivedRupiah else totalRupiah
    val badge = when {
        status == "VOIDED" -> "Dibatalkan"
        returnState != "NONE" -> "Retur (${humanizePosCode(returnState)})"
        receiptPrintedAtMs != null && reprintCount > 0 -> "Cetak Ulang (${reprintCount}x)"
        receiptPrintedAtMs != null -> "Tercetak"
        else -> "Belum Cetak"
    }
    return ReceiptPreviewModel(
        shortCode = shortCode,
        timestampLabel = SimpleDateFormat("dd MMM yyyy - HH:mm", Locale.forLanguageTag("id-ID")).format(Date(clientCreatedAtMs)) + " WIB",
        businessName = businessName, outletName = outletName, outletAddress = outletAddress, terminalSerial = terminalSerial,
        cashierName = staffName, customerName = customerName.ifBlank { "Umum" },
        lines = items.map {
            ReceiptPreviewLine(it.productName, it.quantity, it.unitPriceRupiah, (it.unitPriceRupiah * it.quantity - it.discountRupiah).coerceAtLeast(0L), it.discountRupiah)
        },
        subtotalRupiah = subtotalRupiah, discounts = allDiscounts, totalDiscountRupiah = discountRupiah,
        grandTotalRupiah = totalRupiah, paymentMethodLabel = humanizePosCode(paymentMethod), tenderedRupiah = tendered,
        changeOrDeficitRupiah = (tendered - totalRupiah).coerceAtLeast(0L), statusBadge = badge,
        statusIsError = status == "VOIDED", emptyLinesHint = "Rincian item lokal belum dimuat.",
    )
}

internal fun LookupTransactionDetail.toReceiptPreviewModel(
    businessName: String,
    outletName: String,
    outletAddress: String,
    terminalSerial: String,
): ReceiptPreviewModel =
    ReceiptPreviewModel(
        shortCode = shortCode, timestampLabel = formatIsoTimestamp(clientCreatedAtIso),
        businessName = businessName, outletName = outletName, outletAddress = outletAddress, terminalSerial = terminalSerial,
        cashierName = "", customerName = customerName.ifBlank { "Umum" },
        lines = items.map {
            ReceiptPreviewLine(it.productName, it.quantity, it.unitPriceRupiah, (it.unitPriceRupiah * it.quantity - it.discountRupiah).coerceAtLeast(0L), it.discountRupiah)
        },
        subtotalRupiah = subtotalRupiah, totalDiscountRupiah = discountRupiah, grandTotalRupiah = totalRupiah,
        paymentMethodLabel = humanizePosCode(paymentMethod), tenderedRupiah = totalRupiah, changeOrDeficitRupiah = 0L,
        statusBadge = humanizePosCode(status), statusIsError = status == "VOIDED",
    )

internal fun humanizePosCode(raw: String): String {
    val clean = raw.trim()
    if (clean.isEmpty()) return "-"
    return when (clean.uppercase(Locale.US)) {
        "COMPLETED" -> "Selesai"
        "VOIDED", "CANCELLED" -> "Dibatalkan"
        "PARTIAL", "PARTIALLY_RETURNED" -> "Sebagian"
        "FULL", "FULLY_RETURNED" -> "Penuh"
        "CASH" -> "Tunai"
        "DEBIT", "CARD", "EDC" -> "Debit / EDC"
        "QRIS" -> "QRIS"
        "TRANSFER", "BANK_TRANSFER" -> "Transfer Bank"
        "SPLIT" -> "Split Pembayaran"
        "CASHIER_MISTAKE" -> "Kesalahan Input Kasir"
        "CUSTOMER_CANCEL", "CUSTOMER_REQUEST", "CUSTOMER_CHANGED_MIND" -> "Permintaan Pelanggan"
        "WRONG_ORDER", "WRONG_ITEM" -> "Salah Input Pesanan"
        "HELD_ORDER" -> "Pesanan Tertunda"
        "VOID_ITEM" -> "Pembatalan Item"
        "VOID_TRANSACTION" -> "Pembatalan Transaksi"
        "SHIFT_AUTO_CLOSED" -> "Shift Ditutup Otomatis Sistem"
        "SHIFT_EMERGENCY_CLOSED" -> "Shift Ditutup Darurat oleh Admin"
        "SELF_OVERRIDE_REVIEW_QUEUED" -> "Menunggu Tinjauan Manajer"
        "MANAGER_APPROVED", "APPROVED" -> "Disetujui Manajer"
        "APPROVED_LOCAL" -> "PIN Supervisor"
        else ->
            if (clean.contains('_') && clean == clean.uppercase(Locale.US)) {
                clean.lowercase(Locale.US).split('_').filter { it.isNotEmpty() }.joinToString(" ") { w ->
                    w.replaceFirstChar { it.uppercaseChar() }
                }
            } else {
                clean
            }
    }
}

private fun parsePromosFromJson(raw: String): List<ReceiptPreviewDiscountItem> {
    if (raw.isBlank()) return emptyList()
    return try {
        val arr = JSONArray(raw)
        buildList(arr.length()) {
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val amount = obj.optLong("discount_amount", 0L)
                val name = obj.optString("name")
                if (name.isNotBlank() && amount > 0L) add(ReceiptPreviewDiscountItem(name, amount, isPromo = true))
            }
        }
    } catch (_: JSONException) {
        emptyList()
    }
}

private fun formatIsoTimestamp(iso: String): String {
    if (iso.isBlank()) return "-"
    return try {
        val parsed = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(iso.take(19))
            ?: return iso
        SimpleDateFormat("dd MMM yyyy - HH:mm", Locale.forLanguageTag("id-ID")).format(parsed) + " WIB"
    } catch (_: ParseException) {
        iso
    }
}
