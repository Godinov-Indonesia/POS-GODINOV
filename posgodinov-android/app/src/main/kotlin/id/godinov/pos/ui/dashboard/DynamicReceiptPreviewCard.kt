package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.R
import id.godinov.pos.data.local.ReceiptConfigState
import id.godinov.pos.data.local.ReceiptHeaderAlignment
import id.godinov.pos.data.local.ReceiptSeparatorStyle
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.icons.Sell
import id.godinov.pos.ui.theme.GodinovPosTheme
import id.godinov.pos.ui.theme.JetBrainsMonoFontFamily

internal data class ReceiptPreviewLine(
    val name: String,
    val quantity: Int,
    val unitPriceRupiah: Long,
    val lineTotalRupiah: Long,
    val discountRupiah: Long = 0L,
    val note: String = "",
)

internal data class ReceiptPreviewDiscountItem(val label: String, val amountRupiah: Long, val isPromo: Boolean = true)

internal data class ReceiptPreviewModel(
    val shortCode: String,
    val timestampLabel: String,
    val businessName: String,
    val outletName: String,
    val outletAddress: String = "",
    val terminalSerial: String = "",
    val cashierName: String = "",
    val customerName: String = "Umum",
    val lines: List<ReceiptPreviewLine> = emptyList(),
    val subtotalRupiah: Long = 0L,
    val discounts: List<ReceiptPreviewDiscountItem> = emptyList(),
    val totalDiscountRupiah: Long = 0L,
    val taxPercent: Int = 0,
    val taxRupiah: Long = 0L,
    val grandTotalRupiah: Long = 0L,
    val paymentMethodLabel: String = "Tunai",
    val tenderedRupiah: Long = grandTotalRupiah,
    val changeOrDeficitRupiah: Long = 0L,
    val statusBadge: String? = null,
    val statusIsError: Boolean = false,
    val emptyLinesHint: String = "Tidak ada item pada transaksi ini.",
)

