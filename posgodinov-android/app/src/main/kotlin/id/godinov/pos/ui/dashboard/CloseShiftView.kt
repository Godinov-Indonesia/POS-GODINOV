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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.ui.components.InlineError
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.dismissKeyboardOnTap
import id.godinov.pos.ui.icons.CreditCard
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.theme.GodinovPosTheme
import id.godinov.pos.ui.theme.LocalGodinovColors
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.abs

enum class CloseShiftSyncState { IDLE, SYNCING, SYNCED, OFFLINE_QUEUED }

data class CloseShiftUiModel(
    val isSubmittedLocked: Boolean = false,
    val cashDigits: String = "",
    val edcDigits: String = "",
    val qrisDigits: String = "",
    val expectedCashRupiah: Long? = null,
    val expectedEdcRupiah: Long? = null,
    val expectedQrisRupiah: Long? = null,
    val expectedCashNote: String? = null,
    val syncState: CloseShiftSyncState = CloseShiftSyncState.IDLE,
    val serverReconciledAt: String? = null,
    val errorMessage: String? = null,
) {
    val declaredCashRupiah: Long get() = cashDigits.toLongOrNull() ?: 0L
    val declaredEdcRupiah: Long get() = edcDigits.toLongOrNull() ?: 0L
    val declaredQrisRupiah: Long get() = qrisDigits.toLongOrNull() ?: 0L
    val declaredTotalRupiah: Long get() = declaredCashRupiah + declaredEdcRupiah + declaredQrisRupiah
}

@Composable
internal fun CloseShiftScreen(
    activeShift: ActiveShiftSession,
    model: CloseShiftUiModel,
    onCashDigitsChange: (String) -> Unit,
    onEdcDigitsChange: (String) -> Unit,
    onQrisDigitsChange: (String) -> Unit,
    onSubmitCloseShift: () -> Unit,
    onBackToRegister: () -> Unit,
    onFinishToLogin: () -> Unit,
    modifier: Modifier = Modifier,
    blindCloseEnabled: Boolean = true,
) {
    val colorScheme = MaterialTheme.colorScheme
    val isSyncing = model.syncState == CloseShiftSyncState.SYNCING
    val canSubmit = !model.isSubmittedLocked && !isSyncing && (!blindCloseEnabled || model.cashDigits.isNotEmpty())
    BackHandler { if (!model.isSubmittedLocked && !isSyncing) onBackToRegister() }

    Column(modifier = modifier.fillMaxSize().background(colorScheme.background).dismissKeyboardOnTap().imePadding()) {
        CloseShiftTopBar(isLocked = model.isSubmittedLocked, backEnabled = !isSyncing, onBack = onBackToRegister)
        BoxWithConstraints(modifier = Modifier.weight(1f).fillMaxWidth()) {
            val isTablet = maxWidth >= 600.dp
            val isTwoPane = maxWidth >= 840.dp
            val pad = if (maxWidth >= 900.dp) 24.dp else 16.dp
            val ctaHeight = if (isTablet) 64.dp else 56.dp
            val renderMain: @Composable (Boolean) -> Unit = { wide ->
                CloseShiftMainPane(model, wide, canSubmit, ctaHeight, onCashDigitsChange, onEdcDigitsChange, onQrisDigitsChange, onSubmitCloseShift, onFinishToLogin)
            }
            Column(modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(pad), horizontalAlignment = Alignment.CenterHorizontally) {
                if (isTwoPane) {
                    Row(horizontalArrangement = Arrangement.spacedBy(20.dp), modifier = Modifier.widthIn(max = 1120.dp).fillMaxWidth()) {
                        Column(verticalArrangement = Arrangement.spacedBy(16.dp), modifier = Modifier.weight(0.38f)) {
                            ShiftInfoCard(activeShift)
                            CloseShiftPolicyCard(model, blindCloseEnabled)
                        }
                        Column(verticalArrangement = Arrangement.spacedBy(16.dp), modifier = Modifier.weight(0.62f)) { renderMain(true) }
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(16.dp), modifier = Modifier.widthIn(max = 680.dp).fillMaxWidth()) {
                        ShiftInfoCard(activeShift)
                        CloseShiftPolicyCard(model, blindCloseEnabled)
                        renderMain(isTablet)
                    }
                }
            }
        }
    }
}

