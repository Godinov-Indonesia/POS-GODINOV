package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.LocalTransactionEntity
import id.godinov.pos.data.network.LookupTransactionDetail
import id.godinov.pos.ui.components.ImmersiveDialogEffect
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.dismissKeyboardOnTap
import id.godinov.pos.ui.icons.PosIcons
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class ReturnDraftTarget(
    val transactionId: String,
    val shortCode: String,
    val items: List<ReturnDraftItem>,
)

data class ReturnDraftItem(
    val transactionItemId: String,
    val productId: String,
    val productName: String,
    val maxReturnable: Int,
    val unitPriceRupiah: Long,
)

data class ReturnSubmitItem(
    val transactionItemId: String,
    val productId: String,
    val quantity: Int,
    val unitPriceRupiah: Long,
    val restock: Boolean,
    val wasteReasonCode: String?,
)

private val RETURN_REASON_OPTIONS =
    listOf(
        "DEFECTIVE" to "Produk Rusak",
        "WRONG_ITEM" to "Salah Menu/Barang",
        "CUSTOMER_DISSATISFIED" to "Keluhan Pembeli",
        "OTHER" to "Lainnya",
    )

private val REFUND_METHOD_OPTIONS =
    listOf(
        "CASH" to "Tunai",
        "QRIS_REVERSAL" to "QRIS Reversal",
        "CARD_REVERSAL" to "Kartu Reversal",
        "EXCHANGE" to "Tukar Barang",
    )

