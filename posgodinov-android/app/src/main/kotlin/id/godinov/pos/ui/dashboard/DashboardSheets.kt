package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.ui.components.ImmersiveDialogEffect
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.dismissKeyboardOnTap
import id.godinov.pos.ui.icons.PosIcons
import java.text.NumberFormat
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun BlindCloseShiftSheet(
    activeShift: ActiveShiftSession,
    blindCloseEnabled: Boolean,
    hasPendingCartItems: Boolean,
    isClosing: Boolean,
    onConfirmClose: (declaredCash: Long, declaredEdc: Long, declaredQris: Long) -> Unit,
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    var cashDigits by remember { mutableStateOf("") }
    var edcDigits by remember { mutableStateOf("") }
    var qrisDigits by remember { mutableStateOf("") }

    val parsedCash = cashDigits.toLongOrNull() ?: 0L
    val parsedEdc = edcDigits.toLongOrNull() ?: 0L
    val parsedQris = qrisDigits.toLongOrNull() ?: 0L
    val canSubmit = !isClosing && (!blindCloseEnabled || cashDigits.isNotEmpty())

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
                text = "Tutup Shift Kasir",
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )
            Text(
                text = "Kasir: ${activeShift.staffName} • Modal awal: Rp ${formatRupiah(activeShift.openingCashRupiah)}",
                style = MaterialTheme.typography.bodyMedium,
                color = colorScheme.onSurfaceVariant,
            )

            if (hasPendingCartItems) {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = colorScheme.errorContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Masih ada item di keranjang aktif. Item keranjang akan dikosongkan saat shift ditutup.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colorScheme.onErrorContainer,
                        modifier = Modifier.padding(12.dp),
                    )
                }
            }

            if (blindCloseEnabled) {
                Text(
                    text = "Blind Closing aktif: masukkan total hitungan fisik kasir sebelum laporan diunggah.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colorScheme.onSurfaceVariant,
                )
                SheetNumericField(
                    label = "Total Tunai di Laci (Rp)",
                    value = cashDigits,
                    onValueChange = { cashDigits = it.filter(Char::isDigit).take(12) },
                )
                SheetNumericField(
                    label = "Total Settlement EDC / Kartu (Rp)",
                    value = edcDigits,
                    onValueChange = { edcDigits = it.filter(Char::isDigit).take(12) },
                )
                SheetNumericField(
                    label = "Total Settlement QRIS (Rp)",
                    value = qrisDigits,
                    onValueChange = { qrisDigits = it.filter(Char::isDigit).take(12) },
                )
            } else {
                Text(
                    text = "Shift akan ditutup dan ringkasan disinkronkan ke server.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colorScheme.onSurface,
                )
            }

            PosPrimaryButton(
                text = "Konfirmasi Tutup Shift",
                icon = PosIcons.ManageAccounts,
                enabled = canSubmit,
                loading = isClosing,
                onClick = { onConfirmClose(parsedCash, parsedEdc, parsedQris) },
                modifier = Modifier.fillMaxWidth().height(54.dp),
            )
        }
    }
}

@Composable
private fun SheetNumericField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = modifier) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = colorScheme.onSurface,
        )
        Surface(
            shape = MaterialTheme.shapes.medium,
            color = colorScheme.surfaceContainerLow,
            border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth().height(48.dp),
        ) {
            Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 12.dp)) {
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    textStyle = MaterialTheme.typography.titleMedium.copy(
                        fontWeight = FontWeight.Bold,
                        color = colorScheme.onSurface,
                    ),
                    cursorBrush = SolidColor(colorScheme.primary),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

private fun formatRupiah(amount: Long): String =
    NumberFormat.getIntegerInstance(Locale.GERMANY).format(amount)
