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
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontStyle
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
    val subtleDivider = colorScheme.outlineVariant
    val isCenterHeader = receiptConfig.headerAlignment == ReceiptHeaderAlignment.CENTER
    val headerAlign = if (isCenterHeader) Alignment.CenterHorizontally else Alignment.Start
    val headerTextAlign = if (isCenterHeader) TextAlign.Center else TextAlign.Start
    val showWatermark = receiptConfig.showWatermark || !receiptConfig.isCustomEnabled
    val grayscaleFilter = remember { ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) }) }

    val resolvedTitle = receiptConfig.headerTitle.ifBlank { receipt.businessName.ifBlank { receipt.outletName }.ifBlank { "Outlet" } }
    val resolvedSubtitle = receiptConfig.headerSubtitle.ifBlank {
        if (receiptConfig.headerTitle.isBlank() && receipt.outletName.isNotBlank() && receipt.outletName != resolvedTitle) receipt.outletName else ""
    }
    val monoBase = MaterialTheme.typography.bodySmall.copy(fontFamily = JetBrainsMonoFontFamily, fontSize = 11.sp, lineHeight = 16.sp)
    val monoSmall = MaterialTheme.typography.labelSmall.copy(fontFamily = JetBrainsMonoFontFamily, fontSize = 10.sp, lineHeight = 14.sp)

    Surface(
        shape = RoundedCornerShape(10.dp),
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 3.dp,
        border = BorderStroke(1.dp, subtleDivider),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 18.dp)) {
            // Header Toko (selaras dengan Web ReceiptPreviewSimulator)
            Column(horizontalAlignment = headerAlign, verticalArrangement = Arrangement.spacedBy(3.dp), modifier = Modifier.fillMaxWidth()) {
                if (receiptConfig.isCustomEnabled && receiptConfig.showLogo && logoBitmap != null) {
                    Image(
                        bitmap = logoBitmap,
                        contentDescription = "Logo Outlet",
                        contentScale = ContentScale.Fit,
                        colorFilter = grayscaleFilter,
                        modifier = Modifier.heightIn(max = 46.dp).widthIn(max = 140.dp).padding(bottom = 4.dp),
                    )
                }
                Text(
                    text = resolvedTitle.uppercase(),
                    style = monoBase.copy(fontSize = 14.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.2).sp),
                    color = ink,
                    textAlign = headerTextAlign,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (resolvedSubtitle.isNotBlank()) {
                    Text(resolvedSubtitle, style = monoBase.copy(fontWeight = FontWeight.SemiBold), color = mutedInk, textAlign = headerTextAlign)
                }
                if (receiptConfig.showAddress && receipt.outletAddress.isNotBlank()) {
                    Text(receipt.outletAddress, style = monoBase, color = mutedInk, textAlign = headerTextAlign)
                }
                if (receiptConfig.phoneOverride.isNotBlank()) {
                    Text("Telp: ${receiptConfig.phoneOverride}", style = monoBase, color = mutedInk, textAlign = headerTextAlign)
                }
                if (receiptConfig.headerNote.isNotBlank()) {
                    Text(receiptConfig.headerNote, style = monoBase, color = mutedInk, textAlign = headerTextAlign)
                }
                if (!receipt.statusBadge.isNullOrBlank()) {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = if (receipt.statusIsError) colorScheme.errorContainer else colorScheme.secondaryContainer,
                        modifier = Modifier.padding(top = 4.dp),
                    ) {
                        Text(
                            text = receipt.statusBadge,
                            style = monoSmall.copy(fontWeight = FontWeight.Bold),
                            color = if (receipt.statusIsError) colorScheme.onErrorContainer else colorScheme.onSecondaryContainer,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp),
                        )
                    }
                }
            }

            ReceiptSeparator(receiptConfig.separatorStyle, ink, subtleDivider)

            // Metadata Transaksi
            Column(verticalArrangement = Arrangement.spacedBy(2.dp), modifier = Modifier.fillMaxWidth()) {
                ReceiptMetaRow("No. Struk", receipt.shortCode, boldValue = true, ink = ink, mutedInk = mutedInk, style = monoBase)
                ReceiptMetaRow("Tanggal", receipt.timestampLabel, boldValue = false, ink = mutedInk, mutedInk = mutedInk, style = monoBase)
                if (receiptConfig.showCashier && receipt.cashierName.isNotBlank()) {
                    ReceiptMetaRow("Kasir", receipt.cashierName, boldValue = false, ink = mutedInk, mutedInk = mutedInk, style = monoBase)
                }
                if (receiptConfig.showCustomer && receipt.customerName.isNotBlank()) {
                    ReceiptMetaRow("Pelanggan", receipt.customerName, boldValue = false, ink = mutedInk, mutedInk = mutedInk, style = monoBase)
                }
            }

            ReceiptSeparator(receiptConfig.separatorStyle, ink, subtleDivider)

            // Daftar Item
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                if (receipt.lines.isEmpty()) {
                    Text(receipt.emptyLinesHint, style = monoBase, color = mutedInk)
                } else {
                    receipt.lines.forEach { item ->
                        Column(verticalArrangement = Arrangement.spacedBy(1.dp), modifier = Modifier.fillMaxWidth()) {
                            Text(item.name, style = monoBase.copy(fontWeight = FontWeight.SemiBold), color = ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                                Text("${item.quantity} x Rp ${formatRupiahNumber(item.unitPriceRupiah)}", style = monoBase, color = mutedInk)
                                Text("Rp ${formatRupiahNumber(item.lineTotalRupiah)}", style = monoBase.copy(fontWeight = FontWeight.Medium), color = ink)
                            }
                            if (receiptConfig.showItemNotes && item.note.isNotBlank()) {
                                Text("Catatan: ${item.note}", style = monoSmall.copy(fontStyle = FontStyle.Italic), color = mutedInk, modifier = Modifier.padding(start = 8.dp))
                            }
                            if (receiptConfig.showDiscountBreakdown && item.discountRupiah > 0L) {
                                Text("Diskon item: -Rp ${formatRupiahNumber(item.discountRupiah)}", style = monoSmall, color = mutedInk, modifier = Modifier.padding(start = 8.dp))
                            }
                        }
                    }
                }
            }

            ReceiptSeparator(receiptConfig.separatorStyle, ink, subtleDivider)

            // Ringkasan Total & Pembayaran
            Column(verticalArrangement = Arrangement.spacedBy(3.dp), modifier = Modifier.fillMaxWidth()) {
                if (receiptConfig.showDiscountBreakdown) {
                    ReceiptCalcRow("Subtotal", "Rp ${formatRupiahNumber(receipt.subtotalRupiah)}", mutedInk, monoBase)
                    receipt.discounts.forEach { d ->
                        ReceiptCalcRow(d.label, "-Rp ${formatRupiahNumber(d.amountRupiah)}", mutedInk, monoBase)
                    }
                    if (receipt.discounts.isEmpty() && receipt.totalDiscountRupiah > 0L) {
                        ReceiptCalcRow("Diskon", "-Rp ${formatRupiahNumber(receipt.totalDiscountRupiah)}", mutedInk, monoBase)
                    }
                    if (receipt.taxRupiah > 0L) {
                        ReceiptCalcRow("Pajak (${receipt.taxPercent}%)", "Rp ${formatRupiahNumber(receipt.taxRupiah)}", mutedInk, monoBase)
                    }
                }

                Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(top = 2.dp)) {
                    Text("TOTAL", style = monoBase.copy(fontSize = 13.sp, fontWeight = FontWeight.Bold), color = ink)
                    Text("Rp ${formatRupiahNumber(receipt.grandTotalRupiah)}", style = monoBase.copy(fontSize = 13.sp, fontWeight = FontWeight.Bold), color = ink)
                }

                if (receiptConfig.showPaymentDetail) {
                    Spacer(modifier = Modifier.height(4.dp))
                    ReceiptCalcRow(receipt.paymentMethodLabel, "Rp ${formatRupiahNumber(receipt.tenderedRupiah)}", mutedInk, monoBase)
                    val isShort = receipt.changeOrDeficitRupiah < 0L
                    ReceiptCalcRow(
                        label = if (isShort) "Kurang" else "Kembali",
                        value = if (isShort) "Rp ${formatRupiahNumber(-receipt.changeOrDeficitRupiah)}" else "Rp ${formatRupiahNumber(receipt.changeOrDeficitRupiah)}",
                        ink = if (isShort) colorScheme.error else mutedInk,
                        style = monoBase,
                    )
                }
            }

            ReceiptSeparator(receiptConfig.separatorStyle, ink, subtleDivider)

            // Footer, QR Code kotak, dan Watermark (urutan 100% sama dengan Web)
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                val footer = receiptConfig.footerText.ifBlank { ReceiptConfigState.DEFAULT_FOOTER_TEXT }
                Text(footer, style = monoBase, color = mutedInk, textAlign = TextAlign.Center)

                if (receiptConfig.showQrCode) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.padding(top = 2.dp)) {
                        ReceiptQrMatrix(seed = receipt.shortCode, color = ink, modifier = Modifier.size(84.dp))
                        Text(receipt.shortCode, style = monoSmall, color = mutedInk)
                    }
                }

                if (showWatermark) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.fillMaxWidth().padding(top = 4.dp)) {
                        HorizontalDivider(thickness = 0.5.dp, color = subtleDivider.copy(alpha = 0.6f))
                        Spacer(modifier = Modifier.height(4.dp))
                        Image(
                            painter = painterResource(id = R.drawable.godinov_pos_logo),
                            contentDescription = "Godinov POS",
                            contentScale = ContentScale.Fit,
                            colorFilter = grayscaleFilter,
                            alpha = 0.8f,
                            modifier = Modifier.height(16.dp),
                        )
                        Text("Powered by Godinov POS", style = monoSmall, color = mutedInk)
                    }
                }
            }
        }
    }
}

