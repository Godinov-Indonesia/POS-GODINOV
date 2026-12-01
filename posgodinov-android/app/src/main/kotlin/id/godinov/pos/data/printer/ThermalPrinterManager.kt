package id.godinov.pos.data.printer

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import id.godinov.pos.data.local.PrinterConnectionType
import id.godinov.pos.data.local.SavedPrinterProfile
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

data class DiscoveredHardwareDevice(
    val name: String,
    val connectionType: String,
    val address: String,
    val subtitle: String,
)

data class PrinterDispatchResult(
    val printerId: String,
    val printerName: String,
    val result: PrinterResult,
)

data class MultiPrintReport(
    val results: List<PrinterDispatchResult>,
) {
    val anySuccess: Boolean get() = results.any { it.result is PrinterResult.Success }
    val failures: List<PrinterDispatchResult> get() = results.filter { it.result is PrinterResult.Failure }
    val successCount: Int get() = results.count { it.result is PrinterResult.Success }
    val summaryErrorMessage: String
        get() =
            failures.joinToString("; ") { entry ->
                val msg = (entry.result as PrinterResult.Failure).message
                "${entry.printerName}: $msg"
            }
}

/**
 * Multi-printer dispatcher supporting concurrent USB OTG, LAN/Wi-Fi TCP:9100, and serialized
 * Bluetooth SPP thermal printers.
 */
object ThermalPrinterManager {
    private val bluetoothMutex = Mutex()
    private const val ACTION_USB_PERMISSION = "id.godinov.pos.USB_PERMISSION"
    private const val TCP_TIMEOUT_MS = 4000
    private const val USB_TIMEOUT_MS = 4000

    fun discoverDevices(context: Context): List<DiscoveredHardwareDevice> {
        val discovered = ArrayList<DiscoveredHardwareDevice>()
        val usbManager = context.getSystemService(Context.USB_SERVICE) as? UsbManager
        usbManager?.deviceList?.values?.forEach { dev ->
            if (isPrinterOrBulkOutUsb(dev)) {
                val vidPid = "%04x:%04x".format(Locale.US, dev.vendorId, dev.productId)
                val label = dev.productName?.takeIf { it.isNotBlank() } ?: "USB Printer ($vidPid)"
                discovered.add(
                    DiscoveredHardwareDevice(
                        name = label,
                        connectionType = PrinterConnectionType.USB,
                        address = vidPid,
                        subtitle = "USB OTG • ${dev.deviceName}",
                    ),
                )
            }
        }
        BluetoothThermalPrinter.listPairedPrinters(context).forEach { bt ->
            discovered.add(
                DiscoveredHardwareDevice(
                    name = bt.name,
                    connectionType = PrinterConnectionType.BLUETOOTH,
                    address = bt.macAddress,
                    subtitle = "Bluetooth • ${bt.macAddress}",
                ),
            )
        }
        return discovered
    }

    suspend fun printToSingle(
        context: Context,
        profile: SavedPrinterProfile,
        bytes: ByteArray,
    ): PrinterResult {
        if (profile.address.isBlank()) {
            return PrinterResult.Failure("Alamat/port printer ${profile.name.ifBlank { "terpilih" }} belum diisi.")
        }
        return when (profile.connectionType) {
            PrinterConnectionType.LAN,
            PrinterConnectionType.WIFI,
            -> printTcpSocket(profile.address, bytes)

            PrinterConnectionType.USB -> printUsbOtg(context, profile.address, bytes)

            else -> bluetoothMutex.withLock { BluetoothThermalPrinter.printBytes(context, profile.address, bytes) }
        }
    }

    suspend fun printToAllEnabled(
        context: Context,
        profiles: List<SavedPrinterProfile>,
        buildBytesForProfile: (SavedPrinterProfile) -> ByteArray?,
    ): MultiPrintReport {
        val targets = profiles.filter { it.isEnabled && it.address.isNotBlank() }
        if (targets.isEmpty()) return MultiPrintReport(emptyList())
        val appCtx = context.applicationContext
        val dispatched =
            coroutineScope {
                targets.map { profile ->
                    async(Dispatchers.IO) {
                        val payload = buildBytesForProfile(profile)
                        val res =
                            if (payload == null) {
                                PrinterResult.Success
                            } else {
                                printToSingle(appCtx, profile, payload)
                            }
                        PrinterDispatchResult(
                            printerId = profile.id,
                            printerName = profile.name.ifBlank { profile.address },
                            result = res,
                        )
                    }
                }.awaitAll()
            }
        return MultiPrintReport(dispatched)
    }

    suspend fun kickCashDrawer(
        context: Context,
        profile: SavedPrinterProfile,
    ): PrinterResult = printToSingle(context, profile, EscPosReceiptBuilder.buildCashDrawerPulseBytes())

