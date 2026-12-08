package id.godinov.pos.ui.dashboard

import id.godinov.pos.data.local.ActiveCartState
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.data.local.BoundTerminal
import id.godinov.pos.data.local.CartDraftWithItems
import id.godinov.pos.data.local.CartLineItem
import id.godinov.pos.data.local.CategoryEntity
import id.godinov.pos.data.local.LocalTransactionEntity
import id.godinov.pos.data.local.LocalTransactionItemEntity
import id.godinov.pos.data.local.PaymentConfigState
import id.godinov.pos.data.local.ProductEntity
import id.godinov.pos.data.local.PromoPackageEntity
import id.godinov.pos.data.local.ReceiptConfigState
import id.godinov.pos.data.local.SavedPrinterConfig
import id.godinov.pos.data.local.SavedPrinterProfile
import id.godinov.pos.data.local.StaffEntity
import id.godinov.pos.data.network.LookupTransactionDetail
import id.godinov.pos.data.network.MenuOrderDto
import id.godinov.pos.data.network.PosQrisIntentDto
import id.godinov.pos.data.promo.PromoEvaluationResult

data class AttachedMember(
    val id: String,
    val name: String,
    val tier: String,
    val phoneOrId: String,
)

data class CheckoutTenderLine(
    val method: String, // CASH | QRIS | DEBIT | CREDIT | TRANSFER
    val amountRupiah: Long,
    val cashGivenRupiah: Long = amountRupiah,
    val traceNumber: String = "",
    val cardLast4: String = "",
)

data class DynamicQrisUiState(
    val isOpen: Boolean = false,
    val isCreating: Boolean = false,
    val intent: PosQrisIntentDto? = null,
    val errorMessage: String? = null,
    val remainingSeconds: Long = 0L,
    val isPrintingQr: Boolean = false,
)

enum class RegisterMode {
    NORMAL,
    WASTE,
    RETURN,
}

data class WasteCartLine(
    val productId: String,
    val productName: String,
    val quantity: Int,
)

data class ReturnCartLine(
    val transactionItemId: String,
    val productId: String,
    val productName: String,
    val maxReturnable: Int,
    val quantity: Int,
    val unitPriceRupiah: Long,
    val restock: Boolean = true,
    val wasteReasonCode: String = "DAMAGED",
) {
    val lineRefundRupiah: Long
        get() = unitPriceRupiah * quantity
}

sealed interface PendingVoidTarget {
    val title: String
    val description: String
    val requiresSupervisor: Boolean

    data class ActiveCart(
        val draftId: String,
        override val requiresSupervisor: Boolean,
    ) : PendingVoidTarget {
        override val title: String = "Batalkan Keranjang Aktif"
        override val description: String = "Semua item di keranjang akan dibatalkan dan dicatat ke log Void."
    }

    data class HeldOrder(
        val draft: CartDraftWithItems,
        override val requiresSupervisor: Boolean,
    ) : PendingVoidTarget {
        override val title: String = "Batalkan Pesanan Ditahan"
        override val description: String = "Pesanan \"${draft.draft.holdLabel.ifBlank { "Tertahan" }}\" akan dibatalkan permanen."
    }

    data class CartLine(
        val item: CartLineItem,
        val qtyAfter: Int,
        val escalatedFromQtyDrop: Boolean,
        override val requiresSupervisor: Boolean,
    ) : PendingVoidTarget {
        override val title: String = "Hapus / Kurangi Item Keranjang"
        override val description: String =
            if (escalatedFromQtyDrop) {
                "Batas pengurangan jumlah item telah tercapai. ${item.productName}: ${item.quantity} -> $qtyAfter item membutuhkan alasan Void dan otorisasi supervisor."
            } else {
                "${item.productName}: ${item.quantity} -> $qtyAfter item."
            }
    }
}

sealed interface PendingSupervisorAuth {
    val title: String
    val subtitle: String
    val requiredPermission: String
    val errorMessage: String?

