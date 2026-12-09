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
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.font.FontWeight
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
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.theme.GodinovPosTheme
import id.godinov.pos.ui.theme.LocalGodinovColors

private enum class DashboardPage {
    REGISTER,
    CHECKOUT,
    PENDING,
    HISTORY,
    CLOSE_SHIFT,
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
    onStartDynamicQris: () -> Unit = {},
    onCheckDynamicQrisStatus: () -> Unit = {},
    onPrintDynamicQrisSlip: () -> Unit = {},
    onCancelDynamicQris: () -> Unit = {},
    onDismissDynamicQris: () -> Unit = {},
    onCloseShift: () -> Unit,
    onDismissCloseShiftPreCheck: () -> Unit = {},
    onProceedFromPreCheckToCloseShift: () -> Unit = {},
    onCloseShiftCashChange: (String) -> Unit = {},
    onCloseShiftEdcChange: (String) -> Unit = {},
    onCloseShiftQrisChange: (String) -> Unit = {},
    onSubmitCloseShiftLocked: () -> Unit = {},
    onBackFromCloseShiftPage: () -> Unit = {},
    onFinishCloseShiftToLogin: () -> Unit = {},
    onDismissThreeDayShiftWarning: () -> Unit = {},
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
    onSelectHistoryTransaction: (LocalTransactionEntity) -> Unit = {},
    onPrintOrReprintLocal: (LocalTransactionEntity) -> Unit = {},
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
    receiptLogoBitmap: ImageBitmap? = null,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    var isMoreMenuOpen by remember { mutableStateOf(false) }
    var isVoucherSheetOpen by remember { mutableStateOf(false) }

    val activePage =
        when {
            uiState.isCloseShiftPageOpen -> DashboardPage.CLOSE_SHIFT
            uiState.isPaymentSheetOpen -> DashboardPage.CHECKOUT
            uiState.isHeldListSheetOpen -> DashboardPage.PENDING
            uiState.isHistorySheetOpen -> DashboardPage.HISTORY
            uiState.isSettingsSheetOpen -> DashboardPage.SETTINGS
            else -> DashboardPage.REGISTER
        }

