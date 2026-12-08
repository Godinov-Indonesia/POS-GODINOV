package id.godinov.pos.ui.dashboard

import android.graphics.BitmapFactory
import androidx.activity.compose.LocalActivity
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStoreOwner
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.data.local.BoundTerminal
import id.godinov.pos.ui.components.showPosMessage
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * Stateful entry point for the POS Main Dashboard (Register, Search with 1.7s debounce,
 * Catalog View with photo fetching, Selected Items Cart list without photos, and 0-gap bottom action bar).
 */
@Composable
fun DashboardRoute(
    terminal: BoundTerminal,
    activeShift: ActiveShiftSession,
    onCloseShift: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val activity = LocalActivity.current
    val owner = requireNotNull(activity as? ViewModelStoreOwner)
    val viewModel = remember(owner) { ViewModelProvider(owner)[DashboardViewModel::class.java] }
    val uiState by viewModel.uiState.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    var toastJob by remember { mutableStateOf<Job?>(null) }

    val receiptLogoBitmap =
        remember(uiState.receiptLogoPath, uiState.receiptConfig.logoUrl, uiState.receiptLogoVersion) {
            uiState.receiptLogoPath?.let { path ->
                try {
                    BitmapFactory.decodeFile(path)?.asImageBitmap()
                } catch (_: IllegalArgumentException) {
                    null
                }
            }
        }

    LaunchedEffect(terminal, activeShift) {
        viewModel.initialize(context, terminal, activeShift)
    }

    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                is DashboardEvent.ShowMessage -> {
                    toastJob?.cancel()
                    toastJob = scope.launch { snackbarHostState.showPosMessage(event.message, event.isError) }
                }
                DashboardEvent.ShiftClosed -> {
                    toastJob?.cancel()
                    onCloseShift()
                }
                DashboardEvent.KioskExitGranted -> {
                    toastJob?.cancel()
                    activity.let { act ->
                        runCatching { act.stopLockTask() }
                        act.finishAffinity()
                    }
                }
            }
        }
    }

    DashboardScreen(
        uiState = uiState,
        snackbarHostState = snackbarHostState,
        onQueryChange = viewModel::onSearchQueryChange,
        onSelectSearchResult = viewModel::onSelectSearchResult,
        onOpenCatalog = viewModel::onOpenCatalog,
        onCloseCatalog = viewModel::onCloseCatalog,
        onSelectCatalogCategory = viewModel::onSelectCatalogCategory,
        onSelectCatalogProduct = viewModel::onSelectCatalogProduct,
        onSelectCatalogPackage = viewModel::onSelectCatalogPackage,
        onPromoCodeChange = viewModel::onPromoCodeChange,
        onApplyPromoCode = viewModel::onApplyPromoCode,
        onClearPromoCode = viewModel::onClearPromoCode,
        onIncreaseQuantity = viewModel::onIncreaseQuantity,
        onDecreaseQuantity = viewModel::onDecreaseQuantity,
        onRemoveItem = viewModel::onRemoveItem,
        onHoldOrder = viewModel::onOpenHoldSheet,
        onConfirmHoldOrder = viewModel::onConfirmHoldOrder,
        onDismissHoldOrder = viewModel::onDismissHoldSheet,
        onOpenHeldOrders = viewModel::onOpenHeldListSheet,
        onResumeHeldOrder = viewModel::onResumeHeldOrder,
        onVoidHeldOrder = viewModel::onRequestVoidHeldOrder,
        onDismissHeldOrders = viewModel::onDismissHeldListSheet,
        onVoidOrder = viewModel::onOpenVoidSheet,
        onConfirmVoidOrder = viewModel::onSubmitVoidReason,
        onDismissVoidOrder = viewModel::onDismissVoidSheet,
        onWasteOrder = viewModel::onOpenWasteSheet,
        onConfirmWaste = viewModel::onConfirmWaste,
        onDismissWaste = viewModel::onDismissWasteSheet,
        onOpenCheckout = viewModel::onOpenPaymentSheet,
        onConfirmCheckout = viewModel::onConfirmCheckout,
        onDismissCheckout = viewModel::onDismissPaymentSheet,
        onStartDynamicQris = viewModel::onStartDynamicQris,
        onCheckDynamicQrisStatus = viewModel::onCheckDynamicQrisStatus,
        onPrintDynamicQrisSlip = viewModel::onPrintDynamicQrisSlip,
        onCancelDynamicQris = viewModel::onCancelDynamicQris,
        onDismissDynamicQris = viewModel::onDismissDynamicQris,
        onCloseShift = viewModel::onOpenCloseShiftSheet,
        onDismissCloseShiftPreCheck = viewModel::onDismissCloseShiftPreCheck,
        onProceedFromPreCheckToCloseShift = viewModel::onProceedFromPreCheckToCloseShift,
        onCloseShiftCashChange = viewModel::onCloseShiftCashChange,
        onCloseShiftEdcChange = viewModel::onCloseShiftEdcChange,
        onCloseShiftQrisChange = viewModel::onCloseShiftQrisChange,
        onSubmitCloseShiftLocked = viewModel::onSubmitCloseShiftLocked,
        onBackFromCloseShiftPage = viewModel::onBackFromCloseShiftPage,
        onFinishCloseShiftToLogin = viewModel::onFinishCloseShiftToLogin,
        onDismissThreeDayShiftWarning = viewModel::onDismissThreeDayShiftWarning,
        onOpenSettings = viewModel::onOpenSettingsSheet,
        onDismissSettings = viewModel::onDismissSettingsSheet,
        onSavePrinterConfig = viewModel::onSavePrinterConfig,
        onSavePrinterProfiles = viewModel::onSavePrinterProfiles,
        onTestPrint = viewModel::onTestPrint,
        onTestPrintProfile = viewModel::onTestPrintProfile,
        onTestPrintAllEnabled = viewModel::onTestPrintAllEnabled,
        onKickCashDrawer = viewModel::onKickCashDrawer,
        onManualSync = viewModel::onManualSync,
        onAttemptKioskExit = viewModel::onAttemptKioskExit,
        onMemberQueryChange = viewModel::onMemberQueryChange,
        onSubmitMember = viewModel::onSubmitMember,
        onRemoveMember = viewModel::onRemoveMember,
        onOpenHistory = viewModel::onOpenHistorySheet,
        onDismissHistory = viewModel::onDismissHistorySheet,
        onLookupTxByCode = viewModel::onLookupTransactionByCode,
        onSelectHistoryTransaction = viewModel::onSelectHistoryTransaction,
        onPrintOrReprintLocal = viewModel::onPrintOrReprintLocal,
        onStartReturnLocal = viewModel::onStartReturnLocal,
        onStartReturnServer = viewModel::onStartReturnServer,
        onConfirmReturn = viewModel::onSubmitReturn,
        onDismissReturn = viewModel::onDismissReturnSheet,
        onVerifySupervisorPin = viewModel::onVerifySupervisorPin,
        onFallbackWithCashierPin = viewModel::onFallbackWithCashierPin,
        onDismissSupervisorAuth = viewModel::onDismissSupervisorAuth,
        onIncreaseWasteQty = viewModel::onIncreaseWasteQty,
        onDecreaseWasteQty = viewModel::onDecreaseWasteQty,
        onSelectWasteReason = viewModel::onSelectWasteReason,
        onConfirmWasteMode = viewModel::onConfirmWasteModeTransaction,
        onIncreaseReturnQty = viewModel::onIncreaseReturnQty,
        onDecreaseReturnQty = viewModel::onDecreaseReturnQty,
        onToggleReturnRestock = viewModel::onToggleReturnRestock,
        onSelectReturnReason = viewModel::onSelectReturnReason,
        onSelectReturnRefundMethod = viewModel::onSelectReturnRefundMethod,
        onConfirmReturnMode = viewModel::onConfirmReturnModeTransaction,
        onExitSpecialMode = viewModel::onExitSpecialMode,
        onOpenMenuQrOrders = viewModel::onOpenMenuQrSheet,
        onRefreshMenuQrOrders = viewModel::refreshMenuQrOrders,
        onAcceptQrisMenuOrder = viewModel::onAcceptQrisMenuOrder,
        onCompleteQrisMenuOrder = viewModel::onCompleteQrisMenuOrder,
        onLoadPayAtCounterMenuOrder = viewModel::onLoadPayAtCounterMenuOrder,
        onCancelMenuQrOrder = viewModel::onCancelMenuQrOrder,
        onDismissMenuQrOrders = viewModel::onDismissMenuQrSheet,
        receiptLogoBitmap = receiptLogoBitmap,
        modifier = modifier,
    )
}
