package id.godinov.pos.data.printer

import java.io.ByteArrayOutputStream
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class ReceiptLineData(
    val productName: String,
    val quantity: Int,
    val unitPriceRupiah: Long,
    val discountRupiah: Long = 0L,
    val lineTotalRupiah: Long = (unitPriceRupiah * quantity - discountRupiah).coerceAtLeast(0L),
)

data class ReceiptPrintData(
    val transactionId: String,
    val shortCode: String,
    val businessName: String,
    val outletName: String,
    val cashierName: String,
    val customerName: String,
    val issuedAtMs: Long,
    val lines: List<ReceiptLineData>,
    val subtotalRupiah: Long,
    val discountRupiah: Long,
    val totalRupiah: Long,
    val paymentSummary: String,
    val cashReceivedRupiah: Long,
    val changeRupiah: Long,
    val openCashDrawer: Boolean,
    val promoNotes: List<String> = emptyList(),
    val reprintNumber: Int = 0,
)

/**
 * Pure ESC/POS byte renderer for 58mm (32-col) and 80mm (48-col) thermal printers.
 */
object EscPosReceiptBuilder {
    private val ID_LOCALE = Locale.forLanguageTag("id-ID")

    fun buildReceiptBytes(
        data: ReceiptPrintData,
        paperWidthMm: Int = 58,
        fontDensity: String = "STANDARD",
        copies: Int = 1,
    ): ByteArray {
        val baseCols = if (paperWidthMm >= 80) 48 else 32
        val cols = if (fontDensity == "COMPACT") baseCols + 10 else baseCols
        val out = ByteArrayOutputStream()

        fun writeRaw(vararg bytes: Int) {
            for (b in bytes) out.write(b)
        }

        fun alignLeft() = writeRaw(0x1B, 0x61, 0x00)
        fun alignCenter() = writeRaw(0x1B, 0x61, 0x01)
        fun bold(on: Boolean) = writeRaw(0x1B, 0x45, if (on) 0x01 else 0x00)
        fun size(doubleHeight: Boolean, doubleWidth: Boolean) {
            val flag = (if (doubleHeight) 0x01 else 0x00) or (if (doubleWidth) 0x10 else 0x00)
            writeRaw(0x1D, 0x21, flag)
        }

        fun line(text: String) {
            out.write(sanitizeAscii(text).toByteArray(Charsets.US_ASCII))
            out.write('\n'.code)
        }

        fun hr() = line("-".repeat(cols))

        fun kv(key: String, value: String) {
            val cleanK = sanitizeAscii(key)
            val cleanV = sanitizeAscii(value)
            val spaces = (cols - cleanK.length - cleanV.length).coerceAtLeast(1)
            line(cleanK + " ".repeat(spaces) + cleanV)
        }

        val totalCopies = copies.coerceIn(1, 5)
        repeat(totalCopies) { copyIdx ->
            writeRaw(0x1B, 0x40)
            writeRaw(0x1B, 0x4D, if (fontDensity == "COMPACT") 0x01 else 0x00)

            alignCenter()
            bold(true)
            size(doubleHeight = true, doubleWidth = false)
            line(data.outletName.ifBlank { data.businessName }.ifBlank { "GODINOV POS" })
            size(doubleHeight = false, doubleWidth = false)
            if (data.businessName.isNotBlank() && data.businessName != data.outletName) {
                bold(false)
                line(data.businessName)
            }
            if (data.reprintNumber > 0) {
                bold(true)
                line("*** CETAK ULANG (#${data.reprintNumber}) ***")
            } else if (totalCopies > 1 && copyIdx > 0) {
                bold(true)
                line("--- SALINAN #${copyIdx + 1} ---")
            }
            bold(false)
            alignLeft()
            hr()

            kv("No", data.shortCode)
            kv("Waktu", formatDateTime(data.issuedAtMs))
            if (data.cashierName.isNotBlank()) kv("Kasir", data.cashierName)
            if (data.customerName.isNotBlank() && data.customerName != "Umum") kv("Pelanggan", data.customerName)
            hr()

            for (item in data.lines) {
                if (fontDensity == "LARGE") size(doubleHeight = true, doubleWidth = false)
                line(item.productName)
                if (fontDensity == "LARGE") size(doubleHeight = false, doubleWidth = false)
                val left = "${item.quantity} x ${formatMoney(item.unitPriceRupiah)}"
                val right = formatMoney(item.lineTotalRupiah)
                kv("  $left", right)
                if (item.discountRupiah > 0L) {
                    kv("  Diskon item", "-${formatMoney(item.discountRupiah)}")
                }
            }
            hr()

            if (data.discountRupiah > 0L) {
                kv("Subtotal", formatMoney(data.subtotalRupiah))
                kv("Diskon", "-${formatMoney(data.discountRupiah)}")
            }
            for (promoNote in data.promoNotes) {
                line("* $promoNote")
            }

            bold(true)
            size(doubleHeight = true, doubleWidth = false)
            kv("TOTAL", formatMoney(data.totalRupiah))
            size(doubleHeight = false, doubleWidth = false)
            bold(false)

            if (data.paymentSummary == "CASH") {
                kv("TUNAI", formatMoney(data.cashReceivedRupiah))
                kv("KEMBALI", formatMoney(data.changeRupiah))
            } else {
                kv("METODE", data.paymentSummary)
            }

            alignCenter()
            line("")
            writeQrCode(out, data.transactionId)
            line(data.transactionId)
            line("")
            line("Terima kasih")
            line("")
            line("")

            writeRaw(0x1D, 0x56, 0x42, 0x00)
            if (copyIdx == 0 && data.openCashDrawer && data.reprintNumber == 0) {
                writeRaw(0x1B, 0x70, 0x00, 0x19, 0xFA)
            }
        }

        return out.toByteArray()
    }