@Composable
internal fun DynamicReceiptPreviewCard(
    receipt: ReceiptPreviewModel,
    receiptConfig: ReceiptConfigState,
    modifier: Modifier = Modifier,
    logoBitmap: ImageBitmap? = null,
) {
    val colorScheme = MaterialTheme.colorScheme
    val ink = colorScheme.onSurface
    val mutedInk = colorScheme.onSurfaceVariant
    val isCenterHeader = receiptConfig.headerAlignment == ReceiptHeaderAlignment.CENTER
    val headerAlign = if (isCenterHeader) Alignment.CenterHorizontally else Alignment.Start
    val headerTextAlign = if (isCenterHeader) TextAlign.Center else TextAlign.Start
    val showWatermark = receiptConfig.showWatermark || !receiptConfig.isCustomEnabled

    val resolvedTitle = receiptConfig.headerTitle.ifBlank { receipt.outletName.ifBlank { receipt.businessName }.ifBlank { "Outlet" } }
    val resolvedSubtitle = receiptConfig.headerSubtitle.ifBlank {
        if (receiptConfig.headerTitle.isBlank() && receipt.businessName.isNotBlank() && receipt.businessName != receipt.outletName) receipt.businessName else ""
    }

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 4.dp,
        border = BorderStroke(1.dp, colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            ReceiptSeparator(receiptConfig.separatorStyle, ink)
            Spacer(modifier = Modifier.height(8.dp))

            Column(horizontalAlignment = headerAlign, verticalArrangement = Arrangement.spacedBy(3.dp), modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)) {
                if (receiptConfig.isCustomEnabled && receiptConfig.showLogo && logoBitmap != null) {
                    Image(
                        bitmap = logoBitmap, contentDescription = "Logo Outlet", contentScale = ContentScale.Fit,
                        modifier = Modifier.heightIn(max = 56.dp).widthIn(max = 180.dp).padding(bottom = 4.dp),
                    )
                }
                Text(resolvedTitle.uppercase(), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = ink, textAlign = headerTextAlign, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (resolvedSubtitle.isNotBlank()) Text(resolvedSubtitle, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Medium, color = ink, textAlign = headerTextAlign)
                if (receiptConfig.showAddress && receipt.outletAddress.isNotBlank()) Text(receipt.outletAddress, style = MaterialTheme.typography.labelSmall, color = mutedInk, textAlign = headerTextAlign)
                if (receiptConfig.phoneOverride.isNotBlank()) Text("Telp: ${receiptConfig.phoneOverride}", style = MaterialTheme.typography.labelSmall, color = mutedInk, textAlign = headerTextAlign)
                if (receipt.terminalSerial.isNotBlank()) Text("Terminal: ${receipt.terminalSerial}", style = MaterialTheme.typography.labelSmall, color = mutedInk, textAlign = headerTextAlign)
                if (receiptConfig.headerNote.isNotBlank()) Text(receiptConfig.headerNote, style = MaterialTheme.typography.bodySmall, color = mutedInk, textAlign = headerTextAlign)
                if (!receipt.statusBadge.isNullOrBlank()) {
                    Surface(shape = RoundedCornerShape(50), color = if (receipt.statusIsError) colorScheme.errorContainer else colorScheme.secondaryContainer, modifier = Modifier.padding(top = 2.dp)) {
                        Text(receipt.statusBadge, style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold), color = if (receipt.statusIsError) colorScheme.onErrorContainer else colorScheme.onSecondaryContainer, modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp))
                    }
                }
            }

            ReceiptSeparator(receiptConfig.separatorStyle, ink)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                ReceiptMetaRow("No. Transaksi", receipt.shortCode, boldValue = true, ink = ink, mono = true)
                ReceiptMetaRow("Waktu", receipt.timestampLabel, boldValue = false, ink = ink)
                if (receiptConfig.showCashier && receipt.cashierName.isNotBlank()) ReceiptMetaRow("Kasir", receipt.cashierName, boldValue = false, ink = ink)
                if (receiptConfig.showCustomer && receipt.customerName.isNotBlank()) ReceiptMetaRow("Pelanggan", receipt.customerName, boldValue = true, ink = ink)
            }

            ReceiptSeparator(receiptConfig.separatorStyle, ink)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                if (receipt.lines.isEmpty()) {
                    Text(receipt.emptyLinesHint, style = MaterialTheme.typography.bodySmall, color = mutedInk)
                } else {
                    receipt.lines.forEach { item ->
                        Column(modifier = Modifier.fillMaxWidth()) {
                            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                                Text(item.name, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = ink, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(end = 8.dp))
                                Text("Rp ${formatRupiahNumber(item.lineTotalRupiah)}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = ink)
                            }
                            val noteSuffix = if (receiptConfig.showItemNotes && item.note.isNotBlank()) " (${item.note})" else ""
                            Text("${item.quantity} x @ Rp ${formatRupiahNumber(item.unitPriceRupiah)}$noteSuffix", style = MaterialTheme.typography.labelSmall, color = mutedInk, modifier = Modifier.padding(start = 8.dp))
                            if (receiptConfig.showDiscountBreakdown && item.discountRupiah > 0L) {
                                Text("Diskon item: -Rp ${formatRupiahNumber(item.discountRupiah)}", style = MaterialTheme.typography.labelSmall, color = colorScheme.primary, modifier = Modifier.padding(start = 8.dp))
                            }
                        }
                    }
                }
            }

            ReceiptSeparator(receiptConfig.separatorStyle, ink)
            if (receiptConfig.showDiscountBreakdown) {
                val totalQty = receipt.lines.sumOf { it.quantity }
                val subLabel = if (totalQty > 0) "Subtotal ($totalQty Item)" else "Subtotal"
                Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                    ReceiptCalcRow(subLabel, "Rp ${formatRupiahNumber(receipt.subtotalRupiah)}", ink)
                    receipt.discounts.forEach { d -> ReceiptCalcRow(d.label, "-Rp ${formatRupiahNumber(d.amountRupiah)}", ink, if (d.isPromo) PosIcons.Sell else PosIcons.Percent) }
                    if (receipt.discounts.isEmpty() && receipt.totalDiscountRupiah > 0L) ReceiptCalcRow("Diskon", "-Rp ${formatRupiahNumber(receipt.totalDiscountRupiah)}", ink, PosIcons.Percent)
                    if (receipt.taxRupiah > 0L) ReceiptCalcRow("Pajak (${receipt.taxPercent}%)", "Rp ${formatRupiahNumber(receipt.taxRupiah)}", ink)
                }
                ReceiptSeparator(receiptConfig.separatorStyle, ink)
            }

            Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().padding(bottom = 4.dp)) {
                    Text("TOTAL AKHIR", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = ink)
                    Text("Rp ${formatRupiahNumber(receipt.grandTotalRupiah)}", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = ink)
                }
                if (receiptConfig.showPaymentDetail) {
                    HorizontalDivider(thickness = 1.dp, color = colorScheme.outlineVariant)
                    Spacer(modifier = Modifier.height(2.dp))
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Metode: ${receipt.paymentMethodLabel}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium, color = ink)
                        Text("Rp ${formatRupiahNumber(receipt.tenderedRupiah)}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = ink)
                    }
                    val isShort = receipt.changeOrDeficitRupiah < 0L
                    val statusColor = if (isShort) colorScheme.error else ink
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text(if (isShort) "Status Bayar" else "Kembalian", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = statusColor)
                        Text(if (isShort) "Kurang Rp ${formatRupiahNumber(-receipt.changeOrDeficitRupiah)}" else "Rp ${formatRupiahNumber(receipt.changeOrDeficitRupiah)}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = statusColor)
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            ReceiptSeparator(receiptConfig.separatorStyle, ink)

            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().padding(top = 10.dp)) {
                if (receiptConfig.showQrCode) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(PosIcons.QrCode2, contentDescription = null, tint = ink, modifier = Modifier.size(34.dp))
                        ReceiptBarcodeStrip(color = ink, modifier = Modifier.weight(1f, fill = false))
                    }
                    Text(receipt.shortCode, style = MaterialTheme.typography.labelSmall.copy(fontFamily = JetBrainsMonoFontFamily, fontSize = 10.sp, letterSpacing = 1.2.sp), color = ink)
                }
                Text(receiptConfig.footerText.ifBlank { ReceiptConfigState.DEFAULT_FOOTER_TEXT }, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = ink, textAlign = TextAlign.Center)
                if (showWatermark) {
                    HorizontalDivider(thickness = 0.5.dp, color = colorScheme.outlineVariant, modifier = Modifier.padding(top = 4.dp))
                    Image(painter = painterResource(id = R.drawable.godinov_pos_logo), contentDescription = "Godinov POS", contentScale = ContentScale.Fit, modifier = Modifier.height(20.dp))
                    Text("Powered by Godinov POS", style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = mutedInk)
                }
            }
        }
    }
}

