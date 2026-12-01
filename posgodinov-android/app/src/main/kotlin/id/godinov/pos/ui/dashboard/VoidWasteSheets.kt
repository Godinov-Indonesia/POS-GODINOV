package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.ProductEntity
import id.godinov.pos.ui.components.ImmersiveDialogEffect
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.dismissKeyboardOnTap
import id.godinov.pos.ui.icons.PosIcons

private val VOID_REASON_OPTIONS =
    listOf(
        "CASHIER_MISTAKE" to "Salah Input",
        "CUSTOMER_CHANGED_MIND" to "Pembeli Batal",
        "ITEM_UNAVAILABLE" to "Stok Kosong",
        "OTHER" to "Lainnya",
    )

private val WASTE_REASON_OPTIONS =
    listOf(
        "DAMAGED" to "Rusak / Cacat",
        "EXPIRED" to "Kedaluwarsa",
        "SPILL" to "Tumpah / Gagal Buat",
        "OTHER" to "Lainnya",
    )

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun VoidReasonSheet(
    title: String,
    description: String,
    requireSupervisor: Boolean,
    onConfirm: (reasonCode: String, notes: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    var selectedReason by remember { mutableStateOf("CUSTOMER_CHANGED_MIND") }
    var notes by remember { mutableStateOf("") }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colorScheme.surfaceContainerLowest,
    ) {
        ImmersiveDialogEffect()
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .dismissKeyboardOnTap()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )
            Text(
                text = description,
                style = MaterialTheme.typography.bodyMedium,
                color = colorScheme.onSurfaceVariant,
            )
            if (requireSupervisor) {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = colorScheme.secondaryContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Pembatalan ini memerlukan PIN otorisasi supervisor pada langkah berikutnya.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colorScheme.onSecondaryContainer,
                        modifier = Modifier.padding(12.dp),
                    )
                }
            }

            Text(
                text = "Alasan Pembatalan",
                style = MaterialTheme.typography.labelLarge,
                color = colorScheme.onSurface,
            )
            ReasonChipsGrid(
                options = VOID_REASON_OPTIONS,
                selectedCode = selectedReason,
                onSelect = { selectedReason = it },
            )

            NotesInputField(
                label = "Catatan tambahan (opsional)",
                value = notes,
                onValueChange = { notes = it.take(120) },
            )

            PosPrimaryButton(
                text = if (requireSupervisor) "Lanjut ke Otorisasi Supervisor" else "Konfirmasi Batalkan",
                icon = PosIcons.Block,
                destructive = true,
                onClick = { onConfirm(selectedReason, notes.trim()) },
                modifier = Modifier.fillMaxWidth().height(52.dp),
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun WasteSheet(
    products: List<ProductEntity>,
    initialProductId: String?,
    onConfirmWaste: (productId: String, productName: String, quantity: Int, reasonCode: String, notes: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    var search by remember { mutableStateOf("") }
    var selectedProduct by remember(products, initialProductId) {
        mutableStateOf(
            products.firstOrNull { it.id == initialProductId } ?: products.firstOrNull(),
        )
    }
    var quantity by remember { mutableIntStateOf(1) }
    var selectedReason by remember { mutableStateOf("DAMAGED") }
    var notes by remember { mutableStateOf("") }

    val filtered =
        remember(products, search) {
            val q = search.trim()
            if (q.isEmpty()) products.take(20)
            else products.filter { it.name.contains(q, ignoreCase = true) || it.sku?.contains(q, ignoreCase = true) == true }.take(20)
        }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colorScheme.surfaceContainerLowest,
    ) {
        ImmersiveDialogEffect()
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .dismissKeyboardOnTap()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = "Catat Barang Rusak / Waste",
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )

            NotesInputField(
                label = "Cari produk dari katalog",
                value = search,
                onValueChange = { search = it },
            )

            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.fillMaxWidth().heightIn(max = 180.dp),
            ) {
                items(filtered, key = { it.id }) { prod ->
                    val selected = prod.id == selectedProduct?.id
                    Surface(
                        onClick = { selectedProduct = prod },
                        shape = MaterialTheme.shapes.medium,
                        color = if (selected) colorScheme.primaryContainer else colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, if (selected) colorScheme.primary else colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                        ) {
                            Text(
                                text = prod.name,
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = if (selected) colorScheme.onPrimaryContainer else colorScheme.onSurface,
                                modifier = Modifier.weight(1f),
                            )
                            Text(
                                text = if (selected) "Terpilih" else "Pilih",
                                style = MaterialTheme.typography.labelMedium,
                                color = if (selected) colorScheme.primary else colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = "Kuantitas Waste",
                    style = MaterialTheme.typography.labelLarge,
                    color = colorScheme.onSurface,
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    IconButton(onClick = { if (quantity > 1) quantity -= 1 }) {
                        Icon(PosIcons.Remove, contentDescription = "Kurangi")
                    }
                    Text(
                        text = quantity.toString(),
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.onSurface,
                    )
                    IconButton(onClick = { quantity += 1 }) {
                        Icon(PosIcons.Add, contentDescription = "Tambah")
                    }
                }
            }

            Text(
                text = "Alasan Waste",
                style = MaterialTheme.typography.labelLarge,
                color = colorScheme.onSurface,
            )
            ReasonChipsGrid(
                options = WASTE_REASON_OPTIONS,
                selectedCode = selectedReason,
                onSelect = { selectedReason = it },
            )

            NotesInputField(
                label = "Keterangan waste *",
                value = notes,
                onValueChange = { notes = it.take(120) },
            )

            val chosen = selectedProduct
            PosPrimaryButton(
                text = "Simpan Laporan Waste",
                icon = PosIcons.Warning,
                destructive = true,
                enabled = chosen != null && quantity > 0,
                onClick = {
                    if (chosen != null) {
                        val finalReason = notes.trim().ifBlank {
                            WASTE_REASON_OPTIONS.firstOrNull { it.first == selectedReason }?.second ?: selectedReason
                        }
                        onConfirmWaste(chosen.id, chosen.name, quantity, selectedReason, finalReason)
                    }
                },
                modifier = Modifier.fillMaxWidth().height(52.dp),
            )
        }
    }
}

@Composable
internal fun ReasonChipsGrid(
    options: List<Pair<String, String>>,
    selectedCode: String,
    onSelect: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        options.chunked(2).forEach { pair ->
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                pair.forEach { (code, label) ->
                    val selected = code == selectedCode
                    Surface(
                        onClick = { onSelect(code) },
                        shape = MaterialTheme.shapes.medium,
                        color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerLow,
                        contentColor = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                        border = if (selected) null else BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.weight(1f).height(44.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 8.dp)) {
                            Text(
                                text = label,
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                maxLines = 1,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NotesInputField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = colorScheme.onSurfaceVariant,
        )
        Surface(
            shape = MaterialTheme.shapes.medium,
            color = colorScheme.surfaceContainerLow,
            border = BorderStroke(1.dp, colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth().height(48.dp),
        ) {
            Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 12.dp)) {
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    singleLine = true,
                    textStyle = MaterialTheme.typography.bodyMedium.copy(color = colorScheme.onSurface),
                    cursorBrush = SolidColor(colorScheme.primary),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}
