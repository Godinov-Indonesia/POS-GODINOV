package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.ui.icons.PosIcons
import java.text.NumberFormat
import java.util.Locale

@Composable
internal fun DashboardBottomBar(
    itemCount: Int,
    subtotalRupiah: Long,
    discountRupiah: Long,
    taxRupiah: Long,
    grandTotalRupiah: Long,
    onHoldOrder: () -> Unit,
    onVoidOrder: () -> Unit,
    onOpenDiscount: () -> Unit,
    onCheckout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme

    Surface(
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 8.dp,
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            HorizontalDivider(thickness = 1.dp, color = colorScheme.outlineVariant)

            // Upper tier: Summary breakdown & prominent Grand Total
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 14.dp),
            ) {
                // Left details: Items, Subtotal, Discount, Tax
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(18.dp),
                ) {
                    Column {
                        Text(
                            text = "Item Terpilih",
                            style = MaterialTheme.typography.labelSmall,
                            color = colorScheme.onSurfaceVariant,
                        )
                        Text(
                            text = "$itemCount Produk",
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                            color = colorScheme.onSurface,
                        )
                    }

                    if (discountRupiah > 0L) {
                        Column {
                            Text(
                                text = "Potongan Diskon",
                                style = MaterialTheme.typography.labelSmall,
                                color = colorScheme.error,
                            )
                            Text(
                                text = "-Rp ${formatRupiah(discountRupiah)}",
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colorScheme.error,
                            )
                        }
                    }

                    if (taxRupiah > 0L) {
                        Column {
                            Text(
                                text = "Pajak",
                                style = MaterialTheme.typography.labelSmall,
                                color = colorScheme.onSurfaceVariant,
                            )
                            Text(
                                text = "Rp ${formatRupiah(taxRupiah)}",
                                style = MaterialTheme.typography.titleSmall,
                                color = colorScheme.onSurface,
                            )
                        }
                    }
                }

                // Right: Grand Total numeral display
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(
                        text = "TOTAL",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.onSurfaceVariant,
                    )
                    Text(
                        text = "Rp ${formatRupiah(grandTotalRupiah)}",
                        style = MaterialTheme.typography.headlineMedium.copy(
                            fontWeight = FontWeight.Black,
                            fontSize = 28.sp,
                            letterSpacing = (-0.5).sp,
                        ),
                        color = colorScheme.primary,
                    )
                }
            }

            HorizontalDivider(thickness = 1.dp, color = colorScheme.outlineVariant)

            // Lower tier: Big Action Buttons with ZERO GAP, separated only by thin hairline dividers
            Row(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .height(IntrinsicSize.Min),
            ) {
                BottomActionButton(
                    title = "Tahan",
                    subtitle = "Hold Order",
                    icon = PosIcons.PauseCircle,
                    backgroundColor = colorScheme.surfaceContainerLow,
                    contentColor = colorScheme.onSurface,
                    onClick = onHoldOrder,
                    modifier = Modifier.weight(1f),
                )

                VerticalDivider(thickness = 1.dp, color = colorScheme.outlineVariant)

                BottomActionButton(
                    title = "Batal",
                    subtitle = "Void Keranjang",
                    icon = PosIcons.Block,
                    backgroundColor = colorScheme.surfaceContainerLow,
                    contentColor = colorScheme.error,
                    onClick = onVoidOrder,
                    modifier = Modifier.weight(1f),
                )

                VerticalDivider(thickness = 1.dp, color = colorScheme.outlineVariant)

                BottomActionButton(
                    title = "Diskon",
                    subtitle = if (discountRupiah > 0) "-Rp ${formatRupiah(discountRupiah)}" else "Kupon / %",
                    icon = PosIcons.Percent,
                    backgroundColor = colorScheme.surfaceContainerLow,
                    contentColor = colorScheme.onSurface,
                    onClick = onOpenDiscount,
                    modifier = Modifier.weight(1f),
                )

                VerticalDivider(thickness = 1.dp, color = colorScheme.outlineVariant)

                // Big Primary Pay Button
                BottomActionButton(
                    title = "BAYAR",
                    subtitle = "Rp ${formatRupiah(grandTotalRupiah)}",
                    icon = PosIcons.Payments,
                    backgroundColor = colorScheme.primary,
                    contentColor = colorScheme.onPrimary,
                    onClick = onCheckout,
                    modifier = Modifier.weight(1.8f),
                )
            }
        }
    }
}

@Composable
private fun BottomActionButton(
    title: String,
    subtitle: String,
    icon: ImageVector,
    backgroundColor: androidx.compose.ui.graphics.Color,
    contentColor: androidx.compose.ui.graphics.Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Box(
        contentAlignment = Alignment.Center,
        modifier =
            modifier
                .fillMaxHeight()
                .height(72.dp)
                .background(backgroundColor)
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = onClick,
                ).padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = contentColor,
                modifier = Modifier.size(24.dp),
            )
            Column {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    color = contentColor,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp),
                    color = contentColor.copy(alpha = 0.85f),
                )
            }
        }
    }
}

private fun formatRupiah(amount: Long): String =
    NumberFormat.getIntegerInstance(Locale.GERMANY).format(amount)