@Composable
private fun ReceiptSeparator(style: ReceiptSeparatorStyle, color: Color) {
    when (style) {
        ReceiptSeparatorStyle.CLEAN -> Spacer(modifier = Modifier.height(4.dp))
        ReceiptSeparatorStyle.EQUALS ->
            Canvas(modifier = Modifier.fillMaxWidth().height(4.dp)) {
                drawLine(color = color, start = Offset(0f, 0.5f), end = Offset(size.width, 0.5f), strokeWidth = 1.dp.toPx())
                drawLine(color = color, start = Offset(0f, size.height - 0.5f), end = Offset(size.width, size.height - 0.5f), strokeWidth = 1.dp.toPx())
            }
        ReceiptSeparatorStyle.DOTTED ->
            Canvas(modifier = Modifier.fillMaxWidth().height(1.dp)) {
                drawLine(color = color, start = Offset(0f, 0f), end = Offset(size.width, 0f), strokeWidth = size.height, pathEffect = PathEffect.dashPathEffect(floatArrayOf(3f, 6f), 0f))
            }
        ReceiptSeparatorStyle.DASHED ->
            Canvas(modifier = Modifier.fillMaxWidth().height(1.dp)) {
                drawLine(color = color, start = Offset(0f, 0f), end = Offset(size.width, 0f), strokeWidth = size.height, pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f))
            }
    }
}

