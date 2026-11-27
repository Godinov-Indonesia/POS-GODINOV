package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.data.local.CartDraftWithItems
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.PosSecondaryButton
import id.godinov.pos.ui.icons.PosIcons
import java.text.NumberFormat
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun HoldOrderSheet(
    onConfirm: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    var label by remember { mutableStateOf("") }
    val colorScheme = MaterialTheme.colorScheme

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = colorScheme.surfaceContainerLowest,
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(
                text = "Tahan Pesanan Saat Ini",
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )

            Text(
                text = "Masukkan label pengenal pesanan (contoh: Meja 4, Bpk. Budi, atau Catatan Khusus).",
                style = MaterialTheme.typography.bodyMedium,
                color = colorScheme.onSurfaceVariant,
            )

            Surface(
                shape = MaterialTheme.shapes.medium,
                color = colorScheme.surfaceContainerLow,
                border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth().height(52.dp),
            ) {
                Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 16.dp)) {
                    if (label.isEmpty()) {
                        Text(
                            text = "Contoh: Meja 04",
                            style = MaterialTheme.typography.bodyLarge,
                            color = colorScheme.outline,
                        )
                    }
                    BasicTextField(
                        value = label,
                        onValueChange = { label = it },
                        singleLine = true,
                        textStyle = MaterialTheme.typography.bodyLarge.copy(color = colorScheme.onSurface),
                        cursorBrush = SolidColor(colorScheme.primary),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            ) {
                PosSecondaryButton(
                    text = "Batal",
                    onClick = onDismiss,
                    modifier = Modifier.weight(1f),
                )
                PosPrimaryButton(
                    text = "Simpan & Tahan",
                    icon = PosIcons.PauseCircle,
                    onClick = {
                        val finalLabel = label.ifBlank { "Pesanan Ditahan" }
                        onConfirm(finalLabel)
                    },
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun HeldOrdersListSheet(
    heldOrders: List<CartDraftWithItems>,
    hasActiveCart: Boolean = false,
    canHoldActiveOrder: Boolean = false,
    heldOrderMaxCount: Int = 3,
    heldOrderTtlMinutes: Int = 5,
    onHoldActiveOrder: () -> Unit = {},
    onResumeOrder: (String) -> Unit,
    onVoidHeldOrder: (CartDraftWithItems) -> Unit = {},
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val nowMs = System.currentTimeMillis()
    val ttlMs = heldOrderTtlMinutes * 60_000L

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = colorScheme.surfaceContainerLowest,
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = "Pesanan Ditahan (${heldOrders.size}/$heldOrderMaxCount)",
                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                    color = colorScheme.onSurface,
                )
                if (hasActiveCart) {
                    PosPrimaryButton(
                        text = "Tahan Pesanan Aktif",
                        enabled = canHoldActiveOrder,
                        onClick = onHoldActiveOrder,
                    )
                }
            }

            if (heldOrders.isEmpty()) {
                Text(
                    text = "Tidak ada pesanan yang sedang ditahan.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(vertical = 16.dp),
                )
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxWidth().height(300.dp),
                ) {
                    items(heldOrders, key = { it.draft.draftId }) { item ->
                        val ageMin = ((nowMs - item.draft.createdAtEpochMs) / 60_000L).coerceAtLeast(0L)
                        val isExpired = (nowMs - item.draft.createdAtEpochMs) >= ttlMs
                        Surface(
                            shape = MaterialTheme.shapes.medium,
                            color = if (isExpired) colorScheme.errorContainer.copy(alpha = 0.4f) else colorScheme.surfaceContainerLow,
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp,
                                if (isExpired) colorScheme.error else colorScheme.outlineVariant,
                            ),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth().padding(16.dp),
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = item.draft.holdLabel.ifBlank { "Pesanan Ditahan" },
                                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                        color = colorScheme.onSurface,
                                    )
                                    Text(
                                        text =
                                            if (isExpired) {
                                                "${item.items.sumOf { it.quantity }} item • Lewat $ageMin mnt (Akan ditarik otomatis)"
                                            } else {
                                                "${item.items.sumOf { it.quantity }} item terpilih • ${ageMin}m / ${heldOrderTtlMinutes}m"
                                            },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = if (isExpired) colorScheme.error else colorScheme.onSurfaceVariant,
                                    )
                                }

                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(
                                        onClick = { onVoidHeldOrder(item) },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp),
                                    ) {
                                        Text("Void", style = MaterialTheme.typography.labelMedium)
                                    }
                                    PosPrimaryButton(
                                        text = "Pulihkan",
                                        icon = PosIcons.RestartAlt,
                                        onClick = { onResumeOrder(item.draft.draftId) },
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

private data class SplitTenderDraft(
    val method: String,
    val amountDigits: String,
    val cashGivenDigits: String,
    val traceNumber: String = "",
    val cardLast4: String = "",
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PaymentSheet(
    grandTotalRupiah: Long,
    isProcessing: Boolean,
    onConfirmPayment: (List<CheckoutTenderLine>) -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    var isSplitMode by remember { mutableStateOf(false) }

    // Single tender state
    var selectedMethod by remember { mutableStateOf("CASH") }
    var cashGivenDigits by remember { mutableStateOf(grandTotalRupiah.toString()) }
    var traceNumber by remember { mutableStateOf("") }
    var cardLast4 by remember { mutableStateOf("") }

    // Split tender state
    val initialFirstHalf = grandTotalRupiah / 2L
    val initialSecondHalf = (grandTotalRupiah - initialFirstHalf).coerceAtLeast(0L)
    var splitDrafts by remember {
        mutableStateOf(
            listOf(
                SplitTenderDraft("CASH", initialFirstHalf.toString(), initialFirstHalf.toString()),
                SplitTenderDraft("QRIS", initialSecondHalf.toString(), initialSecondHalf.toString()),
            ),
        )
    }

    val singleCashGiven = cashGivenDigits.toLongOrNull() ?: 0L
    val singleChange = (singleCashGiven - grandTotalRupiah).coerceAtLeast(0L)
    val isSingleCardValid =
        (selectedMethod != "DEBIT" && selectedMethod != "CREDIT") ||
            (traceNumber.isNotBlank() && cardLast4.length == 4)
    val isSingleValid =
        grandTotalRupiah >= 0L &&
            (selectedMethod != "CASH" || singleCashGiven >= grandTotalRupiah) &&
            isSingleCardValid

    val splitSum = splitDrafts.sumOf { it.amountDigits.toLongOrNull() ?: 0L }
    val splitRemaining = grandTotalRupiah - splitSum
    val isSplitValid =
        splitDrafts.size >= 2 &&
            splitRemaining == 0L &&
            splitDrafts.all { draft ->
                val amt = draft.amountDigits.toLongOrNull() ?: 0L
                val given = draft.cashGivenDigits.toLongOrNull() ?: 0L
                val cardOk =
                    (draft.method != "DEBIT" && draft.method != "CREDIT") ||
                        (draft.traceNumber.isNotBlank() && draft.cardLast4.length == 4)
                amt > 0L && cardOk && (draft.method != "CASH" || given >= amt)
            }

    val canSubmit = !isProcessing && (if (isSplitMode) isSplitValid else isSingleValid)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colorScheme.surfaceContainerLowest,
    ) {
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = "Pembayaran Transaksi",
                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                    color = colorScheme.onSurface,
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = "Split Tender",
                        style = MaterialTheme.typography.labelLarge,
                        color = colorScheme.onSurfaceVariant,
                    )
                    Switch(
                        checked = isSplitMode,
                        onCheckedChange = { isSplitMode = it },
                    )
                }
            }

            // Total Due Box
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = colorScheme.primaryContainer,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth().padding(18.dp),
                ) {
                    Text(
                        text = "Total Tagihan",
                        style = MaterialTheme.typography.titleMedium,
                        color = colorScheme.onPrimaryContainer,
                    )
                    Text(
                        text = "Rp ${formatRupiah(grandTotalRupiah)}",
                        style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black),
                        color = colorScheme.onPrimaryContainer,
                    )
                }
            }

            if (!isSplitMode) {
                PaymentMethodGrid(
                    selectedMethod = selectedMethod,
                    onSelect = { selectedMethod = it },
                )

                if (selectedMethod == "CASH") {
                    CashGivenSection(
                        dueAmount = grandTotalRupiah,
                        cashGivenDigits = cashGivenDigits,
                        changeAmount = singleChange,
                        onDigitsChange = { cashGivenDigits = it.filter(Char::isDigit) },
                        onSelectPreset = { cashGivenDigits = it.toString() },
                    )
                }

                if (selectedMethod == "DEBIT" || selectedMethod == "CREDIT") {
                    CardDetailsInputs(
                        traceNumber = traceNumber,
                        cardLast4 = cardLast4,
                        onTraceChange = { traceNumber = it.take(32) },
                        onLast4Change = { cardLast4 = it.filter(Char::isDigit).take(4) },
                    )
                }
            } else {
                Text(
                    text =
                        when {
                            splitRemaining > 0L -> "Sisa belum terbayar: Rp ${formatRupiah(splitRemaining)}"
                            splitRemaining < 0L -> "Kelebihan alokasi: Rp ${formatRupiah(-splitRemaining)}"
                            else -> "Total alokasi split seimbang."
                        },
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                    color = if (splitRemaining == 0L) colorScheme.tertiary else colorScheme.error,
                )

                splitDrafts.forEachIndexed { idx, draft ->
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = colorScheme.surfaceContainerLow,
                        border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.fillMaxWidth().padding(12.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(
                                    text = "Pembayaran #${idx + 1}",
                                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                    color = colorScheme.onSurface,
                                )
                                if (splitDrafts.size > 2) {
                                    OutlinedButton(
                                        onClick = {
                                            splitDrafts = splitDrafts.toMutableList().apply { removeAt(idx) }
                                        },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                    ) {
                                        Text("Hapus", style = MaterialTheme.typography.labelSmall)
                                    }
                                }
                            }

                            PaymentMethodGrid(
                                selectedMethod = draft.method,
                                onSelect = { newMethod ->
                                    splitDrafts =
                                        splitDrafts.toMutableList().apply {
                                            this[idx] = draft.copy(method = newMethod)
                                        }
                                },
                            )

                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                SheetNumericField(
                                    label = "Nominal (Rp)",
                                    value = draft.amountDigits,
                                    onValueChange = { digits ->
                                        val clean = digits.filter(Char::isDigit)
                                        splitDrafts =
                                            splitDrafts.toMutableList().apply {
                                                this[idx] = draft.copy(
                                                    amountDigits = clean,
                                                    cashGivenDigits = if (draft.method == "CASH") clean else draft.cashGivenDigits,
                                                )
                                            }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                                if (splitRemaining != 0L) {
                                    OutlinedButton(
                                        onClick = {
                                            val currentAmt = draft.amountDigits.toLongOrNull() ?: 0L
                                            val adjusted = (currentAmt + splitRemaining).coerceAtLeast(0L)
                                            splitDrafts =
                                                splitDrafts.toMutableList().apply {
                                                    this[idx] = draft.copy(
                                                        amountDigits = adjusted.toString(),
                                                        cashGivenDigits = adjusted.toString(),
                                                    )
                                                }
                                        },
                                    ) {
                                        Text("Paskan", style = MaterialTheme.typography.labelMedium)
                                    }
                                }
                            }

                            if (draft.method == "CASH") {
                                SheetNumericField(
                                    label = "Uang Tunai Diterima (Rp)",
                                    value = draft.cashGivenDigits,
                                    onValueChange = { digits ->
                                        splitDrafts =
                                            splitDrafts.toMutableList().apply {
                                                this[idx] = draft.copy(cashGivenDigits = digits.filter(Char::isDigit))
                                            }
                                    },
                                )
                            }

                            if (draft.method == "DEBIT" || draft.method == "CREDIT") {
                                CardDetailsInputs(
                                    traceNumber = draft.traceNumber,
                                    cardLast4 = draft.cardLast4,
                                    onTraceChange = { v ->
                                        splitDrafts =
                                            splitDrafts.toMutableList().apply {
                                                this[idx] = draft.copy(traceNumber = v.take(32))
                                            }
                                    },
                                    onLast4Change = { v ->
                                        splitDrafts =
                                            splitDrafts.toMutableList().apply {
                                                this[idx] = draft.copy(cardLast4 = v.filter(Char::isDigit).take(4))
                                            }
                                    },
                                )
                            }
                        }
                    }
                }

                if (splitDrafts.size < 4) {
                    OutlinedButton(
                        onClick = {
                            val fill = splitRemaining.coerceAtLeast(0L).toString()
                            splitDrafts = splitDrafts + SplitTenderDraft("CASH", fill, fill)
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("+ Tambah Metode Bayar")
                    }
                }
            }

            PosPrimaryButton(
                text = "Selesaikan Transaksi (Rp ${formatRupiah(grandTotalRupiah)})",
                icon = PosIcons.Payments,
                enabled = canSubmit,
                loading = isProcessing,
                onClick = {
                    val tenders =
                        if (!isSplitMode) {
                            listOf(
                                CheckoutTenderLine(
                                    method = selectedMethod,
                                    amountRupiah = grandTotalRupiah,
                                    cashGivenRupiah = if (selectedMethod == "CASH") singleCashGiven else grandTotalRupiah,
                                    traceNumber = traceNumber.trim(),
                                    cardLast4 = cardLast4,
                                ),
                            )
                        } else {
                            splitDrafts.map { d ->
                                val amt = d.amountDigits.toLongOrNull() ?: 0L
                                CheckoutTenderLine(
                                    method = d.method,
                                    amountRupiah = amt,
                                    cashGivenRupiah = if (d.method == "CASH") (d.cashGivenDigits.toLongOrNull() ?: amt) else amt,
                                    traceNumber = d.traceNumber.trim(),
                                    cardLast4 = d.cardLast4,
                                )
                            }
                        }
                    onConfirmPayment(tenders)
                },
                modifier = Modifier.fillMaxWidth().height(56.dp),
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun BlindCloseShiftSheet(
    activeShift: ActiveShiftSession,
    blindCloseEnabled: Boolean,
    hasPendingCartItems: Boolean,
    isClosing: Boolean,
    onConfirmClose: (declaredCash: Long, declaredEdc: Long, declaredQris: Long) -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    var cashDigits by remember { mutableStateOf("") }
    var edcDigits by remember { mutableStateOf("") }
    var qrisDigits by remember { mutableStateOf("") }

    val parsedCash = cashDigits.toLongOrNull() ?: 0L
    val parsedEdc = edcDigits.toLongOrNull() ?: 0L
    val parsedQris = qrisDigits.toLongOrNull() ?: 0L
    val canSubmit = !isClosing && (!blindCloseEnabled || cashDigits.isNotEmpty())

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colorScheme.surfaceContainerLowest,
    ) {
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = "Tutup Shift Kasir",
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )
            Text(
                text = "Kasir: ${activeShift.staffName} • Modal awal: Rp ${formatRupiah(activeShift.openingCashRupiah)}",
                style = MaterialTheme.typography.bodyMedium,
                color = colorScheme.onSurfaceVariant,
            )

            if (hasPendingCartItems) {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = colorScheme.errorContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Masih ada item di keranjang aktif. Item keranjang akan dikosongkan saat shift ditutup.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colorScheme.onErrorContainer,
                        modifier = Modifier.padding(12.dp),
                    )
                }
            }

            if (blindCloseEnabled) {
                Text(
                    text = "Blind Closing aktif: masukkan total hitungan fisik kasir sebelum laporan diunggah.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colorScheme.onSurfaceVariant,
                )
                SheetNumericField(
                    label = "Total Tunai di Laci (Rp)",
                    value = cashDigits,
                    onValueChange = { cashDigits = it.filter(Char::isDigit).take(12) },
                )
                SheetNumericField(
                    label = "Total Settlement EDC / Kartu (Rp)",
                    value = edcDigits,
                    onValueChange = { edcDigits = it.filter(Char::isDigit).take(12) },
                )
                SheetNumericField(
                    label = "Total Settlement QRIS (Rp)",
                    value = qrisDigits,
                    onValueChange = { qrisDigits = it.filter(Char::isDigit).take(12) },
                )
            } else {
                Text(
                    text = "Shift akan ditutup dan ringkasan disinkronkan ke server.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colorScheme.onSurface,
                )
            }

            PosPrimaryButton(
                text = "Konfirmasi Tutup Shift",
                icon = PosIcons.ManageAccounts,
                enabled = canSubmit,
                loading = isClosing,
                onClick = { onConfirmClose(parsedCash, parsedEdc, parsedQris) },
                modifier = Modifier.fillMaxWidth().height(54.dp),
            )
        }
    }
}

