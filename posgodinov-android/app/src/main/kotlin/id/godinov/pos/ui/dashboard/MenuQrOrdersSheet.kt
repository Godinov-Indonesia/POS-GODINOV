package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.data.network.MenuOrderDto
import id.godinov.pos.ui.components.PosBottomSheet
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.theme.LocalGodinovColors

@Composable
internal fun MenuQrOrdersSheet(
    orders: List<MenuOrderDto>,
    isLoading: Boolean,
    onRefresh: () -> Unit,
    onAcceptQrisOrder: (MenuOrderDto) -> Unit,
    onCompleteQrisOrder: (MenuOrderDto) -> Unit,
    onLoadPayAtCounterToCart: (MenuOrderDto) -> Unit,
    onCancelOrder: (MenuOrderDto) -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme

    PosBottomSheet(onDismiss = onDismiss) {
        Column(
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    Icon(
                        imageVector = PosIcons.QrCode2,
                        contentDescription = null,
                        tint = colorScheme.error,
                        modifier = Modifier.size(28.dp),
                    )
                    Column {
                        Text(
                            text = "Antrean Order QR Meja (${orders.size})",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = colorScheme.onSurface,
                        )
                        Text(
                            text = "Pesanan self-order pelanggan via posgodinov-menu.",
                            style = MaterialTheme.typography.bodySmall,
                            color = colorScheme.onSurfaceVariant,
                        )
                    }
                }
                OutlinedButton(
                    onClick = onRefresh,
                    enabled = !isLoading,
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                ) {
                    if (isLoading) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                    } else {
                        Icon(PosIcons.RestartAlt, contentDescription = "Refresh", modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Refresh", style = MaterialTheme.typography.labelMedium)
                    }
                }
            }

            if (orders.isEmpty()) {
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = colorScheme.surfaceContainerLow,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = if (isLoading) "Memuat antrean order QR..." else "Belum ada order QR meja yang menunggu.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(24.dp),
                    )
                }
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxWidth().height(420.dp),
                ) {
                    items(orders, key = { it.id }) { order ->
                        MenuQrOrderCard(
                            order = order,
                            onAcceptQrisOrder = { onAcceptQrisOrder(order) },
                            onCompleteQrisOrder = { onCompleteQrisOrder(order) },
                            onLoadPayAtCounterToCart = { onLoadPayAtCounterToCart(order) },
                            onCancelOrder = { onCancelOrder(order) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MenuQrOrderCard(
    order: MenuOrderDto,
    onAcceptQrisOrder: () -> Unit,
    onCompleteQrisOrder: () -> Unit,
    onLoadPayAtCounterToCart: () -> Unit,
    onCancelOrder: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val extendedColors = LocalGodinovColors.current
    val isPayAtCounter = order.paymentMethod == "PAY_AT_COUNTER"
    val isQrisPaid = order.paymentMethod == "QRIS" && order.paymentStatus.equals("PAID", ignoreCase = true)
    val isQrisUnpaid = order.paymentMethod == "QRIS" && !isQrisPaid
    val badgeBg =
        when {
            isPayAtCounter -> colorScheme.errorContainer
            isQrisPaid -> colorScheme.primaryContainer
            else -> extendedColors.warningContainer
        }
    val badgeFg =
        when {
            isPayAtCounter -> colorScheme.onErrorContainer
            isQrisPaid -> colorScheme.onPrimaryContainer
            else -> extendedColors.onWarningContainer
        }
    val badgeLabel =
        when {
            isPayAtCounter -> "BAYAR DI KASIR"
            isQrisPaid -> "QRIS LUNAS"
            else -> "MENUNGGU BAYAR QRIS"
        }

    Surface(
        shape = MaterialTheme.shapes.large,
        color = colorScheme.surfaceContainerLowest,
        border = BorderStroke(1.dp, colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            verticalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth().padding(14.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = order.orderCode,
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                        ),
                        color = colorScheme.onSurface,
                    )
                    Surface(
                        shape = MaterialTheme.shapes.small,
                        color = colorScheme.secondaryContainer,
                    ) {
                        Text(
                            text = order.tableLabel,
                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = colorScheme.onSecondaryContainer,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        )
                    }
                }

                Surface(
                    shape = MaterialTheme.shapes.small,
                    color = badgeBg,
                ) {
                    Text(
                        text = badgeLabel,
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold, fontSize = 10.sp),
                        color = badgeFg,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                    )
                }
            }

            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = "Pemesan: ${order.customerName}",
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                )
                Text(
                    text = "Rp ${formatRupiahNumber(order.totalRupiah)}",
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    color = colorScheme.primary,
                )
            }

            if (order.notes.isNotBlank()) {
                Text(
                    text = "Catatan: ${order.notes}",
                    style = MaterialTheme.typography.bodySmall,
                    color = colorScheme.onSurfaceVariant,
                )
            }

            HorizontalDivider()

            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                order.items.forEach { item ->
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = "${item.quantity}x ${item.itemName}" +
                                if (item.notes.isNotBlank()) " (${item.notes})" else "",
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.weight(1f),
                        )
                        Text(
                            text = "Rp ${formatRupiahNumber(item.subtotalRupiah)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            if (isQrisUnpaid) {
                Surface(
                    shape = MaterialTheme.shapes.small,
                    color = extendedColors.warningContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Menunggu konfirmasi pembayaran QRIS sebelum pesanan dapat diproses.",
                        style = MaterialTheme.typography.labelSmall,
                        color = extendedColors.onWarningContainer,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
            ) {
                OutlinedButton(
                    onClick = onCancelOrder,
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = colorScheme.error),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Text("Batal", style = MaterialTheme.typography.labelMedium)
                }

                if (isPayAtCounter) {
                    Button(
                        onClick = onLoadPayAtCounterToCart,
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        Text("Muat ke Kasir (Bayar)", style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold))
                    }
                } else {
                    val canProcessQris = !(order.paymentMethod == "QRIS" && !isQrisPaid)
                    if (order.orderStatus == "NEW") {
                        OutlinedButton(
                            onClick = onAcceptQrisOrder,
                            enabled = canProcessQris,
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                        ) {
                            Text("Proses Dapur", style = MaterialTheme.typography.labelMedium)
                        }
                    }
                    Button(
                        onClick = onCompleteQrisOrder,
                        enabled = canProcessQris,
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        Text("Selesai & Cetak", style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold))
                    }
                }
            }
        }
    }
}
