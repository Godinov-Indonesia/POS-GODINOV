package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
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
import id.godinov.pos.ui.components.ImmersiveDialogEffect
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.dismissKeyboardOnTap
import id.godinov.pos.ui.icons.PosIcons
import java.text.NumberFormat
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
            if (q <= 0) {
                null
            } else {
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
                                    text = "Rp ${formatReturnMoneyId(item.unitPriceRupiah)} • Sisa boleh retur: ${item.maxReturnable}",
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
                        "Lanjut Otorisasi Retur (Rp ${formatReturnMoneyId(totalRefundRupiah)})"
                    } else {
                        "Konfirmasi Retur (Rp ${formatReturnMoneyId(totalRefundRupiah)})"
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

private fun formatReturnMoneyId(amount: Long): String =
    NumberFormat.getIntegerInstance(Locale.forLanguageTag("id-ID")).format(amount.coerceAtLeast(0L))
