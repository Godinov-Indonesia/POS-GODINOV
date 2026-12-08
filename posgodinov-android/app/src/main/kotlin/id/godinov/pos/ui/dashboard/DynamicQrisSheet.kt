package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import id.godinov.pos.data.printer.QrBitmapEncoder
import id.godinov.pos.ui.components.ImmersiveDialogEffect
import id.godinov.pos.ui.components.InlineError
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.PosSecondaryButton
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.icons.Print
import id.godinov.pos.ui.icons.Refresh
import id.godinov.pos.ui.theme.LocalGodinovColors
import java.util.Locale

@Composable
internal fun DynamicQrisSheet(
    state: DynamicQrisUiState,
    grandTotalRupiah: Long,
    onCheckStatus: () -> Unit,
    onPrintQrSlip: () -> Unit,
    onRetryCreate: () -> Unit,
    onCancel: () -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val intent = state.intent
    val displayAmount = intent?.amountRupiah?.takeIf { it > 0L } ?: grandTotalRupiah
    val providerLabel = intent?.provider?.takeIf { it.isNotBlank() }

    Dialog(
        onDismissRequest = {},
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnBackPress = false, dismissOnClickOutside = false),
    ) {
        ImmersiveDialogEffect()
        Surface(
            shape = MaterialTheme.shapes.extraLarge,
            color = colorScheme.surfaceContainerLowest,
            shadowElevation = 8.dp,
            border = BorderStroke(1.dp, colorScheme.outlineVariant),
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 20.dp).widthIn(max = 520.dp).fillMaxWidth(),
        ) {
            Column(
                verticalArrangement = Arrangement.spacedBy(14.dp),
                modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp),
            ) {
                DynamicQrisHeader(providerLabel = providerLabel)
                DynamicQrisAmountBanner(amountRupiah = displayAmount)

                when {
                    state.isCreating && intent == null -> {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier.fillMaxWidth().padding(vertical = 28.dp),
                        ) {
                            CircularProgressIndicator(modifier = Modifier.size(40.dp), color = colorScheme.primary)
                            Text("Membuat kode QRIS dinamis...", style = MaterialTheme.typography.bodyMedium, color = colorScheme.onSurfaceVariant)
                        }
                    }

                    intent == null -> {
                        InlineError(message = state.errorMessage ?: "Gagal membuat permintaan QRIS dinamis.")
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                            PosSecondaryButton("Tutup", onDismiss, modifier = Modifier.weight(1f).height(52.dp))
                            PosPrimaryButton("Buat Ulang QRIS", onRetryCreate, icon = PosIcons.Refresh, modifier = Modifier.weight(1.4f).height(52.dp))
                        }
                    }

                    else -> {
                        val status = intent.status.uppercase(Locale.US)
                        if (status == "EXPIRED" || status == "CANCELLED") {
                            DynamicQrisTerminalBody(isExpired = status == "EXPIRED", onRetryCreate = onRetryCreate, onDismiss = onDismiss)
                        } else {
                            DynamicQrisPendingBody(
                                qrPayload = intent.qrPayload,
                                remainingSeconds = state.remainingSeconds,
                                errorMessage = state.errorMessage,
                                isPrintingQr = state.isPrintingQr,
                                onPrintQrSlip = onPrintQrSlip,
                                onCheckStatus = onCheckStatus,
                                onCancel = onCancel,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DynamicQrisHeader(providerLabel: String?) {
    val colorScheme = MaterialTheme.colorScheme
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Surface(shape = MaterialTheme.shapes.large, color = LocalGodinovColors.current.primaryFixed, modifier = Modifier.size(44.dp)) {
            Icon(PosIcons.QrCode2, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.padding(10.dp))
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = "Pembayaran QRIS Dinamis",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text("Scan dengan e-Wallet atau Mobile Banking.", style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant)
        }
        if (providerLabel != null) {
            Surface(shape = MaterialTheme.shapes.small, color = colorScheme.secondaryContainer) {
                Text(
                    text = providerLabel,
                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                    color = colorScheme.onSecondaryContainer,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                )
            }
        }
    }
}

@Composable
private fun DynamicQrisAmountBanner(amountRupiah: Long) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(shape = MaterialTheme.shapes.large, color = colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth()) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(2.dp),
            modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp, horizontal = 16.dp),
        ) {
            Text("TOTAL PEMBAYARAN", style = MaterialTheme.typography.labelSmall, color = colorScheme.onSurfaceVariant)
            Text(
                text = "Rp ${formatRupiahNumber(amountRupiah)}",
                style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.primary,
            )
        }
    }
}