@Composable
private fun ReceiptSeparator(style: ReceiptSeparatorStyle, ink: Color, subtleDivider: Color) {
    when (style) {
        ReceiptSeparatorStyle.CLEAN ->
            HorizontalDivider(thickness = 0.5.dp, color = subtleDivider.copy(alpha = 0.6f), modifier = Modifier.padding(vertical = 10.dp))
        ReceiptSeparatorStyle.EQUALS ->
            Canvas(modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp).height(4.dp)) {
                drawLine(color = ink.copy(alpha = 0.5f), start = Offset(0f, 0.5f), end = Offset(size.width, 0.5f), strokeWidth = 1.dp.toPx())
                drawLine(color = ink.copy(alpha = 0.5f), start = Offset(0f, size.height - 0.5f), end = Offset(size.width, size.height - 0.5f), strokeWidth = 1.dp.toPx())
            }
        ReceiptSeparatorStyle.DOTTED ->
            Canvas(modifier = Modifier.fillMaxWidth().padding(vertical = 10.dp).height(1.dp)) {
                drawLine(color = ink.copy(alpha = 0.45f), start = Offset(0f, 0f), end = Offset(size.width, 0f), strokeWidth = size.height, pathEffect = PathEffect.dashPathEffect(floatArrayOf(3f, 6f), 0f))
            }
        ReceiptSeparatorStyle.DASHED ->
            Canvas(modifier = Modifier.fillMaxWidth().padding(vertical = 10.dp).height(1.dp)) {
                drawLine(color = ink.copy(alpha = 0.45f), start = Offset(0f, 0f), end = Offset(size.width, 0f), strokeWidth = size.height, pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f))
            }
    }
}

