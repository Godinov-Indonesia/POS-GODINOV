package id.godinov.pos.ui.dashboard

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.ActiveCartState
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.data.local.BoundTerminal
import id.godinov.pos.data.local.CartDraftWithItems
import id.godinov.pos.data.local.CartLineItem
import id.godinov.pos.data.local.LocalTransactionEntity
import id.godinov.pos.data.local.ProductEntity
import id.godinov.pos.data.local.PromoPackageEntity
import id.godinov.pos.data.local.SavedPrinterProfile
import id.godinov.pos.data.network.LookupTransactionDetail
import id.godinov.pos.data.network.MenuOrderDto
import id.godinov.pos.ui.components.PosSnackbarHost
import id.godinov.pos.ui.components.SupervisorPinSheet
import id.godinov.pos.ui.theme.GodinovPosTheme

private enum class DashboardPage {
    REGISTER,
    CHECKOUT,
    PENDING,
    SETTINGS,
}

@Composable
fun DashboardScreen(
    uiState: DashboardUiState,
    snackbarHostState: SnackbarHostState,
    onQueryChange: (String) -> Unit,
    onSelectSearchResult: (ProductEntity) -> Unit,
    onOpenCatalog: () -> Unit,
    onCloseCatalog: () -> Unit,
    onSelectCatalogCategory: (String?) -> Unit,
    onSelectCatalogProduct: (ProductEntity) -> Unit,
    onSelectCatalogPackage: (PromoPackageEntity) -> Unit = {},
    onPromoCodeChange: (String) -> Unit = {},
    onApplyPromoCode: (String) -> Unit = {},
    onClearPromoCode: () -> Unit = {},
    onIncreaseQuantity: (String) -> Unit,
    onDecreaseQuantity: (String) -> Unit,
    onRemoveItem: (String) -> Unit,
    onHoldOrder: () -> Unit,
    onConfirmHoldOrder: (String) -> Unit,
    onDismissHoldOrder: () -> Unit,
    onOpenHeldOrders: () -> Unit,
    onResumeHeldOrder: (String) -> Unit,
    onVoidHeldOrder: (CartDraftWithItems) -> Unit = {},
    onDismissHeldOrders: () -> Unit,
    onVoidOrder: () -> Unit,
    onConfirmVoidOrder: (reasonCode: String, notes: String) -> Unit = { _, _ -> },
    onDismissVoidOrder: () -> Unit,
    onWasteOrder: () -> Unit = {},
    onConfirmWaste: (productId: String, productName: String, quantity: Int, reasonCode: String, notes: String) -> Unit = { _, _, _, _, _ -> },
    onDismissWaste: () -> Unit = {},
    onOpenCheckout: () -> Unit,
    onConfirmCheckout: (List<CheckoutTenderLine>) -> Unit,
    onDismissCheckout: () -> Unit,
    onCloseShift: () -> Unit,
    onConfirmCloseShift: (declaredCash: Long, declaredEdc: Long, declaredQris: Long) -> Unit = { _, _, _ -> },
    onDismissCloseShift: () -> Unit = {},
    onOpenSettings: () -> Unit = {},
    onDismissSettings: () -> Unit = {},
    onSavePrinterConfig: (id.godinov.pos.data.local.SavedPrinterConfig) -> Unit = {},
    onSavePrinterProfiles: (List<SavedPrinterProfile>) -> Unit = {},
    onTestPrint: (id.godinov.pos.data.local.SavedPrinterConfig) -> Unit = {},
    onTestPrintProfile: (SavedPrinterProfile) -> Unit = {},
    onTestPrintAllEnabled: (List<SavedPrinterProfile>) -> Unit = {},
    onKickCashDrawer: (SavedPrinterProfile) -> Unit = {},
    onManualSync: () -> Unit = {},
    onAttemptKioskExit: (String) -> Unit = {},
    onMemberQueryChange: (String) -> Unit = {},
    onSubmitMember: (String) -> Unit = {},
    onRemoveMember: () -> Unit = {},
    onOpenHistory: () -> Unit = {},
    onDismissHistory: () -> Unit = {},
    onLookupTxByCode: (String) -> Unit = {},
    onPrintOrReprintLocal: (LocalTransactionEntity) -> Unit = {},
    onVoidLocalTx: (LocalTransactionEntity) -> Unit = {},
    onStartReturnLocal: (LocalTransactionEntity) -> Unit = {},
    onStartReturnServer: (LookupTransactionDetail) -> Unit = {},
    onConfirmReturn: (String, String, String, String, List<ReturnSubmitItem>) -> Unit = { _, _, _, _, _ -> },
    onDismissReturn: () -> Unit = {},
    onVerifySupervisorPin: (String, String) -> Unit = { _, _ -> },
    onFallbackWithCashierPin: (String) -> Unit = {},
    onDismissSupervisorAuth: () -> Unit = {},
    onIncreaseWasteQty: (String) -> Unit = {},
    onDecreaseWasteQty: (String) -> Unit = {},
    onSelectWasteReason: (String) -> Unit = {},
    onConfirmWasteMode: () -> Unit = {},
    onIncreaseReturnQty: (String) -> Unit = {},
    onDecreaseReturnQty: (String) -> Unit = {},
    onToggleReturnRestock: (String) -> Unit = {},
    onSelectReturnReason: (String) -> Unit = {},
    onSelectReturnRefundMethod: (String) -> Unit = {},
    onConfirmReturnMode: () -> Unit = {},
    onExitSpecialMode: () -> Unit = {},
    onOpenMenuQrOrders: () -> Unit = {},
    onRefreshMenuQrOrders: () -> Unit = {},
    onAcceptQrisMenuOrder: (MenuOrderDto) -> Unit = {},
    onCompleteQrisMenuOrder: (MenuOrderDto) -> Unit = {},
    onLoadPayAtCounterMenuOrder: (MenuOrderDto) -> Unit = {},
    onCancelMenuQrOrder: (MenuOrderDto) -> Unit = {},
    onDismissMenuQrOrders: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme

    Scaffold(
        snackbarHost = { PosSnackbarHost(hostState = snackbarHostState) },
        modifier = modifier.fillMaxSize(),
    ) { innerPadding ->
        val activePage =
            when {
                uiState.isPaymentSheetOpen -> DashboardPage.CHECKOUT
                uiState.isHeldListSheetOpen -> DashboardPage.PENDING
                uiState.isSettingsSheetOpen -> DashboardPage.SETTINGS
                else -> DashboardPage.REGISTER
            }

        Box(
            modifier =
                Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
                    .imePadding(),
        ) {
            AnimatedContent(
                targetState = activePage,
                transitionSpec = {
                    if (targetState != DashboardPage.REGISTER) {
                        (slideInHorizontally(tween(320, easing = FastOutSlowInEasing)) { it } + fadeIn(tween(220))) togetherWith
                            (slideOutHorizontally(tween(320, easing = FastOutSlowInEasing)) { -it / 3 } + fadeOut(tween(180)))
                    } else {
                        (slideInHorizontally(tween(320, easing = FastOutSlowInEasing)) { -it / 3 } + fadeIn(tween(220))) togetherWith
                            (slideOutHorizontally(tween(320, easing = FastOutSlowInEasing)) { it } + fadeOut(tween(180)))
                    }.using(SizeTransform(clip = false))
                },
                label = "dashboardPageSlide",
                modifier = Modifier.fillMaxSize(),
            ) { page ->
                when (page) {
                    DashboardPage.CHECKOUT -> {
                        CheckoutScreen(
                            uiState = uiState,
                            onConfirmPayment = onConfirmCheckout,
                            onDismiss = onDismissCheckout,
                        )
                    }

                    DashboardPage.PENDING -> {
                        PendingOrdersScreen(
                            uiState = uiState,
                            onConfirmHoldOrder = onConfirmHoldOrder,
                            onResumeHeldOrder = onResumeHeldOrder,
                            onVoidHeldOrder = onVoidHeldOrder,
                            onDismiss = onDismissHeldOrders,
                        )
                    }

                    DashboardPage.SETTINGS -> {
                        SettingsScreen(
                            printerProfiles = uiState.printerProfiles,
                            deviceId = uiState.deviceId,
                            masterDataVersion = uiState.masterDataVersion,
                            unsyncedOutboxCount = uiState.unsyncedOutboxCount,
                            isPrinting = uiState.isPrintingReceipt,
                            isSyncingManual = uiState.isSyncingManual,
                            onSavePrinterProfiles = onSavePrinterProfiles,
                            onTestPrintProfile = onTestPrintProfile,
                            onTestPrintAllEnabled = onTestPrintAllEnabled,
                            onKickCashDrawer = onKickCashDrawer,
                            onManualSync = onManualSync,
                            onAttemptKioskExit = onAttemptKioskExit,
                            onDismiss = onDismissSettings,
                        )
                    }

                    DashboardPage.REGISTER -> {
                        Column(modifier = Modifier.fillMaxSize()) {
                            DashboardHeader(
                                businessName = uiState.businessName,
                                outletName = uiState.outletName,
                                activeShift = uiState.activeShift,
                                isOnline = uiState.isOnline,
                                onOpenSettings = onOpenSettings,
                            )
                            BoxWithConstraints(
                                modifier =
                                    Modifier
                                        .weight(1f)
                                        .fillMaxWidth()
                                        .background(colorScheme.surface),
                            ) {
            val isTabletLandscape = maxWidth >= 720.dp

            if (isTabletLandscape) {
                // Two-Column Tablet Landscape POS Dashboard
                Row(
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                    modifier = Modifier.fillMaxSize().padding(16.dp),
                ) {
                    // Left Column (~62%): Search bar, Selected items list (no photos), Action row
                    Column(
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.weight(1.6f).fillMaxHeight(),
                    ) {
                        DashboardSearchBar(
                            query = uiState.searchQuery,
                            searchResults = uiState.searchResults,
                            isSearching = uiState.isSearching,
                            onQueryChange = onQueryChange,
                            onSelectProduct = onSelectSearchResult,
                            onOpenCatalog = onOpenCatalog,
                        )

                        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                            DashboardCartList(
                                items = uiState.cart.items,
                                onIncreaseQuantity = onIncreaseQuantity,
                                onDecreaseQuantity = onDecreaseQuantity,
                                onRemoveItem = onRemoveItem,
                                onOpenCatalog = onOpenCatalog,
                                registerMode = uiState.registerMode,
                                isLockedRecall = uiState.cart.isLockedRecall,
                                wasteItems = uiState.wasteCartItems,
                                returnItems = uiState.returnItems,
                                returnShortCode = uiState.returnShortCode,
                                onIncreaseWasteQty = onIncreaseWasteQty,
                                onDecreaseWasteQty = onDecreaseWasteQty,
                                onIncreaseReturnQty = onIncreaseReturnQty,
                                onDecreaseReturnQty = onDecreaseReturnQty,
                                onToggleReturnRestock = onToggleReturnRestock,
                                onExitSpecialMode = onExitSpecialMode,
                            )
                        }

                        DashboardLeftActionRow(
                            heldOrdersCount = uiState.heldOrdersCount,
                            menuQrOrdersCount = uiState.menuQrOrders.size,
                            onOpenMenuPending = onOpenHeldOrders,
                            onOpenMenuQrOrders = onOpenMenuQrOrders,
                            onVoid = onVoidOrder,
                            onWaste = onWasteOrder,
                            onOpenHistory = onOpenHistory,
                            onCloseShift = onCloseShift,
                        )
                    }

                    // Right Column (~38%): Grand total, Member card/input, Discounts, CASHOUT
                    DashboardRightPane(
                        itemCount = uiState.displayItemCount,
                        grandTotalRupiah = uiState.displayTotalRupiah,
                        subtotalRupiah = uiState.subtotalRupiah,
                        discountRupiah = uiState.discountRupiah,
                        taxRupiah = uiState.taxRupiah,
                        attachedMember = uiState.attachedMember,
                        memberInputQuery = uiState.memberInputQuery,
                        onMemberQueryChange = onMemberQueryChange,
                        onSubmitMember = onSubmitMember,
                        onRemoveMember = onRemoveMember,
                        onCheckout = onOpenCheckout,
                        promoCodeInput = uiState.enteredPromoCode,
                        appliedPromoCode = uiState.appliedPromoCode,
                        appliedPromos = uiState.promoEvaluation.appliedPromos,
                        promoCodeError = uiState.promoEvaluation.codeError,
                        onPromoCodeChange = onPromoCodeChange,
                        onApplyPromoCode = onApplyPromoCode,
                        onClearPromoCode = onClearPromoCode,
                        registerMode = uiState.registerMode,
                        wasteReasonCode = uiState.wasteReasonCode,
                        onSelectWasteReason = onSelectWasteReason,
                        returnRefundMethod = uiState.returnRefundMethod,
                        returnReasonCode = uiState.returnReasonCode,
                        onSelectReturnMethod = onSelectReturnRefundMethod,
                        onSelectReturnReason = onSelectReturnReason,
                        onConfirmWasteMode = onConfirmWasteMode,
                        onConfirmReturnMode = onConfirmReturnMode,
                        modifier = Modifier.weight(1.0f).fillMaxHeight(),
                    )
                }
            } else {
                // Compact Phone Portrait POS Layout
                Column(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxSize().padding(12.dp),
                ) {
                    DashboardSearchBar(
                        query = uiState.searchQuery,
                        searchResults = uiState.searchResults,
                        isSearching = uiState.isSearching,
                        onQueryChange = onQueryChange,
                        onSelectProduct = onSelectSearchResult,
                        onOpenCatalog = onOpenCatalog,
                    )

                    Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                        DashboardCartList(
                            items = uiState.cart.items,
                            onIncreaseQuantity = onIncreaseQuantity,
                            onDecreaseQuantity = onDecreaseQuantity,
                            onRemoveItem = onRemoveItem,
                            onOpenCatalog = onOpenCatalog,
                            registerMode = uiState.registerMode,
                            isLockedRecall = uiState.cart.isLockedRecall,
                            wasteItems = uiState.wasteCartItems,
                            returnItems = uiState.returnItems,
                            returnShortCode = uiState.returnShortCode,
                            onIncreaseWasteQty = onIncreaseWasteQty,
                            onDecreaseWasteQty = onDecreaseWasteQty,
                            onIncreaseReturnQty = onIncreaseReturnQty,
                            onDecreaseReturnQty = onDecreaseReturnQty,
                            onToggleReturnRestock = onToggleReturnRestock,
                            onExitSpecialMode = onExitSpecialMode,
                        )
                    }

                    DashboardLeftActionRow(
                        heldOrdersCount = uiState.heldOrdersCount,
                        menuQrOrdersCount = uiState.menuQrOrders.size,
                        onOpenMenuPending = onOpenHeldOrders,
                        onOpenMenuQrOrders = onOpenMenuQrOrders,
                        onVoid = onVoidOrder,
                        onWaste = onWasteOrder,
                        onOpenHistory = onOpenHistory,
                        onCloseShift = onCloseShift,
                    )

                    DashboardRightPane(
                        itemCount = uiState.displayItemCount,
                        grandTotalRupiah = uiState.displayTotalRupiah,
                        subtotalRupiah = uiState.subtotalRupiah,
                        discountRupiah = uiState.discountRupiah,
                        taxRupiah = uiState.taxRupiah,
                        attachedMember = uiState.attachedMember,
                        memberInputQuery = uiState.memberInputQuery,
                        onMemberQueryChange = onMemberQueryChange,
                        onSubmitMember = onSubmitMember,
                        onRemoveMember = onRemoveMember,
                        onCheckout = onOpenCheckout,
                        promoCodeInput = uiState.enteredPromoCode,
                        appliedPromoCode = uiState.appliedPromoCode,
                        appliedPromos = uiState.promoEvaluation.appliedPromos,
                        promoCodeError = uiState.promoEvaluation.codeError,
                        onPromoCodeChange = onPromoCodeChange,
                        onApplyPromoCode = onApplyPromoCode,
                        onClearPromoCode = onClearPromoCode,
                        registerMode = uiState.registerMode,
                        wasteReasonCode = uiState.wasteReasonCode,
                        onSelectWasteReason = onSelectWasteReason,
                        returnRefundMethod = uiState.returnRefundMethod,
                        returnReasonCode = uiState.returnReasonCode,
                        onSelectReturnMethod = onSelectReturnRefundMethod,
                        onSelectReturnReason = onSelectReturnReason,
                        onConfirmWasteMode = onConfirmWasteMode,
                        onConfirmReturnMode = onConfirmReturnMode,
                    )
                }
            }
                    }
                }
            }
                }
            }

            // Full-screen In-Window Catalog Overlay (keeps immersive fullscreen active without exposing system bars)
            AnimatedVisibility(
                visible = uiState.isCatalogOpen,
                enter = slideInVertically(tween(260)) { it / 6 } + fadeIn(tween(200)),
                exit = slideOutVertically(tween(200)) { it / 6 } + fadeOut(tween(160)),
            ) {
                CatalogViewSheet(
                    categories = uiState.catalogCategories,
                    selectedCategoryId = uiState.selectedCategoryId,
                    products = uiState.catalogProducts,
                    packages = uiState.promoPackages,
                    isLoading = uiState.isCatalogLoading,
                    onSelectCategory = onSelectCatalogCategory,
                    onSelectProduct = onSelectCatalogProduct,
                    onSelectPackage = onSelectCatalogPackage,
                    onDismiss = onCloseCatalog,
                )
            }
        }
    }

    // Void Reason Sheet
    val voidTarget = uiState.pendingVoidTarget
    if (voidTarget != null) {
        VoidReasonSheet(
            title = voidTarget.title,
            description = voidTarget.description,
            requireSupervisor = voidTarget.requiresSupervisor,
            onConfirm = onConfirmVoidOrder,
            onDismiss = onDismissVoidOrder,
        )
    }

    // Waste Recording Sheet
    if (uiState.isWasteSheetOpen) {
        WasteSheet(
            products = uiState.catalogProducts,
            initialProductId = uiState.cart.items.firstOrNull()?.productId,
            onConfirmWaste = onConfirmWaste,
            onDismiss = onDismissWaste,
        )
    }

    // History, Lookup & Return Sheet
    if (uiState.isHistorySheetOpen) {
        TransactionHistorySheet(
            historyTransactions = uiState.historyTransactions,
            lookupResult = uiState.lookupResult,
            isLookingUp = uiState.isLookingUpTx,
            lookupError = uiState.lookupError,
            onSearchCode = onLookupTxByCode,
            onPrintOrReprintLocal = onPrintOrReprintLocal,
            onVoidLocal = onVoidLocalTx,
            onStartReturnLocal = onStartReturnLocal,
            onStartReturnServer = onStartReturnServer,
            onDismiss = onDismissHistory,
        )
    }

    // Return Order Sheet
    val returnTarget = uiState.pendingReturnTarget
    if (returnTarget != null) {
        ReturnOrderSheet(
            target = returnTarget,
            requireSupervisor = uiState.requireSupervisorForReturn,
            onConfirmReturn = onConfirmReturn,
            onDismiss = onDismissReturn,
        )
    }

    // Supervisor PIN Authorization Sheet
    val supervisorAuth = uiState.pendingSupervisorAuth
    if (supervisorAuth != null) {
        SupervisorPinSheet(
            title = supervisorAuth.title,
            subtitle = supervisorAuth.subtitle,
            supervisors = uiState.supervisorCandidates,
            errorMessage = supervisorAuth.errorMessage,
            isVerifying = uiState.isVerifyingSupervisor,
            allowReviewFallback = uiState.allowReviewQueueFallback,
            cashierName = uiState.activeShift?.staffName.orEmpty(),
            onSubmit = onVerifySupervisorPin,
            onFallbackWithCashierPin = onFallbackWithCashierPin,
            onDismiss = onDismissSupervisorAuth,
        )
    }

    // Customer QR Self-Order Queue Sheet (posgodinov-menu)
    if (uiState.isMenuQrSheetOpen) {
        MenuQrOrdersSheet(
            orders = uiState.menuQrOrders,
            isLoading = uiState.isLoadingMenuQrOrders,
            onRefresh = onRefreshMenuQrOrders,
            onAcceptQrisOrder = onAcceptQrisMenuOrder,
            onCompleteQrisOrder = onCompleteQrisMenuOrder,
            onLoadPayAtCounterToCart = onLoadPayAtCounterMenuOrder,
            onCancelOrder = onCancelMenuQrOrder,
            onDismiss = onDismissMenuQrOrders,
        )
    }

    // Blind Close Shift Sheet
    val shiftForClose = uiState.activeShift
    if (uiState.isCloseShiftSheetOpen && shiftForClose != null) {
        BlindCloseShiftSheet(
            activeShift = shiftForClose,
            blindCloseEnabled = uiState.blindCloseEnabled,
            hasPendingCartItems = uiState.cart.items.isNotEmpty(),
            isClosing = uiState.isClosingShift,
            onConfirmClose = onConfirmCloseShift,
            onDismiss = onDismissCloseShift,
        )
    }
}

