package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.PaymentConfigState
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.PosSecondaryButton
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.theme.LocalGodinovColors

internal data class CheckoutSplitDraft(
    val method: String,
    val amountDigits: String,
    val cashGivenDigits: String,
    val traceNumber: String = "",
    val cardLast4: String = "",
)

@Composable
internal fun NonCashTenderCard(
    selectedMethod: String,
    grandTotalRupiah: Long,
    traceNumber: String,
    cardLast4: String,
    onSelectCardType: (String) -> Unit,
    onTraceChange: (String) -> Unit,
    onLast4Change: (String) -> Unit,
    paymentConfig: PaymentConfigState = PaymentConfigState(),
    isOnline: Boolean = true,
    isCreatingDynamicQris: Boolean = false,
    isProcessingPayment: Boolean = false,
    onCreateDynamicQris: () -> Unit = {},
    onManualQrisCheckout: () -> Unit = {},
) {
    val colorScheme = MaterialTheme.colorScheme
    val extendedColors = LocalGodinovColors.current
    val isCard = selectedMethod == "DEBIT" || selectedMethod == "CREDIT"
    val isDynamicQrisAvailable =
        selectedMethod == "QRIS" && paymentConfig.dynamicQrisEnabled && isOnline && grandTotalRupiah > 0L

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(colorScheme.tertiaryContainer.copy(alpha = 0.15f))
                        .padding(14.dp),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp), modifier = Modifier.weight(1f)) {
                    val providerSuffix = paymentConfig.activeProvider.takeIf { it.isNotBlank() }?.let { " ($it)" }.orEmpty()
                    Text(
                        text =
                            when {
                                isDynamicQrisAvailable -> "QRIS DINAMIS$providerSuffix"
                                selectedMethod == "QRIS" -> "PEMBAYARAN QRIS / E-WALLET"
                                selectedMethod == "TRANSFER" -> "PEMBAYARAN TRANSFER BANK"
                                selectedMethod == "CREDIT" -> "PEMBAYARAN KARTU KREDIT EDC"
                                else -> "PEMBAYARAN KARTU DEBIT EDC"
                            },
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = colorScheme.tertiary,
                    )
                    Text(
                        text =
                            if (isDynamicQrisAvailable) {
                                "Buat kode QRIS tepat Rp ${formatRupiahNumber(grandTotalRupiah)}. Pembayaran terverifikasi otomatis."
                            } else {
                                "Nominal otomatis pas sesuai tagihan: Rp ${formatRupiahNumber(grandTotalRupiah)}"
                            },
                        style = MaterialTheme.typography.bodySmall,
                        color = colorScheme.onSurfaceVariant,
                    )
                }
                Icon(
                    imageVector = if (isDynamicQrisAvailable) PosIcons.QrCode2 else PosIcons.CheckCircle,
                    contentDescription = null,
                    tint = colorScheme.tertiary,
                    modifier = Modifier.size(24.dp),
                )
            }

            if (isDynamicQrisAvailable) {
                PosPrimaryButton(
                    text = "Buat QRIS Dinamis",
                    onClick = onCreateDynamicQris,
                    icon = PosIcons.QrCode2,
                    enabled = !isProcessingPayment && !isCreatingDynamicQris,
                    loading = isCreatingDynamicQris,
                    modifier = Modifier.height(56.dp),
                )
                if (paymentConfig.allowManualQrisFallback) {
                    PosSecondaryButton(
                        text = "Catat QRIS Manual",
                        onClick = onManualQrisCheckout,
                        icon = PosIcons.CheckCircle,
                        loading = isProcessingPayment,
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                    )
                }
            } else if (selectedMethod == "QRIS") {
                val offlineDynamic = !isOnline && paymentConfig.dynamicQrisEnabled
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = if (offlineDynamic) extendedColors.warningContainer else colorScheme.surfaceContainerLow,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text =
                            if (offlineDynamic) {
                                "Mode offline: QRIS Dinamis tidak tersedia. Pencatatan QRIS manual aktif."
                            } else {
                                "Mode QRIS manual: pastikan pembayaran masuk sebelum menyelesaikan transaksi."
                            },
                        style = MaterialTheme.typography.bodySmall,
                        color = if (offlineDynamic) extendedColors.onWarningContainer else colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    )
                }
            }

            if (isCard) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Jenis Kartu:", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant)
                    FilterChip(selected = selectedMethod == "DEBIT", onClick = { onSelectCardType("DEBIT") }, label = { Text("Debit") })
                    FilterChip(selected = selectedMethod == "CREDIT", onClick = { onSelectCardType("CREDIT") }, label = { Text("Kredit") })
                }
                CheckoutCardInputs(traceNumber, cardLast4, onTraceChange, onLast4Change)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SplitTenderPanel(
    grandTotalRupiah: Long,
    drafts: List<CheckoutSplitDraft>,
    onUpdateDrafts: (List<CheckoutSplitDraft>) -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val splitSum = drafts.sumOf { it.amountDigits.toLongOrNull() ?: 0L }
    val splitRemaining = grandTotalRupiah - splitSum
    val methods = listOf("CASH" to "Tunai", "QRIS" to "QRIS", "DEBIT" to "Debit", "CREDIT" to "Kredit", "TRANSFER" to "Transfer")

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text =
                        when {
                            splitRemaining == 0L -> "Total split sudah pas"
                            splitRemaining > 0L -> "Sisa belum terbagi: Rp ${formatRupiahNumber(splitRemaining)}"
                            else -> "Kelebihan: Rp ${formatRupiahNumber(-splitRemaining)}"
                        },
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = if (splitRemaining == 0L) colorScheme.tertiary else colorScheme.error,
                )
                if (drafts.size < 4) {
                    TextButton(
                        onClick = {
                            val rem = splitRemaining.coerceAtLeast(0L).toString()
                            onUpdateDrafts(drafts + CheckoutSplitDraft("QRIS", rem, rem))
                        },
                    ) { Text("+ Tambah Metode") }
                }
            }

            drafts.forEachIndexed { idx, draft ->
                val isCard = draft.method == "DEBIT" || draft.method == "CREDIT"
                Column(
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(colorScheme.surfaceContainerLow)
                            .padding(10.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Pembayaran #${idx + 1}", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = colorScheme.onSurface)
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            if (splitRemaining != 0L) {
                                TextButton(
                                    onClick = {
                                        val otherSum = drafts.filterIndexed { i, _ -> i != idx }.sumOf { it.amountDigits.toLongOrNull() ?: 0L }
                                        val target = (grandTotalRupiah - otherSum).coerceAtLeast(0L).toString()
                                        onUpdateDrafts(
                                            drafts.mapIndexed { i, d ->
                                                if (i == idx) d.copy(amountDigits = target, cashGivenDigits = target) else d
                                            },
                                        )
                                    },
                                ) { Text("Paskan") }
                            }
                            if (drafts.size > 2) {
                                TextButton(onClick = { onUpdateDrafts(drafts.filterIndexed { i, _ -> i != idx }) }) {
                                    Text("Hapus", color = colorScheme.error)
                                }
                            }
                        }
                    }

                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        methods.forEach { (code, label) ->
                            FilterChip(
                                selected = draft.method == code,
                                onClick = {
                                    onUpdateDrafts(
                                        drafts.mapIndexed { i, d ->
                                            if (i == idx) d.copy(method = code, cashGivenDigits = d.amountDigits) else d
                                        },
                                    )
                                },
                                label = { Text(label, maxLines = 1) },
                            )
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        CheckoutTextField(
                            value = draft.amountDigits,
                            onValueChange = { raw ->
                                val digits = raw.filter { it.isDigit() }.take(10)
                                onUpdateDrafts(
                                    drafts.mapIndexed { i, d ->
                                        if (i == idx) d.copy(amountDigits = digits, cashGivenDigits = digits) else d
                                    },
                                )
                            },
                            placeholder = "Nominal Rp",
                            numeric = true,
                            modifier = Modifier.weight(1f),
                        )
                        if (draft.method == "CASH") {
                            CheckoutTextField(
                                value = draft.cashGivenDigits,
                                onValueChange = { raw ->
                                    val digits = raw.filter { it.isDigit() }.take(10)
                                    onUpdateDrafts(drafts.mapIndexed { i, d -> if (i == idx) d.copy(cashGivenDigits = digits) else d })
                                },
                                placeholder = "Tunai Diterima Rp",
                                numeric = true,
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }

                    if (isCard) {
                        CheckoutCardInputs(
                            traceNumber = draft.traceNumber,
                            cardLast4 = draft.cardLast4,
                            onTraceChange = { v ->
                                onUpdateDrafts(drafts.mapIndexed { i, d -> if (i == idx) d.copy(traceNumber = v) else d })
                            },
                            onLast4Change = { v ->
                                onUpdateDrafts(drafts.mapIndexed { i, d -> if (i == idx) d.copy(cardLast4 = v) else d })
                            },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CheckoutCardInputs(
    traceNumber: String,
    cardLast4: String,
    onTraceChange: (String) -> Unit,
    onLast4Change: (String) -> Unit,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
        CheckoutTextField(
            value = traceNumber,
            onValueChange = { raw -> onTraceChange(raw.filter { it.isLetterOrDigit() || it == '-' }.take(32)) },
            placeholder = "No. Trace EDC (wajib)",
            numeric = false,
            modifier = Modifier.weight(1.3f),
        )
        CheckoutTextField(
            value = cardLast4,
            onValueChange = { raw -> onLast4Change(raw.filter { it.isDigit() }.take(4)) },
            placeholder = "4 Digit Akhir",
            numeric = true,
            modifier = Modifier.weight(1f),
        )
    }
}

@Composable
private fun CheckoutTextField(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    numeric: Boolean,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    val placeholderColor = LocalGodinovColors.current.placeholder
    BasicTextField(
        value = value,
        onValueChange = onValueChange,
        singleLine = true,
        textStyle = MaterialTheme.typography.titleSmall.copy(color = colorScheme.onSurface),
        cursorBrush = SolidColor(colorScheme.primary),
        keyboardOptions =
            if (numeric) KeyboardOptions(keyboardType = KeyboardType.Number)
            else KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
        decorationBox = { inner ->
            Box(
                contentAlignment = Alignment.CenterStart,
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(colorScheme.surfaceContainerLowest)
                        .border(1.dp, colorScheme.outlineVariant, RoundedCornerShape(10.dp))
                        .padding(horizontal = 12.dp),
            ) {
                if (value.isEmpty()) {
                    Text(placeholder, style = MaterialTheme.typography.bodyMedium, color = placeholderColor)
                }
                inner()
            }
        },
        modifier = modifier,
    )
}
