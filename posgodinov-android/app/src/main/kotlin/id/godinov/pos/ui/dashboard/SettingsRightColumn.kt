package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.PrinterConnectionType
import id.godinov.pos.data.local.PrinterFontDensity
import id.godinov.pos.data.local.PrinterRole
import id.godinov.pos.data.local.ReceiptConfigState
import id.godinov.pos.data.local.SavedPrinterProfile
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.icons.Bluetooth
import id.godinov.pos.ui.icons.Lan
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.icons.Speed
import id.godinov.pos.ui.icons.Usb
import id.godinov.pos.ui.icons.Wifi
import id.godinov.pos.ui.theme.LocalGodinovColors

@Composable
internal fun SettingsRightColumn(
    selectedProfile: SavedPrinterProfile?, isWide: Boolean, deviceId: String, masterDataVersion: Long,
    unsyncedOutboxCount: Int, isSyncingManual: Boolean, onUpdateProfile: (SavedPrinterProfile) -> Unit,
    onManualSync: () -> Unit, onAttemptKioskExit: (String) -> Unit, modifier: Modifier = Modifier,
    businessName: String = "", outletName: String = "", outletAddress: String = "",
    receiptConfig: ReceiptConfigState = ReceiptConfigState(), receiptLogoBitmap: ImageBitmap? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp), modifier = modifier.fillMaxWidth()) {
        if (selectedProfile != null) {
            HardwareConnectionSection(selectedProfile, isWide, onUpdateProfile)
            PaperFormatSection(selectedProfile, isWide, onUpdateProfile)
        } else {
            Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surfaceContainerLowest, shadowElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
                Text("Pilih atau tambahkan printer di panel kiri untuk mengatur koneksi dan format kertas.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(20.dp))
            }
        }
        TerminalSyncAndSecuritySection(deviceId, masterDataVersion, unsyncedOutboxCount, isSyncingManual, onManualSync, onAttemptKioskExit)
        SettingsReceiptPreviewSection(businessName, outletName, outletAddress, receiptConfig, receiptLogoBitmap)
    }
}