    private suspend fun printTcpSocket(
        addressSpec: String,
        bytes: ByteArray,
    ): PrinterResult =
        withContext(Dispatchers.IO) {
            val trimmed = addressSpec.trim()
            val parts = trimmed.split(':')
            val host = parts.firstOrNull()?.trim().orEmpty()
            val port = parts.getOrNull(1)?.trim()?.toIntOrNull() ?: 9100
            if (host.isBlank() || port !in 1..65535) {
                return@withContext PrinterResult.Failure("Alamat IP:Port printer jaringan tidak valid ($addressSpec).")
            }

            val socket = Socket()
            try {
                socket.connect(InetSocketAddress(host, port), TCP_TIMEOUT_MS)
                socket.soTimeout = TCP_TIMEOUT_MS
                val out = socket.getOutputStream()
                var offset = 0
                val chunk = 1024
                while (offset < bytes.size) {
                    val count = minOf(chunk, bytes.size - offset)
                    out.write(bytes, offset, count)
                    offset += count
                }
                out.flush()
                PrinterResult.Success
            } catch (e: IOException) {
                PrinterResult.Failure("Gagal terhubung ke $host:$port (${e.message ?: "timeout"}).")
            } catch (e: IllegalArgumentException) {
                PrinterResult.Failure("Format alamat IP/port tidak valid: ${e.message}")
            } catch (e: SecurityException) {
                PrinterResult.Failure("Akses soket jaringan ditolak: ${e.message}")
            } finally {
                try {
                    socket.close()
                } catch (_: IOException) {
                }
            }
        }

    private suspend fun printUsbOtg(
        context: Context,
        addressSpec: String,
        bytes: ByteArray,
    ): PrinterResult =
        withContext(Dispatchers.IO) {
            val usbManager = context.getSystemService(Context.USB_SERVICE) as? UsbManager
                ?: return@withContext PrinterResult.Failure("Layanan USB Host tidak tersedia.")
            val device =
                findMatchingUsbDevice(usbManager, addressSpec)
                    ?: return@withContext PrinterResult.Failure("Printer USB ($addressSpec) tidak terdeteksi.")

            if (!usbManager.hasPermission(device)) {
                val permIntent = Intent(ACTION_USB_PERMISSION).setPackage(context.packageName)
                val pending = PendingIntent.getBroadcast(context, 0, permIntent, PendingIntent.FLAG_IMMUTABLE)
                try {
                    usbManager.requestPermission(device, pending)
                } catch (_: SecurityException) {
                }
                return@withContext PrinterResult.Failure("Izinkan akses USB OTG pada dialog Android lalu coba lagi.")
            }

            val pair = findBulkOutEndpoint(device)
                ?: return@withContext PrinterResult.Failure("Endpoint USB OTG tidak kompatibel dengan printer ESC/POS.")
            val connection = usbManager.openDevice(device)
                ?: return@withContext PrinterResult.Failure("Gagal membuka koneksi USB OTG ke printer.")

            try {
                if (!connection.claimInterface(pair.first, true)) {
                    return@withContext PrinterResult.Failure("Gagal mengklaim antarmuka USB printer.")
                }
                var offset = 0
                val chunkSize = pair.second.maxPacketSize.coerceAtLeast(64)
                while (offset < bytes.size) {
                    val count = minOf(chunkSize, bytes.size - offset)
                    val slice = bytes.copyOfRange(offset, offset + count)
                    val transferred = connection.bulkTransfer(pair.second, slice, count, USB_TIMEOUT_MS)
                    if (transferred < 0) {
                        return@withContext PrinterResult.Failure("Pengiriman data USB OTG gagal.")
                    }
                    offset += count
                }
                PrinterResult.Success
            } catch (e: SecurityException) {
                PrinterResult.Failure("Izin USB ditolak: ${e.message}")
            } finally {
                try {
                    connection.releaseInterface(pair.first)
                } catch (_: IllegalArgumentException) {
                }
                connection.close()
            }
        }

    private fun isPrinterOrBulkOutUsb(device: UsbDevice): Boolean =
        findBulkOutEndpoint(device) != null

    private fun findMatchingUsbDevice(usbManager: UsbManager, addressSpec: String): UsbDevice? {
        val needle = addressSpec.trim().lowercase(Locale.US)
        return usbManager.deviceList.values.firstOrNull { dev ->
            val vidPid = "%04x:%04x".format(Locale.US, dev.vendorId, dev.productId)
            vidPid == needle || dev.deviceName.equals(addressSpec.trim(), ignoreCase = true) || needle in dev.deviceName.lowercase(Locale.US)
        }
    }

    private fun findBulkOutEndpoint(device: UsbDevice): Pair<UsbInterface, UsbEndpoint>? {
        for (i in 0 until device.interfaceCount) {
            val intf = device.getInterface(i)
            val isPrinterClass = device.deviceClass == UsbConstants.USB_CLASS_PRINTER || intf.interfaceClass == UsbConstants.USB_CLASS_PRINTER
            var fallbackBulkOut: UsbEndpoint? = null
            for (j in 0 until intf.endpointCount) {
                val ep = intf.getEndpoint(j)
                if (ep.type == UsbConstants.USB_ENDPOINT_XFER_BULK && ep.direction == UsbConstants.USB_DIR_OUT) {
                    if (isPrinterClass) return intf to ep
                    fallbackBulkOut = fallbackBulkOut ?: ep
                }
            }
            if (fallbackBulkOut != null && intf.interfaceClass == UsbConstants.USB_CLASS_VENDOR_SPEC) {
                return intf to fallbackBulkOut
            }
        }
        return null
    }
}