@Composable
private fun CloseShiftMainPane(
    model: CloseShiftUiModel,
    isWide: Boolean,
    canSubmit: Boolean,
    ctaHeight: Dp,
    onCashDigitsChange: (String) -> Unit,
    onEdcDigitsChange: (String) -> Unit,
    onQrisDigitsChange: (String) -> Unit,
    onSubmitCloseShift: () -> Unit,
    onFinishToLogin: () -> Unit,
) {
    if (!model.isSubmittedLocked) {
        val isSyncing = model.syncState == CloseShiftSyncState.SYNCING
        val inputsEnabled = !isSyncing
        TenderInputCard("Tunai Fisik di Laci", "Hitung total uang tunai fisik di laci termasuk modal awal", PosIcons.Payments, model.cashDigits, inputsEnabled, ImeAction.Next, onDigitsChange = { onCashDigitsChange(sanitizeDigits(it)) })
        TenderInputCard("Total Settlement EDC", "Jumlah total transaksi kartu debit/kredit dari mesin EDC", PosIcons.CreditCard, model.edcDigits, inputsEnabled, ImeAction.Next, onDigitsChange = { onEdcDigitsChange(sanitizeDigits(it)) })
        TenderInputCard("Total Settlement QRIS", "Jumlah total pembayaran QRIS yang tercatat pada shift ini", PosIcons.QrCode2, model.qrisDigits, inputsEnabled, ImeAction.Done, onDone = { if (canSubmit) onSubmitCloseShift() }, onDigitsChange = { onQrisDigitsChange(sanitizeDigits(it)) })
        model.errorMessage?.takeIf { it.isNotBlank() }?.let { InlineError(message = it) }
        PosPrimaryButton("Submit Tutup Shift", onSubmitCloseShift, icon = PosIcons.CheckCircle, enabled = canSubmit, loading = isSyncing, modifier = Modifier.height(ctaHeight))
    } else {
        SyncStatusPill(syncState = model.syncState, reconciledAt = model.serverReconciledAt)
        VarianceComparisonCard(model = model, isWide = isWide)
        model.errorMessage?.takeIf { it.isNotBlank() }?.let { InlineError(message = it) }
        PosPrimaryButton("Selesai", onFinishToLogin, icon = PosIcons.Login, enabled = model.syncState != CloseShiftSyncState.SYNCING, modifier = Modifier.height(ctaHeight))
    }
}

@Composable
private fun CloseShiftTopBar(isLocked: Boolean, backEnabled: Boolean, onBack: () -> Unit) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(color = colorScheme.surfaceContainerLowest, shadowElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().height(64.dp).padding(horizontal = 16.dp)) {
            if (!isLocked) {
                Surface(onClick = onBack, enabled = backEnabled, shape = RoundedCornerShape(50), color = colorScheme.surfaceContainerLow, modifier = Modifier.height(48.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(horizontal = 16.dp)) {
                        Icon(PosIcons.ArrowBack, contentDescription = "Kembali ke Kasir", modifier = Modifier.size(20.dp))
                        Text("Kembali ke Kasir", style = MaterialTheme.typography.titleSmall, maxLines = 1)
                    }
                }
            } else {
                Spacer(modifier = Modifier.size(1.dp))
            }
            Text(
                text = if (isLocked) "Rekonsiliasi Tutup Shift" else "Tutup Shift Kasir",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun ShiftInfoCard(shift: ActiveShiftSession) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(shape = MaterialTheme.shapes.extraLarge, color = colorScheme.surfaceContainerLowest, border = BorderStroke(1.dp, colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth().padding(18.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Icon(PosIcons.Person, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(22.dp))
                Text("Informasi Shift", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
            }
            HorizontalDivider(color = colorScheme.outlineVariant)
            listOf(
                "Kasir" to "${shift.staffName} (${shift.staffRole})",
                "Modal Awal" to formatCloseMoney(shift.openingCashRupiah),
                "Waktu Buka" to formatWibTimestamp(shift.openedAtEpochMs),
                "Durasi" to formatShiftDuration(shift.openedAtEpochMs),
            ).forEach { (label, value) ->
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text(label, style = MaterialTheme.typography.bodyMedium, color = colorScheme.onSurfaceVariant)
                    Text(value, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = colorScheme.onSurface)
                }
            }
        }
    }
}

@Composable
private fun CloseShiftPolicyCard(model: CloseShiftUiModel, blindCloseEnabled: Boolean) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(shape = MaterialTheme.shapes.large, color = if (model.isSubmittedLocked) colorScheme.tertiaryContainer else colorScheme.secondaryContainer, modifier = Modifier.fillMaxWidth()) {
        Text(
            text = when {
                model.isSubmittedLocked -> "Deklarasi kasir terkunci permanen. Periksa hasil selisih dan tekan Selesai."
                blindCloseEnabled -> "Mode Blind Closing aktif: nilai ekspektasi sistem disembunyikan hingga Anda mengirim hitungan fisik."
                else -> "Masukkan jumlah tunai fisik dan settlement non-tunai sebelum menutup shift."
            },
            style = MaterialTheme.typography.bodySmall,
            color = if (model.isSubmittedLocked) colorScheme.onTertiaryContainer else colorScheme.onSecondaryContainer,
            modifier = Modifier.padding(14.dp),
        )
    }
}

