package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.ui.icons.PosIcons

@Composable
internal fun DashboardLeftActionRow(
    heldOrdersCount: Int,
    menuQrOrdersCount: Int = 0,
    onOpenMenuPending: () -> Unit,
    onOpenMenuQrOrders: () -> Unit = {},
    onVoid: () -> Unit,
    onWaste: () -> Unit,
    onOpenHistory: () -> Unit,
    onCloseShift: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme

    Row(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        modifier = modifier.fillMaxWidth(),
    ) {
        // 1. Menu Pending (Hold Orders) with Badge
        QuickActionButton(
            title = "Menu Pending",
            icon = PosIcons.PauseCircle,
            iconBg = colorScheme.primary.copy(alpha = 0.1f),
            iconTint = colorScheme.primary,
            badgeCount = heldOrdersCount,
            onClick = onOpenMenuPending,
            modifier = Modifier.weight(1f),
        )

        // 2. Order QR Meja (posgodinov-menu queue) with Red Numeric Badge
        QuickActionButton(
            title = "Order QR",
            icon = PosIcons.QrCode2,
            iconBg = colorScheme.errorContainer.copy(alpha = 0.35f),
            iconTint = colorScheme.error,
            badgeCount = menuQrOrdersCount,
            badgeColor = colorScheme.error,
            badgeTextColor = colorScheme.onError,
            onClick = onOpenMenuQrOrders,
            modifier = Modifier.weight(1f),
        )

        // 3. Void
        QuickActionButton(
            title = "Void",
            icon = PosIcons.Block,
            iconBg = colorScheme.errorContainer.copy(alpha = 0.35f),
            iconTint = colorScheme.error,
            badgeCount = 0,
            onClick = onVoid,
            modifier = Modifier.weight(1f),
        )

        // 4. Waste
        QuickActionButton(
            title = "Waste",
            icon = PosIcons.DeleteOutline,
            iconBg = colorScheme.secondaryContainer.copy(alpha = 0.4f),
            iconTint = colorScheme.secondary,
            badgeCount = 0,
            onClick = onWaste,
            modifier = Modifier.weight(1f),
        )

        // 5. History Transaksi
        QuickActionButton(
            title = "History Transaksi",
            icon = PosIcons.ReceiptLong,
            iconBg = colorScheme.tertiaryContainer.copy(alpha = 0.25f),
            iconTint = colorScheme.tertiary,
            badgeCount = 0,
            onClick = onOpenHistory,
            modifier = Modifier.weight(1f),
        )

        // 6. Tutup Shift (replaces Buka Laci at far right)
        QuickActionButton(
            title = "Tutup Shift",
            icon = PosIcons.ManageAccounts,
            iconBg = colorScheme.surfaceContainerHigh,
            iconTint = colorScheme.onSurfaceVariant,
            badgeCount = 0,
            onClick = onCloseShift,
            modifier = Modifier.weight(1f),
        )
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
) {
    val colorScheme = MaterialTheme.colorScheme

    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        color = colorScheme.surfaceContainerLowest,
        border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.surfaceContainerHigh.copy(alpha = 0.8f)),
        shadowElevation = 1.dp,
        modifier = modifier.height(56.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.weight(1f, fill = false),
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier =
                        Modifier
                            .size(34.dp)
                            .clip(MaterialTheme.shapes.medium)
                            .background(iconBg),
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = iconTint,
                        modifier = Modifier.size(18.dp),
                    )
                }

                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold, fontSize = 11.sp),
                    color = colorScheme.onSurface,
                    maxLines = 1,
                )
            }

            if (badgeCount > 0) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier =
                        Modifier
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