@Composable
private fun PaymentMethodGrid(
    selectedMethod: String,
    onSelect: (String) -> Unit,
) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        PaymentMethodButton("Tunai", selectedMethod == "CASH", { onSelect("CASH") }, Modifier.weight(1f))
        PaymentMethodButton("QRIS", selectedMethod == "QRIS", { onSelect("QRIS") }, Modifier.weight(1f))
        PaymentMethodButton("Debit", selectedMethod == "DEBIT", { onSelect("DEBIT") }, Modifier.weight(1f))
        PaymentMethodButton("Kredit", selectedMethod == "CREDIT", { onSelect("CREDIT") }, Modifier.weight(1f))
    }
}

@Composable
private fun CashGivenSection(
    dueAmount: Long,
    cashGivenDigits: String,
    changeAmount: Long,
    onDigitsChange: (String) -> Unit,
    onSelectPreset: (Long) -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SheetNumericField(
            label = "Uang Diterima (Rp)",
            value = cashGivenDigits,
            onValueChange = onDigitsChange,
        )
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            listOf(
                "Uang Pas" to dueAmount,
                "50rb" to 50_000L,
                "100rb" to 100_000L,
                "200rb" to 200_000L,
            ).forEach { (label, amount) ->
                OutlinedButton(
                    onClick = { onSelectPreset(amount) },
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    Text(label, style = MaterialTheme.typography.labelMedium, maxLines = 1)
                }
            }
        }
        val given = cashGivenDigits.toLongOrNull() ?: 0L
        if (given < dueAmount) {
            Text(
                text = "Nominal tunai kurang Rp ${formatRupiah(dueAmount - given)}",
                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.error,
            )
        } else if (changeAmount > 0L) {
            Text(
                text = "Kembalian: Rp ${formatRupiah(changeAmount)}",
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.tertiary,
            )
        }
    }
}