@Preview(name = "Dashboard Tablet Landscape", widthDp = 1280, heightDp = 800)
@Composable
private fun DashboardScreenTabletPreview() {
    GodinovPosTheme {
        DashboardScreen(
            uiState = previewDashboardUiState(),
            snackbarHostState = SnackbarHostState(),
            onQueryChange = {},
            onSelectSearchResult = {},
            onOpenCatalog = {},
            onCloseCatalog = {},
            onSelectCatalogCategory = {},
            onSelectCatalogProduct = {},
            onIncreaseQuantity = {},
            onDecreaseQuantity = {},
            onRemoveItem = {},
            onHoldOrder = {},
            onConfirmHoldOrder = {},
            onDismissHoldOrder = {},
            onOpenHeldOrders = {},
            onResumeHeldOrder = {},
            onDismissHeldOrders = {},
            onVoidOrder = {},
            onConfirmVoidOrder = { _, _ -> },
            onDismissVoidOrder = {},
            onWasteOrder = {},
            onOpenCheckout = {},
            onConfirmCheckout = { _ -> },
            onDismissCheckout = {},
            onCloseShift = {},
        )
    }
}

@Preview(name = "Dashboard Phone Portrait", widthDp = 390, heightDp = 844)
@Composable
private fun DashboardScreenPhonePreview() {
    GodinovPosTheme {
        DashboardScreen(
            uiState = previewDashboardUiState(),
            snackbarHostState = SnackbarHostState(),
            onQueryChange = {},
            onSelectSearchResult = {},
            onOpenCatalog = {},
            onCloseCatalog = {},
            onSelectCatalogCategory = {},
            onSelectCatalogProduct = {},
            onIncreaseQuantity = {},
            onDecreaseQuantity = {},
            onRemoveItem = {},
            onHoldOrder = {},
            onConfirmHoldOrder = {},
            onDismissHoldOrder = {},
            onOpenHeldOrders = {},
            onResumeHeldOrder = {},
            onDismissHeldOrders = {},
            onVoidOrder = {},
            onConfirmVoidOrder = { _, _ -> },
            onDismissVoidOrder = {},
            onWasteOrder = {},
            onOpenCheckout = {},
            onConfirmCheckout = { _ -> },
            onDismissCheckout = {},
            onCloseShift = {},
        )
    }
}

private fun previewDashboardUiState(): DashboardUiState =
    DashboardUiState(
        terminal = BoundTerminal("tok-1", "Godinov Retail", "Sudirman Central"),
        activeShift = ActiveShiftSession("sh-1", "st-1", "Budi Santoso", "CASHIER", 150000L, 0L),
        cart =
            ActiveCartState(
                items =
                    listOf(
                        CartLineItem("p-1", "Kopi Susu Gula Aren", "SKU-001", 18000L, 2),
                        CartLineItem("p-2", "Croissant Butter", "SKU-002", 24000L, 1),
                    ),
            ),
    )
