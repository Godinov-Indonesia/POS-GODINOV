package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.PrinterConnectionType
import id.godinov.pos.data.local.PrinterRole
import id.godinov.pos.data.local.SavedPrinterProfile
import id.godinov.pos.data.printer.DiscoveredHardwareDevice
import id.godinov.pos.ui.icons.Bluetooth
import id.godinov.pos.ui.icons.Kitchen
import id.godinov.pos.ui.icons.Lan
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.icons.Print
import id.godinov.pos.ui.icons.Usb
import id.godinov.pos.ui.icons.Wifi
import id.godinov.pos.ui.theme.LocalGodinovColors

@Composable
internal fun SettingsLeftColumn(
    profiles: List<SavedPrinterProfile>,
    selectedPrinterId: String?,
    discoveredDevices: List<DiscoveredHardwareDevice>,
    isPrinting: Boolean,
    hasBtPermission: Boolean,
    onSelectProfile: (String) -> Unit,
    onToggleProfileEnabled: (String, Boolean) -> Unit,
    onRemoveProfile: (String) -> Unit,
    onAddDiscovered: (DiscoveredHardwareDevice) -> Unit,
    onAddCustomAndScan: () -> Unit,
    onTestPrintSelected: () -> Unit,
    onKickDrawerSelected: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val selected = profiles.firstOrNull { it.id == selectedPrinterId } ?: profiles.firstOrNull()
    val enabledCount = profiles.count { it.isEnabled && it.address.isNotBlank() }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = modifier.fillMaxWidth()) {
        SelectedPrinterHeroCard(
            selected = selected,
            enabledCount = enabledCount,
            isPrinting = isPrinting,
            onTestPrint = onTestPrintSelected,
            onKickDrawer = onKickDrawerSelected,
        )

        SavedPrintersRegistryCard(
            profiles = profiles,
            selectedId = selected?.id,
            discoveredDevices = discoveredDevices,
            hasBtPermission = hasBtPermission,
            onSelectProfile = onSelectProfile,
            onToggleProfileEnabled = onToggleProfileEnabled,
            onRemoveProfile = onRemoveProfile,
            onAddDiscovered = onAddDiscovered,
            onAddCustomAndScan = onAddCustomAndScan,
        )

        ConnectionGuidanceBox()
    }
}

