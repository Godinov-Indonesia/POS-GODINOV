package id.godinov.pos.ui.dashboard

import android.Manifest
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.PrinterConnectionType
import id.godinov.pos.data.local.PrinterFontDensity
import id.godinov.pos.data.local.PrinterRole
import id.godinov.pos.data.local.ReceiptConfigState
import id.godinov.pos.data.local.SavedPrinterProfile
import id.godinov.pos.data.printer.BluetoothThermalPrinter
import id.godinov.pos.data.printer.ThermalPrinterManager
import id.godinov.pos.ui.components.PosConfirmSheet
import id.godinov.pos.ui.components.dismissKeyboardOnTap
import id.godinov.pos.ui.icons.History
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.icons.Print
import id.godinov.pos.ui.icons.Refresh
import id.godinov.pos.ui.icons.Save
import id.godinov.pos.ui.theme.GodinovPosTheme
import java.util.UUID

@Composable
fun SettingsScreen(
    printerProfiles: List<SavedPrinterProfile>,
    deviceId: String,
    masterDataVersion: Long,
    unsyncedOutboxCount: Int,
    isPrinting: Boolean,
    isSyncingManual: Boolean,
    onSavePrinterProfiles: (List<SavedPrinterProfile>) -> Unit,
    onTestPrintProfile: (SavedPrinterProfile) -> Unit,
    onTestPrintAllEnabled: (List<SavedPrinterProfile>) -> Unit,
    onKickCashDrawer: (SavedPrinterProfile) -> Unit,
    onManualSync: () -> Unit,
    onAttemptKioskExit: (String) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    businessName: String = "",
    outletName: String = "",
    outletAddress: String = "",
    receiptConfig: ReceiptConfigState = ReceiptConfigState(),
    receiptLogoBitmap: ImageBitmap? = null,
) {
    val context = LocalContext.current
    val colorScheme = MaterialTheme.colorScheme
    BackHandler { onDismiss() }

    var hasBtPerm by remember { mutableStateOf(BluetoothThermalPrinter.hasBluetoothPermission(context)) }
    var discoveredDevices by remember { mutableStateOf(ThermalPrinterManager.discoverDevices(context)) }
    val btPermLauncher =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
            hasBtPerm = BluetoothThermalPrinter.hasBluetoothPermission(context) || results.values.all { it }
            discoveredDevices = ThermalPrinterManager.discoverDevices(context)
        }

    var draftProfiles by remember(printerProfiles) { mutableStateOf(printerProfiles) }
    var selectedId by remember(printerProfiles) {
        mutableStateOf(printerProfiles.firstOrNull { it.isPrimary }?.id ?: printerProfiles.firstOrNull()?.id)
    }
    var showResetConfirm by remember { mutableStateOf(false) }

    val refreshHardware = {
        if (!hasBtPerm && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            btPermLauncher.launch(arrayOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN))
        } else {
            discoveredDevices = ThermalPrinterManager.discoverDevices(context)
        }
    }

    val selectedProfile = draftProfiles.firstOrNull { it.id == selectedId } ?: draftProfiles.firstOrNull()

    val updateProfile: (SavedPrinterProfile) -> Unit = { updated ->
        draftProfiles =
            draftProfiles.map { existing ->
                when {
                    existing.id == updated.id -> updated
                    updated.isPrimary -> existing.copy(isPrimary = false)
                    else -> existing
                }
            }
    }

    Column(
        modifier = modifier.fillMaxSize().background(colorScheme.surface).dismissKeyboardOnTap().imePadding(),
    ) {
        SettingsTopBar(onBack = onDismiss, onRefresh = refreshHardware)

        BoxWithConstraints(modifier = Modifier.weight(1f).fillMaxWidth()) {
            val isDualColumn = maxWidth >= 840.dp
            val pad = if (maxWidth >= 900.dp) 20.dp else 14.dp

            val leftCol: @Composable (Modifier) -> Unit = { m ->
                SettingsLeftColumn(
                    profiles = draftProfiles,
                    selectedPrinterId = selectedProfile?.id,
                    discoveredDevices = discoveredDevices,
                    isPrinting = isPrinting,
                    hasBtPermission = hasBtPerm,
                    onSelectProfile = { selectedId = it },
                    onToggleProfileEnabled = { id, enabled ->
                        draftProfiles = draftProfiles.map { if (it.id == id) it.copy(isEnabled = enabled) else it }
                    },
                    onRemoveProfile = { id ->
                        draftProfiles = draftProfiles.filterNot { it.id == id }
                        if (selectedId == id) selectedId = draftProfiles.firstOrNull()?.id
                    },
                    onAddDiscovered = { dev ->
                        val newProfile =
                            SavedPrinterProfile(
                                id = UUID.randomUUID().toString(),
                                name = dev.name,
                                connectionType = dev.connectionType,
                                address = dev.address,
                                isEnabled = true,
                                isPrimary = draftProfiles.none { it.isPrimary },
                            )
                        draftProfiles = draftProfiles + newProfile
                        selectedId = newProfile.id
                    },
                    onAddCustomAndScan = {
                        refreshHardware()
                        val newProfile =
                            SavedPrinterProfile(
                                id = UUID.randomUUID().toString(),
                                name = "Printer ${draftProfiles.size + 1}",
                                connectionType = PrinterConnectionType.LAN,
                                isEnabled = true,
                                isPrimary = draftProfiles.none { it.isPrimary },
                            )
                        draftProfiles = draftProfiles + newProfile
                        selectedId = newProfile.id
                    },
                    onTestPrintSelected = { selectedProfile?.let(onTestPrintProfile) },
                    onKickDrawerSelected = { selectedProfile?.let(onKickCashDrawer) },
                    modifier = m,
                )
            }

            val rightCol: @Composable (Modifier) -> Unit = { m ->
                SettingsRightColumn(
                    selectedProfile = selectedProfile,
                    isWide = maxWidth >= 680.dp,
                    deviceId = deviceId,
                    masterDataVersion = masterDataVersion,
                    unsyncedOutboxCount = unsyncedOutboxCount,
                    isSyncingManual = isSyncingManual,
                    onUpdateProfile = updateProfile,
                    onManualSync = onManualSync,
                    onAttemptKioskExit = onAttemptKioskExit,
                    modifier = m,
                    businessName = businessName,
                    outletName = outletName,
                    outletAddress = outletAddress,
                    receiptConfig = receiptConfig,
                    receiptLogoBitmap = receiptLogoBitmap,
                )
            }

            if (isDualColumn) {
                Column(modifier = Modifier.fillMaxSize().padding(pad)) {
                    Text(
                        text = "Konfigurasi Printer Termal",
                        style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = colorScheme.onSurface,
                        modifier = Modifier.padding(bottom = 12.dp),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), modifier = Modifier.weight(1f).fillMaxWidth()) {
                        leftCol(Modifier.weight(0.38f).fillMaxHeight().verticalScroll(rememberScrollState()))
                        rightCol(Modifier.weight(0.62f).fillMaxHeight().verticalScroll(rememberScrollState()))
                    }
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(pad)) {
                    Text(
                        text = "Konfigurasi Printer Termal",
                        style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = colorScheme.onSurface,
                    )
                    leftCol(Modifier.fillMaxWidth())
                    rightCol(Modifier.fillMaxWidth())
                }
            }
        }

        SettingsBottomBar(
            isPrinting = isPrinting,
            onRequestReset = { showResetConfirm = true },
            onTestAll = { onTestPrintAllEnabled(draftProfiles) },
            onSaveAll = { onSavePrinterProfiles(draftProfiles) },
        )
    }

    if (showResetConfirm) {
        PosConfirmSheet(
            title = "Kembalikan Pengaturan Default?",
            message = "Format kertas printer terpilih akan dikembalikan ke 80mm, font Standar, dan 1 lembar salinan.",
            confirmText = "Kembalikan",
            icon = PosIcons.History,
            onConfirm = {
                selectedProfile?.let { cur ->
                    updateProfile(cur.copy(paperWidthMm = 80, fontDensity = PrinterFontDensity.STANDARD, copies = 1, baudRate = 115200))
                }
            },
            onDismiss = { showResetConfirm = false },
        )
    }
}

