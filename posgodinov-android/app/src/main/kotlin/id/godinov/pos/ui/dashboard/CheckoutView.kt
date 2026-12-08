package id.godinov.pos.ui.dashboard

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.ActiveCartState
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.data.local.BoundTerminal
import id.godinov.pos.data.local.CartLineItem
import id.godinov.pos.data.promo.AppliedPromoSummary
import id.godinov.pos.data.promo.PromoEvaluationResult
import id.godinov.pos.ui.theme.GodinovPosTheme

@Composable
internal fun CheckoutScreen(
    uiState: DashboardUiState,
    onConfirmPayment: (List<CheckoutTenderLine>) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    initialCashDigits: String? = null,
    receiptLogoBitmap: ImageBitmap? = null,
    onStartDynamicQris: () -> Unit = {},
) {
    val colorScheme = MaterialTheme.colorScheme
    // Preserve last non-empty order snapshot during the slide-out animation after checkout clears the cart.
    val retainedOrder = remember { mutableStateOf(uiState) }
    if (uiState.cart.items.isNotEmpty()) {
        retainedOrder.value = uiState
    }
    val displayState = retainedOrder.value
    val grandTotal = displayState.grandTotalRupiah

    var isSplitMode by rememberSaveable { mutableStateOf(false) }
    var selectedMethod by rememberSaveable { mutableStateOf("CASH") }
    var cashDigits by rememberSaveable(grandTotal) { mutableStateOf(initialCashDigits ?: grandTotal.toString()) }
    var hasEditedNumpad by rememberSaveable(grandTotal) { mutableStateOf(false) }
    var traceNumber by rememberSaveable { mutableStateOf("") }
    var cardLast4 by rememberSaveable { mutableStateOf("") }

    val firstHalf = grandTotal / 2L
    val secondHalf = (grandTotal - firstHalf).coerceAtLeast(0L)
    var splitDrafts by remember(grandTotal) {
        mutableStateOf(
            listOf(
                CheckoutSplitDraft("CASH", firstHalf.toString(), firstHalf.toString()),
                CheckoutSplitDraft("QRIS", secondHalf.toString(), secondHalf.toString()),
            ),
        )
    }

    BackHandler(enabled = !uiState.isProcessingPayment) { onDismiss() }

    val cashReceived = cashDigits.toLongOrNull() ?: 0L
    val isSingleCardValid =
        (selectedMethod != "DEBIT" && selectedMethod != "CREDIT") ||
            (traceNumber.isNotBlank() && cardLast4.length == 4)
    val isSingleValid =
        grandTotal >= 0L && (selectedMethod != "CASH" || cashReceived >= grandTotal) && isSingleCardValid

    val splitSum = splitDrafts.sumOf { it.amountDigits.toLongOrNull() ?: 0L }
    val isSplitValid =
        splitDrafts.size >= 2 &&
            splitSum == grandTotal &&
            splitDrafts.all { draft ->
                val amt = draft.amountDigits.toLongOrNull() ?: 0L
                val given = draft.cashGivenDigits.toLongOrNull() ?: 0L
                val cardOk =
                    (draft.method != "DEBIT" && draft.method != "CREDIT") ||
                        (draft.traceNumber.isNotBlank() && draft.cardLast4.length == 4)
                amt > 0L && cardOk && (draft.method != "CASH" || given >= amt)
            }

    val canSubmit = !uiState.isProcessingPayment && (if (isSplitMode) isSplitValid else isSingleValid)
    val isDynamicQrisMode =
        !isSplitMode &&
            selectedMethod == "QRIS" &&
            uiState.paymentConfig.dynamicQrisEnabled &&
            uiState.isOnline &&
            grandTotal > 0L

    val receiptMethodLabel = if (isSplitMode) "Split (${splitDrafts.size} Metode)" else paymentMethodDisplayName(selectedMethod)
    val receiptTendered =
        when {
            isSplitMode -> splitDrafts.sumOf { (if (it.method == "CASH") it.cashGivenDigits else it.amountDigits).toLongOrNull() ?: 0L }
            selectedMethod == "CASH" -> cashReceived
            else -> grandTotal
        }
    val receiptChangeOrDeficit =
        when {
            isSplitMode -> receiptTendered - grandTotal
            selectedMethod == "CASH" -> cashReceived - grandTotal
            else -> 0L
        }

    val handleNumpadKey: (String) -> Unit = { key ->
        when (key) {
            "C" -> {
                cashDigits = "0"
                hasEditedNumpad = true
            }
            "000" -> {
                if (cashDigits != "0" && cashDigits.length <= 8) {
                    cashDigits += "000"
                    hasEditedNumpad = true
                }
            }
            else -> {
                if (!hasEditedNumpad || cashDigits == "0") {
                    cashDigits = key
                    hasEditedNumpad = true
                } else if (cashDigits.length < 10) {
                    cashDigits += key
                }
            }
        }
    }

    val handleSubmit: () -> Unit = {
        if (canSubmit) {
            val tenders =
                if (!isSplitMode) {
                    listOf(
                        CheckoutTenderLine(
                            method = selectedMethod,
                            amountRupiah = grandTotal,
                            cashGivenRupiah = if (selectedMethod == "CASH") cashReceived else grandTotal,
                            traceNumber = if (selectedMethod == "DEBIT" || selectedMethod == "CREDIT") traceNumber.trim() else "",
                            cardLast4 = if (selectedMethod == "DEBIT" || selectedMethod == "CREDIT") cardLast4.trim() else "",
                        ),
                    )
                } else {
                    splitDrafts.map { d ->
                        val amt = d.amountDigits.toLongOrNull() ?: 0L
                        CheckoutTenderLine(
                            method = d.method,
                            amountRupiah = amt,
                            cashGivenRupiah = if (d.method == "CASH") (d.cashGivenDigits.toLongOrNull() ?: amt) else amt,
                            traceNumber = if (d.method == "DEBIT" || d.method == "CREDIT") d.traceNumber.trim() else "",
                            cardLast4 = if (d.method == "DEBIT" || d.method == "CREDIT") d.cardLast4.trim() else "",
                        )
                    }
                }
            onConfirmPayment(tenders)
        }
    }

    BoxWithConstraints(
        modifier = modifier.fillMaxSize().background(colorScheme.background).imePadding(),
    ) {
        val isTwoPane = maxWidth >= 720.dp
        val isWideControls = maxWidth >= 900.dp || (!isTwoPane && maxWidth >= 560.dp)
        val screenPad = if (maxWidth >= 900.dp) 20.dp else 14.dp
        val receiptWidth = if (maxWidth >= 1100.dp) 400.dp else 330.dp

        val controlsContent: @Composable (Modifier) -> Unit = { panelModifier ->
            Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = panelModifier) {
                CheckoutTotalHeroCard(uiState = displayState, isWide = isWideControls)
                CheckoutMethodHeaderRow(
                    isSplitMode = isSplitMode,
                    canToggleSplit = grandTotal > 0L,
                    isProcessing = uiState.isProcessingPayment,
                    onToggleSplit = { isSplitMode = !isSplitMode },
                )

                if (!isSplitMode) {
                    PaymentMethodSelector(
                        selectedMethod = selectedMethod,
                        isWide = isWideControls,
                        onSelectMethod = { method ->
                            selectedMethod = method
                            if (method == "CASH" && cashReceived == 0L) {
                                cashDigits = grandTotal.toString()
                                hasEditedNumpad = false
                            }
                        },
                    )
                    if (selectedMethod == "CASH") {
                        FastCashShortcutsSection(
                            grandTotalRupiah = grandTotal,
                            currentCashRupiah = cashReceived,
                            isWide = isWideControls,
                            onSelectNominal = { nominal ->
                                cashDigits = nominal.toString()
                                hasEditedNumpad = false
                            },
                        )
                        CashTenderAndNumpadCard(
                            grandTotalRupiah = grandTotal,
                            cashReceivedRupiah = cashReceived,
                            isWide = isWideControls,
                            onNumpadKey = handleNumpadKey,
                            onBackspace = {
                                cashDigits = if (cashDigits.length <= 1) "0" else cashDigits.dropLast(1)
                                hasEditedNumpad = true
                            },
                        )
                    } else {
                        NonCashTenderCard(
                            selectedMethod = selectedMethod,
                            grandTotalRupiah = grandTotal,
                            traceNumber = traceNumber,
                            cardLast4 = cardLast4,
                            onSelectCardType = { selectedMethod = it },
                            onTraceChange = { traceNumber = it },
                            onLast4Change = { cardLast4 = it },
                            paymentConfig = uiState.paymentConfig,
                            isOnline = uiState.isOnline,
                            isCreatingDynamicQris = uiState.dynamicQris.isCreating,
                            isProcessingPayment = uiState.isProcessingPayment,
                            onCreateDynamicQris = onStartDynamicQris,
                            onManualQrisCheckout = handleSubmit,
                        )
                    }
                } else {
                    SplitTenderPanel(grandTotalRupiah = grandTotal, drafts = splitDrafts, onUpdateDrafts = { splitDrafts = it })
                }

                if (!isDynamicQrisMode) {
                    CheckoutCompleteButton(
                        enabled = canSubmit,
                        isProcessing = uiState.isProcessingPayment,
                        isTablet = isTwoPane,
                        onClick = handleSubmit,
                    )
                }
            }
        }

        if (isTwoPane) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                modifier = Modifier.fillMaxSize().padding(screenPad),
            ) {
                Column(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.width(receiptWidth).fillMaxHeight().verticalScroll(rememberScrollState()),
                ) {
                    CheckoutBackButton(enabled = !uiState.isProcessingPayment, onClick = onDismiss)
                    CheckoutReceiptCard(
                        uiState = displayState,
                        paymentMethodLabel = receiptMethodLabel,
                        tenderedRupiah = receiptTendered,
                        changeOrDeficitRupiah = receiptChangeOrDeficit,
                        shortCode = displayState.pendingShortCode,
                        outletAddress = displayState.outletAddress,
                        receiptConfig = displayState.receiptConfig,
                        logoBitmap = receiptLogoBitmap,
                    )
                }
                controlsContent(Modifier.weight(1f).fillMaxHeight().verticalScroll(rememberScrollState()))
            }
        } else {
            Column(
                verticalArrangement = Arrangement.spacedBy(16.dp),
                modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(screenPad),
            ) {
                CheckoutBackButton(enabled = !uiState.isProcessingPayment, onClick = onDismiss)
                controlsContent(Modifier.fillMaxWidth())
                CheckoutReceiptCard(
                    uiState = displayState,
                    paymentMethodLabel = receiptMethodLabel,
                    tenderedRupiah = receiptTendered,
                    changeOrDeficitRupiah = receiptChangeOrDeficit,
                    shortCode = displayState.pendingShortCode,
                    outletAddress = displayState.outletAddress,
                    receiptConfig = displayState.receiptConfig,
                    logoBitmap = receiptLogoBitmap,
                )
            }
        }
    }
}