@Composable
private fun TenderInputCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    digits: String,
    enabled: Boolean,
    imeAction: ImeAction,
    onDone: () -> Unit = {},
    onDigitsChange: (String) -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val parsed = digits.toLongOrNull() ?: 0L
    Surface(shape = MaterialTheme.shapes.large, color = colorScheme.surfaceContainerLowest, border = BorderStroke(1.dp, colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Icon(icon, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(22.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(title, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold))
                    Text(subtitle, style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant)
                }
            }
            Surface(shape = MaterialTheme.shapes.medium, color = colorScheme.surfaceContainerLow, border = BorderStroke(1.dp, colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth().height(56.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp)) {
                    Text("Rp", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = colorScheme.onSurfaceVariant)
                    Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.weight(1f)) {
                        if (digits.isEmpty()) Text("0", style = MaterialTheme.typography.titleLarge, color = LocalGodinovColors.current.placeholder)
                        BasicTextField(
                            value = digits, onValueChange = onDigitsChange, enabled = enabled, singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = imeAction),
                            keyboardActions = KeyboardActions(onDone = { onDone() }),
                            textStyle = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, color = colorScheme.onSurface),
                            cursorBrush = SolidColor(colorScheme.primary), modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    Text(formatCloseMoney(parsed), style = MaterialTheme.typography.labelLarge, color = colorScheme.primary)
                }
            }
        }
    }
}

@Composable
private fun SyncStatusPill(syncState: CloseShiftSyncState, reconciledAt: String?) {
    val colorScheme = MaterialTheme.colorScheme
    val extendedColors = LocalGodinovColors.current
    val (bg, fg, label) = when (syncState) {
        CloseShiftSyncState.SYNCING -> Triple(colorScheme.secondaryContainer, colorScheme.onSecondaryContainer, "Menyinkronkan ke server...")
        CloseShiftSyncState.SYNCED -> Triple(colorScheme.tertiaryContainer, colorScheme.onTertiaryContainer, "Tersinkronisasi${reconciledAt?.takeIf { it.isNotBlank() }?.let { " ($it)" }.orEmpty()}")
        CloseShiftSyncState.OFFLINE_QUEUED -> Triple(extendedColors.warningContainer, extendedColors.onWarningContainer, "Tersimpan Offline di Antrean")
        CloseShiftSyncState.IDLE -> Triple(colorScheme.surfaceContainerHigh, colorScheme.onSurface, "Shift Ditutup")
    }
    Surface(shape = RoundedCornerShape(50), color = bg, modifier = Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) {
            when (syncState) {
                CloseShiftSyncState.SYNCING -> CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = fg)
                CloseShiftSyncState.OFFLINE_QUEUED -> Icon(PosIcons.CloudOff, contentDescription = null, tint = fg, modifier = Modifier.size(18.dp))
                else -> Icon(PosIcons.CheckCircle, contentDescription = null, tint = fg, modifier = Modifier.size(18.dp))
            }
            Text(label, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold), color = fg)
        }
    }
}

