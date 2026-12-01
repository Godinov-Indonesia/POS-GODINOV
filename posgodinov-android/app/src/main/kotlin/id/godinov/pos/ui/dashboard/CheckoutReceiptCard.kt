package id.godinov.pos.ui.dashboard

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import id.godinov.pos.data.local.ReceiptConfigState
import id.godinov.pos.data.local.normalizePrefix
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
internal fun CheckoutReceiptCard(
    uiState: DashboardUiState,
    paymentMethodLabel: String,
    tenderedRupiah: Long,
    changeOrDeficitRupiah: Long,
    modifier: Modifier = Modifier,
    shortCode: String = "",
    outletAddress: String = "",
    receiptConfig: ReceiptConfigState = ReceiptConfigState(),
    logoBitmap: ImageBitmap? = null,
) {
    val nowMs = remember { System.currentTimeMillis() }
    val timestampLabel = remember(nowMs) {
        SimpleDateFormat("dd MMM yyyy - HH:mm:ss", Locale.forLanguageTag("id-ID")).format(Date(nowMs)) + " WIB"
    }
    val dateStamp = remember(nowMs) { SimpleDateFormat("yyMMdd", Locale.US).format(Date(nowMs)) }
    val resolvedShortCode = shortCode.ifBlank { "${normalizePrefix(receiptConfig.prefix)}-$dateStamp-0000" }

    val customerLabel =
        uiState.activeMenuQrOrder?.let { "${it.customerName} (${it.tableLabel})" }
            ?: uiState.attachedMember?.let { "${it.name} [${it.tier}]" }
            ?: "Umum"
    val manualDiscountRupiah =
        (uiState.discountRupiah - uiState.promoEvaluation.totalPromoDiscountRupiah).coerceAtLeast(0L)

    val previewDiscounts =
        buildList {
            uiState.promoEvaluation.appliedPromos.forEach { promo ->
                add(ReceiptPreviewDiscountItem(label = promo.name, amountRupiah = promo.discountRupiah, isPromo = true))
            }
            if (manualDiscountRupiah > 0L) {
                add(ReceiptPreviewDiscountItem(label = "Diskon Tambahan", amountRupiah = manualDiscountRupiah, isPromo = false))
            }
        }

    val previewModel =
        ReceiptPreviewModel(
            shortCode = resolvedShortCode,
            timestampLabel = timestampLabel,
            businessName = uiState.businessName,
            outletName = uiState.outletName,
            outletAddress = outletAddress,
            terminalSerial = uiState.terminal?.serialOutlet.orEmpty(),
            cashierName = uiState.activeShift?.staffName ?: "-",
            customerName = customerLabel,
            lines =
                uiState.cart.items.map { item ->
                    ReceiptPreviewLine(
                        name = item.productName,
                        quantity = item.quantity,
                        unitPriceRupiah = item.unitPriceRupiah,
                        lineTotalRupiah = item.lineTotalRupiah,
                        note = item.note,
                    )
                },
            subtotalRupiah = uiState.subtotalRupiah,
            discounts = previewDiscounts,
            totalDiscountRupiah = uiState.discountRupiah,
            taxPercent = uiState.taxPercent,
            taxRupiah = uiState.taxRupiah,
            grandTotalRupiah = uiState.grandTotalRupiah,
            paymentMethodLabel = paymentMethodLabel,
            tenderedRupiah = tenderedRupiah,
            changeOrDeficitRupiah = changeOrDeficitRupiah,
        )

    DynamicReceiptPreviewCard(
        receipt = previewModel,
        receiptConfig = receiptConfig,
        logoBitmap = logoBitmap,
        modifier = modifier,
    )
}