    fun buildTestPrintBytes(
        outletName: String,
        deviceId: String,
        paperWidthMm: Int = 58,
        printerLabel: String = "",
    ): ByteArray {
        val cols = if (paperWidthMm >= 80) 48 else 32
        val out = ByteArrayOutputStream()
        out.write(byteArrayOf(0x1B, 0x40)) // Init
        out.write(byteArrayOf(0x1B, 0x61, 0x01)) // Center
        out.write(byteArrayOf(0x1B, 0x45, 0x01)) // Bold
        out.write("${sanitizeAscii(outletName.ifBlank { "GODINOV POS" })}\n".toByteArray(Charsets.US_ASCII))
        out.write(byteArrayOf(0x1B, 0x45, 0x00))
        out.write("UJI CETAK PRINTER THERMAL\n".toByteArray(Charsets.US_ASCII))
        out.write("${"-".repeat(cols)}\n".toByteArray(Charsets.US_ASCII))
        out.write(byteArrayOf(0x1B, 0x61, 0x00)) // Left
        if (printerLabel.isNotBlank()) {
            out.write("Printer      : ${sanitizeAscii(printerLabel)}\n".toByteArray(Charsets.US_ASCII))
        }
        out.write("Lebar kertas : ${paperWidthMm}mm ($cols kolom)\n".toByteArray(Charsets.US_ASCII))
        out.write("Device ID    : ${sanitizeAscii(deviceId.take(16))}\n".toByteArray(Charsets.US_ASCII))
        out.write("Waktu        : ${formatDateTime(System.currentTimeMillis())}\n".toByteArray(Charsets.US_ASCII))
        out.write("${"-".repeat(cols)}\n".toByteArray(Charsets.US_ASCII))
        out.write(byteArrayOf(0x1B, 0x61, 0x01))
        out.write("Printer siap digunakan.\n\n\n".toByteArray(Charsets.US_ASCII))
        out.write(byteArrayOf(0x1D, 0x56, 0x42, 0x00)) // Cut
        return out.toByteArray()
    }

    fun buildKitchenTicketBytes(
        shortCode: String,
        outletName: String,
        cashierName: String,
        customerName: String,
        issuedAtMs: Long,
        lines: List<ReceiptLineData>,
        paperWidthMm: Int = 80,
        fontDensity: String = "LARGE",
        copies: Int = 1,
    ): ByteArray {
        val cols = if (paperWidthMm >= 80) 48 else 32
        val out = ByteArrayOutputStream()
        fun line(t: String) {
            out.write(sanitizeAscii(t).toByteArray(Charsets.US_ASCII))
            out.write('\n'.code)
        }
        repeat(copies.coerceIn(1, 5)) { copyIdx ->
            out.write(byteArrayOf(0x1B, 0x40, 0x1B, 0x4D, if (fontDensity == "COMPACT") 0x01 else 0x00))
            out.write(byteArrayOf(0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01, 0x1D, 0x21, 0x01))
            line("*** ORDER DAPUR ***")
            if (copyIdx > 0) line("(SALINAN #${copyIdx + 1})")
            out.write(byteArrayOf(0x1D, 0x21, 0x00, 0x1B, 0x45, 0x00, 0x1B, 0x61, 0x00))
            if (outletName.isNotBlank()) line(outletName)
            line("No     : $shortCode")
            line("Waktu  : ${formatDateTime(issuedAtMs)}")
            if (cashierName.isNotBlank()) line("Kasir  : $cashierName")
            if (customerName.isNotBlank() && customerName != "Umum") line("Tujuan : $customerName")
            line("-".repeat(cols))
            out.write(byteArrayOf(0x1B, 0x45, 0x01, 0x1D, 0x21, 0x01))
            for (item in lines) {
                line("${item.quantity}x ${item.productName}")
            }
            out.write(byteArrayOf(0x1D, 0x21, 0x00, 0x1B, 0x45, 0x00))
            line("-".repeat(cols))
            line("\n\n")
            out.write(byteArrayOf(0x1D, 0x56, 0x42, 0x00))
        }
        return out.toByteArray()
    }

    fun buildCashDrawerPulseBytes(): ByteArray = byteArrayOf(0x1B, 0x70, 0x00, 0x19, 0xFA.toByte())

