package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.ui.icons.AccountBalance
import id.godinov.pos.ui.icons.CreditCard
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.icons.Stars

@Composable
internal fun CheckoutBackButton(
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(50),
        color = colorScheme.surfaceContainer,
        shadowElevation = 1.dp,
        modifier = modifier.height(44.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier.padding(horizontal = 16.dp),
        ) {
            Icon(PosIcons.ArrowBack, contentDescription = "Kembali ke Kasir", tint = colorScheme.onSurface, modifier = Modifier.size(20.dp))
            Text("Kembali ke Kasir", style = MaterialTheme.typography.titleSmall, color = colorScheme.onSurface)
        }
    }
}

@Composable
internal fun CheckoutMethodHeaderRow(
    isSplitMode: Boolean,
    canToggleSplit: Boolean,
    isProcessing: Boolean,
    onToggleSplit: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Text(
            text = if (isSplitMode) "SPLIT PEMBAYARAN" else "METODE PEMBAYARAN",
            style = MaterialTheme.typography.labelMedium,
            color = colorScheme.onSurfaceVariant,
        )
        if (canToggleSplit) {
            FilterChip(
                selected = isSplitMode,
                enabled = !isProcessing,
                onClick = onToggleSplit,
                label = { Text(if (isSplitMode) "Split Bayar Aktif" else "Split Bayar") },
            )
        }
    }
}

@Composable
internal fun CheckoutTotalHeroCard(
    uiState: DashboardUiState,
    isWide: Boolean,
) {
    val colorScheme = MaterialTheme.colorScheme
    val customerName =
        uiState.activeMenuQrOrder?.let { "${it.customerName} (${it.tableLabel})" }
            ?: uiState.attachedMember?.name
            ?: "Pelanggan Umum"

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            val circleColor = colorScheme.primary.copy(alpha = 0.05f)
            Canvas(modifier = Modifier.matchParentSize()) {
                drawCircle(
                    color = circleColor,
                    radius = 88.dp.toPx(),
                    center = Offset(size.width - 20.dp.toPx(), size.height + 10.dp.toPx()),
                )
            }

            val contentModifier = Modifier.fillMaxWidth().padding(16.dp)
            if (isWide) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = contentModifier,
                ) {
                    HeroBillColumn(uiState, customerName, Modifier.weight(1f))
                    Spacer(modifier = Modifier.width(12.dp))
                    HeroSummaryPill(uiState)
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = contentModifier) {
                    HeroBillColumn(uiState, customerName, Modifier.fillMaxWidth())
                    HeroSummaryPill(uiState)
                }
            }
        }
    }
}

@Composable
private fun HeroBillColumn(
    uiState: DashboardUiState,
    customerName: String,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = modifier) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("TOTAL TAGIHAN PESANAN", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant)
            Icon(PosIcons.VerifiedUser, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(18.dp))
        }
        Text(
            text = "Rp ${formatRupiahNumber(uiState.grandTotalRupiah)}",
            style = MaterialTheme.typography.headlineLarge,
            fontWeight = FontWeight.Bold,
            color = colorScheme.primary,
        )
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Pelanggan:", style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant)
            Text(
                text = customerName,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            uiState.attachedMember?.let { member ->
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                    modifier =
                        Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(colorScheme.secondaryContainer)
                            .padding(horizontal = 6.dp, vertical = 2.dp),
                ) {
                    Icon(PosIcons.Stars, contentDescription = null, tint = colorScheme.onSecondaryContainer, modifier = Modifier.size(13.dp))
                    Text(member.tier, style = MaterialTheme.typography.labelSmall, color = colorScheme.onSecondaryContainer)
                }
            }
        }
    }
}

