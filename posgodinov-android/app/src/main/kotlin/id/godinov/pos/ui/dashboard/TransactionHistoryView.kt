package id.godinov.pos.ui.dashboard

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.LocalTransactionEntity
import id.godinov.pos.data.local.LocalTransactionItemEntity
import id.godinov.pos.data.local.ReceiptConfigState
import id.godinov.pos.data.network.LookupTransactionDetail
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.dismissKeyboardOnTap
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.icons.Print
import id.godinov.pos.ui.theme.GodinovPosTheme
import id.godinov.pos.ui.theme.JetBrainsMonoFontFamily
import id.godinov.pos.ui.theme.LocalGodinovColors

@Composable
internal fun TransactionHistoryScreen(
    historyTransactions: List<LocalTransactionEntity>,
    lookupResult: LookupTransactionDetail?,
    isLookingUp: Boolean,
    lookupError: String?,
    onSearchCode: (String) -> Unit,
    onPrintOrReprintLocal: (LocalTransactionEntity) -> Unit,
    onStartReturnLocal: (LocalTransactionEntity) -> Unit,
    onStartReturnServer: (LookupTransactionDetail) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    selectedLocalItems: List<LocalTransactionItemEntity> = emptyList(),
    onSelectLocalTransaction: (LocalTransactionEntity) -> Unit = {},
    businessName: String = "",
    outletName: String = "",
    outletAddress: String = "",
    terminalSerial: String = "",
    shiftLabel: String = "",
    receiptConfig: ReceiptConfigState = ReceiptConfigState(),
    logoBitmap: ImageBitmap? = null,
    isPrinting: Boolean = false,
) {
    val colorScheme = MaterialTheme.colorScheme
    var searchCode by rememberSaveable { mutableStateOf("") }
    var selectedItem by remember { mutableStateOf<SelectedHistoryItem?>(null) }
    var mobileShowDetail by rememberSaveable { mutableStateOf(false) }

    BackHandler { onDismiss() }

    LaunchedEffect(lookupResult?.id) {
        if (lookupResult != null) {
            selectedItem = SelectedHistoryItem.Server(lookupResult.id)
            mobileShowDetail = true
        }
    }

    LaunchedEffect(historyTransactions) {
        val current = selectedItem
        val hasValidLocal = current is SelectedHistoryItem.Local && historyTransactions.any { it.id == current.id }
        val hasValidServer = current is SelectedHistoryItem.Server && lookupResult?.id == current.id
        if (!hasValidLocal && !hasValidServer) {
            val first = historyTransactions.firstOrNull()
            selectedItem = when {
                first != null -> {
                    onSelectLocalTransaction(first)
                    SelectedHistoryItem.Local(first.id)
                }
                lookupResult != null -> SelectedHistoryItem.Server(lookupResult.id)
                else -> null
            }
        }
    }

    val activeServerTx = (selectedItem as? SelectedHistoryItem.Server)?.let { sel -> lookupResult?.takeIf { it.id == sel.id } }
    val activeLocalTx = when (val sel = selectedItem) {
        is SelectedHistoryItem.Local -> historyTransactions.firstOrNull { it.id == sel.id }
        is SelectedHistoryItem.Server -> activeServerTx?.let { srv -> historyTransactions.firstOrNull { it.id == srv.id } }
        null -> historyTransactions.firstOrNull()
    }

    Column(modifier = modifier.fillMaxSize().background(colorScheme.background).dismissKeyboardOnTap().imePadding()) {
        HistoryHeaderAndSearchBar(
            shiftLabel = shiftLabel, searchCode = searchCode, isLookingUp = isLookingUp, lookupError = lookupError,
            onSearchCodeChange = { searchCode = it.take(40) }, onSubmitSearch = { onSearchCode(searchCode.trim()) }, onBack = onDismiss,
        )

        BoxWithConstraints(modifier = Modifier.weight(1f).fillMaxWidth()) {
            val isTwoPane = maxWidth >= 720.dp
            val pad = if (maxWidth >= 900.dp) 20.dp else 14.dp
            val detailPane: @Composable (Modifier) -> Unit = { m ->
                HistoryDetailPane(
                    activeServerTx = activeServerTx, activeLocalTx = activeLocalTx, localItems = selectedLocalItems,
                    businessName = businessName, outletName = outletName, outletAddress = outletAddress,
                    terminalSerial = terminalSerial, receiptConfig = receiptConfig, logoBitmap = logoBitmap,
                    isPrinting = isPrinting, onPrintOrReprintLocal = onPrintOrReprintLocal,
                    onStartReturnLocal = onStartReturnLocal, onStartReturnServer = onStartReturnServer, modifier = m,
                )
            }
            if (isTwoPane) {
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp), modifier = Modifier.fillMaxSize().padding(pad)) {
                    TransactionHistoryListColumn(
                        historyTransactions = historyTransactions, lookupResult = lookupResult, selectedItem = selectedItem,
                        onSelectLocal = { tx -> selectedItem = SelectedHistoryItem.Local(tx.id); onSelectLocalTransaction(tx) },
                        onSelectServer = { srv -> selectedItem = SelectedHistoryItem.Server(srv.id) },
                        modifier = Modifier.weight(0.42f).fillMaxHeight(),
                    )
                    detailPane(Modifier.weight(0.58f).fillMaxHeight())
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxSize().padding(pad)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        MobileModePill("Daftar (${historyTransactions.size})", !mobileShowDetail, { mobileShowDetail = false }, Modifier.weight(1f))
                        MobileModePill("Detail Struk", mobileShowDetail, { mobileShowDetail = true }, Modifier.weight(1f))
                    }
                    if (!mobileShowDetail) {
                        TransactionHistoryListColumn(
                            historyTransactions = historyTransactions, lookupResult = lookupResult, selectedItem = selectedItem,
                            onSelectLocal = { tx -> selectedItem = SelectedHistoryItem.Local(tx.id); onSelectLocalTransaction(tx); mobileShowDetail = true },
                            onSelectServer = { srv -> selectedItem = SelectedHistoryItem.Server(srv.id); mobileShowDetail = true },
                            modifier = Modifier.weight(1f).fillMaxWidth(),
                        )
                    } else {
                        detailPane(Modifier.weight(1f).fillMaxWidth())
                    }
                }
            }
        }
    }
}