    fun buildReturnReceiptBytes(
        returnId: String,
        shortCode: String,
        originalShortCode: String,
        outletName: String,
        cashierName: String,
        refundMethod: String,
        reasonCode: String,
        lines: List<ReceiptLineData>,
        totalRefundRupiah: Long,
        paperWidthMm: Int = 58,
    ): ByteArray {
        val cols = if (paperWidthMm >= 80) 48 else 32
        val out = ByteArrayOutputStream()
        fun line(t: String) {
            out.write(sanitizeAscii(t).toByteArray(Charsets.US_ASCII))
            out.write('\n'.code)
        }
        fun kv(k: String, v: String) {
            val ck = sanitizeAscii(k)
            val cv = sanitizeAscii(v)
            val spaces = (cols - ck.length - cv.length).coerceAtLeast(1)
            line(ck + " ".repeat(spaces) + cv)
        }
        out.write(byteArrayOf(0x1B, 0x40, 0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01))
        line(outletName.ifBlank { "GODINOV POS" })
        line("*** STRUK RETUR BARANG ***")
        out.write(byteArrayOf(0x1B, 0x45, 0x00, 0x1B, 0x61, 0x00))
        line("-".repeat(cols))
        kv("No Retur", shortCode)
        kv("Ref Struk", originalShortCode)
        kv("Waktu", formatDateTime(System.currentTimeMillis()))
        kv("Kasir", cashierName)
        kv("Alasan", reasonCode)
        line("-".repeat(cols))
        for (item in lines) {
            line(item.productName)
            kv("  -${item.quantity} x ${formatMoney(item.unitPriceRupiah)}", "-${formatMoney(item.lineTotalRupiah)}")
        }
        line("-".repeat(cols))
        out.write(byteArrayOf(0x1B, 0x45, 0x01))
        kv("TOTAL REFUND", "-${formatMoney(totalRefundRupiah)}")
        out.write(byteArrayOf(0x1B, 0x45, 0x00))
        kv("METODE", refundMethod)
        out.write(byteArrayOf(0x1B, 0x61, 0x01))
        line("")
        writeQrCode(out, returnId)
        line(returnId)
        line("\n\n")
        out.write(byteArrayOf(0x1D, 0x56, 0x42, 0x00))
        if (refundMethod == "CASH") {
            out.write(byteArrayOf(0x1B, 0x70, 0x00, 0x19, 0xFA.toByte()))
        }
        return out.toByteArray()
    }

    fun buildWasteSlipBytes(
        outletName: String,
        cashierName: String,
        reasonCode: String,
        items: List<Pair<String, Int>>,
        paperWidthMm: Int = 58,
    ): ByteArray {
        val cols = if (paperWidthMm >= 80) 48 else 32
        val out = ByteArrayOutputStream()
        fun line(t: String) {
            out.write(sanitizeAscii(t).toByteArray(Charsets.US_ASCII))
            out.write('\n'.code)
        }
        out.write(byteArrayOf(0x1B, 0x40, 0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01))
        line(outletName.ifBlank { "GODINOV POS" })
        line("*** SLIP WASTE / BUANG ***")
        out.write(byteArrayOf(0x1B, 0x45, 0x00, 0x1B, 0x61, 0x00))
        line("-".repeat(cols))
        line("Kasir  : ${sanitizeAscii(cashierName)}")
        line("Alasan : ${sanitizeAscii(reasonCode)}")
        line("Waktu  : ${formatDateTime(System.currentTimeMillis())}")
        line("-".repeat(cols))
        for ((name, qty) in items) {
            line("${qty}x ${sanitizeAscii(name)}")
        }
        line("-".repeat(cols))
        line("TOTAL NILAI TAGIHAN : Rp 0")
        line("\n\n")
        out.write(byteArrayOf(0x1D, 0x56, 0x42, 0x00))
        return out.toByteArray()
    }

    private fun writeQrCode(out: ByteArrayOutputStream, data: String) {
        val dataBytes = sanitizeAscii(data).toByteArray(Charsets.US_ASCII)
        if (dataBytes.isEmpty() || dataBytes.size > 200) return
        val len = dataBytes.size + 3
        val pL = len and 0xFF
        val pH = (len shr 8) and 0xFF
        // Model 2
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00))
        // Module size 4
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, 0x04))
        // Error correction L
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x30))
        // Store data
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, pL.toByte(), pH.toByte(), 0x31, 0x50, 0x30))
        out.write(dataBytes)
        // Print QR
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30))
    }

    private fun sanitizeAscii(input: String): String =
        input
            .replace('\n', ' ')
            .replace('\r', ' ')
            .map { ch -> if (ch.code in 32..126) ch else '?' }
            .joinToString("")

    private fun formatMoney(amount: Long): String =
        "Rp " + NumberFormat.getIntegerInstance(ID_LOCALE).format(amount.coerceAtLeast(0L))

    private fun formatDateTime(epochMs: Long): String =
        SimpleDateFormat("dd/MM/yy HH:mm", Locale.getDefault()).format(Date(epochMs))
}