    Box(
        modifier =
            modifier
                .fillMaxSize()
                .background(colorScheme.background)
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
                        receiptLogoBitmap = receiptLogoBitmap,
                        onStartDynamicQris = onStartDynamicQris,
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

                DashboardPage.HISTORY -> {
                    TransactionHistoryScreen(
                        historyTransactions = uiState.historyTransactions,
                        lookupResult = uiState.lookupResult,
                        isLookingUp = uiState.isLookingUpTx,
                        lookupError = uiState.lookupError,
                        onSearchCode = onLookupTxByCode,
                        onPrintOrReprintLocal = onPrintOrReprintLocal,
                        onStartReturnLocal = onStartReturnLocal,
                        onStartReturnServer = onStartReturnServer,
                        onDismiss = onDismissHistory,
                        selectedLocalItems = uiState.selectedHistoryItems,
                        onSelectLocalTransaction = onSelectHistoryTransaction,
                        businessName = uiState.businessName,
                        outletName = uiState.outletName,
                        outletAddress = uiState.outletAddress,
                        terminalSerial = uiState.terminal?.serialOutlet.orEmpty(),
                        shiftLabel = uiState.activeShift?.let { "Shift ${it.staffName}" }.orEmpty(),
                        receiptConfig = uiState.receiptConfig,
                        logoBitmap = receiptLogoBitmap,
                        isPrinting = uiState.isPrintingReceipt,
                    )
                }

                DashboardPage.CLOSE_SHIFT -> {
                    val shift = uiState.activeShift
                    if (shift != null) {
                        CloseShiftScreen(
                            activeShift = shift,
                            model = uiState.closeShiftModel,
                            onCashDigitsChange = onCloseShiftCashChange,
                            onEdcDigitsChange = onCloseShiftEdcChange,
                            onQrisDigitsChange = onCloseShiftQrisChange,
                            onSubmitCloseShift = onSubmitCloseShiftLocked,
                            onBackToRegister = onBackFromCloseShiftPage,
                            onFinishToLogin = onFinishCloseShiftToLogin,
                            blindCloseEnabled = uiState.blindCloseEnabled,
                        )
                    }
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
                        businessName = uiState.businessName,
                        outletName = uiState.outletName,
                        outletAddress = uiState.outletAddress,
                        receiptConfig = uiState.receiptConfig,
                        receiptLogoBitmap = receiptLogoBitmap,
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
                        if (uiState.showThreeDayShiftWarning) {
                            ThreeDayShiftWarningBanner(
                                onCloseShift = onCloseShift,
                                onDismiss = onDismissThreeDayShiftWarning,
                            )
                        }
                        BoxWithConstraints(
                            modifier =
                                Modifier
                                    .weight(1f)
                                    .fillMaxWidth()
                                    .background(colorScheme.surface),
                        ) {
                            val isTabletLandscape = maxWidth >= 720.dp
                            val renderSearch: @Composable () -> Unit = {
                                DashboardSearchBar(
                                    query = uiState.searchQuery,
                                    searchResults = uiState.searchResults,
                                    isSearching = uiState.isSearching,
                                    onQueryChange = onQueryChange,
                                    onSelectProduct = onSelectSearchResult,
                                    onOpenCatalog = onOpenCatalog,
                                )
                            }
                            val renderCart: @Composable (Modifier) -> Unit = { cartMod ->
                                CartWithMorePopover(
                                    isMoreMenuOpen = isMoreMenuOpen,
                                    menuQrOrdersCount = uiState.menuQrOrders.size,
                                    appliedPromoCode = uiState.appliedPromoCode,
                                    onDismissMoreMenu = { isMoreMenuOpen = false },
                                    onOpenMenuQrOrders = {
                                        isMoreMenuOpen = false
                                        onOpenMenuQrOrders()
                                    },
                                    onOpenVoucherSheet = {
                                        isMoreMenuOpen = false
                                        isVoucherSheetOpen = true
                                    },
                                    modifier = cartMod,
                                ) {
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
                            }
                            val renderActions: @Composable () -> Unit = {
                                DashboardLeftActionRow(
                                    heldOrdersCount = uiState.heldOrdersCount,
                                    menuQrOrdersCount = uiState.menuQrOrders.size,
                                    isMoreMenuOpen = isMoreMenuOpen,
                                    onOpenMenuPending = { isMoreMenuOpen = false; onOpenHeldOrders() },
                                    onVoid = { isMoreMenuOpen = false; onVoidOrder() },
                                    onWaste = { isMoreMenuOpen = false; onWasteOrder() },
                                    onOpenHistory = { isMoreMenuOpen = false; onOpenHistory() },
                                    onCloseShift = { isMoreMenuOpen = false; onCloseShift() },
                                    onToggleMoreMenu = { isMoreMenuOpen = !isMoreMenuOpen },
                                )
                            }
                            val renderRightPane: @Composable (Modifier, Boolean) -> Unit = { paneMod, compact ->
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
                                    onCheckout = { isMoreMenuOpen = false; onOpenCheckout() },
                                    appliedPromoCode = uiState.appliedPromoCode,
                                    appliedPromos = uiState.promoEvaluation.appliedPromos,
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
                                    isCompact = compact,
                                    modifier = paneMod,
                                )
                            }

                            if (isTabletLandscape) {
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                                    modifier = Modifier.fillMaxSize().padding(16.dp),
                                ) {
                                    Column(
                                        verticalArrangement = Arrangement.spacedBy(12.dp),
                                        modifier = Modifier.weight(1.6f).fillMaxHeight(),
                                    ) {
                                        renderSearch()
                                        renderCart(Modifier.weight(1f).fillMaxWidth())
                                        renderActions()
                                    }
                                    renderRightPane(Modifier.weight(1.0f).fillMaxHeight(), false)
                                }
                            } else {
                                Column(
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                    modifier = Modifier.fillMaxSize().padding(12.dp),
                                ) {
                                    renderSearch()
                                    renderCart(Modifier.weight(1f).fillMaxWidth())
                                    renderActions()
                                    renderRightPane(Modifier.fillMaxWidth(), true)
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

        PosSnackbarHost(
            hostState = snackbarHostState,
            modifier =
                Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 8.dp, start = 16.dp, end = 16.dp),
        )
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

    if (isVoucherSheetOpen) {
        PromoVoucherSheet(
            itemCount = uiState.displayItemCount,
            promoCodeInput = uiState.enteredPromoCode,
            appliedPromoCode = uiState.appliedPromoCode,
            promoCodeError = uiState.promoEvaluation.codeError,
            onPromoCodeChange = onPromoCodeChange,
            onApplyPromoCode = onApplyPromoCode,
            onClearPromoCode = onClearPromoCode,
            onDismiss = { isVoucherSheetOpen = false },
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

    // Close Shift Pre-Check Dialog
    val preCheck = uiState.closeShiftPreCheck
    if (uiState.isCloseShiftPreCheckOpen && preCheck != null) {
        CloseShiftPreCheckDialog(
            state = preCheck,
            onResolveSpecialMode = onDismissCloseShiftPreCheck,
            onOpenPendingOrders = {
                onDismissCloseShiftPreCheck()
                onOpenHeldOrders()
            },
            onOpenQrOrders = {
                onDismissCloseShiftPreCheck()
                onOpenMenuQrOrders()
            },
            onProceedToCloseShift = onProceedFromPreCheckToCloseShift,
            onDismiss = onDismissCloseShiftPreCheck,
        )
    }

    if (uiState.dynamicQris.isOpen) {
        DynamicQrisSheet(
            state = uiState.dynamicQris,
            grandTotalRupiah = uiState.grandTotalRupiah,
            onCheckStatus = onCheckDynamicQrisStatus,
            onPrintQrSlip = onPrintDynamicQrisSlip,
            onRetryCreate = onStartDynamicQris,
            onCancel = onCancelDynamicQris,
            onDismiss = onDismissDynamicQris,
        )
    }
}

@Composable
private fun ThreeDayShiftWarningBanner(
    onCloseShift: () -> Unit,
    onDismiss: () -> Unit,
) {
    val extendedColors = LocalGodinovColors.current
    Surface(
        color = extendedColors.warningContainer,
        contentColor = extendedColors.onWarningContainer,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
        ) {
            Icon(
                imageVector = PosIcons.Warning,
                contentDescription = null,
                tint = extendedColors.onWarningContainer,
                modifier = Modifier.size(18.dp),
            )
            Text(
                text = "Shift sudah berjalan lebih dari 3 hari dan belum ditutup. Anda dapat menutup shift kapan saja jika pekerjaan selesai.",
                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                color = extendedColors.onWarningContainer,
                modifier = Modifier.weight(1f),
            )
            TextButton(
                onClick = onCloseShift,
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                modifier = Modifier.heightIn(min = 48.dp),
            ) {
                Text(
                    text = "Tutup Shift",
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                    color = extendedColors.onWarningContainer,
                    maxLines = 1,
                )
            }
            TextButton(
                onClick = onDismiss,
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                modifier = Modifier.heightIn(min = 48.dp),
            ) {
                Text(
                    text = "Tutup",
                    style = MaterialTheme.typography.labelLarge,
                    color = extendedColors.onWarningContainer,
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun CartWithMorePopover(
    isMoreMenuOpen: Boolean,
    menuQrOrdersCount: Int,
    appliedPromoCode: String?,
    onDismissMoreMenu: () -> Unit,
    onOpenMenuQrOrders: () -> Unit,
    onOpenVoucherSheet: () -> Unit,
    modifier: Modifier = Modifier,
    cartContent: @Composable () -> Unit,
) {
    Box(modifier = modifier) {
        cartContent()
        if (isMoreMenuOpen) {
            Box(
                modifier =
                    Modifier
                        .fillMaxSize()
                        .clickable(
                            indication = null,
                            interactionSource = remember { MutableInteractionSource() },
                            onClick = onDismissMoreMenu,
                        ),
            )
        }
        AnimatedVisibility(
            visible = isMoreMenuOpen,
            enter = slideInVertically(tween(180)) { it / 2 } + fadeIn(tween(150)),
            exit = slideOutVertically(tween(140)) { it / 2 } + fadeOut(tween(120)),
            modifier = Modifier.align(Alignment.BottomEnd).padding(bottom = 4.dp),
        ) {
            DashboardMoreActionMenu(
                menuQrOrdersCount = menuQrOrdersCount,
                appliedPromoCode = appliedPromoCode,
                onOpenMenuQrOrders = onOpenMenuQrOrders,
                onOpenVoucherSheet = onOpenVoucherSheet,
            )
        }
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