@Composable
private fun SelectedPrinterHeroCard(
    selected: SavedPrinterProfile?,
    enabledCount: Int,
    isPrinting: Boolean,
    onTestPrint: () -> Unit,
    onKickDrawer: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val extendedColors = LocalGodinovColors.current
    val isReady = selected != null && selected.isEnabled && selected.address.isNotBlank()
    val widthMm = selected?.paperWidthMm ?: 80

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            val circleColor = colorScheme.primary.copy(alpha = 0.05f)
            Canvas(modifier = Modifier.matchParentSize()) {
                drawCircle(circleColor, radius = 56.dp.toPx(), center = Offset(size.width - 12.dp.toPx(), size.height - 8.dp.toPx()))
            }

            Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.clip(RoundedCornerShape(50)).background(if (isReady) colorScheme.tertiary.copy(alpha = 0.14f) else colorScheme.surfaceContainer).padding(horizontal = 10.dp, vertical = 4.dp),
                    ) {
                        Box(modifier = Modifier.size(8.dp).clip(CircleShape).background(if (isReady) extendedColors.onlineDot else colorScheme.outline))
                        Text(
                            text = if (isReady) "TERHUBUNG (SIAP)" else "BELUM AKTIF",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (isReady) colorScheme.tertiary else colorScheme.onSurfaceVariant,
                        )
                    }
                    Surface(shape = RoundedCornerShape(6.dp), color = extendedColors.primaryFixed) {
                        Text(
                            text = roleDisplayTag(selected?.role ?: PrinterRole.CASHIER),
                            style = MaterialTheme.typography.labelSmall,
                            color = extendedColors.onPrimaryFixed,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        )
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier.size(52.dp).clip(RoundedCornerShape(12.dp)).background(colorScheme.secondaryContainer),
                    ) {
                        Icon(PosIcons.ReceiptLong, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(28.dp))
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = selected?.name?.ifBlank { "Printer Baru" } ?: "Belum Ada Printer",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = "Thermal Direct • ESC/POS (${widthMm}mm)",
                            style = MaterialTheme.typography.bodySmall,
                            color = colorScheme.onSurfaceVariant,
                            maxLines = 1,
                        )
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.padding(top = 2.dp)) {
                            Icon(transportIcon(selected?.connectionType ?: PrinterConnectionType.BLUETOOTH), contentDescription = null, tint = colorScheme.tertiary, modifier = Modifier.size(15.dp))
                            Text(
                                text = selected?.address?.ifBlank { "Isi alamat/port di panel kanan" } ?: "Tambahkan printer di bawah",
                                style = MaterialTheme.typography.labelMedium,
                                color = colorScheme.tertiary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }

                val canRun = selected != null && selected.address.isNotBlank() && !isPrinting
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Surface(
                        onClick = onTestPrint,
                        enabled = canRun,
                        shape = RoundedCornerShape(12.dp),
                        color = if (canRun) colorScheme.primary else colorScheme.surfaceContainerHigh,
                        contentColor = if (canRun) colorScheme.onPrimary else colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f).height(48.dp),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center, modifier = Modifier.padding(horizontal = 8.dp)) {
                            if (isPrinting) {
                                CircularProgressIndicator(strokeWidth = 2.dp, color = colorScheme.onPrimary, modifier = Modifier.size(18.dp))
                            } else {
                                Icon(PosIcons.Print, contentDescription = null, modifier = Modifier.size(18.dp))
                            }
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Uji Cetak", style = MaterialTheme.typography.labelLarge, maxLines = 1)
                        }
                    }
                    Surface(
                        onClick = onKickDrawer,
                        enabled = canRun,
                        shape = RoundedCornerShape(12.dp),
                        color = colorScheme.surfaceContainer,
                        contentColor = if (canRun) colorScheme.onSurface else colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f).height(48.dp),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center, modifier = Modifier.padding(horizontal = 8.dp)) {
                            Icon(PosIcons.Payments, contentDescription = null, tint = colorScheme.tertiary, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Buka Laci", style = MaterialTheme.typography.labelLarge, maxLines = 1)
                        }
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(colorScheme.surfaceContainerLow).padding(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Text("Aktif: $enabledCount Printer", style = MaterialTheme.typography.labelSmall, color = colorScheme.onSurfaceVariant)
                    Text("Kertas: Roll ${widthMm}mm", style = MaterialTheme.typography.labelSmall, color = colorScheme.tertiary)
                }
            }
        }
    }
}

