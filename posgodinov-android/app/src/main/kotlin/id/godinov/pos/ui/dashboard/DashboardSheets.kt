package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import id.godinov.pos.ui.components.PosBottomSheet
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.PosSecondaryButton
import id.godinov.pos.ui.icons.PosIcons

@Composable
internal fun PromoVoucherSheet(
    itemCount: Int,
    promoCodeInput: String,
    appliedPromoCode: String?,
    promoCodeError: String?,
    onPromoCodeChange: (String) -> Unit,
    onApplyPromoCode: (String) -> Unit,
    onClearPromoCode: () -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    PosBottomSheet(onDismiss = onDismiss) { dismiss ->
        var submitted by remember { mutableStateOf(false) }
        val focusManager = LocalFocusManager.current
        val keyboardController = LocalSoftwareKeyboardController.current
        val submitCode = {
            focusManager.clearFocus(force = true)
            keyboardController?.hide()
            submitted = true
            onApplyPromoCode(promoCodeInput)
        }

        LaunchedEffect(submitted, appliedPromoCode, promoCodeError) {
            if (submitted && promoCodeError != null) {
                submitted = false
            } else if (submitted && appliedPromoCode != null) {
                submitted = false
                dismiss()
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.fillMaxWidth()) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Icon(PosIcons.Percent, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(24.dp))
                Text(
                    text = "Input Voucher Promo",
                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                    color = colorScheme.onSurface,
                )
            }

            if (itemCount <= 0) {
                Text(
                    text = "Tambahkan minimal 1 item ke keranjang sebelum menerapkan kode voucher promo.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colorScheme.error,
                )
            }

            Surface(
                shape = RoundedCornerShape(12.dp),
                color = colorScheme.surfaceContainerLow,
                border = BorderStroke(1.dp, colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth().height(52.dp),
            ) {
                Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 14.dp)) {
                    if (promoCodeInput.isEmpty() && appliedPromoCode == null) {
                        Text(
                            text = "Masukkan kode voucher (mis. HEMAT10)...",
                            style = MaterialTheme.typography.bodyMedium,
                            color = colorScheme.outline,
                        )
                    }
                    BasicTextField(
                        value = appliedPromoCode ?: promoCodeInput,
                        onValueChange = { if (appliedPromoCode == null) onPromoCodeChange(it.uppercase()) },
                        enabled = appliedPromoCode == null,
                        singleLine = true,
                        textStyle = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold, color = colorScheme.onSurface),
                        cursorBrush = SolidColor(colorScheme.primary),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = { if (itemCount > 0 && promoCodeInput.isNotBlank()) submitCode() }),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            if (!promoCodeError.isNullOrBlank()) {
                Text(text = promoCodeError, style = MaterialTheme.typography.bodySmall, color = colorScheme.error)
            }

            if (appliedPromoCode != null) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                    PosSecondaryButton(
                        text = "Tutup",
                        onClick = dismiss,
                        modifier = Modifier.weight(1f).height(52.dp),
                    )
                    PosPrimaryButton(
                        text = "Hapus Voucher",
                        destructive = true,
                        onClick = {
                            onClearPromoCode()
                            dismiss()
                        },
                        modifier = Modifier.weight(1f).height(52.dp),
                    )
                }
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                    PosSecondaryButton(
                        text = "Batal",
                        onClick = dismiss,
                        modifier = Modifier.weight(1f).height(52.dp),
                    )
                    PosPrimaryButton(
                        text = "Pakai Voucher",
                        icon = PosIcons.Percent,
                        enabled = itemCount > 0 && promoCodeInput.isNotBlank(),
                        onClick = submitCode,
                        modifier = Modifier.weight(1f).height(52.dp),
                    )
                }
            }
        }
    }
}
