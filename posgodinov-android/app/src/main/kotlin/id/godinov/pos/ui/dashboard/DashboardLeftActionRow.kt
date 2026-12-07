package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.ui.icons.MoreHoriz
import id.godinov.pos.ui.icons.PosIcons

@Composable
internal fun DashboardLeftActionRow(
    heldOrdersCount: Int,
    menuQrOrdersCount: Int = 0,
    isMoreMenuOpen: Boolean = false,
    onOpenMenuPending: () -> Unit,
    onVoid: () -> Unit,
    onWaste: () -> Unit,
    onOpenHistory: () -> Unit,
    onCloseShift: () -> Unit,
    onToggleMoreMenu: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    val runAction: (() -> Unit) -> () -> Unit = { action ->
        {
            focusManager.clearFocus(force = true)
            keyboardController?.hide()
            action()
        }
    }

    BoxWithConstraints(modifier = modifier.fillMaxWidth()) {
        val isCompactPhone = maxWidth < 600.dp
        val rowModifier =
            if (isCompactPhone) {
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())
            } else {
                Modifier.fillMaxWidth()
            }

        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = rowModifier,
        ) {
            val itemMod: (Int) -> Modifier = { widthDp ->
                if (isCompactPhone) Modifier.width(widthDp.dp) else Modifier.weight(1f)
            }

            QuickActionButton(
                title = "Pending",
                icon = PosIcons.PauseCircle,
                iconBg = colorScheme.primary.copy(alpha = 0.1f),
                iconTint = colorScheme.primary,
                badgeCount = heldOrdersCount,
                onClick = runAction(onOpenMenuPending),
                compact = isCompactPhone,
                modifier = itemMod(76),
            )

            QuickActionButton(
                title = "Void",
                icon = PosIcons.Block,
                iconBg = colorScheme.errorContainer.copy(alpha = 0.35f),
                iconTint = colorScheme.error,
                badgeCount = 0,
                onClick = runAction(onVoid),
                compact = isCompactPhone,
                modifier = itemMod(70),
            )

            QuickActionButton(
                title = "Waste",
                icon = PosIcons.DeleteOutline,
                iconBg = colorScheme.secondaryContainer.copy(alpha = 0.4f),
                iconTint = colorScheme.secondary,
                badgeCount = 0,
                onClick = runAction(onWaste),
                compact = isCompactPhone,
                modifier = itemMod(72),
            )

            QuickActionButton(
                title = "Riwayat",
                icon = PosIcons.ReceiptLong,
                iconBg = colorScheme.tertiaryContainer.copy(alpha = 0.25f),
                iconTint = colorScheme.tertiary,
                badgeCount = 0,
                onClick = runAction(onOpenHistory),
                compact = isCompactPhone,
                modifier = itemMod(76),
            )

            QuickActionButton(
                title = "Tutup Shift",
                icon = PosIcons.ManageAccounts,
                iconBg = colorScheme.surfaceContainerHigh,
                iconTint = colorScheme.onSurfaceVariant,
                badgeCount = 0,
                onClick = runAction(onCloseShift),
                compact = isCompactPhone,
                modifier = itemMod(92),
            )

            QuickActionButton(
                title = "Lainnya",
                icon = PosIcons.MoreHoriz,
                iconBg = if (isMoreMenuOpen) colorScheme.primary.copy(alpha = 0.16f) else colorScheme.primaryContainer.copy(alpha = 0.2f),
                iconTint = colorScheme.primary,
                badgeCount = menuQrOrdersCount,
                badgeColor = colorScheme.error,
                badgeTextColor = colorScheme.onError,
                highlighted = isMoreMenuOpen,
                onClick = runAction(onToggleMoreMenu),
                compact = isCompactPhone,
                modifier = itemMod(76),
            )
        }
    }
}