@Composable
private fun VarianceComparisonCard(model: CloseShiftUiModel, isWide: Boolean) {
    val colorScheme = MaterialTheme.colorScheme
    val expectedTotal = if (model.expectedCashRupiah != null && model.expectedEdcRupiah != null && model.expectedQrisRupiah != null) {
        model.expectedCashRupiah + model.expectedEdcRupiah + model.expectedQrisRupiah
    } else null
    Surface(shape = MaterialTheme.shapes.extraLarge, color = colorScheme.surfaceContainerLowest, border = BorderStroke(1.dp, colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth().padding(18.dp)) {
            Text("Perbandingan Rekonsiliasi", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
            if (isWide) {
                Row(modifier = Modifier.fillMaxWidth()) {
                    Text("Kategori", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant, modifier = Modifier.weight(0.9f))
                    Text("Ekspektasi", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
                    Text("Deklarasi", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
                    Text("Selisih", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
                }
            }
            HorizontalDivider(color = colorScheme.outlineVariant)
            VarianceRow("Tunai", model.expectedCashRupiah, model.declaredCashRupiah, isWide, bold = false)
            VarianceRow("EDC", model.expectedEdcRupiah, model.declaredEdcRupiah, isWide, bold = false)
            VarianceRow("QRIS", model.expectedQrisRupiah, model.declaredQrisRupiah, isWide, bold = false)
            HorizontalDivider(color = colorScheme.outlineVariant)
            VarianceRow("Total", expectedTotal, model.declaredTotalRupiah, isWide, bold = true)
            model.expectedCashNote?.takeIf { it.isNotBlank() }?.let { note ->
                Text("Catatan: $note", style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun VarianceRow(label: String, expected: Long?, declared: Long, isWide: Boolean, bold: Boolean) {
    val colorScheme = MaterialTheme.colorScheme
    val variance = expected?.let { declared - it }
    val varianceColor = when {
        variance == null -> colorScheme.onSurfaceVariant
        variance == 0L -> colorScheme.tertiary
        variance < 0L -> colorScheme.error
        else -> colorScheme.primary
    }
    val style = if (bold) MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold) else MaterialTheme.typography.bodyMedium
    if (isWide) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text(label, style = style, modifier = Modifier.weight(0.9f))
            Text(expected?.let(::formatCloseMoney) ?: "-", style = style, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
            Text(formatCloseMoney(declared), style = style, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
            Text(variance?.let(::formatSignedMoney) ?: "-", style = style.copy(fontWeight = FontWeight.Bold), color = varianceColor, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
        }
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp), modifier = Modifier.fillMaxWidth()) {
            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text(label, style = style)
                Text(variance?.let(::formatSignedMoney) ?: "-", style = style.copy(fontWeight = FontWeight.Bold), color = varianceColor)
            }
            Text("Ekspektasi: ${expected?.let(::formatCloseMoney) ?: "-"}  |  Deklarasi: ${formatCloseMoney(declared)}", style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant)
        }
    }
}

private fun sanitizeDigits(raw: String): String = raw.filter(Char::isDigit).take(12)
private fun formatCloseMoney(amount: Long): String = "Rp ${formatRupiahNumber(amount.coerceAtLeast(0L))}"
private fun formatSignedMoney(variance: Long): String = when {
    variance > 0L -> "+Rp ${formatRupiahNumber(variance)}"
    variance < 0L -> "-Rp ${formatRupiahNumber(abs(variance))}"
    else -> "Rp 0 (Pas)"
}

private fun formatWibTimestamp(epochMs: Long): String {
    if (epochMs <= 0L) return "-"
    val sdf = SimpleDateFormat("dd MMM yyyy, HH:mm", Locale.forLanguageTag("id-ID")).apply { timeZone = TimeZone.getTimeZone("Asia/Jakarta") }
    return "${sdf.format(Date(epochMs))} WIB"
}

private fun formatShiftDuration(openedAtMs: Long): String {
    if (openedAtMs <= 0L) return "-"
    val totalMinutes = ((System.currentTimeMillis() - openedAtMs).coerceAtLeast(0L)) / 60_000L
    val hours = totalMinutes / 60
    val mins = totalMinutes % 60
    return if (hours > 0) "${hours}j ${mins}m" else "${mins}m"
}

@Composable
private fun PreviewCloseShift(model: CloseShiftUiModel) {
    GodinovPosTheme {
        CloseShiftScreen(
            activeShift = ActiveShiftSession("shf-1", "stf-1", "Budi Santoso", "CASHIER", 300_000L, 1_794_100_000_000L),
            model = model, onCashDigitsChange = {}, onEdcDigitsChange = {}, onQrisDigitsChange = {},
            onSubmitCloseShift = {}, onBackToRegister = {}, onFinishToLogin = {},
        )
    }
}

@Preview(widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun CloseShiftTabletStage1Preview() = PreviewCloseShift(CloseShiftUiModel(cashDigits = "850000", edcDigits = "420000", qrisDigits = "180000"))

@Preview(widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun CloseShiftTabletStage2Preview() = PreviewCloseShift(
    CloseShiftUiModel(isSubmittedLocked = true, cashDigits = "850000", edcDigits = "420000", qrisDigits = "180000", expectedCashRupiah = 855000L, expectedEdcRupiah = 420000L, expectedQrisRupiah = 180000L, syncState = CloseShiftSyncState.SYNCED, serverReconciledAt = "18:45 WIB"),
)

@Preview(widthDp = 390, heightDp = 844, showBackground = true)
@Composable
private fun CloseShiftPhonePreview() = PreviewCloseShift(CloseShiftUiModel(isSubmittedLocked = true, cashDigits = "500000", edcDigits = "0", qrisDigits = "150000", syncState = CloseShiftSyncState.OFFLINE_QUEUED))

@Preview(widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun CloseShiftErrorPreview() = PreviewCloseShift(CloseShiftUiModel(cashDigits = "500000", errorMessage = "Koneksi server terputus saat sinkronisasi. Disimpan ke antrean offline."))