@Composable
private fun HardwareConnectionSection(profile: SavedPrinterProfile, isWide: Boolean, onUpdate: (SavedPrinterProfile) -> Unit) {
    val colorScheme = MaterialTheme.colorScheme
    val types = listOf(
        Triple(PrinterConnectionType.USB, "USB Cable", PosIcons.Usb),
        Triple(PrinterConnectionType.BLUETOOTH, "Bluetooth", PosIcons.Bluetooth),
        Triple(PrinterConnectionType.LAN, "Ethernet / LAN", PosIcons.Lan),
        Triple(PrinterConnectionType.WIFI, "Wi-Fi IP", PosIcons.Wifi),
    )

    Surface(shape = RoundedCornerShape(16.dp), color = colorScheme.surfaceContainerLowest, shadowElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.fillMaxWidth().padding(18.dp)) {
            Text("Koneksi & Antarmuka Hardware", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = colorScheme.onSurface)

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Tipe Koneksi Utama", style = MaterialTheme.typography.labelLarge, color = colorScheme.onSurface)
                val rows = if (isWide) listOf(types) else types.chunked(2)
                rows.forEach { rowItems ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        rowItems.forEach { (code, label, icon) ->
                            val selected = profile.connectionType == code
                            Surface(
                                onClick = { onUpdate(profile.copy(connectionType = code)) },
                                shape = RoundedCornerShape(12.dp),
                                color = if (selected) colorScheme.primary else colorScheme.surfaceContainerLow,
                                contentColor = if (selected) colorScheme.onPrimary else colorScheme.onSurface,
                                shadowElevation = if (selected) 2.dp else 0.dp,
                                modifier = Modifier.weight(1f).height(52.dp),
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center, modifier = Modifier.padding(horizontal = 8.dp)) {
                                    Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(label, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Peran Printer (Multi-Printer)", style = MaterialTheme.typography.labelLarge, color = colorScheme.onSurface)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    listOf(PrinterRole.CASHIER to "Kasir Utama", PrinterRole.KITCHEN to "Dapur", PrinterRole.ALL to "Semua Struk").forEach { (role, label) ->
                        FilterChip(selected = profile.role == role, onClick = { onUpdate(profile.copy(role = role)) }, label = { Text(label, maxLines = 1) })
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                    TogglePill("Aktifkan Cetak Bersamaan", profile.isEnabled, { onUpdate(profile.copy(isEnabled = it)) }, Modifier.weight(1f))
                    TogglePill("Printer Utama (Buka Laci)", profile.isPrimary, { onUpdate(profile.copy(isPrimary = it)) }, Modifier.weight(1f))
                }
            }

            val addressLabel =
                when (profile.connectionType) {
                    PrinterConnectionType.USB -> "Port USB (Vendor:Product)"
                    PrinterConnectionType.LAN, PrinterConnectionType.WIFI -> "IP Address & Port Printer"
                    else -> "Alamat MAC Bluetooth"
                }
            val addressHint =
                when (profile.connectionType) {
                    PrinterConnectionType.USB -> "cth: 04b8:0e15"
                    PrinterConnectionType.LAN, PrinterConnectionType.WIFI -> "cth: 192.168.1.180:9100"
                    else -> "cth: 88:4A:EA:12:F0:3B"
                }

            val fieldsContent: @Composable (Modifier, Modifier, Modifier) -> Unit = { m1, m2, m3 ->
                SettingsTextField(
                    label = "Nama Alias Printer",
                    value = profile.name,
                    placeholder = "Cth: Kasir Utama",
                    onValueChange = { onUpdate(profile.copy(name = it.take(40))) },
                    modifier = m1,
                )
                SettingsTextField(
                    label = addressLabel,
                    value = profile.address,
                    placeholder = addressHint,
                    onValueChange = { onUpdate(profile.copy(address = it.trim().take(64))) },
                    modifier = m2,
                )
                BaudOrPortField(profile, onUpdate, m3)
            }
            if (isWide) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    fieldsContent(Modifier.weight(1f), Modifier.weight(1.1f), Modifier.weight(0.9f))
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    fieldsContent(Modifier.fillMaxWidth(), Modifier.fillMaxWidth(), Modifier.fillMaxWidth())
                }
            }
        }
    }
}

@Composable
private fun BaudOrPortField(profile: SavedPrinterProfile, onUpdate: (SavedPrinterProfile) -> Unit, modifier: Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    val isNet = profile.connectionType == PrinterConnectionType.LAN || profile.connectionType == PrinterConnectionType.WIFI
    val rates = listOf(115200, 38400, 19200, 9600)
    Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = modifier) {
        Text(if (isNet) "Protokol Jaringan" else "Baud Rate", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant)
        Surface(
            onClick = {
                if (!isNet) {
                    val next = rates[(rates.indexOf(profile.baudRate) + 1) % rates.size]
                    onUpdate(profile.copy(baudRate = next))
                }
            },
            shape = RoundedCornerShape(12.dp),
            color = colorScheme.surfaceContainerLow,
            modifier = Modifier.fillMaxWidth().height(50.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.padding(horizontal = 12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(PosIcons.Speed, contentDescription = null, tint = colorScheme.outline, modifier = Modifier.size(18.dp))
                    Text(if (isNet) "TCP Raw Socket (9100)" else "${profile.baudRate} bps", style = MaterialTheme.typography.bodyMedium, color = colorScheme.onSurface, maxLines = 1)
                }
                if (!isNet) Icon(PosIcons.UnfoldMore, contentDescription = null, tint = colorScheme.outlineVariant, modifier = Modifier.size(18.dp))
            }
        }
    }
}

