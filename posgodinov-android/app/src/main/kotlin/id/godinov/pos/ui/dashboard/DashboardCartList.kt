package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.CartLineItem
import id.godinov.pos.ui.icons.PosIcons
import java.text.NumberFormat
import java.util.Locale

@Composable
internal fun DashboardCartList(
    items: List<CartLineItem>,
    onIncreaseQuantity: (String) -> Unit,
    onDecreaseQuantity: (String) -> Unit,
    onRemoveItem: (String) -> Unit,
    onOpenCatalog: () -> Unit,
    registerMode: RegisterMode = RegisterMode.NORMAL,
    isLockedRecall: Boolean = false,
    qtyDecreasesRemaining: Int = 3,
    wasteItems: List<WasteCartLine> = emptyList(),
    returnItems: List<ReturnCartLine> = emptyList(),
    returnShortCode: String = "",
    onIncreaseWasteQty: (String) -> Unit = {},
    onDecreaseWasteQty: (String) -> Unit = {},
    onIncreaseReturnQty: (String) -> Unit = {},
    onDecreaseReturnQty: (String) -> Unit = {},
    onToggleReturnRestock: (String) -> Unit = {},
    onExitSpecialMode: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = colorScheme.surfaceContainerLowest,
        border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.surfaceContainerHigh),
        shadowElevation = 1.dp,
        modifier = modifier.fillMaxSize(),
    ) {
        Column(modifier = Modifier.fillMaxSize()) {
            // Mode Banner
            if (registerMode == RegisterMode.WASTE || registerMode == RegisterMode.RETURN || isLockedRecall) {
                val bgColor =
                    when {
                        registerMode == RegisterMode.WASTE -> colorScheme.secondaryContainer
                        registerMode == RegisterMode.RETURN -> colorScheme.errorContainer
                        else -> colorScheme.tertiaryContainer
                    }
                val fgColor =
                    when {
                        registerMode == RegisterMode.WASTE -> colorScheme.onSecondaryContainer
                        registerMode == RegisterMode.RETURN -> colorScheme.onErrorContainer
                        else -> colorScheme.onTertiaryContainer
                    }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .background(bgColor)
                            .padding(horizontal = 16.dp, vertical = 10.dp),
                ) {
                    Text(
                        text =
                            when {
                                registerMode == RegisterMode.WASTE -> "MODE WASTE — Pilih produk rusak/buang (Total Tagihan Rp 0)"
                                registerMode == RegisterMode.RETURN -> "MODE RETUR ($returnShortCode) — Pilih item & selesaikan hingga cetak struk"
                                else -> "PENDING OTOMATIS — Qty terkunci (hanya tambah item / Void Pending)"
                            },
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        color = fgColor,
                        modifier = Modifier.weight(1f),
                    )
                    if (registerMode != RegisterMode.NORMAL) {
                        Surface(
                            onClick = onExitSpecialMode,
                            shape = MaterialTheme.shapes.small,
                            color = colorScheme.surface,
                            contentColor = colorScheme.onSurface,
                        ) {
                            Text(
                                text = "Batal Mode",
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            )
                        }
                    }
                }
            } else if (items.isNotEmpty()) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.End,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
                ) {
                    Text(
                        text = "Sisa kuota kurangi qty sebelum Void: $qtyDecreasesRemaining kali",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (qtyDecreasesRemaining <= 0) colorScheme.error else colorScheme.onSurfaceVariant,
                    )
                }
            }

            when (registerMode) {
                RegisterMode.WASTE -> {
                    if (wasteItems.isEmpty()) {
                        EmptyCartPlaceholder(
                            title = "Mode Waste Aktif (Total Rp 0)",
                            subtitle = "Cari atau buka katalog untuk memilih produk yang akan di-waste.",
                            onOpenCatalog = onOpenCatalog,
                        )
                    } else {
                        LazyColumn(
                            contentPadding = PaddingValues(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.weight(1f).fillMaxWidth(),
                        ) {
                            items(wasteItems, key = { it.productId }) { w ->
                                CartItemRow(
                                    item = CartLineItem(w.productId, w.productName, null, 0L, w.quantity),
                                    disableDecrease = false,
                                    onIncrease = { onIncreaseWasteQty(w.productId) },
                                    onDecrease = { onDecreaseWasteQty(w.productId) },
                                )
                            }
                        }
                    }
                }

                RegisterMode.RETURN -> {
                    LazyColumn(
                        contentPadding = PaddingValues(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.weight(1f).fillMaxWidth(),
                    ) {
                        items(returnItems, key = { it.transactionItemId }) { r ->
                            ReturnCartRow(
                                item = r,
                                onIncrease = { onIncreaseReturnQty(r.transactionItemId) },
                                onDecrease = { onDecreaseReturnQty(r.transactionItemId) },
                                onToggleRestock = { onToggleReturnRestock(r.transactionItemId) },
                            )
                        }
                    }
                }

                RegisterMode.NORMAL -> {
                    if (items.isEmpty()) {
                        EmptyCartPlaceholder(
                            title = "Belum Ada Item Terpilih",
                            subtitle = "Tekan tombol Katalog atau cari menu untuk menambahkan ke keranjang.",
                            onOpenCatalog = onOpenCatalog,
                        )
                    } else {
                        LazyColumn(
                            contentPadding = PaddingValues(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.weight(1f).fillMaxWidth(),
                        ) {
                            items(items, key = { it.productId }) { item ->
                                CartItemRow(
                                    item = item,
                                    disableDecrease = isLockedRecall,
                                    onIncrease = { onIncreaseQuantity(item.productId) },
                                    onDecrease = { onDecreaseQuantity(item.productId) },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EmptyCartPlaceholder(
    title: String,
    subtitle: String,
    onOpenCatalog: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier.fillMaxSize().padding(24.dp),
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Box(
                contentAlignment = Alignment.Center,
                modifier =
                    Modifier
                        .size(64.dp)
                        .clip(MaterialTheme.shapes.large)
                        .background(colorScheme.surfaceContainerLow),
            ) {
                Icon(
                    imageVector = PosIcons.Storefront,
                    contentDescription = null,
                    tint = colorScheme.outline,
                    modifier = Modifier.size(32.dp),
                )
            }
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodyMedium,
                color = colorScheme.onSurfaceVariant,
            )
            Surface(
                onClick = onOpenCatalog,
                shape = MaterialTheme.shapes.medium,
                color = colorScheme.primaryContainer,
                contentColor = colorScheme.onPrimaryContainer,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                ) {
                    Icon(
                        imageVector = PosIcons.MenuBook,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Text(
                        text = "Buka Katalog",
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                    )
                }
            }
        }
    }
}

@Composable
private fun ReturnCartRow(
    item: ReturnCartLine,
    onIncrease: () -> Unit,
    onDecrease: () -> Unit,
    onToggleRestock: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
        modifier =
            Modifier
                .fillMaxWidth()
                .clip(MaterialTheme.shapes.medium)
                .background(colorScheme.surfaceContainerLow.copy(alpha = 0.7f))
                .border(1.dp, colorScheme.surfaceContainerHigh.copy(alpha = 0.6f), MaterialTheme.shapes.medium)
                .padding(horizontal = 16.dp, vertical = 10.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.weight(1f),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier =
                    Modifier
                        .clip(MaterialTheme.shapes.small)
                        .background(colorScheme.surfaceContainerLowest)
                        .border(1.dp, colorScheme.outlineVariant.copy(alpha = 0.6f), MaterialTheme.shapes.small)
                        .padding(2.dp),
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier.size(30.dp).clip(MaterialTheme.shapes.small).clickable(onClick = onDecrease),
                ) {
                    Icon(PosIcons.Remove, contentDescription = "Kurangi", tint = colorScheme.onSurfaceVariant, modifier = Modifier.size(16.dp))
                }
                Box(contentAlignment = Alignment.Center, modifier = Modifier.width(30.dp)) {
                    Text(item.quantity.toString(), style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold), color = colorScheme.error)
                }
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier.size(30.dp).clip(MaterialTheme.shapes.small).clickable(onClick = onIncrease),
                ) {
                    Icon(PosIcons.Add, contentDescription = "Tambah", tint = colorScheme.onSurfaceVariant, modifier = Modifier.size(16.dp))
                }
            }
            Column {
                Text(item.productName, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold), color = colorScheme.onSurface)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("@ Rp ${formatRupiah(item.unitPriceRupiah)} (maks ${item.maxReturnable})", style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant)
                    Surface(
                        onClick = onToggleRestock,
                        shape = MaterialTheme.shapes.small,
                        color = if (item.restock) colorScheme.tertiaryContainer else colorScheme.errorContainer,
                        contentColor = if (item.restock) colorScheme.onTertiaryContainer else colorScheme.onErrorContainer,
                    ) {
                        Text(
                            text = if (item.restock) "Stok Kembali" else "Buang (Waste)",
                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                        )
                    }
                }
            }
        }
        Text(
            text = if (item.lineRefundRupiah > 0L) "-Rp ${formatRupiah(item.lineRefundRupiah)}" else "Rp 0",
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            color = if (item.lineRefundRupiah > 0L) colorScheme.error else colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun CartItemRow(
    item: CartLineItem,
    disableDecrease: Boolean = false,
    onIncrease: () -> Unit,
    onDecrease: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme

    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
        modifier =
            Modifier
                .fillMaxWidth()
                .clip(MaterialTheme.shapes.medium)
                .background(colorScheme.surfaceContainerLow.copy(alpha = 0.7f))
                .border(1.dp, colorScheme.surfaceContainerHigh.copy(alpha = 0.6f), MaterialTheme.shapes.medium)
                .padding(horizontal = 16.dp, vertical = 12.dp),
    ) {
        // Left: Stepper box + Item name & unit price
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            modifier = Modifier.weight(1f),
        ) {
            // Stepper box: - [Count] +
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier =
                    Modifier
                        .clip(MaterialTheme.shapes.small)
                        .background(colorScheme.surfaceContainerLowest)
                        .border(1.dp, colorScheme.outlineVariant.copy(alpha = 0.6f), MaterialTheme.shapes.small)
                        .padding(2.dp),
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier =
                        Modifier
                            .size(32.dp)
                            .clip(MaterialTheme.shapes.small)
                            .clickable(enabled = !disableDecrease, onClick = onDecrease),
                ) {
                    Icon(
                        imageVector = PosIcons.Remove,
                        contentDescription = "Kurang",
                        tint = if (disableDecrease) colorScheme.outlineVariant else colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(18.dp),
                    )
                }

                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier.width(32.dp),
                ) {
                    Text(
                        text = item.quantity.toString(),
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.primary,
                    )
                }

                Box(
                    contentAlignment = Alignment.Center,
                    modifier =
                        Modifier
                            .size(32.dp)
                            .clip(MaterialTheme.shapes.small)
                            .clickable(onClick = onIncrease),
                ) {
                    Icon(
                        imageVector = PosIcons.Add,
                        contentDescription = "Tambah",
                        tint = colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }

            // Name and unit price
            Column {
                Text(
                    text = item.productName,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                    color = colorScheme.onSurface,
                )
                Text(
                    text = "@ Rp ${formatRupiah(item.unitPriceRupiah)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = colorScheme.onSurfaceVariant,
                )
            }
        }

        // Right: Line total
        Text(
            text = "Rp ${formatRupiah(item.lineTotalRupiah)}",
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            color = colorScheme.onSurface,
        )
    }
}

private fun formatRupiah(amount: Long): String =
    NumberFormat.getIntegerInstance(Locale.GERMANY).format(amount)