@Composable
private fun SettingsTopBar(onBack: () -> Unit, onRefresh: () -> Unit) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(color = colorScheme.surfaceContainerLowest, shadowElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
        BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
            val isCompactPhone = maxWidth < 600.dp
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth().height(if (isCompactPhone) 58.dp else 64.dp).padding(horizontal = if (isCompactPhone) 12.dp else 16.dp),
            ) {
                Surface(onClick = onBack, shape = RoundedCornerShape(50), color = colorScheme.surfaceContainerLow, modifier = Modifier.height(if (isCompactPhone) 42.dp else 48.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(horizontal = 14.dp)) {
                        Icon(PosIcons.ArrowBack, contentDescription = "Kembali ke Dashboard", tint = colorScheme.onSurface, modifier = Modifier.size(20.dp))
                        Text(
                            if (isCompactPhone) "Pengaturan" else "Kembali ke Dashboard",
                            style = MaterialTheme.typography.labelLarge,
                            color = colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                Surface(onClick = onRefresh, shape = RoundedCornerShape(12.dp), color = colorScheme.surfaceContainerLow, shadowElevation = 1.dp, modifier = Modifier.height(if (isCompactPhone) 42.dp else 44.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(horizontal = 12.dp)) {
                        Icon(PosIcons.Refresh, contentDescription = null, tint = colorScheme.onSurface, modifier = Modifier.size(18.dp))
                        Text("Segarkan", style = MaterialTheme.typography.labelLarge, color = colorScheme.onSurface)
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsBottomBar(
    isPrinting: Boolean,
    onRequestReset: () -> Unit,
    onTestAll: () -> Unit,
    onSaveAll: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(color = colorScheme.surfaceContainerLowest, shadowElevation = 8.dp, modifier = Modifier.fillMaxWidth()) {
        BoxWithConstraints(modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp)) {
            val isWide = maxWidth >= 640.dp
            if (isWide) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Surface(onClick = onRequestReset, shape = RoundedCornerShape(12.dp), color = colorScheme.surfaceContainer, modifier = Modifier.height(48.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(horizontal = 14.dp)) {
                            Icon(PosIcons.History, contentDescription = null, tint = colorScheme.outline, modifier = Modifier.size(18.dp))
                            Text("Kembalikan Pengaturan Default", style = MaterialTheme.typography.labelLarge, color = colorScheme.onSurface)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Surface(onClick = onTestAll, enabled = !isPrinting, shape = RoundedCornerShape(12.dp), color = colorScheme.surfaceContainerHigh, modifier = Modifier.height(48.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(horizontal = 16.dp)) {
                                Icon(PosIcons.Print, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(18.dp))
                                Text("Uji Koneksi & Cetak Sampel", style = MaterialTheme.typography.labelLarge, color = colorScheme.primary, maxLines = 1)
                            }
                        }
                        Surface(onClick = onSaveAll, shape = RoundedCornerShape(50), color = colorScheme.primary, shadowElevation = 3.dp, modifier = Modifier.height(52.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(horizontal = 24.dp)) {
                                Icon(PosIcons.Save, contentDescription = null, tint = colorScheme.onPrimary, modifier = Modifier.size(20.dp))
                                Text("Simpan Pengaturan", style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold), color = colorScheme.onPrimary, maxLines = 1)
                            }
                        }
                    }
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Surface(onClick = onRequestReset, shape = RoundedCornerShape(12.dp), color = colorScheme.surfaceContainer, modifier = Modifier.weight(1f).height(44.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                                Icon(PosIcons.History, contentDescription = null, tint = colorScheme.outline, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Default", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurface)
                            }
                        }
                        Surface(onClick = onTestAll, enabled = !isPrinting, shape = RoundedCornerShape(12.dp), color = colorScheme.surfaceContainerHigh, modifier = Modifier.weight(1f).height(44.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                                Icon(PosIcons.Print, contentDescription = null, tint = colorScheme.primary, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Uji Cetak", style = MaterialTheme.typography.labelMedium, color = colorScheme.primary)
                            }
                        }
                    }
                    Surface(onClick = onSaveAll, shape = RoundedCornerShape(50), color = colorScheme.primary, shadowElevation = 3.dp, modifier = Modifier.fillMaxWidth().height(50.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                            Icon(PosIcons.Save, contentDescription = null, tint = colorScheme.onPrimary, modifier = Modifier.size(20.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Simpan Pengaturan", style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold), color = colorScheme.onPrimary)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PreviewSettingsScreen(profiles: List<SavedPrinterProfile>) {
    GodinovPosTheme {
        SettingsScreen(
            printerProfiles = profiles,
            deviceId = "DEV-9012-AABB",
            masterDataVersion = 12L,
            unsyncedOutboxCount = 0,
            isPrinting = false,
            isSyncingManual = false,
            onSavePrinterProfiles = {},
            onTestPrintProfile = {},
            onTestPrintAllEnabled = {},
            onKickCashDrawer = {},
            onManualSync = {},
            onAttemptKioskExit = {},
            onDismiss = {},
        )
    }
}

@Preview(name = "Settings Tablet Landscape", widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun PreviewSettingsTablet() = PreviewSettingsScreen(
    listOf(
        SavedPrinterProfile("1", "Epson TM-T82X", PrinterConnectionType.USB, "04b8:0e15", 115200, 80, PrinterFontDensity.STANDARD, 1, PrinterRole.CASHIER, true, true),
        SavedPrinterProfile("2", "Printer Dapur LAN", PrinterConnectionType.LAN, "192.168.1.180:9100", 115200, 80, PrinterFontDensity.LARGE, 1, PrinterRole.KITCHEN, true, false),
    ),
)

@Preview(name = "Settings Phone Portrait", widthDp = 390, heightDp = 844, showBackground = true)
@Composable
private fun PreviewSettingsPhone() = PreviewSettingsScreen(
    listOf(SavedPrinterProfile("1", "Zijiang ZJ-5802", PrinterConnectionType.BLUETOOTH, "88:4A:EA:12:F0:3B", 115200, 58, PrinterFontDensity.COMPACT, 1, PrinterRole.ALL, true, true)),
)

@Preview(name = "Settings Empty", widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun PreviewSettingsEmpty() = PreviewSettingsScreen(emptyList())