@Composable
private fun PaperFormatSection(profile: SavedPrinterProfile, isWide: Boolean, onUpdate: (SavedPrinterProfile) -> Unit) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(shape = RoundedCornerShape(16.dp), color = colorScheme.surfaceContainerLowest, shadowElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.fillMaxWidth().padding(18.dp)) {
            Text("Format Kertas & Struk Pembelian", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = colorScheme.onSurface)

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Lebar Gulungan Kertas", style = MaterialTheme.typography.labelLarge, color = colorScheme.onSurface)
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                    PaperWidthCard(80, "48 Kolom • Standar Kasir", profile.paperWidthMm == 80, { onUpdate(profile.copy(paperWidthMm = 80)) }, Modifier.weight(1f))
                    PaperWidthCard(58, "32 Kolom • Portabel", profile.paperWidthMm == 58, { onUpdate(profile.copy(paperWidthMm = 58)) }, Modifier.weight(1f))
                }
            }

            val densityBlock: @Composable (Modifier) -> Unit = { m ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = m) {
                    Text("Kerapatan Huruf (Font Density)", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(colorScheme.surfaceContainerLow).padding(6.dp)) {
                        listOf(PrinterFontDensity.STANDARD to "Standar", PrinterFontDensity.COMPACT to "Kompak", PrinterFontDensity.LARGE to "Besar").forEach { (code, label) ->
                            val selected = profile.fontDensity == code
                            Surface(
                                onClick = { onUpdate(profile.copy(fontDensity = code)) },
                                shape = RoundedCornerShape(8.dp),
                                color = if (selected) colorScheme.surfaceContainerLowest else colorScheme.surfaceContainerLow,
                                shadowElevation = if (selected) 1.dp else 0.dp,
                                modifier = Modifier.weight(1f).height(38.dp),
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Text(label, style = MaterialTheme.typography.labelMedium, color = if (selected) colorScheme.primary else colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }
            }

            val copiesBlock: @Composable (Modifier) -> Unit = { m ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = m) {
                    Text("Jumlah Salinan Struk", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().height(50.dp).clip(RoundedCornerShape(12.dp)).background(colorScheme.surfaceContainerLow).padding(horizontal = 8.dp)) {
                        Surface(onClick = { onUpdate(profile.copy(copies = (profile.copies - 1).coerceIn(1, 5))) }, shape = RoundedCornerShape(8.dp), color = colorScheme.surfaceContainer, modifier = Modifier.size(36.dp)) {
                            Box(contentAlignment = Alignment.Center) { Icon(PosIcons.Remove, contentDescription = "Kurangi salinan", modifier = Modifier.size(18.dp)) }
                        }
                        val copiesText = when (profile.copies) {
                            1 -> "1 Lembar (Pelanggan)"
                            2 -> "2 Lembar (Kasir + Salinan)"
                            else -> "${profile.copies} Lembar"
                        }
                        Text(copiesText, style = MaterialTheme.typography.titleSmall, color = colorScheme.onSurface)
                        Surface(onClick = { onUpdate(profile.copy(copies = (profile.copies + 1).coerceIn(1, 5))) }, shape = RoundedCornerShape(8.dp), color = colorScheme.surfaceContainer, modifier = Modifier.size(36.dp)) {
                            Box(contentAlignment = Alignment.Center) { Icon(PosIcons.Add, contentDescription = "Tambah salinan", modifier = Modifier.size(18.dp)) }
                        }
                    }
                }
            }
            if (isWide) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                    densityBlock(Modifier.weight(1f)); copiesBlock(Modifier.weight(1f))
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    densityBlock(Modifier.fillMaxWidth()); copiesBlock(Modifier.fillMaxWidth())
                }
            }
        }
    }
}

@Composable
private fun PaperWidthCard(mm: Int, subtitle: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        color = if (selected) colorScheme.primary.copy(alpha = 0.06f) else colorScheme.surfaceContainerLow,
        border = if (selected) BorderStroke(2.dp, colorScheme.primary) else null,
        modifier = modifier,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().padding(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(contentAlignment = Alignment.Center, modifier = Modifier.size(44.dp).clip(RoundedCornerShape(10.dp)).background(if (selected) colorScheme.primary else colorScheme.surfaceContainerHigh)) {
                    Text(mm.toString(), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = if (selected) colorScheme.onPrimary else colorScheme.onSurfaceVariant)
                }
                Column {
                    Text("${mm}mm", style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold), color = colorScheme.onSurface)
                    Text(subtitle, style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            if (selected) Icon(PosIcons.CheckCircle, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(22.dp))
        }
    }
}

