package id.godinov.pos.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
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
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.StaffEntity
import id.godinov.pos.ui.icons.PosIcons

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SupervisorPinSheet(
    title: String,
    subtitle: String,
    supervisors: List<StaffEntity>,
    errorMessage: String?,
    isVerifying: Boolean,
    allowReviewFallback: Boolean = false,
    cashierName: String = "",
    onSubmit: (staffId: String, pin: String) -> Unit,
    onFallbackWithCashierPin: (cashierPin: String) -> Unit = {},
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    var selectedStaffId by remember(supervisors) { mutableStateOf(supervisors.firstOrNull()?.id.orEmpty()) }
    var pin by remember { mutableStateOf("") }
    var useReviewFallback by remember { mutableStateOf(supervisors.isEmpty() && allowReviewFallback) }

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
                text = subtitle,
                style = MaterialTheme.typography.bodyMedium,
                color = colorScheme.onSurfaceVariant,
            )

            if (supervisors.isEmpty() && !allowReviewFallback) {
                Text(
                    text = "Tidak ada akun supervisor dengan izin ini di data master. Sinkronkan data master terlebih dahulu.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colorScheme.error,
                )
            } else {
                if (allowReviewFallback) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        if (supervisors.isNotEmpty()) {
                            androidx.compose.material3.OutlinedButton(
                                onClick = { useReviewFallback = false; pin = "" },
                                modifier = Modifier.weight(1f),
                            ) {
                                Text(if (!useReviewFallback) "✓ PIN Supervisor" else "PIN Supervisor")
                            }
                        }
                        androidx.compose.material3.OutlinedButton(
                            onClick = { useReviewFallback = true; pin = "" },
                            modifier = Modifier.weight(1f),
                        ) {
                            Text(if (useReviewFallback) "✓ Ajukan Review Pemilik" else "Supervisor Tidak Ada")
                        }
                    }
                }

                if (useReviewFallback) {
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = colorScheme.secondaryContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = "Mode Antrean Review Asinkron: masukkan PIN Kasir (${cashierName.ifBlank { "aktif" }}) untuk melanjutkan. Kejadian ini akan ditinjau Pemilik di Web Admin.",
                            style = MaterialTheme.typography.bodySmall,
                            color = colorScheme.onSecondaryContainer,
                            modifier = Modifier.padding(12.dp),
                        )
                    }
                } else {
                    Text(
                        text = "Pilih Supervisor:",
                        style = MaterialTheme.typography.labelLarge,
                        color = colorScheme.onSurface,
                    )
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        supervisors.forEach { staff ->
                            val selected = staff.id == selectedStaffId
                            Surface(
                                onClick = { selectedStaffId = staff.id },
                                shape = MaterialTheme.shapes.medium,
                                color = if (selected) colorScheme.primaryContainer else colorScheme.surfaceContainerLow,
                                border = BorderStroke(
                                    1.dp,
                                    if (selected) colorScheme.primary else colorScheme.outlineVariant,
                                ),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
                                ) {
                                    Text(
                                        text = staff.name,
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold),
                                        color = if (selected) colorScheme.onPrimaryContainer else colorScheme.onSurface,
                                    )
                                    Text(
                                        text = staff.role,
                                        style = MaterialTheme.typography.labelMedium,
                                        color = if (selected) colorScheme.onPrimaryContainer else colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }
                }

                Text(
                    text = if (useReviewFallback) "PIN Kasir (4-6 digit)" else "PIN Supervisor (4-6 digit)",
                    style = MaterialTheme.typography.labelLarge,
                    color = colorScheme.onSurface,
                )
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = colorScheme.surfaceContainerLow,
                    border = BorderStroke(1.dp, colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                ) {
                    Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 14.dp)) {
                        BasicTextField(
                            value = pin,
                            onValueChange = { pin = it.filter(Char::isDigit).take(6) },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                            textStyle = MaterialTheme.typography.titleLarge.copy(
                                fontWeight = FontWeight.Bold,
                                color = colorScheme.onSurface,
                            ),
                            cursorBrush = SolidColor(colorScheme.primary),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }

                if (!errorMessage.isNullOrBlank()) {
                    Text(
                        text = errorMessage,
                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.error,
                    )
                }

                PosPrimaryButton(
                    text = if (useReviewFallback) "Ajukan Review & Lanjutkan" else "Otorisasi & Lanjutkan",
                    icon = PosIcons.VerifiedUser,
                    enabled = (useReviewFallback || selectedStaffId.isNotBlank()) && pin.length in 4..6 && !isVerifying,
                    loading = isVerifying,
                    onClick = {
                        if (useReviewFallback) onFallbackWithCashierPin(pin)
                        else onSubmit(selectedStaffId, pin)
                    },
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                )
            }
        }
    }
}