@Composable
private fun HeroSummaryPill(uiState: DashboardUiState) {
    val colorScheme = MaterialTheme.colorScheme
    val enabledPrinters = uiState.printerProfiles.filter { it.isEnabled && it.address.isNotBlank() }
    val printerLabel =
        when {
            enabledPrinters.size > 1 -> "${enabledPrinters.size} Printer Aktif"
            enabledPrinters.size == 1 -> "Printer: ${enabledPrinters.first().name.ifBlank { enabledPrinters.first().address }}"
            uiState.printerConfig.macAddress.isNotBlank() -> "Printer: ${uiState.printerConfig.name}"
            else -> "Tanpa Printer Aktif"
        }
    Column(
        horizontalAlignment = Alignment.End,
        verticalArrangement = Arrangement.spacedBy(2.dp),
        modifier =
            Modifier
                .clip(RoundedCornerShape(12.dp))
                .background(colorScheme.surfaceContainerLow)
                .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Text("RINGKASAN PESANAN", style = MaterialTheme.typography.labelSmall, color = colorScheme.onSurfaceVariant)
        Text("${uiState.itemCount} Item", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colorScheme.tertiary)
        Text(
            text = printerLabel,
            style = MaterialTheme.typography.bodySmall,
            color = colorScheme.secondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

private data class PaymentMethodOption(val code: String, val label: String, val icon: ImageVector)

@Composable
internal fun PaymentMethodSelector(
    selectedMethod: String,
    isWide: Boolean,
    onSelectMethod: (String) -> Unit,
) {
    val options =
        listOf(
            PaymentMethodOption("CASH", "Tunai (Cash)", PosIcons.Payments),
            PaymentMethodOption("QRIS", "QRIS / e-Wallet", PosIcons.QrCode2),
            PaymentMethodOption("DEBIT", "Debit / EDC", PosIcons.CreditCard),
            PaymentMethodOption("TRANSFER", "Transfer Bank", PosIcons.AccountBalance),
        )
    val activeCode = if (selectedMethod == "CREDIT") "DEBIT" else selectedMethod

    Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
        if (isWide) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                options.forEach { opt ->
                    PaymentMethodTile(opt, activeCode == opt.code, { onSelectMethod(opt.code) }, Modifier.weight(1f))
                }
            }
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                options.chunked(2).forEach { pair ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        pair.forEach { opt ->
                            PaymentMethodTile(opt, activeCode == opt.code, { onSelectMethod(opt.code) }, Modifier.weight(1f))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PaymentMethodTile(
    option: PaymentMethodOption,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = if (selected) colorScheme.primary else colorScheme.surfaceContainerLowest,
        shadowElevation = if (selected) 4.dp else 1.dp,
        modifier = modifier.height(74.dp),
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
            modifier = Modifier.fillMaxSize().padding(horizontal = 8.dp),
        ) {
            Icon(
                imageVector = option.icon,
                contentDescription = null,
                tint = if (selected) colorScheme.onPrimary else colorScheme.secondary,
                modifier = Modifier.size(24.dp),
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = option.label,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = if (selected) colorScheme.onPrimary else colorScheme.onSurface,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
internal fun CheckoutCompleteButton(
    enabled: Boolean,
    isProcessing: Boolean,
    isTablet: Boolean,
    onClick: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(16.dp),
        color = if (enabled) colorScheme.primary else colorScheme.surfaceContainerHigh,
        shadowElevation = if (enabled) 8.dp else 0.dp,
        modifier = Modifier.fillMaxWidth().height(if (isTablet) 84.dp else 64.dp),
    ) {
        Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 16.dp)) {
            if (isProcessing) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    CircularProgressIndicator(color = colorScheme.onPrimary, strokeWidth = 3.dp, modifier = Modifier.size(26.dp))
                    Text("MEMPROSES TRANSAKSI...", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = colorScheme.onPrimary)
                }
            } else {
                Text(
                    text = "CETAK STRUK & SELESAI",
                    style = MaterialTheme.typography.headlineMedium.copy(fontSize = if (isTablet) 26.sp else 18.sp, letterSpacing = 0.8.sp),
                    fontWeight = FontWeight.Bold,
                    color = if (enabled) colorScheme.onPrimary else colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}

internal fun paymentMethodDisplayName(method: String): String =
    when (method) {
        "CASH" -> "Tunai (Cash)"
        "QRIS" -> "QRIS / e-Wallet"
        "DEBIT" -> "Debit / EDC"
        "CREDIT" -> "Kredit / EDC"
        "TRANSFER" -> "Transfer Bank"
        else -> method
    }