@Composable
private fun TerminalSyncAndSecuritySection(
    deviceId: String,
    masterDataVersion: Long,
    unsyncedOutboxCount: Int,
    isSyncingManual: Boolean,
    onManualSync: () -> Unit,
    onAttemptKioskExit: (String) -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    var showKioskPinBox by remember { mutableStateOf(false) }
    var kioskPin by remember { mutableStateOf("") }

    Surface(shape = RoundedCornerShape(16.dp), color = colorScheme.surfaceContainerLowest, shadowElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth().padding(18.dp)) {
            Text("Sinkronisasi Terminal & Keamanan Kiosk", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = colorScheme.onSurface)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                MetaPill("Device ID", deviceId.take(10), Modifier.weight(1f))
                MetaPill("Master Data", "v$masterDataVersion", Modifier.weight(1f))
                MetaPill("Outbox", "$unsyncedOutboxCount antrean", Modifier.weight(1f))
            }
            OutlinedButton(onClick = onManualSync, enabled = !isSyncingManual, modifier = Modifier.fillMaxWidth().height(48.dp)) {
                Text(if (isSyncingManual) "Menyinkronkan..." else "Sinkronkan Master Data & Antrean")
            }
            OutlinedButton(onClick = { showKioskPinBox = !showKioskPinBox }, modifier = Modifier.fillMaxWidth().height(48.dp)) {
                Text("Keluar Mode Kiosk")
            }
            if (showKioskPinBox) {
                Surface(shape = RoundedCornerShape(12.dp), color = colorScheme.surfaceContainerLow, border = BorderStroke(1.dp, colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth()) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(14.dp)) {
                        Text("Masukkan PIN Kiosk / Supervisor (4-6 digit) untuk keluar aplikasi:", style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant)
                        BasicTextField(
                            value = kioskPin,
                            onValueChange = { kioskPin = it.filter(Char::isDigit).take(6) },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                            textStyle = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold, color = colorScheme.onSurface),
                            cursorBrush = SolidColor(colorScheme.primary),
                            decorationBox = { inner ->
                                Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.fillMaxWidth().height(48.dp).clip(RoundedCornerShape(10.dp)).background(colorScheme.surface).padding(horizontal = 12.dp)) {
                                    if (kioskPin.isEmpty()) Text("PIN 4-6 digit", style = MaterialTheme.typography.bodyMedium, color = LocalGodinovColors.current.placeholder)
                                    inner()
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        PosPrimaryButton("Verifikasi & Keluar Aplikasi", icon = PosIcons.VerifiedUser, destructive = true, enabled = kioskPin.length in 4..6, onClick = { focusManager.clearFocus(force = true); keyboardController?.hide(); onAttemptKioskExit(kioskPin); kioskPin = "" }, modifier = Modifier.fillMaxWidth().height(48.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun TogglePill(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit, modifier: Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = modifier.clip(RoundedCornerShape(12.dp)).background(colorScheme.surfaceContainerLow).padding(horizontal = 12.dp, vertical = 6.dp)) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(end = 6.dp))
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}

@Composable
private fun SettingsTextField(label: String, value: String, placeholder: String, onValueChange: (String) -> Unit, modifier: Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = modifier) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            singleLine = true,
            textStyle = MaterialTheme.typography.bodyMedium.copy(color = colorScheme.onSurface),
            cursorBrush = SolidColor(colorScheme.primary),
            decorationBox = { inner ->
                Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.fillMaxWidth().height(50.dp).clip(RoundedCornerShape(12.dp)).background(colorScheme.surfaceContainerLow).padding(horizontal = 12.dp)) {
                    if (value.isEmpty()) Text(placeholder, style = MaterialTheme.typography.bodySmall, color = LocalGodinovColors.current.placeholder, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    inner()
                }
            },
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun MetaPill(label: String, value: String, modifier: Modifier) {
    Column(modifier = modifier.clip(RoundedCornerShape(10.dp)).background(MaterialTheme.colorScheme.surfaceContainerLow).padding(horizontal = 10.dp, vertical = 8.dp)) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold), color = MaterialTheme.colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}
