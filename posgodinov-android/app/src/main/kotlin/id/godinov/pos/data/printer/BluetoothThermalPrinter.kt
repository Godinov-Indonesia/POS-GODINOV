package id.godinov.pos.data.printer

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

data class PairedPrinterDevice(
    val name: String,
    val macAddress: String,
)

sealed interface PrinterResult {
    data object Success : PrinterResult
    data class Failure(val message: String) : PrinterResult
}

/**
 * Raw Bluetooth SPP (RFCOMM) thermal printer transport using Android platform APIs only.
 */
object BluetoothThermalPrinter {
    private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")

    fun hasBluetoothPermission(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.BLUETOOTH_CONNECT,
        ) == PackageManager.PERMISSION_GRANTED
    }

    @SuppressLint("MissingPermission")
    fun listPairedPrinters(context: Context): List<PairedPrinterDevice> {
        if (!hasBluetoothPermission(context)) return emptyList()
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager ?: return emptyList()
        val adapter = manager.adapter ?: return emptyList()
        if (!adapter.isEnabled) return emptyList()

        return adapter.bondedDevices
            .orEmpty()
            .map { device ->
                PairedPrinterDevice(
                    name = device.name?.takeIf { it.isNotBlank() } ?: "Printer Bluetooth",
                    macAddress = device.address,
                )
            }.sortedBy { it.name.lowercase() }
    }

    @SuppressLint("MissingPermission")
    suspend fun printBytes(
        context: Context,
        macAddress: String,
        bytes: ByteArray,
    ): PrinterResult =
        withContext(Dispatchers.IO) {
            if (macAddress.isBlank()) {
                return@withContext PrinterResult.Failure("Pilih printer Bluetooth terlebih dahulu di Pengaturan.")
            }
            if (!hasBluetoothPermission(context)) {
                return@withContext PrinterResult.Failure("Izin Bluetooth perangkat belum diberikan.")
            }
            val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
                ?: return@withContext PrinterResult.Failure("Layanan Bluetooth tidak tersedia di perangkat ini.")
            val adapter = manager.adapter
                ?: return@withContext PrinterResult.Failure("Adapter Bluetooth tidak ditemukan.")
            if (!adapter.isEnabled) {
                return@withContext PrinterResult.Failure("Aktifkan Bluetooth di perangkat terlebih dahulu.")
            }

            val device =
                try {
                    adapter.getRemoteDevice(macAddress)
                } catch (_: IllegalArgumentException) {
                    return@withContext PrinterResult.Failure("Alamat MAC printer tidak valid ($macAddress).")
                }

            var socket = try {
                device.createRfcommSocketToServiceRecord(SPP_UUID)
            } catch (e: IOException) {
                return@withContext PrinterResult.Failure("Gagal membuka soket printer: ${e.message}")
            } catch (e: SecurityException) {
                return@withContext PrinterResult.Failure("Izin Bluetooth ditolak: ${e.message}")
            }

            try {
                try {
                    if (adapter.isDiscovering) adapter.cancelDiscovery()
                } catch (_: SecurityException) {
                }

                socket.connect()
                val outStream = socket.outputStream
                var offset = 0
                val chunkSize = 512
                while (offset < bytes.size) {
                    val count = minOf(chunkSize, bytes.size - offset)
                    outStream.write(bytes, offset, count)
                    outStream.flush()
                    offset += count
                }
                PrinterResult.Success
            } catch (e: IOException) {
                PrinterResult.Failure("Koneksi printer gagal: pastikan printer menyala dan dalam jangkauan.")
            } catch (e: SecurityException) {
                PrinterResult.Failure("Izin koneksi printer ditolak: ${e.message}")
            } finally {
                try {
                    socket.close()
                } catch (_: IOException) {
                }
            }
        }
}
