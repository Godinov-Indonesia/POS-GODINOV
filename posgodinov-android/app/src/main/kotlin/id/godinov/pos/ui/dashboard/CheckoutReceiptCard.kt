package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.icons.Sell
import id.godinov.pos.ui.theme.JetBrainsMonoFontFamily
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
internal fun CheckoutReceiptCard(
    uiState: DashboardUiState,
    paymentMethodLabel: String,
    tenderedRupiah: Long,
    changeOrDeficitRupiah: Long,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    val ink = colorScheme.onSurface
    val timestampLabel = remember {
        SimpleDateFormat("dd MMM yyyy • HH:mm:ss", Locale.forLanguageTag("id-ID")).format(Date())
    }
    val previewCode = remember {
        "TRX-" + SimpleDateFormat("yyyyMMdd-HHmm", Locale.US).format(Date())
    }
    val customerLabel =
        uiState.activeMenuQrOrder?.let { "${it.customerName} (${it.tableLabel})" }
            ?: uiState.attachedMember?.let { "${it.name} [${it.tier}]" }
            ?: "Umum"
    val manualDiscountRupiah =
        (uiState.discountRupiah - uiState.promoEvaluation.totalPromoDiscountRupiah).coerceAtLeast(0L)

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 6.dp,
        border = BorderStroke(1.dp, ink),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            DashedReceiptDivider(color = ink)
            Spacer(modifier = Modifier.height(8.dp))

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(2.dp),
                modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(PosIcons.Storefront, contentDescription = null, tint = ink, modifier = Modifier.size(20.dp))
                    Text(
                        text = uiState.businessName.ifBlank { "GODINOV POS" }.uppercase(),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = ink,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                if (uiState.outletName.isNotBlank()) {
                    Text(
                        text = uiState.outletName,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Medium,
                        color = ink,
                        textAlign = TextAlign.Center,
                    )
                }
                uiState.terminal?.serialOutlet?.takeIf { it.isNotBlank() }?.let { serial ->
                    Text(
                        text = "Terminal: $serial",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Normal,
                        color = ink,
                        textAlign = TextAlign.Center,
                    )
                }
            }

            DashedReceiptDivider(color = ink)

            Column(
                verticalArrangement = Arrangement.spacedBy(4.dp),
                modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
            ) {
                ReceiptMetaRow("No. Transaksi", previewCode, boldValue = true, ink = ink)
                ReceiptMetaRow("Waktu", "$timestampLabel WIB", boldValue = false, ink = ink)
                ReceiptMetaRow("Kasir", uiState.activeShift?.staffName ?: "-", boldValue = false, ink = ink)
                ReceiptMetaRow("Pelanggan", customerLabel, boldValue = true, ink = ink)
            }

            DashedReceiptDivider(color = ink)

            Column(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
            ) {
                uiState.cart.items.forEach { item ->
                    Column(modifier = Modifier.fillMaxWidth()) {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                            Text(
                                text = item.productName,
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.SemiBold,
                                color = ink,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f).padding(end = 8.dp),
                            )
                            Text(
                                text = "Rp ${formatRupiahNumber(item.lineTotalRupiah)}",
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.SemiBold,
                                color = ink,
                            )
                        }
                        val noteSuffix = if (item.note.isNotBlank()) " (${item.note})" else ""
                        Text(
                            text = "${item.quantity} x @ Rp ${formatRupiahNumber(item.unitPriceRupiah)}$noteSuffix",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Normal,
                            color = ink,
                            modifier = Modifier.padding(start = 8.dp),
                        )
                    }
                }
            }

            DashedReceiptDivider(color = ink)

            Column(
                verticalArrangement = Arrangement.spacedBy(4.dp),
                modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
            ) {
                ReceiptCalcRow("Subtotal (${uiState.itemCount} Item)", "Rp ${formatRupiahNumber(uiState.subtotalRupiah)}", ink)
                uiState.promoEvaluation.appliedPromos.forEach { promo ->
                    ReceiptCalcRow(promo.name, "-Rp ${formatRupiahNumber(promo.discountRupiah)}", ink, PosIcons.Sell)
                }
                if (manualDiscountRupiah > 0L) {
                    ReceiptCalcRow("Diskon Tambahan", "-Rp ${formatRupiahNumber(manualDiscountRupiah)}", ink, PosIcons.Percent)
                }
                if (uiState.taxRupiah > 0L) {
                    ReceiptCalcRow("Pajak (${uiState.taxPercent}%)", "Rp ${formatRupiahNumber(uiState.taxRupiah)}", ink)
                }
            }

            DashedReceiptDivider(color = ink)

            Column(
                verticalArrangement = Arrangement.spacedBy(4.dp),
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.Bottom,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth().padding(bottom = 4.dp),
                ) {
                    Text("TOTAL AKHIR", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = ink)
                    Text(
                        text = "Rp ${formatRupiahNumber(uiState.grandTotalRupiah)}",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = ink,
                    )
                }
                HorizontalDivider(thickness = 1.dp, color = ink)
                Spacer(modifier = Modifier.height(2.dp))
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Metode: $paymentMethodLabel", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium, color = ink)
                    Text("Rp ${formatRupiahNumber(tenderedRupiah)}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = ink)
                }
                val isShort = changeOrDeficitRupiah < 0L
                val statusColor = if (isShort) colorScheme.error else ink
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = if (isShort) "Status Bayar" else "Kembalian",
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.Bold,
                        color = statusColor,
                    )
                    Text(
                        text = if (isShort) "Kurang Rp ${formatRupiahNumber(-changeOrDeficitRupiah)}" else "Rp ${formatRupiahNumber(changeOrDeficitRupiah)}",
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.Bold,
                        color = statusColor,
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            DashedReceiptDivider(color = ink)

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp),
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            ) {
                Text(
                    text = "TERIMA KASIH ATAS KUNJUNGAN ANDA!",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = ink,
                    textAlign = TextAlign.Center,
                )
                Text(
                    text = "Simpan struk ini sebagai bukti pembayaran sah.",
                    style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp),
                    color = ink,
                    textAlign = TextAlign.Center,
                )
                Spacer(modifier = Modifier.height(4.dp))
                ReceiptBarcodeStrip(color = ink)
                Text(
                    text = "$previewCode-${uiState.grandTotalRupiah}",
                    style = MaterialTheme.typography.labelSmall.copy(
                        fontFamily = JetBrainsMonoFontFamily,
                        fontSize = 10.sp,
                        letterSpacing = 1.2.sp,
                    ),
                    color = ink,
                )
            }
        }
    }
}