@Composable
private fun CardDetailsInputs(
    traceNumber: String,
    cardLast4: String,
    onTraceChange: (String) -> Unit,
    onLast4Change: (String) -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    Row(
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.weight(1.4f)) {
            Text(
                text = "No. Trace / Ref EDC *",
                style = MaterialTheme.typography.labelMedium,
                color = colorScheme.onSurface,
            )
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = colorScheme.surfaceContainerLow,
                border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth().height(48.dp),
            ) {
                Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 12.dp)) {
                    BasicTextField(
                        value = traceNumber,
                        onValueChange = onTraceChange,
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                        textStyle = MaterialTheme.typography.bodyMedium.copy(
                            fontWeight = FontWeight.SemiBold,
                            color = colorScheme.onSurface,
                        ),
                        cursorBrush = SolidColor(colorScheme.primary),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
        SheetNumericField(
            label = "4 Digit Kartu *",
            value = cardLast4,
            onValueChange = onLast4Change,
            modifier = Modifier.weight(1f),
        )
    }
}

@Composable
private fun SheetNumericField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = modifier) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = colorScheme.onSurface,
        )
        Surface(
            shape = MaterialTheme.shapes.medium,
            color = colorScheme.surfaceContainerLow,
            border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth().height(48.dp),
        ) {
            Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 12.dp)) {
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    textStyle = MaterialTheme.typography.titleMedium.copy(
                        fontWeight = FontWeight.Bold,
                        color = colorScheme.onSurface,
                    ),
                    cursorBrush = SolidColor(colorScheme.primary),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
private fun PaymentMethodButton(
    title: String,
    isSelected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.medium,
        color = if (isSelected) colorScheme.primary else colorScheme.surfaceContainerLow,
        contentColor = if (isSelected) colorScheme.onPrimary else colorScheme.onSurface,
        border = if (isSelected) null else androidx.compose.foundation.BorderStroke(1.dp, colorScheme.outlineVariant),
        modifier = modifier.height(48.dp),
    ) {
        Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxWidth().padding(4.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
            )
        }
    }
}

private fun formatRupiah(amount: Long): String =
    NumberFormat.getIntegerInstance(Locale.GERMANY).format(amount)