@Composable
internal fun DashboardMoreActionMenu(
    menuQrOrdersCount: Int,
    appliedPromoCode: String?,
    onOpenMenuQrOrders: () -> Unit,
    onOpenVoucherSheet: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = colorScheme.surfaceContainerLowest,
        border = BorderStroke(1.dp, colorScheme.outlineVariant),
        shadowElevation = 8.dp,
        modifier = modifier.width(248.dp),
    ) {
        Column(
            verticalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(10.dp),
        ) {
            MoreMenuRow(
                title = "Order QR",
                subtitle = "Antrean pesanan meja",
                icon = PosIcons.QrCode2,
                iconBg = colorScheme.errorContainer.copy(alpha = 0.4f),
                iconTint = colorScheme.error,
                badgeCount = menuQrOrdersCount,
                onClick = onOpenMenuQrOrders,
            )
            MoreMenuRow(
                title = "Input Voucher",
                subtitle = if (!appliedPromoCode.isNullOrBlank()) "Aktif: $appliedPromoCode" else "Masukkan kode promo",
                icon = PosIcons.Percent,
                iconBg = colorScheme.primary.copy(alpha = 0.12f),
                iconTint = colorScheme.primary,
                badgeCount = 0,
                onClick = onOpenVoucherSheet,
            )
        }
    }
}

@Composable
private fun MoreMenuRow(
    title: String,
    subtitle: String,
    icon: ImageVector,
    iconBg: Color,
    iconTint: Color,
    badgeCount: Int,
    onClick: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        color = colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth().height(56.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxSize().padding(horizontal = 12.dp),
        ) {
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier.size(36.dp).clip(MaterialTheme.shapes.small).background(iconBg),
            ) {
                Icon(imageVector = icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(20.dp))
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    color = colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (badgeCount > 0) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier.size(22.dp).clip(CircleShape).background(colorScheme.error),
                ) {
                    Text(
                        text = if (badgeCount > 99) "99+" else badgeCount.toString(),
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold, color = colorScheme.onError, fontSize = 10.sp),
                    )
                }
            }
        }
    }
}

@Composable
private fun QuickActionButton(
    title: String,
    icon: ImageVector,
    iconBg: Color,
    iconTint: Color,
    badgeCount: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    badgeColor: Color = MaterialTheme.colorScheme.primary,
    badgeTextColor: Color = MaterialTheme.colorScheme.onPrimary,
    highlighted: Boolean = false,
    compact: Boolean = false,
) {
    val colorScheme = MaterialTheme.colorScheme

    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        color = if (highlighted) colorScheme.primaryContainer.copy(alpha = 0.14f) else colorScheme.surfaceContainerLowest,
        border = BorderStroke(1.dp, if (highlighted) colorScheme.primary else colorScheme.surfaceContainerHigh.copy(alpha = 0.8f)),
        shadowElevation = 2.dp,
        modifier = modifier.height(if (compact) 64.dp else 76.dp),
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
                modifier = Modifier.fillMaxSize().padding(horizontal = 6.dp),
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier =
                        Modifier
                            .size(if (compact) 30.dp else 36.dp)
                            .clip(MaterialTheme.shapes.medium)
                            .background(iconBg),
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = iconTint,
                        modifier = Modifier.size(if (compact) 18.dp else 22.dp),
                    )
                }

                Spacer(modifier = Modifier.height(if (compact) 3.dp else 4.dp))

                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold, fontSize = if (compact) 11.sp else 13.sp),
                    color = colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            if (badgeCount > 0) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier =
                        Modifier
                            .align(Alignment.TopEnd)
                            .padding(top = 6.dp, end = 6.dp)
                            .size(22.dp)
                            .clip(CircleShape)
                            .background(badgeColor),
                ) {
                    Text(
                        text = if (badgeCount > 99) "99+" else badgeCount.toString(),
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontWeight = FontWeight.Bold,
                            color = badgeTextColor,
                            fontSize = 10.sp,
                        ),
                    )
                }
            }
        }
    }
}
