package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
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
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    val runAction: (() -> Unit) -> () -> Unit = { action ->
        {
            focusManager.clearFocus(force = true)
            keyboardController?.hide()
            action()
        }
    }

    Row(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        modifier = modifier.fillMaxWidth(),
    ) {
        QuickActionButton(
            title = "Pending",
            icon = PosIcons.PauseCircle,
            iconBg = colorScheme.primary.copy(alpha = 0.1f),
            iconTint = colorScheme.primary,
            badgeCount = heldOrdersCount,
            onClick = runAction(onOpenMenuPending),
            modifier = Modifier.weight(1f),
        )

        QuickActionButton(
            title = "Order QR",
            icon = PosIcons.QrCode2,
            iconBg = colorScheme.errorContainer.copy(alpha = 0.35f),
            iconTint = colorScheme.error,
            badgeCount = menuQrOrdersCount,
            badgeColor = colorScheme.error,
            badgeTextColor = colorScheme.onError,
            onClick = runAction(onOpenMenuQrOrders),
            modifier = Modifier.weight(1f),
        )

        QuickActionButton(
            title = "Void",
            icon = PosIcons.Block,
            iconBg = colorScheme.errorContainer.copy(alpha = 0.35f),
            iconTint = colorScheme.error,
            badgeCount = 0,
            onClick = runAction(onVoid),
            modifier = Modifier.weight(1f),
        )

        QuickActionButton(
            title = "Waste",
            icon = PosIcons.DeleteOutline,
            iconBg = colorScheme.secondaryContainer.copy(alpha = 0.4f),
            iconTint = colorScheme.secondary,
            badgeCount = 0,
            onClick = runAction(onWaste),
            modifier = Modifier.weight(1f),
        )

        QuickActionButton(
            title = "Riwayat",
            icon = PosIcons.ReceiptLong,
            iconBg = colorScheme.tertiaryContainer.copy(alpha = 0.25f),
            iconTint = colorScheme.tertiary,
            badgeCount = 0,
            onClick = runAction(onOpenHistory),
            modifier = Modifier.weight(1f),
        )

        QuickActionButton(
            title = "Tutup Shift",
            icon = PosIcons.ManageAccounts,
            iconBg = colorScheme.surfaceContainerHigh,
            iconTint = colorScheme.onSurfaceVariant,
            badgeCount = 0,
            onClick = runAction(onCloseShift),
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
        border = BorderStroke(1.dp, colorScheme.surfaceContainerHigh.copy(alpha = 0.8f)),
        shadowElevation = 2.dp,
        modifier = modifier.height(76.dp),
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
                            .size(36.dp)
                            .clip(MaterialTheme.shapes.medium)
                            .background(iconBg),
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = iconTint,
                        modifier = Modifier.size(22.dp),
                    )
                }

                Spacer(modifier = Modifier.height(4.dp))

                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold, fontSize = 13.sp),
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
