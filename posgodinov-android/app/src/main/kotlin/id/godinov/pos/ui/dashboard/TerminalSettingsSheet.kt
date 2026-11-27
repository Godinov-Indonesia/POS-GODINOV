package id.godinov.pos.ui.dashboard

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import id.godinov.pos.data.local.SavedPrinterConfig
import id.godinov.pos.data.printer.BluetoothThermalPrinter
import id.godinov.pos.data.printer.PairedPrinterDevice
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.icons.PosIcons

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun TerminalSettingsSheet(
    printerConfig: SavedPrinterConfig,
    deviceId: String,
    masterDataVersion: Long,
    unsyncedOutboxCount: Int,
    isPrinting: Boolean,
    isSyncingManual: Boolean,
    onSavePrinterConfig: (SavedPrinterConfig) -> Unit,
    onTestPrint: (SavedPrinterConfig) -> Unit,
    onManualSync: () -> Unit,
    onOpenCloseShift: () -> Unit,
    onAttemptKioskExit: (pin: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val colorScheme = MaterialTheme.colorScheme

    var hasBtPerm by remember { mutableStateOf(BluetoothThermalPrinter.hasBluetoothPermission(context)) }
    var pairedDevices by remember {
        mutableStateOf(
            if (hasBtPerm) BluetoothThermalPrinter.listPairedPrinters(context) else emptyList(),
        )
    }

    val btPermLauncher =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
            val granted = results.values.all { it }
            hasBtPerm = BluetoothThermalPrinter.hasBluetoothPermission(context) || granted
            if (hasBtPerm) {
                pairedDevices = BluetoothThermalPrinter.listPairedPrinters(context)
            }
        }

    var draftConfig by remember(printerConfig) { mutableStateOf(printerConfig) }
    var showKioskPinBox by remember { mutableStateOf(false) }
    var kioskPin by remember { mutableStateOf("") }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colorScheme.surfaceContainerLowest,
    ) {
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(
                text = "Pengaturan Terminal & Printer",
                style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                color = colorScheme.onSurface,
            )

            // 1. Printer Thermal Section
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Printer Thermal Bluetooth",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.onSurface,
                    )
                    OutlinedButton(
                        onClick = {
                            if (!hasBtPerm && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                btPermLauncher.launch(
                                    arrayOf(
                                        Manifest.permission.BLUETOOTH_CONNECT,
                                        Manifest.permission.BLUETOOTH_SCAN,
                                    ),
                                )
                            } else {
                                pairedDevices = BluetoothThermalPrinter.listPairedPrinters(context)
                            }
                        },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                    ) {
                        Text(if (hasBtPerm) "Muat Ulang" else "Izinkan Bluetooth", style = MaterialTheme.typography.labelMedium)
                    }
                }

                if (!hasBtPerm) {
                    Text(
                        text = "Izin Bluetooth diperlukan untuk mendeteksi dan mencetak ke printer thermal.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colorScheme.error,
                    )
                } else if (pairedDevices.isEmpty()) {
                    Text(
                        text = "Belum ada printer Bluetooth terpasang (paired). Hubungkan printer di Pengaturan Bluetooth Android lalu ketuk Muat Ulang.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colorScheme.onSurfaceVariant,
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        pairedDevices.forEach { device: PairedPrinterDevice ->
                            val selected = draftConfig.macAddress == device.macAddress
                            Surface(
                                onClick = {
                                    draftConfig =
                                        draftConfig.copy(
                                            macAddress = device.macAddress,
                                            name = device.name,
                                        )
                                    onSavePrinterConfig(draftConfig)
                                },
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
                                    Column {
                                        Text(
                                            text = device.name,
                                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold),
                                            color = if (selected) colorScheme.onPrimaryContainer else colorScheme.onSurface,
                                        )
                                        Text(
                                            text = device.macAddress,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (selected) colorScheme.onPrimaryContainer else colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    Text(
                                        text = if (selected) "Aktif" else "Pilih",
                                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                        color = if (selected) colorScheme.primary else colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }
                }

                // Paper size + Auto-print
                Row(
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    listOf(58 to "Kertas 58mm", 80 to "Kertas 80mm").forEach { (widthMm, label) ->
                        val selected = draftConfig.paperWidthMm == widthMm
                        Surface(
                            onClick = {
                                draftConfig = draftConfig.copy(paperWidthMm = widthMm)
                                onSavePrinterConfig(draftConfig)
                            },
                            shape = MaterialTheme.shapes.medium,
                            color = if (selected) colorScheme.primary else colorScheme.surfaceContainerLow,
                            contentColor = if (selected) colorScheme.onPrimary else colorScheme.onSurface,
                            border = if (selected) null else BorderStroke(1.dp, colorScheme.outlineVariant),
                            modifier = Modifier.weight(1f).height(44.dp),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(label, style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold))
                            }
                        }
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Cetak struk otomatis setelah bayar",
                        style = MaterialTheme.typography.bodyMedium,
                        color = colorScheme.onSurface,
                    )
                    Switch(
                        checked = draftConfig.autoPrintOnCheckout,
                        onCheckedChange = { checked ->
                            draftConfig = draftConfig.copy(autoPrintOnCheckout = checked)
                            onSavePrinterConfig(draftConfig)
                        },
                    )
                }

                OutlinedButton(
                    onClick = { onTestPrint(draftConfig) },
                    enabled = !isPrinting && draftConfig.macAddress.isNotBlank(),
                    modifier = Modifier.fillMaxWidth().height(46.dp),
                ) {
                    Text(if (isPrinting) "Mencetak..." else "Cetak Uji Coba Printer")
                }
            }

            HorizontalDivider(color = colorScheme.outlineVariant)

            // 2. Device & Sync Status
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "Sinkronisasi & Info Perangkat",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    color = colorScheme.onSurface,
                )
                Text(
                    text = "Device ID: ${deviceId.ifBlank { "-" }} • Master Data v$masterDataVersion • Outbox antrean: $unsyncedOutboxCount",
                    style = MaterialTheme.typography.bodySmall,
                    color = colorScheme.onSurfaceVariant,
                )
                OutlinedButton(
                    onClick = onManualSync,
                    enabled = !isSyncingManual,
                    modifier = Modifier.fillMaxWidth().height(46.dp),
                ) {
                    Text(if (isSyncingManual) "Menyinkronkan..." else "Sinkronkan Master Data & Antrean")
                }
            }

            HorizontalDivider(color = colorScheme.outlineVariant)

            // 3. Shift & Kiosk Security
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Shift & Keamanan Kiosk",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    color = colorScheme.onSurface,
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    OutlinedButton(
                        onClick = {
                            onDismiss()
                            onOpenCloseShift()
                        },
                        modifier = Modifier.weight(1f).height(46.dp),
                    ) {
                        Text("Tutup Shift")
                    }
                    OutlinedButton(
                        onClick = { showKioskPinBox = !showKioskPinBox },
                        modifier = Modifier.weight(1f).height(46.dp),
                    ) {
                        Text("Keluar Mode Kiosk")
                    }
                }

                if (showKioskPinBox) {
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.padding(14.dp),
                        ) {
                            Text(
                                text = "Masukkan PIN Kiosk / Supervisor (4-6 digit) untuk keluar aplikasi:",
                                style = MaterialTheme.typography.bodySmall,
                                color = colorScheme.onSurfaceVariant,
                            )
                            Surface(
                                shape = MaterialTheme.shapes.medium,
                                color = colorScheme.surface,
                                border = BorderStroke(1.dp, colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth().height(48.dp),
                            ) {
                                Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.padding(horizontal = 12.dp)) {
                                    BasicTextField(
                                        value = kioskPin,
                                        onValueChange = { kioskPin = it.filter(Char::isDigit).take(6) },
                                        singleLine = true,
                                        visualTransformation = PasswordVisualTransformation(),
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                                        textStyle = MaterialTheme.typography.titleMedium.copy(
                                            fontWeight = FontWeight.Bold,
                                            color = colorScheme.onSurface,
                                        ),
                                        cursorBrush = SolidColor(colorScheme.primary),
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                            }
                            PosPrimaryButton(
                                text = "Verifikasi & Keluar Aplikasi",
                                icon = PosIcons.VerifiedUser,
                                destructive = true,
                                enabled = kioskPin.length in 4..6,
                                onClick = {
                                    onAttemptKioskExit(kioskPin)
                                    kioskPin = ""
                                },
                                modifier = Modifier.fillMaxWidth().height(48.dp),
                            )
                        }
                    }
                }
            }
        }
    }
}