    data class VoidApproval(
        val target: PendingVoidTarget,
        val reasonCode: String,
        val reasonNotes: String,
        override val errorMessage: String? = null,
    ) : PendingSupervisorAuth {
        override val title: String = "Otorisasi Void Supervisor"
        override val subtitle: String = target.description
        override val requiredPermission: String = "VOID_APPROVE"
    }

    data class ReturnApproval(
        val target: ReturnDraftTarget,
        val returnType: String,
        val refundMethod: String,
        val reasonCode: String,
        val notes: String,
        val items: List<ReturnSubmitItem>,
        override val errorMessage: String? = null,
    ) : PendingSupervisorAuth {
        override val title: String = "Otorisasi Retur Supervisor"
        override val subtitle: String = "Retur transaksi ${target.shortCode}"
        override val requiredPermission: String = "RETURN_APPROVE"
    }

    data class EnterReturnMode(
        val target: ReturnDraftTarget,
        val requireSupervisor: Boolean,
        override val errorMessage: String? = null,
    ) : PendingSupervisorAuth {
        override val title: String = if (requireSupervisor) "PIN Supervisor untuk Mode Retur" else "Verifikasi PIN Kasir untuk Retur"
        override val subtitle: String = "Membuka daftar item transaksi ${target.shortCode} ke keranjang retur."
        override val requiredPermission: String = "RETURN_APPROVE"
    }
}