@Composable
private fun PreviewCheckoutScreen(initialCashDigits: String? = "100000") {
    val sampleState =
        DashboardUiState(
            terminal = BoundTerminal("tok", "GDV-BIZ-01", "GDV-OUT-08"),
            businessName = "GODINOV RETAIL GROUP",
            outletName = "Outlet Sudirman Central",
            activeShift = ActiveShiftSession("s1", "st1", "Bayu P.", "KASIR", 200_000L, 0L),
            attachedMember = AttachedMember("m1", "Kak Dimas", "Gold Member", "08123456789"),
            cart =
                ActiveCartState(
                    items =
                        listOf(
                            CartLineItem("p1", "Kopi Susu Gula Aren", "SKU-1", 18_000L, 2, "Less Sugar, Ice"),
                            CartLineItem("p2", "Croissant Butter Toast", "SKU-2", 22_000L, 1, "Warm Up"),
                            CartLineItem("p3", "Kentang Goreng Truffle", "SKU-3", 25_000L, 1, "Chili Sauce dip"),
                        ),
                ),
            promoEvaluation =
                PromoEvaluationResult(
                    appliedPromos = listOf(AppliedPromoSummary("pr1", "DISCOUNT_PERCENT", null, "Promo Hemat 10%", "{}", 8_300L, 1)),
                    totalPromoDiscountRupiah = 8_300L,
                ),
            isPaymentSheetOpen = true,
        )
    GodinovPosTheme {
        CheckoutScreen(uiState = sampleState, onConfirmPayment = {}, onDismiss = {}, initialCashDigits = initialCashDigits)
    }
}

@Preview(name = "Checkout Tablet Landscape", widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun PreviewCheckoutTablet() = PreviewCheckoutScreen(initialCashDigits = "100000")

@Preview(name = "Checkout Phone Portrait", widthDp = 390, heightDp = 844, showBackground = true)
@Composable
private fun PreviewCheckoutPhone() = PreviewCheckoutScreen(initialCashDigits = "100000")

@Preview(name = "Checkout Shortfall Error", widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun PreviewCheckoutShortfall() = PreviewCheckoutScreen(initialCashDigits = "50000")