private val RETURN_WASTE_REASONS =
    listOf(
        "DAMAGED" to "Rusak",
        "EXPIRED" to "Kedaluwarsa",
        "SPILL" to "Tumpah",
        "OTHER" to "Lainnya",
    )

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun TransactionHistorySheet(
    historyTransactions: List<LocalTransactionEntity>,
    lookupResult: LookupTransactionDetail?,
    isLookingUp: Boolean,
    lookupError: String?,
    onSearchCode: (String) -> Unit,
    onPrintOrReprintLocal: (LocalTransactionEntity) -> Unit,
    onVoidLocal: (LocalTransactionEntity) -> Unit,
    onStartReturnLocal: (LocalTransactionEntity) -> Unit,
    onStartReturnServer: (LookupTransactionDetail) -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    var searchCode by remember { mutableStateOf("") }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colorScheme.surfaceContainerLowest,
    ) {
        ImmersiveDialogEffect()
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .dismissKeyboardOnTap()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = "Riwayat Transaksi & Pencarian Struk",
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )

            // Server Receipt Lookup
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = colorScheme.surfaceContainerLow,
                    border = BorderStroke(1.dp, colorScheme.outlineVariant),
                    modifier = Modifier.weight(1f).height(46.dp),
                ) {
                    Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 12.dp)) {
                        if (searchCode.isEmpty()) {
                            Text(
                                text = "Cari kode struk (mis. GNV-...)",
                                style = MaterialTheme.typography.bodySmall,
                                color = colorScheme.onSurfaceVariant,
                            )
                        }
                        BasicTextField(
                            value = searchCode,
                            onValueChange = { searchCode = it.take(40) },
                            singleLine = true,
                            textStyle = MaterialTheme.typography.bodyMedium.copy(color = colorScheme.onSurface),
                            cursorBrush = SolidColor(colorScheme.primary),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
                OutlinedButton(
                    onClick = { onSearchCode(searchCode) },
                    enabled = searchCode.trim().length >= 4 && !isLookingUp,
                    modifier = Modifier.height(46.dp),
                ) {
                    Text(if (isLookingUp) "Mencari..." else "Cari Struk")
                }
            }

            if (!lookupError.isNullOrBlank()) {
                Text(
                    text = lookupError,
                    style = MaterialTheme.typography.bodySmall,
                    color = colorScheme.error,
                )
            }

            if (lookupResult != null) {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = colorScheme.primaryContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = "Hasil Server: ${lookupResult.shortCode}",
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                color = colorScheme.onPrimaryContainer,
                            )
                            Text(
                                text = lookupResult.status,
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                color = colorScheme.onPrimaryContainer,
                            )
                        }
                        Text(
                            text = "Rp ${formatMoneyId(lookupResult.totalRupiah)} • ${lookupResult.paymentMethod} • ${lookupResult.items.size} item",
                            style = MaterialTheme.typography.bodySmall,
                            color = colorScheme.onPrimaryContainer,
                        )
                        if (lookupResult.status == "COMPLETED") {
                            OutlinedButton(
                                onClick = { onStartReturnServer(lookupResult) },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text("Proses Retur Barang")
                            }
                        }
                    }
                }
            }

            HorizontalDivider(color = colorScheme.outlineVariant)

            Text(
                text = "Transaksi Lokal Shift (${historyTransactions.size})",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )

            if (historyTransactions.isEmpty()) {
                Text(
                    text = "Belum ada transaksi tersimpan untuk shift ini.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colorScheme.onSurfaceVariant,
                )
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(max = 360.dp),
                ) {
                    items(historyTransactions, key = { it.id }) { tx ->
                        val printed = tx.receiptPrintedAtMs != null
                        val voided = tx.status == "VOIDED"
                        Surface(
                            shape = MaterialTheme.shapes.medium,
                            color = colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.fillMaxWidth().padding(14.dp),
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Text(
                                        text = "${tx.shortCode} • ${formatTimeShort(tx.clientCreatedAtMs)}",
                                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                        color = colorScheme.onSurface,
                                    )
                                    Text(
                                        text =
                                            when {
                                                voided -> "VOID"
                                                tx.returnState != "NONE" -> tx.returnState
                                                printed -> "Tercetak (${tx.reprintCount}x ulang)"
                                                else -> "Belum Cetak"
                                            },
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                        color = if (voided) colorScheme.error else colorScheme.primary,
                                    )
                                }

                                Row(
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Text(
                                        text = "${tx.paymentMethod} • ${tx.customerName}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colorScheme.onSurfaceVariant,
                                    )
                                    Text(
                                        text = "Rp ${formatMoneyId(tx.totalRupiah)}",
                                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                        color = colorScheme.onSurface,
                                    )
                                }

                                if (!voided) {
                                    Row(
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        OutlinedButton(
                                            onClick = { onPrintOrReprintLocal(tx) },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                                            modifier = Modifier.weight(1f),
                                        ) {
                                            Text(
                                                text = if (printed) "Cetak Ulang" else "Cetak Struk",
                                                style = MaterialTheme.typography.labelMedium,
                                            )
                                        }
                                        OutlinedButton(
                                            onClick = { onVoidLocal(tx) },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                                            modifier = Modifier.weight(1f),
                                        ) {
                                            Text("Void", style = MaterialTheme.typography.labelMedium)
                                        }
                                        OutlinedButton(
                                            onClick = { onStartReturnLocal(tx) },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                                            modifier = Modifier.weight(1f),
                                        ) {
                                            Text("Retur", style = MaterialTheme.typography.labelMedium)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ReturnOrderSheet(
    target: ReturnDraftTarget,
    requireSupervisor: Boolean,
    onConfirmReturn: (
        returnType: String,
        refundMethod: String,
        reasonCode: String,
        notes: String,
        items: List<ReturnSubmitItem>,
    ) -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val quantities = remember(target) {
        mutableStateMapOf<String, Int>().apply {
            target.items.forEach { put(it.transactionItemId, 0) }
        }
    }
    val restocks = remember(target) {
        mutableStateMapOf<String, Boolean>().apply {
            target.items.forEach { put(it.transactionItemId, true) }
        }
    }
    val wasteReasons = remember(target) {
        mutableStateMapOf<String, String>().apply {
            target.items.forEach { put(it.transactionItemId, "DAMAGED") }
        }
    }

    var reasonCode by remember { mutableStateOf("DEFECTIVE") }
    var refundMethod by remember { mutableStateOf("CASH") }
    var notes by remember { mutableStateOf("") }

    val selectedItems =
        target.items.mapNotNull { item ->
            val q = quantities[item.transactionItemId] ?: 0
            if (q <= 0) null
            else {
                val r = restocks[item.transactionItemId] ?: true
                ReturnSubmitItem(
                    transactionItemId = item.transactionItemId,
                    productId = item.productId,
                    quantity = q,
                    unitPriceRupiah = item.unitPriceRupiah,
                    restock = r,
                    wasteReasonCode = if (r) null else (wasteReasons[item.transactionItemId] ?: "DAMAGED"),
                )
            }
        }
    val totalRefundRupiah = selectedItems.sumOf { it.quantity * it.unitPriceRupiah }
    val isFullReturn =
        selectedItems.isNotEmpty() &&
            target.items.all { item -> (quantities[item.transactionItemId] ?: 0) == item.maxReturnable }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colorScheme.surfaceContainerLowest,
    ) {
        ImmersiveDialogEffect()
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .dismissKeyboardOnTap()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = "Retur Barang • ${target.shortCode}",
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )

            target.items.forEach { item ->
                val q = quantities[item.transactionItemId] ?: 0
                val isRestock = restocks[item.transactionItemId] ?: true
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = colorScheme.surfaceContainerLow,
                    border = BorderStroke(1.dp, colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = item.productName,
                                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold),
                                    color = colorScheme.onSurface,
                                )
                                Text(
                                    text = "Rp ${formatMoneyId(item.unitPriceRupiah)} • Sisa boleh retur: ${item.maxReturnable}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colorScheme.onSurfaceVariant,
                                )
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(onClick = { if (q > 0) quantities[item.transactionItemId] = q - 1 }) {
                                    Icon(PosIcons.Remove, contentDescription = "Kurangi")
                                }
                                Text(
                                    text = q.toString(),
                                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                )
                                IconButton(onClick = { if (q < item.maxReturnable) quantities[item.transactionItemId] = q + 1 }) {
                                    Icon(PosIcons.Add, contentDescription = "Tambah")
                                }
                            }
                        }

                        if (q > 0) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(
                                    text = if (isRestock) "Kembalikan ke stok jual" else "Masuk pembuangan (Waste)",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = if (isRestock) colorScheme.tertiary else colorScheme.error,
                                )
                                Switch(
                                    checked = isRestock,
                                    onCheckedChange = { restocks[item.transactionItemId] = it },
                                )
                            }
                            if (!isRestock) {
                                ReasonChipsGrid(
                                    options = RETURN_WASTE_REASONS,
                                    selectedCode = wasteReasons[item.transactionItemId] ?: "DAMAGED",
                                    onSelect = { wasteReasons[item.transactionItemId] = it },
                                )
                            }
                        }
                    }
                }
            }

            Text("Alasan Retur", style = MaterialTheme.typography.labelLarge)
            ReasonChipsGrid(RETURN_REASON_OPTIONS, reasonCode) { reasonCode = it }

            Text("Metode Pengembalian Dana", style = MaterialTheme.typography.labelLarge)
            ReasonChipsGrid(REFUND_METHOD_OPTIONS, refundMethod) { refundMethod = it }

            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Catatan Retur", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant)
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = colorScheme.surfaceContainerLow,
                    border = BorderStroke(1.dp, colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth().height(46.dp),
                ) {
                    Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 12.dp)) {
                        BasicTextField(
                            value = notes,
                            onValueChange = { notes = it.take(120) },
                            singleLine = true,
                            textStyle = MaterialTheme.typography.bodyMedium.copy(color = colorScheme.onSurface),
                            cursorBrush = SolidColor(colorScheme.primary),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }

            PosPrimaryButton(
                text =
                    if (requireSupervisor) {
                        "Lanjut Otorisasi Retur (Rp ${formatMoneyId(totalRefundRupiah)})"
                    } else {
                        "Konfirmasi Retur (Rp ${formatMoneyId(totalRefundRupiah)})"
                    },
                icon = PosIcons.RestartAlt,
                enabled = selectedItems.isNotEmpty(),
                onClick = {
                    onConfirmReturn(
                        if (isFullReturn) "FULL" else "PARTIAL",
                        refundMethod,
                        reasonCode,
                        notes.trim(),
                        selectedItems,
                    )
                },
                modifier = Modifier.fillMaxWidth().height(52.dp),
            )
        }
    }
}

private fun formatMoneyId(amount: Long): String =
    NumberFormat.getIntegerInstance(Locale.forLanguageTag("id-ID")).format(amount.coerceAtLeast(0L))

private fun formatTimeShort(epochMs: Long): String =
    SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(epochMs))