@Composable
private fun ReceiptMetaRow(label: String, value: String, boldValue: Boolean, ink: Color, mono: Boolean = false) {
    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = ink)
        Text(
            text = value,
            style = if (mono) MaterialTheme.typography.labelSmall.copy(fontFamily = JetBrainsMonoFontFamily) else MaterialTheme.typography.labelSmall,
            fontWeight = if (boldValue) FontWeight.SemiBold else FontWeight.Normal,
            color = ink, maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun ReceiptCalcRow(label: String, value: String, ink: Color, leadingIcon: ImageVector? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.weight(1f).padding(end = 8.dp)) {
            if (leadingIcon != null) Icon(leadingIcon, contentDescription = null, tint = ink, modifier = Modifier.size(14.dp))
            Text(label, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium, color = ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Text(value, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium, color = ink)
    }
}

@Composable
private fun ReceiptBarcodeStrip(color: Color, modifier: Modifier = Modifier) {
    val barWidths = remember { intArrayOf(2, 1, 3, 1, 4, 2, 1, 3, 2, 1, 3, 4, 1, 2, 1, 3, 2, 4, 1, 2, 3, 1, 2) }
    Canvas(modifier = modifier.height(30.dp).widthIn(min = 140.dp, max = 210.dp).fillMaxWidth(0.6f)) {
        val unitWidth = size.width / (barWidths.sum() + (barWidths.size - 1) * 2).toFloat()
        var x = 0f
        barWidths.forEach { units ->
            val w = units * unitWidth
            drawRect(color = color, topLeft = Offset(x, 0f), size = Size(w, size.height))
            x += w + (unitWidth * 2f)
        }
    }
}

@Composable
internal fun SettingsReceiptPreviewSection(
    businessName: String,
    outletName: String,
    outletAddress: String,
    receiptConfig: ReceiptConfigState,
    logoBitmap: ImageBitmap?,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    val sampleReceipt = remember(businessName, outletName, outletAddress, receiptConfig.prefix) {
        ReceiptPreviewModel(
            shortCode = "${receiptConfig.prefix}-CONTOH-0001",
            timestampLabel = "Contoh Pratinjau Struk",
            businessName = businessName,
            outletName = outletName,
            outletAddress = outletAddress,
            cashierName = "Kasir",
            customerName = "Pelanggan",
            lines = listOf(ReceiptPreviewLine("Menu Contoh", 1, 25_000L, 25_000L)),
            subtotalRupiah = 25_000L,
            grandTotalRupiah = 25_000L,
            paymentMethodLabel = "Tunai",
            tenderedRupiah = 50_000L,
            changeOrDeficitRupiah = 25_000L,
        )
    }
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 2.dp,
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth().padding(18.dp)) {
            Text(
                text = "Pratinjau Struk (Sinkron Web)",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )
            Text(
                text = "Desain header, logo, pemisah, dan catatan kaki mengikuti pengaturan Receipt Designer di dasbor web.",
                style = MaterialTheme.typography.bodySmall,
                color = colorScheme.onSurfaceVariant,
            )
            DynamicReceiptPreviewCard(receipt = sampleReceipt, receiptConfig = receiptConfig, logoBitmap = logoBitmap)
        }
    }
}

@Preview(name = "Dynamic Receipt Preview Free", widthDp = 390, showBackground = true)
@Composable
private fun PreviewDynamicReceiptFree() {
    GodinovPosTheme {
        DynamicReceiptPreviewCard(
            receipt = ReceiptPreviewModel(
                shortCode = "GNV-261202-A7F3", timestampLabel = "02 Des 2026 - 14:22 WIB",
                businessName = "Kopi Nusantara", outletName = "Outlet Sudirman", outletAddress = "Jl. Sudirman No. 45",
                cashierName = "Bayu P.", customerName = "Kak Dimas",
                lines = listOf(ReceiptPreviewLine("Kopi Susu Gula Aren", 2, 18_000L, 36_000L, note = "Less Sugar")),
                subtotalRupiah = 36_000L, grandTotalRupiah = 36_000L, paymentMethodLabel = "Tunai",
                tenderedRupiah = 50_000L, changeOrDeficitRupiah = 14_000L,
            ),
            receiptConfig = ReceiptConfigState(),
            modifier = Modifier.padding(12.dp),
        )
    }
}