@Composable
private fun ReceiptMetaRow(
    label: String,
    value: String,
    boldValue: Boolean,
    ink: Color,
    mutedInk: Color,
    style: androidx.compose.ui.text.TextStyle,
) {
    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
        Text(label, style = style, color = mutedInk)
        Text(
            text = value,
            style = if (boldValue) style.copy(fontWeight = FontWeight.SemiBold) else style,
            color = ink,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun ReceiptCalcRow(
    label: String,
    value: String,
    ink: Color,
    style: androidx.compose.ui.text.TextStyle,
) {
    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
        Text(label, style = style, color = ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(end = 8.dp))
        Text(value, style = style, color = ink)
    }
}

@Composable
private fun ReceiptQrMatrix(seed: String, color: Color, modifier: Modifier = Modifier) {
    val gridSize = 21
    val hash = remember(seed) { seed.hashCode() }
    Canvas(modifier = modifier) {
        val cell = size.width / gridSize
        fun drawFinder(ox: Int, oy: Int) {
            for (y in 0..6) {
                for (x in 0..6) {
                    val border = x == 0 || x == 6 || y == 0 || y == 6
                    val core = x in 2..4 && y in 2..4
                    if (border || core) {
                        drawRect(color = color, topLeft = Offset((ox + x) * cell, (oy + y) * cell), size = Size(cell, cell))
                    }
                }
            }
        }
        drawFinder(0, 0)
        drawFinder(gridSize - 7, 0)
        drawFinder(0, gridSize - 7)
        for (y in 0 until gridSize) {
            for (x in 0 until gridSize) {
                val inFinder = (x < 8 && y < 8) || (x >= gridSize - 8 && y < 8) || (x < 8 && y >= gridSize - 8)
                if (!inFinder) {
                    val bit = ((x * 31 + y * 17 + hash) ushr ((x + y) and 7)) and 1
                    if (bit == 1) {
                        drawRect(color = color, topLeft = Offset(x * cell, y * cell), size = Size(cell, cell))
                    }
                }
            }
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
            timestampLabel = "02 Des 2026 14:35",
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
                shortCode = "GNV-261202-A7F3", timestampLabel = "02 Des 2026 14:35",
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
