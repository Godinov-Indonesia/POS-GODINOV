package id.godinov.pos.ui.dashboard

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.ActiveCartState
import id.godinov.pos.data.local.CartDraftEntity
import id.godinov.pos.data.local.CartDraftItemEntity
import id.godinov.pos.data.local.CartDraftStatus
import id.godinov.pos.data.local.CartDraftWithItems
import id.godinov.pos.data.local.CartLineItem
import id.godinov.pos.ui.components.InlineError
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.dismissKeyboardOnTap
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.theme.GodinovPosTheme
import id.godinov.pos.ui.theme.LocalGodinovColors

@Composable
fun PendingOrdersScreen(
    uiState: DashboardUiState,
    onConfirmHoldOrder: (String) -> Unit,
    onResumeHeldOrder: (String) -> Unit,
    onVoidHeldOrder: (CartDraftWithItems) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    var holdLabelInput by rememberSaveable { mutableStateOf("") }
    BackHandler { onDismiss() }

    val onHoldAction: (String) -> Unit = { label ->
        onConfirmHoldOrder(label)
        holdLabelInput = ""
    }

    Column(
        modifier = modifier.fillMaxSize().background(colorScheme.background).dismissKeyboardOnTap().imePadding(),
    ) {
        PendingTopBar(uiState.heldOrders.size, uiState.heldOrderMaxCount, uiState.heldOrderTtlMinutes, onDismiss)

        BoxWithConstraints(modifier = Modifier.weight(1f).fillMaxWidth()) {
            val isTwoPane = maxWidth >= 720.dp
            val pad = if (maxWidth >= 900.dp) 20.dp else 14.dp

            if (isTwoPane) {
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp), modifier = Modifier.fillMaxSize().padding(pad)) {
                    Column(modifier = Modifier.width(380.dp).fillMaxHeight().verticalScroll(rememberScrollState())) {
                        HoldActiveOrderCard(uiState, holdLabelInput, { holdLabelInput = it }, onHoldAction)
                    }
                    if (uiState.heldOrders.isEmpty()) {
                        Box(modifier = Modifier.weight(1f).fillMaxHeight()) { EmptyPendingCard() }
                    } else {
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.weight(1f).fillMaxHeight()) {
                            items(uiState.heldOrders, key = { it.draft.draftId }) { held ->
                                PendingOrderCard(held, uiState.heldOrderTtlMinutes, { onResumeHeldOrder(held.draft.draftId) }, { onVoidHeldOrder(held) })
                            }
                        }
                    }
                }
            } else {
                LazyColumn(contentPadding = PaddingValues(pad), verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxSize()) {
                    item { HoldActiveOrderCard(uiState, holdLabelInput, { holdLabelInput = it }, onHoldAction) }
                    if (uiState.heldOrders.isEmpty()) {
                        item { EmptyPendingCard() }
                    } else {
                        items(uiState.heldOrders, key = { it.draft.draftId }) { held ->
                            PendingOrderCard(held, uiState.heldOrderTtlMinutes, { onResumeHeldOrder(held.draft.draftId) }, { onVoidHeldOrder(held) })
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PendingTopBar(heldCount: Int, maxCount: Int, ttlMinutes: Int, onBack: () -> Unit) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(color = colorScheme.surfaceContainerLowest, shadowElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
        BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
            val isCompactPhone = maxWidth < 600.dp
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth().padding(horizontal = if (isCompactPhone) 12.dp else 16.dp, vertical = 12.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(if (isCompactPhone) 10.dp else 12.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    if (isCompactPhone) {
                        Surface(
                            onClick = onBack,
                            shape = RoundedCornerShape(50),
                            color = colorScheme.surfaceContainer,
                            shadowElevation = 1.dp,
                            modifier = Modifier.size(40.dp),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(PosIcons.ArrowBack, contentDescription = "Kembali ke Kasir", tint = colorScheme.onSurface, modifier = Modifier.size(20.dp))
                            }
                        }
                    } else {
                        Surface(onClick = onBack, shape = RoundedCornerShape(50), color = colorScheme.surfaceContainer, shadowElevation = 1.dp, modifier = Modifier.height(48.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(horizontal = 16.dp)) {
                                Icon(PosIcons.ArrowBack, contentDescription = "Kembali ke Kasir", tint = colorScheme.onSurface, modifier = Modifier.size(20.dp))
                                Text("Kembali ke Kasir", style = MaterialTheme.typography.titleSmall, color = colorScheme.onSurface)
                            }
                        }
                    }
                    Text(
                        text = "Pesanan Pending",
                        style = (if (isCompactPhone) MaterialTheme.typography.titleMedium else MaterialTheme.typography.titleLarge).copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Surface(shape = MaterialTheme.shapes.medium, color = colorScheme.secondaryContainer) {
                    Text(
                        text = if (isCompactPhone) "$heldCount/$maxCount Slot" else "$heldCount/$maxCount Slot • Batas $ttlMinutes mnt",
                        style = (if (isCompactPhone) MaterialTheme.typography.labelSmall else MaterialTheme.typography.labelLarge).copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.onSecondaryContainer,
                        maxLines = 1,
                        modifier = Modifier.padding(horizontal = if (isCompactPhone) 8.dp else 12.dp, vertical = if (isCompactPhone) 6.dp else 8.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun HoldActiveOrderCard(
    uiState: DashboardUiState,
    labelInput: String,
    onLabelChange: (String) -> Unit,
    onHold: (String) -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    val ttlMs = uiState.heldOrderTtlMinutes * 60_000L
    val hasExpired = uiState.heldOrders.any { System.currentTimeMillis() - it.draft.createdAtEpochMs >= ttlMs }

    val submitHold = {
        focusManager.clearFocus(force = true)
        keyboardController?.hide()
        onHold(labelInput.trim().ifBlank { "Pesanan Ditahan" })
    }

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = colorScheme.surfaceContainerLowest,
        border = BorderStroke(1.dp, colorScheme.surfaceContainerHigh),
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth().padding(18.dp)) {
            Text("Tahan Pesanan Aktif", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = colorScheme.onSurface)
            when {
                uiState.registerMode != RegisterMode.NORMAL -> {
                    Surface(shape = MaterialTheme.shapes.medium, color = colorScheme.secondaryContainer, modifier = Modifier.fillMaxWidth()) {
                        Text("Pending hanya tersedia pada mode penjualan normal.", style = MaterialTheme.typography.bodyMedium, color = colorScheme.onSecondaryContainer, modifier = Modifier.padding(12.dp))
                    }
                }
                uiState.cart.items.isEmpty() -> {
                    Surface(shape = MaterialTheme.shapes.medium, color = colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth()) {
                        Text("Keranjang kasir masih kosong. Tambahkan produk terlebih dahulu untuk menahan pesanan.", style = MaterialTheme.typography.bodyMedium, color = colorScheme.onSurfaceVariant, modifier = Modifier.padding(12.dp))
                    }
                }
                uiState.cart.isLockedRecall -> InlineError("Pesanan pending yang ditarik otomatis tidak dapat ditahan ulang.")
                uiState.heldOrders.size >= uiState.heldOrderMaxCount -> InlineError("Slot pending penuh (${uiState.heldOrders.size}/${uiState.heldOrderMaxCount}). Pulihkan atau void pesanan lama dulu.")
                hasExpired -> InlineError("Ada pesanan pending lewat batas ${uiState.heldOrderTtlMinutes} menit yang harus diselesaikan dulu.")
                else -> {
                    Surface(shape = MaterialTheme.shapes.medium, color = colorScheme.surfaceContainerLow, modifier = Modifier.fillMaxWidth()) {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                            Text("${uiState.itemCount} item di keranjang", style = MaterialTheme.typography.titleSmall, color = colorScheme.onSurfaceVariant)
                            Text("Rp ${formatRupiahNumber(uiState.grandTotalRupiah)}", style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold), color = colorScheme.primary)
                        }
                    }
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth().height(52.dp),
                    ) {
                        Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 14.dp)) {
                            if (labelInput.isEmpty()) {
                                Text("Contoh: Meja 04, Bpk. Budi", style = MaterialTheme.typography.bodyMedium, color = LocalGodinovColors.current.placeholder)
                            }
                            BasicTextField(
                                value = labelInput,
                                onValueChange = onLabelChange,
                                singleLine = true,
                                textStyle = MaterialTheme.typography.bodyLarge.copy(color = colorScheme.onSurface),
                                cursorBrush = SolidColor(colorScheme.primary),
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                                keyboardActions = KeyboardActions(onDone = { submitHold() }),
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                    PosPrimaryButton("Tahan Pesanan Aktif", onClick = submitHold, icon = PosIcons.PauseCircle, modifier = Modifier.fillMaxWidth().height(56.dp))
                }
            }
        }
    }
}

@Composable
private fun EmptyPendingCard() {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = colorScheme.surfaceContainerLowest,
        border = BorderStroke(1.dp, colorScheme.surfaceContainerHigh),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth().padding(32.dp)) {
            Icon(PosIcons.PauseCircle, contentDescription = null, tint = colorScheme.onSurfaceVariant, modifier = Modifier.size(40.dp))
            Text("Belum ada pesanan pending.", style = MaterialTheme.typography.titleMedium, color = colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun PendingOrderCard(draftWithItems: CartDraftWithItems, ttlMinutes: Int, onResume: () -> Unit, onVoid: () -> Unit) {
    val colorScheme = MaterialTheme.colorScheme
    val ageMin = ((System.currentTimeMillis() - draftWithItems.draft.createdAtEpochMs) / 60_000L).coerceAtLeast(0L)
    val isExpired = ageMin >= ttlMinutes
    val totalQty = draftWithItems.items.sumOf { it.quantity }
    val totalRupiah = draftWithItems.items.sumOf { it.unitPriceRupiah * it.quantity }

    Surface(
        shape = MaterialTheme.shapes.large,
        color = colorScheme.surfaceContainerLowest,
        border = BorderStroke(1.dp, if (isExpired) colorScheme.error else colorScheme.surfaceContainerHigh),
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                    Text(
                        text = draftWithItems.draft.holdLabel.ifBlank { "Pesanan Ditahan" },
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text("$totalQty item • Rp ${formatRupiahNumber(totalRupiah)}", style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold), color = colorScheme.primary)
                }
                Box(
                    modifier = Modifier.clip(MaterialTheme.shapes.small).background(if (isExpired) colorScheme.errorContainer else colorScheme.secondaryContainer).padding(horizontal = 10.dp, vertical = 6.dp),
                ) {
                    Text(
                        text = if (isExpired) "Lewat $ageMin mnt" else "$ageMin / $ttlMinutes mnt",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        color = if (isExpired) colorScheme.error else colorScheme.onSecondaryContainer,
                    )
                }
            }
            HorizontalDivider(color = colorScheme.surfaceContainerHigh)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                draftWithItems.items.take(4).forEach { line ->
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("${line.quantity}x ${line.productName}", style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(end = 8.dp))
                        Text("Rp ${formatRupiahNumber(line.unitPriceRupiah * line.quantity)}", style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant)
                    }
                }
                if (draftWithItems.items.size > 4) {
                    Text("+${draftWithItems.items.size - 4} item lainnya", style = MaterialTheme.typography.labelSmall, color = colorScheme.onSurfaceVariant)
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(onClick = onVoid, modifier = Modifier.height(48.dp)) { Text("Void", color = colorScheme.error) }
                PosPrimaryButton("Pulihkan ke Kasir", onClick = onResume, icon = PosIcons.RestartAlt, modifier = Modifier.weight(1f).height(48.dp))
            }
        }
    }
}

@Composable
private fun PreviewPendingScreen(isBlocked: Boolean = false) {
    val now = System.currentTimeMillis()
    val heldList = listOf(
        CartDraftWithItems(
            draft = CartDraftEntity("d1", "st1", "Meja 04", CartDraftStatus.HELD, createdAtEpochMs = now - (if (isBlocked) 7L else 2L) * 60_000L, updatedAtEpochMs = now),
            items = listOf(
                CartDraftItemEntity("d1", "p1", "Kopi Susu Gula Aren", "SKU-1", 18_000L, 2, ""),
                CartDraftItemEntity("d1", "p2", "Croissant Butter", "SKU-2", 22_000L, 1, ""),
            ),
        ),
    )
    GodinovPosTheme {
        PendingOrdersScreen(
            uiState = DashboardUiState(
                cart = ActiveCartState(items = listOf(CartLineItem("p3", "Teh Tarik", "SKU-3", 15_000L, 1))),
                heldOrders = heldList,
                heldOrdersCount = heldList.size,
                heldOrderMaxCount = 3,
                heldOrderTtlMinutes = 5,
            ),
            onConfirmHoldOrder = {},
            onResumeHeldOrder = {},
            onVoidHeldOrder = {},
            onDismiss = {},
        )
    }
}

@Preview(name = "Pending Tablet", widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun PreviewPendingTablet() = PreviewPendingScreen(isBlocked = false)

@Preview(name = "Pending Phone", widthDp = 390, heightDp = 844, showBackground = true)
@Composable
private fun PreviewPendingPhone() = PreviewPendingScreen(isBlocked = false)

@Preview(name = "Pending Expired Error", widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun PreviewPendingExpired() = PreviewPendingScreen(isBlocked = true)