@Composable
private fun SavedPrintersRegistryCard(
    profiles: List<SavedPrinterProfile>,
    selectedId: String?,
    discoveredDevices: List<DiscoveredHardwareDevice>,
    hasBtPermission: Boolean,
    onSelectProfile: (String) -> Unit,
    onToggleProfileEnabled: (String, Boolean) -> Unit,
    onRemoveProfile: (String) -> Unit,
    onAddDiscovered: (DiscoveredHardwareDevice) -> Unit,
    onAddCustomAndScan: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val unsavedDiscovered = discoveredDevices.filter { dev -> profiles.none { it.address.equals(dev.address, ignoreCase = true) } }

    Surface(shape = RoundedCornerShape(16.dp), color = colorScheme.surfaceContainerLowest, shadowElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text("PERANGKAT TERSIMPAN & DITEMUKAN", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurface)
                Surface(shape = RoundedCornerShape(50), color = colorScheme.surfaceContainer) {
                    Text("${profiles.size} Unit", style = MaterialTheme.typography.labelSmall, color = colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp))
                }
            }

            if (profiles.isEmpty()) {
                Text("Belum ada printer tersimpan. Tekan tombol di bawah untuk menambah atau memindai perangkat.", style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant)
            } else {
                profiles.forEach { profile ->
                    val isSelected = profile.id == selectedId
                    Surface(
                        onClick = { onSelectProfile(profile.id) },
                        shape = RoundedCornerShape(12.dp),
                        color = if (isSelected) colorScheme.primary.copy(alpha = 0.06f) else colorScheme.surfaceContainerLow,
                        border = if (isSelected) BorderStroke(1.5.dp, colorScheme.primary) else null,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(10.dp)) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier.size(40.dp).clip(RoundedCornerShape(10.dp)).background(if (isSelected) colorScheme.primaryContainer else colorScheme.surfaceContainerHighest),
                            ) {
                                Icon(
                                    imageVector = if (profile.role == PrinterRole.KITCHEN) PosIcons.Kitchen else transportIcon(profile.connectionType),
                                    contentDescription = null,
                                    tint = if (isSelected) colorScheme.onPrimaryContainer else colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                            Spacer(modifier = Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(profile.name.ifBlank { "Printer Tanpa Nama" }, style = MaterialTheme.typography.titleSmall, color = colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    text = "${connectionLabel(profile.connectionType)} ${profile.paperWidthMm}mm • ${roleShortLabel(profile.role)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            Switch(checked = profile.isEnabled, onCheckedChange = { onToggleProfileEnabled(profile.id, it) })
                            IconButton(onClick = { onRemoveProfile(profile.id) }, modifier = Modifier.size(34.dp)) {
                                Icon(PosIcons.Close, contentDescription = "Hapus printer", tint = colorScheme.outline, modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                }
            }

            if (unsavedDiscovered.isNotEmpty()) {
                Text("TERDETEKSI DI PERANGKAT", style = MaterialTheme.typography.labelSmall, color = colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp))
                unsavedDiscovered.forEach { dev ->
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(colorScheme.surfaceContainerLow).padding(10.dp),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
                            Icon(transportIcon(dev.connectionType), contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(18.dp))
                            Column {
                                Text(dev.name, style = MaterialTheme.typography.labelLarge, color = colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(dev.subtitle, style = MaterialTheme.typography.bodySmall, color = colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                        Surface(onClick = { onAddDiscovered(dev) }, shape = RoundedCornerShape(8.dp), color = colorScheme.surfaceContainerHigh) {
                            Text("Tambah", style = MaterialTheme.typography.labelMedium, color = colorScheme.primary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                        }
                    }
                }
            } else if (!hasBtPermission) {
                Text("Izin Bluetooth dibutuhkan untuk mendeteksi printer Bluetooth terpasang.", style = MaterialTheme.typography.bodySmall, color = colorScheme.error)
            }

            Surface(onClick = onAddCustomAndScan, shape = RoundedCornerShape(12.dp), color = colorScheme.surfaceContainerHigh, modifier = Modifier.fillMaxWidth().height(48.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center, modifier = Modifier.padding(horizontal = 12.dp)) {
                    Icon(PosIcons.Add, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Tambah / Pindai Perangkat Baru", style = MaterialTheme.typography.labelLarge, color = colorScheme.primary)
                }
            }
        }
    }
}

@Composable
private fun ConnectionGuidanceBox() {
    val colorScheme = MaterialTheme.colorScheme
    Surface(shape = RoundedCornerShape(16.dp), color = colorScheme.secondaryContainer.copy(alpha = 0.4f), modifier = Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Icon(PosIcons.Help, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(20.dp))
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("Butuh Bantuan Sambungan?", style = MaterialTheme.typography.titleSmall, color = colorScheme.onSecondaryContainer)
                Text(
                    text = "Aktifkan beberapa printer sekaligus untuk cetak kasir + dapur bersamaan. Gunakan LAN IP:9100, USB OTG, atau Bluetooth Pairing.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colorScheme.onSecondaryContainer,
                )
            }
        }
    }
}

private fun transportIcon(type: String): ImageVector =
    when (type) {
        PrinterConnectionType.USB -> PosIcons.Usb
        PrinterConnectionType.LAN -> PosIcons.Lan
        PrinterConnectionType.WIFI -> PosIcons.Wifi
        else -> PosIcons.Bluetooth
    }

private fun connectionLabel(type: String): String =
    when (type) {
        PrinterConnectionType.USB -> "USB"
        PrinterConnectionType.LAN -> "LAN"
        PrinterConnectionType.WIFI -> "Wi-Fi"
        else -> "Bluetooth"
    }

private fun roleDisplayTag(role: String): String =
    when (role) {
        PrinterRole.KITCHEN -> "PRINTER DAPUR"
        PrinterRole.ALL -> "SEMUA STRUK"
        else -> "DEFAULT POS"
    }

private fun roleShortLabel(role: String): String =
    when (role) {
        PrinterRole.KITCHEN -> "Dapur"
        PrinterRole.ALL -> "Semua"
        else -> "Kasir"
    }
