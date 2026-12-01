package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import id.godinov.pos.ui.components.ImmersiveDialogEffect
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.PosSecondaryButton
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.theme.LocalGodinovColors

data class CloseShiftPreCheckState(
    val activeCartItemCount: Int = 0,
    val isSpecialModeActive: Boolean = false,
    val specialModeLabel: String = "",
    val pendingOrdersCount: Int = 0,
    val activeQrOrdersCount: Int = 0,
    val hasOtherBlockingProcess: Boolean = false,
    val otherBlockingLabel: String = "",
    val isRefreshingQr: Boolean = false,
    val qrRefreshError: String? = null,
) {
    val allClear: Boolean
        get() =
            !isRefreshingQr &&
                activeCartItemCount == 0 &&
                !isSpecialModeActive &&
                pendingOrdersCount == 0 &&
                activeQrOrdersCount == 0 &&
                !hasOtherBlockingProcess
}

@Composable
internal fun CloseShiftPreCheckDialog(
    state: CloseShiftPreCheckState,
    onResolveSpecialMode: () -> Unit,
    onOpenPendingOrders: () -> Unit,
    onOpenQrOrders: () -> Unit,
    onProceedToCloseShift: () -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val extendedColors = LocalGodinovColors.current

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        ImmersiveDialogEffect()
        Surface(
            shape = MaterialTheme.shapes.extraLarge,
            color = colorScheme.surfaceContainerLowest,
            shadowElevation = 8.dp,
            border = BorderStroke(1.dp, colorScheme.outlineVariant.copy(alpha = 0.6f)),
            modifier =
                Modifier
                    .padding(horizontal = 20.dp, vertical = 24.dp)
                    .widthIn(max = 560.dp)
                    .fillMaxWidth(),
        ) {
            Column(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Surface(
                        shape = MaterialTheme.shapes.large,
                        color = extendedColors.primaryFixed,
                        modifier = Modifier.size(48.dp),
                    ) {
                        Icon(
                            imageVector = PosIcons.ManageAccounts,
                            contentDescription = null,
                            tint = colorScheme.primary,
                            modifier = Modifier.padding(12.dp),
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Pemeriksaan Sebelum Tutup Shift",
                            style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                            color = colorScheme.onSurface,
                        )
                        Text(
                            text = "Pastikan seluruh item operasional selesai sebelum menutup kasir.",
                            style = MaterialTheme.typography.bodySmall,
                            color = colorScheme.onSurfaceVariant,
                        )
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    PreCheckChecklistRow(
                        label = "Item Keranjang Aktif",
                        isClear = state.activeCartItemCount == 0,
                        statusText =
                            if (state.activeCartItemCount > 0) {
                                "${state.activeCartItemCount} item"
                            } else {
                                "Kosong"
                            },
                    )
                    PreCheckChecklistRow(
                        label = "Mode Khusus (Waste/Retur)",
                        isClear = !state.isSpecialModeActive,
                        statusText =
                            if (state.isSpecialModeActive) {
                                state.specialModeLabel.ifBlank { "Aktif" }
                            } else {
                                "Tidak aktif"
                            },
                        actionLabel = if (state.isSpecialModeActive) "Selesaikan Mode" else null,
                        onAction = onResolveSpecialMode,
                    )
                    PreCheckChecklistRow(
                        label = "Transaksi Pending",
                        isClear = state.pendingOrdersCount == 0,
                        statusText =
                            if (state.pendingOrdersCount > 0) {
                                "${state.pendingOrdersCount} pending"
                            } else {
                                "0 pending"
                            },
                        actionLabel = if (state.pendingOrdersCount > 0) "Buka Pending" else null,
                        onAction = onOpenPendingOrders,
                    )
                    PreCheckChecklistRow(
                        label = "Antrean Order QR Aktif",
                        isClear = state.activeQrOrdersCount == 0,
                        isLoading = state.isRefreshingQr,
                        statusText =
                            when {
                                state.isRefreshingQr -> "Memeriksa..."
                                state.activeQrOrdersCount > 0 -> "${state.activeQrOrdersCount} order"
                                else -> "0 order"
                            },
                        actionLabel = if (!state.isRefreshingQr && state.activeQrOrdersCount > 0) "Buka Order QR" else null,
                        onAction = onOpenQrOrders,
                    )
                    PreCheckChecklistRow(
                        label = "Proses Lain Berjalan",
                        isClear = !state.hasOtherBlockingProcess,
                        statusText =
                            if (state.hasOtherBlockingProcess) {
                                state.otherBlockingLabel.ifBlank { "Sedang berjalan" }
                            } else {
                                "Selesai"
                            },
                    )
                }

                if (!state.qrRefreshError.isNullOrBlank()) {
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = extendedColors.warningContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = state.qrRefreshError,
                            style = MaterialTheme.typography.bodySmall,
                            color = extendedColors.onWarningContainer,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        )
                    }
                }

                Row(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    PosSecondaryButton(
                        text = "Batal",
                        onClick = onDismiss,
                        modifier = Modifier.weight(1f).height(52.dp),
                    )
                    PosPrimaryButton(
                        text = "Lanjut Tutup Shift",
                        icon = PosIcons.CheckCircle,
                        enabled = state.allClear,
                        onClick = onProceedToCloseShift,
                        modifier = Modifier.weight(1.3f).height(52.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun PreCheckChecklistRow(
    label: String,
    isClear: Boolean,
    statusText: String,
    isLoading: Boolean = false,
    actionLabel: String? = null,
    onAction: () -> Unit = {},
) {
    val colorScheme = MaterialTheme.colorScheme
    val rowBg =
        when {
            isLoading -> colorScheme.surfaceContainerLow
            isClear -> colorScheme.surfaceContainerLow
            else -> colorScheme.errorContainer.copy(alpha = 0.45f)
        }
    val borderColor =
        when {
            isLoading -> colorScheme.outlineVariant
            isClear -> colorScheme.outlineVariant
            else -> colorScheme.error.copy(alpha = 0.4f)
        }

    Surface(
        shape = MaterialTheme.shapes.medium,
        color = rowBg,
        border = BorderStroke(1.dp, borderColor),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
        ) {
            if (isLoading) {
                CircularProgressIndicator(
                    modifier = Modifier.size(20.dp),
                    strokeWidth = 2.dp,
                    color = colorScheme.primary,
                )
            } else {
                Icon(
                    imageVector = if (isClear) PosIcons.CheckCircle else PosIcons.Warning,
                    contentDescription = null,
                    tint = if (isClear) colorScheme.tertiary else colorScheme.error,
                    modifier = Modifier.size(20.dp),
                )
            }

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                    color = colorScheme.onSurface,
                )
                Text(
                    text = statusText,
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                    color =
                        when {
                            isLoading -> colorScheme.onSurfaceVariant
                            isClear -> colorScheme.tertiary
                            else -> colorScheme.error
                        },
                )
            }

            if (actionLabel != null) {
                TextButton(
                    onClick = onAction,
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                    modifier = Modifier.height(48.dp),
                ) {
                    Text(
                        text = actionLabel,
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.primary,
                    )
                }
            }
        }
    }
}