data class DashboardUiState(
    val terminal: BoundTerminal? = null,
    val businessName: String = "",
    val outletName: String = "",
    val outletAddress: String = "",
    val receiptConfig: ReceiptConfigState = ReceiptConfigState(),
    val paymentConfig: PaymentConfigState = PaymentConfigState(),
    val receiptLogoPath: String? = null,
    val receiptLogoVersion: Long = 0L,
    val activeShift: ActiveShiftSession? = null,
    val isShiftOverThreeDays: Boolean = false,
    val isThreeDayWarningDismissed: Boolean = false,
    val deviceId: String = "",
    val printerConfig: SavedPrinterConfig = SavedPrinterConfig(),
    val printerProfiles: List<SavedPrinterProfile> = emptyList(),
    val masterDataVersion: Long = 1L,
    val blindCloseEnabled: Boolean = true,
    val voidThresholdQty: Int = 5,
    val maxQtyDecreaseBeforeVoid: Int = 3,
    val heldOrderMaxCount: Int = 3,
    val heldOrderTtlMinutes: Int = 5,
    val allowReviewQueueFallback: Boolean = true,
    val requireSupervisorForVoid: Boolean = false,
    val requireSupervisorForReturn: Boolean = false,
    val kioskExitPermission: String = "KIOSK_EXIT",
    val kioskExitPinHash: String = "",
    val historyScope: String = "ACTIVE_SHIFT",
    val registerMode: RegisterMode = RegisterMode.NORMAL,
    val wasteCartItems: List<WasteCartLine> = emptyList(),
    val wasteReasonCode: String = "DAMAGED",
    val wasteNotes: String = "",
    val returnTargetTxId: String = "",
    val returnShortCode: String = "",
    val returnItems: List<ReturnCartLine> = emptyList(),
    val returnReasonCode: String = "DEFECTIVE",
    val returnRefundMethod: String = "CASH",
    val returnNotes: String = "",
    val returnAuthorizedBy: String? = null,
    val returnReviewStatus: String = "NONE",
    val attachedMember: AttachedMember? = null,
    val memberInputQuery: String = "",
    val searchQuery: String = "",
    val searchResults: List<ProductEntity> = emptyList(),
    val isSearching: Boolean = false,
    val cart: ActiveCartState = ActiveCartState(),
    val pendingTransactionId: String? = null,
    val pendingShortCode: String = "",
    val heldOrdersCount: Int = 0,
    val heldOrders: List<CartDraftWithItems> = emptyList(),
    val menuQrOrders: List<MenuOrderDto> = emptyList(),
    val isMenuQrSheetOpen: Boolean = false,
    val isLoadingMenuQrOrders: Boolean = false,
    val activeMenuQrOrder: MenuOrderDto? = null,
    val isCatalogOpen: Boolean = false,
    val catalogCategories: List<CategoryEntity> = emptyList(),
    val selectedCategoryId: String? = null,
    val catalogProducts: List<ProductEntity> = emptyList(),
    val promoPackages: List<PromoPackageEntity> = emptyList(),
    val isCatalogLoading: Boolean = false,
    val isHoldSheetOpen: Boolean = false,
    val pendingVoidTarget: PendingVoidTarget? = null,
    val isWasteSheetOpen: Boolean = false,
    val isHistorySheetOpen: Boolean = false,
    val historyTransactions: List<LocalTransactionEntity> = emptyList(),
    val selectedHistoryItems: List<LocalTransactionItemEntity> = emptyList(),
    val lookupResult: LookupTransactionDetail? = null,
    val isLookingUpTx: Boolean = false,
    val lookupError: String? = null,
    val pendingReturnTarget: ReturnDraftTarget? = null,
    val pendingSupervisorAuth: PendingSupervisorAuth? = null,
    val supervisorCandidates: List<StaffEntity> = emptyList(),
    val isVerifyingSupervisor: Boolean = false,
    val isDiscountSheetOpen: Boolean = false,
    val isHeldListSheetOpen: Boolean = false,
    val isPaymentSheetOpen: Boolean = false,
    val isProcessingPayment: Boolean = false,
    val dynamicQris: DynamicQrisUiState = DynamicQrisUiState(),
    val isCloseShiftPreCheckOpen: Boolean = false,
    val closeShiftPreCheck: CloseShiftPreCheckState? = null,
    val isCloseShiftPageOpen: Boolean = false,
    val closeShiftModel: CloseShiftUiModel = CloseShiftUiModel(),
    val isSettingsSheetOpen: Boolean = false,
    val isPrintingReceipt: Boolean = false,
    val isSyncingManual: Boolean = false,
    val enteredPromoCode: String = "",
    val appliedPromoCode: String? = null,
    val promoEvaluation: PromoEvaluationResult = PromoEvaluationResult(),
    val discountPercent: Int = 0,
    val discountNominalRupiah: Long = 0L,
    val taxPercent: Int = 0,
    val isOnline: Boolean = true,
    val unsyncedOutboxCount: Int = 0,
) {
    val subtotalRupiah: Long
        get() = cart.subtotalRupiah

    val discountRupiah: Long
        get() {
            val fromPercent = if (discountPercent > 0) (subtotalRupiah * discountPercent) / 100 else 0L
            val total = promoEvaluation.totalPromoDiscountRupiah + fromPercent + discountNominalRupiah
            return total.coerceIn(0L, subtotalRupiah)
        }

    val taxableRupiah: Long
        get() = (subtotalRupiah - discountRupiah).coerceAtLeast(0L)

    val taxRupiah: Long
        get() = if (taxPercent > 0) (taxableRupiah * taxPercent) / 100 else 0L

    val grandTotalRupiah: Long
        get() = taxableRupiah + taxRupiah

    val itemCount: Int
        get() = cart.totalQuantity

    val returnTotalRupiah: Long
        get() = returnItems.sumOf { it.lineRefundRupiah }

    val displayItemCount: Int
        get() =
            when (registerMode) {
                RegisterMode.WASTE -> wasteCartItems.sumOf { it.quantity }
                RegisterMode.RETURN -> returnItems.sumOf { it.quantity }
                RegisterMode.NORMAL -> itemCount
            }

    val displayTotalRupiah: Long
        get() =
            when (registerMode) {
                RegisterMode.WASTE -> 0L
                RegisterMode.RETURN -> -returnTotalRupiah
                RegisterMode.NORMAL -> grandTotalRupiah
            }

    val canHoldActiveOrder: Boolean
        get() = registerMode == RegisterMode.NORMAL && !cart.isLockedRecall && heldOrdersCount < heldOrderMaxCount

    val qtyDecreasesRemaining: Int
        get() = (maxQtyDecreaseBeforeVoid - cart.qtyDecreaseCount).coerceAtLeast(0)

    val showThreeDayShiftWarning: Boolean
        get() = !isThreeDayWarningDismissed && isShiftOverThreeDays && activeShift != null
}