@Composable
private fun HistoryHeaderAndSearchBar(
    shiftLabel: String,
    searchCode: String,
    isLookingUp: Boolean,
    lookupError: String?,
    onSearchCodeChange: (String) -> Unit,
    onSubmitSearch: () -> Unit,
    onBack: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    val trimmed = searchCode.trim()
    val canSearch = trimmed.length >= 6 && !isLookingUp
    val triggerSearch = {
        if (canSearch) {
            focusManager.clearFocus(force = true)
            keyboardController?.hide()
            onSubmitSearch()
        }
    }

    Surface(color = colorScheme.surfaceContainerLowest, shadowElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
        BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
            val isCompactPhone = maxWidth < 600.dp
            Column(
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = if (isCompactPhone) 12.dp else 16.dp, vertical = 12.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(if (isCompactPhone) 10.dp else 12.dp),
                        modifier = Modifier.weight(1f),
                    ) {
                        if (isCompactPhone) {
                            Surface(onClick = onBack, shape = RoundedCornerShape(50), color = colorScheme.surfaceContainer, shadowElevation = 1.dp, modifier = Modifier.size(40.dp)) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(PosIcons.ArrowBack, contentDescription = "Kembali ke Kasir", tint = colorScheme.onSurface, modifier = Modifier.size(20.dp))
                                }
                            }
                        } else {
                            Surface(onClick = onBack, shape = RoundedCornerShape(50), color = colorScheme.surfaceContainer, shadowElevation = 1.dp, modifier = Modifier.height(48.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(horizontal = 16.dp)) {
                                    Icon(PosIcons.ArrowBack, contentDescription = "Kembali ke Kasir", tint = colorScheme.onSurface, modifier = Modifier.size(20.dp))
                                    Text("Kembali ke Kasir", style = MaterialTheme.typography.titleSmall, color = colorScheme.onSurface, maxLines = 1)
                                }
                            }
                        }
                        Text(
                            "Riwayat Transaksi",
                            style = (if (isCompactPhone) MaterialTheme.typography.titleMedium else MaterialTheme.typography.titleLarge).copy(fontWeight = FontWeight.Bold),
                            color = colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    if (shiftLabel.isNotBlank()) {
                        Surface(shape = MaterialTheme.shapes.medium, color = colorScheme.secondaryContainer) {
                            Text(
                                shiftLabel,
                                style = (if (isCompactPhone) MaterialTheme.typography.labelSmall else MaterialTheme.typography.labelLarge).copy(fontWeight = FontWeight.Bold),
                                color = colorScheme.onSecondaryContainer,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(horizontal = if (isCompactPhone) 8.dp else 12.dp, vertical = if (isCompactPhone) 6.dp else 8.dp),
                            )
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, if (!lookupError.isNullOrBlank()) colorScheme.error else colorScheme.outlineVariant),
                        modifier = Modifier.weight(1f).height(48.dp),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxSize().padding(start = 12.dp, end = 4.dp)) {
                            Icon(PosIcons.Search, contentDescription = null, tint = colorScheme.onSurfaceVariant, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.weight(1f)) {
                                if (searchCode.isEmpty()) {
                                    Text(
                                        if (isCompactPhone) "Kode struk (min. 6 kar.)" else "Cari kode struk server (min. 6 karakter)",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = LocalGodinovColors.current.placeholder,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                BasicTextField(
                                    value = searchCode, onValueChange = onSearchCodeChange, singleLine = true,
                                    textStyle = MaterialTheme.typography.bodyMedium.copy(color = colorScheme.onSurface, fontFamily = JetBrainsMonoFontFamily),
                                    cursorBrush = SolidColor(colorScheme.primary),
                                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                                    keyboardActions = KeyboardActions(onSearch = { triggerSearch() }),
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                            if (searchCode.isNotEmpty()) {
                                IconButton(onClick = { onSearchCodeChange("") }) {
                                    Icon(PosIcons.Close, contentDescription = "Hapus pencarian", tint = colorScheme.onSurfaceVariant, modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                    }
                    Button(onClick = triggerSearch, enabled = canSearch, shape = MaterialTheme.shapes.medium, modifier = Modifier.height(48.dp)) {
                        Text(if (isLookingUp) "..." else if (isCompactPhone) "Cari" else "Cari Struk", maxLines = 1)
                    }
                }

            if (!lookupError.isNullOrBlank()) {
                Text(lookupError, style = MaterialTheme.typography.bodySmall, color = colorScheme.error)
            } else if (trimmed.isNotEmpty() && trimmed.length < 6) {
                Text("Masukkan minimal 6 karakter kode struk.", style = MaterialTheme.typography.labelSmall, color = colorScheme.onSurfaceVariant)
            }
            }
        }
    }
}

@Composable
private fun HistoryDetailPane(
    activeServerTx: LookupTransactionDetail?,
    activeLocalTx: LocalTransactionEntity?,
    localItems: List<LocalTransactionItemEntity>,
    businessName: String,
    outletName: String,
    outletAddress: String,
    terminalSerial: String,
    receiptConfig: ReceiptConfigState,
    logoBitmap: ImageBitmap?,
    isPrinting: Boolean,
    onPrintOrReprintLocal: (LocalTransactionEntity) -> Unit,
    onStartReturnLocal: (LocalTransactionEntity) -> Unit,
    onStartReturnServer: (LookupTransactionDetail) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    val previewModel = when {
        activeServerTx != null -> activeServerTx.toReceiptPreviewModel(businessName, outletName, outletAddress, terminalSerial)
        activeLocalTx != null -> activeLocalTx.toReceiptPreviewModel(localItems.filter { it.transactionId == activeLocalTx.id }, businessName, outletName, outletAddress, terminalSerial)
        else -> null
    }

    if (previewModel == null) {
        Surface(shape = MaterialTheme.shapes.extraLarge, color = colorScheme.surfaceContainerLowest, border = BorderStroke(1.dp, colorScheme.outlineVariant), modifier = modifier) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize().padding(24.dp)) {
                Text("Pilih transaksi untuk melihat pratinjau struk.", style = MaterialTheme.typography.bodyLarge, color = colorScheme.onSurfaceVariant)
            }
        }
        return
    }

    val printTarget = activeLocalTx
    val canPrint = printTarget != null && printTarget.status != "VOIDED" && !isPrinting
    val canReturn = when {
        activeServerTx != null -> activeServerTx.status == "COMPLETED"
        activeLocalTx != null -> activeLocalTx.status != "VOIDED"
        else -> false
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = modifier) {
        Column(modifier = Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState())) {
            DynamicReceiptPreviewCard(receipt = previewModel, receiptConfig = receiptConfig, logoBitmap = logoBitmap)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
            PosPrimaryButton(
                text = if (printTarget?.receiptPrintedAtMs != null) "Cetak Ulang" else "Cetak Struk",
                icon = PosIcons.Print, enabled = canPrint, loading = isPrinting,
                onClick = { if (printTarget != null) onPrintOrReprintLocal(printTarget) },
                modifier = Modifier.weight(1f).height(52.dp),
            )
            OutlinedButton(
                onClick = { if (activeServerTx != null) onStartReturnServer(activeServerTx) else if (activeLocalTx != null) onStartReturnLocal(activeLocalTx) },
                enabled = canReturn, shape = MaterialTheme.shapes.large,
                border = BorderStroke(1.dp, if (canReturn) colorScheme.primary else colorScheme.outlineVariant),
                modifier = Modifier.weight(1f).height(52.dp),
            ) {
                Icon(PosIcons.RestartAlt, contentDescription = null, modifier = Modifier.size(20.dp))
                Spacer(modifier = Modifier.width(8.dp))
                Text("Retur", style = MaterialTheme.typography.titleMedium, maxLines = 1)
            }
        }
    }
}

@Composable
private fun MobileModePill(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        onClick = onClick, shape = MaterialTheme.shapes.medium,
        color = if (selected) colorScheme.primaryContainer else colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, if (selected) colorScheme.primary else colorScheme.outlineVariant),
        modifier = modifier.height(48.dp),
    ) {
        Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 12.dp)) {
            Text(text, style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold), color = if (selected) colorScheme.onPrimaryContainer else colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun PreviewHistoryScreen(lookupError: String? = null) {
    val tx = LocalTransactionEntity(
        id = "tx-1", shiftId = "s1", staffId = "st1", staffName = "Bayu P.", shortCode = "GNV-261202-A7F3",
        customerName = "Kak Dimas", subtotalRupiah = 58_000L, discountRupiah = 5_800L, totalRupiah = 52_200L,
        promoCode = "HEMAT10", paymentMethod = "CASH", cashReceivedRupiah = 60_000L, paymentsJson = "[]",
        promosJson = "[{\"name\":\"Promo Hemat 10%\",\"discount_amount\":5800}]", status = "COMPLETED",
        receiptPrintedAtMs = 1_764_640_000_000L, reprintCount = 0, masterDataVersion = 1L, clientCreatedAtMs = 1_764_640_000_000L,
    )
    val items = listOf(
        LocalTransactionItemEntity("i1", "tx-1", "p1", "Kopi Susu Gula Aren", 2, 18_000L),
        LocalTransactionItemEntity("i2", "tx-1", "p2", "Croissant Butter", 1, 22_000L),
    )
    GodinovPosTheme {
        TransactionHistoryScreen(
            historyTransactions = listOf(tx, tx.copy(id = "tx-2", shortCode = "GNV-261202-B19C", status = "VOIDED", receiptPrintedAtMs = null)),
            lookupResult = null, isLookingUp = false, lookupError = lookupError,
            onSearchCode = {}, onPrintOrReprintLocal = {}, onStartReturnLocal = {}, onStartReturnServer = {}, onDismiss = {},
            selectedLocalItems = items, businessName = "Kopi Nusantara", outletName = "Outlet Sudirman",
            outletAddress = "Jl. Sudirman No. 45, Jakarta", shiftLabel = "Shift Bayu P.",
        )
    }
}

@Preview(name = "History Tablet Landscape", widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun PreviewHistoryTablet() = PreviewHistoryScreen()

@Preview(name = "History Phone Portrait", widthDp = 390, heightDp = 844, showBackground = true)
@Composable
private fun PreviewHistoryPhone() = PreviewHistoryScreen()

@Preview(name = "History Search Error", widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun PreviewHistoryError() = PreviewHistoryScreen(lookupError = "Kode struk tidak ditemukan di server.")