@Composable
private fun DashedReceiptDivider(color: Color) {
    Canvas(modifier = Modifier.fillMaxWidth().height(1.dp)) {
        drawLine(
            color = color,
            start = Offset(0f, 0f),
            end = Offset(size.width, 0f),
            strokeWidth = size.height,
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f),
        )
    }
}

@Composable
private fun ReceiptMetaRow(label: String, value: String, boldValue: Boolean, ink: Color) {
    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
        Text(label, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Normal, color = ink)
        Text(
            text = value,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = if (boldValue) FontWeight.SemiBold else FontWeight.Normal,
            color = ink,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun ReceiptCalcRow(label: String, value: String, ink: Color, leadingIcon: ImageVector? = null) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            modifier = Modifier.weight(1f).padding(end = 8.dp),
        ) {
            if (leadingIcon != null) {
                Icon(leadingIcon, contentDescription = null, tint = ink, modifier = Modifier.size(14.dp))
            }
            Text(
                text = label,
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = ink,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Text(value, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium, color = ink)
    }
}

@Composable
private fun ReceiptBarcodeStrip(color: Color) {
    val barWidths = remember { intArrayOf(2, 1, 3, 1, 4, 2, 1, 3, 2, 1, 3, 4, 1, 2, 1, 3, 2, 4, 1, 2, 3, 1, 2) }
    Canvas(modifier = Modifier.height(34.dp).fillMaxWidth(0.65f)) {
        val totalUnits = barWidths.sum() + (barWidths.size - 1) * 2
        val unitWidth = size.width / totalUnits.toFloat()
        var x = 0f
        barWidths.forEach { units ->
            val w = units * unitWidth
            drawRect(color = color, topLeft = Offset(x, 0f), size = Size(w, size.height))
            x += w + (unitWidth * 2f)
        }
    }
}