@Composable
private fun DynamicQrisPendingBody(
    qrPayload: String,
    remainingSeconds: Long,
    errorMessage: String?,
    isPrintingQr: Boolean,
    onPrintQrSlip: () -> Unit,
    onCheckStatus: () -> Unit,
    onCancel: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val qrImageBitmap = remember(qrPayload) { QrBitmapEncoder.encode(qrPayload, 512)?.asImageBitmap() }

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        BoxWithConstraints(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxWidth()) {
            val qrBoxSize = if (maxWidth >= 340.dp) 256.dp else 212.dp
            Surface(
                shape = MaterialTheme.shapes.large,
                color = colorScheme.surfaceContainerLowest,
                border = BorderStroke(1.dp, colorScheme.outlineVariant),
                shadowElevation = 2.dp,
            ) {
                if (qrImageBitmap != null) {
                    Image(
                        bitmap = qrImageBitmap,
                        contentDescription = "Kode QRIS Pembayaran",
                        contentScale = ContentScale.Fit,
                        filterQuality = FilterQuality.None,
                        modifier = Modifier.size(qrBoxSize).padding(12.dp),
                    )
                } else {
                    Box(contentAlignment = Alignment.Center, modifier = Modifier.size(qrBoxSize).padding(16.dp)) {
                        Text(
                            text = "Kode QRIS tidak dapat ditampilkan.",
                            style = MaterialTheme.typography.bodySmall,
                            color = colorScheme.error,
                            textAlign = TextAlign.Center,
                        )
                    }
                }
            }
        }

        Surface(shape = MaterialTheme.shapes.medium, color = colorScheme.secondaryContainer, modifier = Modifier.fillMaxWidth()) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = colorScheme.onSecondaryContainer)
                    Text(
                        text = "Menunggu pembayaran...",
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                        color = colorScheme.onSecondaryContainer,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Icon(PosIcons.Schedule, contentDescription = null, tint = colorScheme.onSecondaryContainer, modifier = Modifier.size(16.dp))
                    Text(
                        text = formatQrisCountdown(remainingSeconds),
                        style = MaterialTheme.typography.titleSmall.copy(fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold),
                        color = colorScheme.onSecondaryContainer,
                    )
                }
            }
        }

        if (!errorMessage.isNullOrBlank()) {
            InlineError(message = errorMessage)
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            PosSecondaryButton("Cetak QRIS", onPrintQrSlip, icon = PosIcons.Print, loading = isPrintingQr, modifier = Modifier.weight(1f).height(50.dp))
            PosPrimaryButton("Cek Status", onCheckStatus, icon = PosIcons.Refresh, modifier = Modifier.weight(1f).height(50.dp))
        }

        OutlinedButton(
            onClick = onCancel,
            colors = ButtonDefaults.outlinedButtonColors(contentColor = colorScheme.error),
            border = BorderStroke(1.dp, colorScheme.error.copy(alpha = 0.6f)),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
            modifier = Modifier.fillMaxWidth().height(48.dp),
        ) {
            Icon(PosIcons.Close, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.width(6.dp))
            Text("Batalkan", style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold))
        }
    }
}

@Composable
private fun DynamicQrisTerminalBody(
    isExpired: Boolean,
    onRetryCreate: () -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val extendedColors = LocalGodinovColors.current
    val bg = if (isExpired) extendedColors.warningContainer else colorScheme.errorContainer
    val fg = if (isExpired) extendedColors.onWarningContainer else colorScheme.onErrorContainer

    Surface(shape = MaterialTheme.shapes.large, color = bg, modifier = Modifier.fillMaxWidth()) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxWidth().padding(16.dp),
        ) {
            Icon(PosIcons.Warning, contentDescription = null, tint = fg, modifier = Modifier.size(28.dp))
            Column(verticalArrangement = Arrangement.spacedBy(2.dp), modifier = Modifier.weight(1f)) {
                Text(
                    text = if (isExpired) "QRIS Kedaluwarsa" else "QRIS Dibatalkan",
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    color = fg,
                )
                Text(
                    text =
                        if (isExpired) {
                            "Batas waktu pembayaran QRIS telah habis. Buat kode QRIS baru untuk melanjutkan."
                        } else {
                            "Permintaan pembayaran QRIS telah dibatalkan."
                        },
                    style = MaterialTheme.typography.bodySmall,
                    color = fg,
                )
            }
        }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
        PosSecondaryButton("Tutup", onDismiss, modifier = Modifier.weight(1f).height(52.dp))
        PosPrimaryButton("Buat Ulang QRIS", onRetryCreate, icon = PosIcons.Refresh, modifier = Modifier.weight(1.4f).height(52.dp))
    }
}

private fun formatQrisCountdown(remainingSeconds: Long): String {
    val clamped = remainingSeconds.coerceAtLeast(0L)
    return "%02d:%02d".format(Locale.US, clamped / 60L, clamped % 60L)
}
