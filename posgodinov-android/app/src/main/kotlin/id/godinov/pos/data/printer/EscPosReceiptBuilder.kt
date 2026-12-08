package id.godinov.pos.data.printer

import android.graphics.Bitmap
import id.godinov.pos.data.local.ReceiptConfigState
import id.godinov.pos.data.local.ReceiptHeaderAlignment
import id.godinov.pos.data.local.ReceiptSeparatorStyle
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

data class ReceiptLineData(
    val productName: String,
    val quantity: Int,
    val unitPriceRupiah: Long,
    val discountRupiah: Long = 0L,
    val lineTotalRupiah: Long = (unitPriceRupiah * quantity - discountRupiah).coerceAtLeast(0L),
    val note: String = "",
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
        receiptConfig: ReceiptConfigState = ReceiptConfigState(),
        outletAddress: String = "",
        proLogoBitmap: Bitmap? = null,
        watermarkBitmap: Bitmap? = null,
    ): ByteArray =
        buildTransactionReceiptBytes(data, paperWidthMm, fontDensity, copies, receiptConfig, outletAddress, proLogoBitmap, watermarkBitmap)

    fun buildTransactionReceiptBytes(
        data: ReceiptPrintData,
        paperWidthMm: Int = 58,
        fontDensity: String = "STANDARD",
        copies: Int = 1,
        receiptConfig: ReceiptConfigState = ReceiptConfigState(),
        outletAddress: String = "",
        proLogoBitmap: Bitmap? = null,
        watermarkBitmap: Bitmap? = null,
    ): ByteArray {
        val baseCols = if (paperWidthMm >= 80) 48 else 32
        val cols = if (fontDensity == "COMPACT") baseCols + 10 else baseCols
        val out = ByteArrayOutputStream()
        val w = EscPosWriter(out, cols)
        val totalCopies = copies.coerceIn(1, 5)
        val showWatermark = receiptConfig.showWatermark || !receiptConfig.isCustomEnabled

        repeat(totalCopies) { copyIdx ->
            w.raw(0x1B, 0x40, 0x1B, 0x4D, if (fontDensity == "COMPACT") 0x01 else 0x00)
            if (receiptConfig.isCustomEnabled && receiptConfig.showLogo && proLogoBitmap != null) {
                w.alignCenter()
                writeRasterBitmap(out, proLogoBitmap, if (paperWidthMm >= 80) 576 else 384)
                w.line("")
            }
            if (receiptConfig.headerAlignment == ReceiptHeaderAlignment.LEFT) w.alignLeft() else w.alignCenter()
            val titleText = receiptConfig.headerTitle.ifBlank { data.outletName.ifBlank { data.businessName }.ifBlank { "Outlet" } }
            val subtitleText = receiptConfig.headerSubtitle.ifBlank {
                if (receiptConfig.headerTitle.isBlank() && data.businessName.isNotBlank() && data.businessName != data.outletName) data.businessName else ""
            }
            w.bold(true); w.size(doubleHeight = true, doubleWidth = false); w.wrapped(titleText)
            w.size(doubleHeight = false, doubleWidth = false); w.bold(false)
            if (subtitleText.isNotBlank()) w.wrapped(subtitleText)
            if (receiptConfig.showAddress && outletAddress.isNotBlank()) w.wrapped(outletAddress)
            if (receiptConfig.phoneOverride.isNotBlank()) w.wrapped("Telp: ${receiptConfig.phoneOverride}")
            if (receiptConfig.headerNote.isNotBlank()) w.wrapped(receiptConfig.headerNote)
            if (data.reprintNumber > 0) {
                w.bold(true); w.line("*** CETAK ULANG (#${data.reprintNumber}) ***")
            } else if (totalCopies > 1 && copyIdx > 0) {
                w.bold(true); w.line("--- SALINAN #${copyIdx + 1} ---")
            }
            w.bold(false); w.alignLeft(); w.hr(receiptConfig.separatorStyle)

            w.kv("No", data.shortCode); w.kv("Waktu", formatDateTime(data.issuedAtMs))
            if (receiptConfig.showCashier && data.cashierName.isNotBlank()) w.kv("Kasir", data.cashierName)
            if (receiptConfig.showCustomer && data.customerName.isNotBlank() && data.customerName != "Umum") w.kv("Pelanggan", data.customerName)
            w.hr(receiptConfig.separatorStyle)

            for (item in data.lines) {
                if (fontDensity == "LARGE") w.size(doubleHeight = true, doubleWidth = false)
                w.line(item.productName)
                if (fontDensity == "LARGE") w.size(doubleHeight = false, doubleWidth = false)
                w.kv("  ${item.quantity} x ${formatMoney(item.unitPriceRupiah)}", formatMoney(item.lineTotalRupiah))
                if (receiptConfig.showItemNotes && item.note.isNotBlank()) w.wrapped("  Catatan: ${item.note}")
                if (receiptConfig.showDiscountBreakdown && item.discountRupiah > 0L) w.kv("  Diskon item", "-${formatMoney(item.discountRupiah)}")
            }
            w.hr(receiptConfig.separatorStyle)

            if (receiptConfig.showDiscountBreakdown) {
                if (data.discountRupiah > 0L) {
                    w.kv("Subtotal", formatMoney(data.subtotalRupiah))
                    w.kv("Diskon", "-${formatMoney(data.discountRupiah)}")
                }
                for (promoNote in data.promoNotes) w.wrapped("* $promoNote")
            }

            w.bold(true); w.size(doubleHeight = true, doubleWidth = false); w.kv("TOTAL", formatMoney(data.totalRupiah))
            w.size(doubleHeight = false, doubleWidth = false); w.bold(false)

            if (receiptConfig.showPaymentDetail) {
                if (data.paymentSummary.equals("CASH", ignoreCase = true)) {
                    w.kv("TUNAI", formatMoney(data.cashReceivedRupiah)); w.kv("KEMBALI", formatMoney(data.changeRupiah))
                } else {
                    w.kv("METODE", humanizeReceiptCode(data.paymentSummary))
                }
            }

            w.alignCenter()
            w.line(""); w.wrapped(receiptConfig.footerText.ifBlank { ReceiptConfigState.DEFAULT_FOOTER_TEXT })
            if (receiptConfig.showQrCode) {
                w.line(""); writeQrCode(out, data.transactionId); w.line(data.shortCode.ifBlank { data.transactionId })
            }

            if (showWatermark) {
                w.line("")
                if (watermarkBitmap != null) writeRasterBitmap(out, watermarkBitmap, if (paperWidthMm >= 80) 220 else 180)
                w.line("Powered by Godinov POS")
            }

            w.line(""); w.line(""); w.raw(0x1D, 0x56, 0x42, 0x00)
            if (copyIdx == 0 && data.openCashDrawer && data.reprintNumber == 0) w.raw(0x1B, 0x70, 0x00, 0x19, 0xFA)
        }
        return out.toByteArray()
    }

    fun buildTestPrintBytes(
        outletName: String,
        deviceId: String,
        paperWidthMm: Int = 58,
        printerLabel: String = "",
        watermarkBitmap: Bitmap? = null,
        receiptConfig: ReceiptConfigState = ReceiptConfigState(),
        outletAddress: String = "",
        proLogoBitmap: Bitmap? = null,
    ): ByteArray {
        val cols = if (paperWidthMm >= 80) 48 else 32
        val out = ByteArrayOutputStream()
        val w = EscPosWriter(out, cols)
        val showWatermark = receiptConfig.showWatermark || !receiptConfig.isCustomEnabled
        w.raw(0x1B, 0x40)
        if (receiptConfig.isCustomEnabled && receiptConfig.showLogo && proLogoBitmap != null) {
            w.alignCenter(); writeRasterBitmap(out, proLogoBitmap, if (paperWidthMm >= 80) 576 else 384); w.line("")
        }
        if (receiptConfig.headerAlignment == ReceiptHeaderAlignment.LEFT) w.alignLeft() else w.alignCenter()
        val titleText = receiptConfig.headerTitle.ifBlank { outletName.ifBlank { "Outlet" } }
        w.bold(true); w.wrapped(titleText); w.bold(false)
        if (receiptConfig.headerSubtitle.isNotBlank()) w.wrapped(receiptConfig.headerSubtitle)
        if (receiptConfig.showAddress && outletAddress.isNotBlank()) w.wrapped(outletAddress)
        if (receiptConfig.phoneOverride.isNotBlank()) w.wrapped("Telp: ${receiptConfig.phoneOverride}")
        w.line("UJI CETAK PRINTER THERMAL"); w.hr(receiptConfig.separatorStyle); w.alignLeft()
        if (printerLabel.isNotBlank()) w.line("Printer      : $printerLabel")
        w.line("Lebar kertas : ${paperWidthMm}mm ($cols kolom)")
        w.line("Device ID    : ${deviceId.take(16)}")
        w.line("Waktu        : ${formatDateTime(System.currentTimeMillis())}")
        w.hr(receiptConfig.separatorStyle); w.alignCenter()
        w.wrapped(receiptConfig.footerText.ifBlank { ReceiptConfigState.DEFAULT_FOOTER_TEXT })
        if (showWatermark) {
            w.line("")
            if (watermarkBitmap != null) writeRasterBitmap(out, watermarkBitmap, if (paperWidthMm >= 80) 220 else 180)
            w.line("Powered by Godinov POS")
        }
        w.line(""); w.line(""); w.raw(0x1D, 0x56, 0x42, 0x00)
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
        val w = EscPosWriter(out, cols)
        repeat(copies.coerceIn(1, 5)) { copyIdx ->
            w.raw(0x1B, 0x40, 0x1B, 0x4D, if (fontDensity == "COMPACT") 0x01 else 0x00)
            w.alignCenter(); w.bold(true); w.size(doubleHeight = true, doubleWidth = false)
            w.line("*** ORDER DAPUR ***")
            if (copyIdx > 0) w.line("(SALINAN #${copyIdx + 1})")
            w.size(doubleHeight = false, doubleWidth = false); w.bold(false); w.alignLeft()
            if (outletName.isNotBlank()) w.line(outletName)
            w.line("No     : $shortCode"); w.line("Waktu  : ${formatDateTime(issuedAtMs)}")
            if (cashierName.isNotBlank()) w.line("Kasir  : $cashierName")
            if (customerName.isNotBlank() && customerName != "Umum") w.line("Tujuan : $customerName")
            w.hr(ReceiptSeparatorStyle.DASHED); w.bold(true); w.size(doubleHeight = true, doubleWidth = false)
            for (item in lines) w.line("${item.quantity}x ${item.productName}")
            w.size(doubleHeight = false, doubleWidth = false); w.bold(false); w.hr(ReceiptSeparatorStyle.DASHED)
            w.line(""); w.line(""); w.raw(0x1D, 0x56, 0x42, 0x00)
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
        val w = EscPosWriter(out, cols)
        w.raw(0x1B, 0x40); w.alignCenter(); w.bold(true); w.line(outletName.ifBlank { "Outlet" }); w.line("*** STRUK RETUR BARANG ***")
        w.bold(false); w.alignLeft(); w.hr(ReceiptSeparatorStyle.DASHED)
        w.kv("No Retur", shortCode); w.kv("Ref Struk", originalShortCode); w.kv("Waktu", formatDateTime(System.currentTimeMillis()))
        w.kv("Kasir", cashierName); w.kv("Alasan", humanizeReceiptCode(reasonCode)); w.hr(ReceiptSeparatorStyle.DASHED)
        for (item in lines) {
            w.line(item.productName); w.kv("  -${item.quantity} x ${formatMoney(item.unitPriceRupiah)}", "-${formatMoney(item.lineTotalRupiah)}")
        }
        w.hr(ReceiptSeparatorStyle.DASHED); w.bold(true); w.kv("TOTAL REFUND", "-${formatMoney(totalRefundRupiah)}"); w.bold(false)
        w.kv("METODE", humanizeReceiptCode(refundMethod)); w.alignCenter(); w.line(""); writeQrCode(out, returnId); w.line(returnId); w.line(""); w.line("")
        w.raw(0x1D, 0x56, 0x42, 0x00)
        if (refundMethod == "CASH") w.raw(0x1B, 0x70, 0x00, 0x19, 0xFA)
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
        val w = EscPosWriter(out, cols)
        w.raw(0x1B, 0x40); w.alignCenter(); w.bold(true); w.line(outletName.ifBlank { "Outlet" }); w.line("*** SLIP WASTE / BUANG ***")
        w.bold(false); w.alignLeft(); w.hr(ReceiptSeparatorStyle.DASHED)
        w.line("Kasir  : $cashierName"); w.line("Alasan : ${humanizeReceiptCode(reasonCode)}"); w.line("Waktu  : ${formatDateTime(System.currentTimeMillis())}")
        w.hr(ReceiptSeparatorStyle.DASHED)
        for ((name, qty) in items) w.line("${qty}x $name")
        w.hr(ReceiptSeparatorStyle.DASHED); w.line("TOTAL NILAI TAGIHAN : Rp 0"); w.line(""); w.line(""); w.raw(0x1D, 0x56, 0x42, 0x00)
        return out.toByteArray()
    }

    fun buildQrisPaymentSlipBytes(
        outletName: String,
        amountRupiah: Long,
        provider: String,
        qrPayload: String,
        qrBitmap: Bitmap? = null,
        paperWidthChars: Int = 32,
    ): ByteArray {
        val cols = paperWidthChars.coerceIn(24, 64)
        val out = ByteArrayOutputStream()
        val w = EscPosWriter(out, cols)
        w.raw(0x1B, 0x40); w.alignCenter(); w.bold(true); w.size(doubleHeight = true, doubleWidth = false)
        w.wrapped(outletName.ifBlank { "GODINOV POS" })
        w.size(doubleHeight = false, doubleWidth = false); w.line("PEMBAYARAN QRIS"); w.bold(false)
        if (provider.isNotBlank()) w.line("Provider: ${provider.uppercase(Locale.US)}")
        w.hr(ReceiptSeparatorStyle.DASHED)
        w.bold(true); w.size(doubleHeight = true, doubleWidth = false); w.line(formatMoney(amountRupiah))
        w.size(doubleHeight = false, doubleWidth = false); w.bold(false); w.line("")
        if (qrBitmap != null) {
            writeRasterBitmap(out, qrBitmap, if (cols >= 42) 384 else 288)
        } else if (qrPayload.isNotBlank()) {
            writeQrCode(out, qrPayload)
        }
        w.line(""); w.wrapped("Scan QRIS dengan e-Wallet atau Mobile Banking Anda.")
        w.line("Waktu: ${formatDateTime(System.currentTimeMillis())}")
        w.hr(ReceiptSeparatorStyle.DASHED); w.line(""); w.line(""); w.raw(0x1D, 0x56, 0x42, 0x00)
        return out.toByteArray()
    }

    /** Scales bitmap cleanly onto white paper, thresholds luminance, and writes ESC/POS GS v 0. */
    fun writeRasterBitmap(out: ByteArrayOutputStream, bitmap: Bitmap, maxWidthPx: Int) {
        val cappedWidth = (maxWidthPx / 8) * 8
        if (cappedWidth < 8 || bitmap.width <= 0 || bitmap.height <= 0) return

        val scale = minOf(1.0, cappedWidth.toDouble() / bitmap.width, 576.0 / bitmap.height)
        val scaledW = (bitmap.width * scale).roundToInt().coerceIn(1, cappedWidth)
        val scaledH = (bitmap.height * scale).roundToInt().coerceIn(1, 576)
        val scaled = if (scaledW != bitmap.width || scaledH != bitmap.height) Bitmap.createScaledBitmap(bitmap, scaledW, scaledH, true) else bitmap
        try {
            val pixels = IntArray(scaledW * scaledH)
            scaled.getPixels(pixels, 0, scaledW, 0, 0, scaledW, scaledH)
            val widthBytes = (scaledW + 7) / 8
            val raster = ByteArray(widthBytes * scaledH)
            for (y in 0 until scaledH) {
                val rowPix = y * scaledW
                val rowOut = y * widthBytes
                for (x in 0 until scaledW) {
                    val argb = pixels[rowPix + x]
                    val a = (argb ushr 24) and 0xFF
                    val r = (((argb ushr 16) and 0xFF) * a + 255 * (255 - a)) / 255
                    val g = (((argb ushr 8) and 0xFF) * a + 255 * (255 - a)) / 255
                    val b = ((argb and 0xFF) * a + 255 * (255 - a)) / 255
                    if ((299 * r + 587 * g + 114 * b) / 1000 < 160) {
                        val idx = rowOut + (x ushr 3)
                        raster[idx] = (raster[idx].toInt() or (1 shl (7 - (x and 7)))).toByte()
                    }
                }
            }
            out.write(byteArrayOf(0x1D, 0x76, 0x30, 0x00, (widthBytes and 0xFF).toByte(), ((widthBytes shr 8) and 0xFF).toByte(), (scaledH and 0xFF).toByte(), ((scaledH shr 8) and 0xFF).toByte()))
            out.write(raster)
        } catch (_: IOException) {
            // Non-fatal raster write failure; keep text receipt bytes intact.
        } finally {
            if (scaled !== bitmap) scaled.recycle()
        }
    }

    private fun writeQrCode(out: ByteArrayOutputStream, data: String) {
        val dataBytes = sanitizeAscii(data).toByteArray(Charsets.US_ASCII)
        if (dataBytes.isEmpty() || dataBytes.size > 512) return
        val moduleSize: Byte = if (dataBytes.size > 120) 0x03 else 0x04
        val len = dataBytes.size + 3
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00))
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, moduleSize))
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x30))
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, (len and 0xFF).toByte(), ((len shr 8) and 0xFF).toByte(), 0x31, 0x50, 0x30))
        out.write(dataBytes)
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30))
    }

    private class EscPosWriter(private val out: ByteArrayOutputStream, private val cols: Int) {
        fun raw(vararg bytes: Int) { for (b in bytes) out.write(b) }
        fun alignLeft() = raw(0x1B, 0x61, 0x00)
        fun alignCenter() = raw(0x1B, 0x61, 0x01)
        fun bold(on: Boolean) = raw(0x1B, 0x45, if (on) 0x01 else 0x00)
        fun size(doubleHeight: Boolean, doubleWidth: Boolean) =
            raw(0x1D, 0x21, (if (doubleHeight) 0x01 else 0x00) or (if (doubleWidth) 0x10 else 0x00))

        fun line(text: String) { out.write(sanitizeAscii(text).toByteArray(Charsets.US_ASCII)); out.write('\n'.code) }

        fun wrapped(text: String) {
            for (rawLine in text.split('\n')) {
                val clean = sanitizeAscii(rawLine.trim())
                if (clean.isEmpty()) continue
                var start = 0
                while (start < clean.length) {
                    val end = minOf(start + cols, clean.length)
                    val cut = if (end < clean.length) clean.lastIndexOf(' ', end).let { if (it > start) it else end } else end
                    line(clean.substring(start, cut).trim())
                    start = if (cut < clean.length && clean[cut] == ' ') cut + 1 else cut
                }
            }
        }

        fun hr(style: ReceiptSeparatorStyle) {
            when (style) {
                ReceiptSeparatorStyle.DASHED -> line("-".repeat(cols))
                ReceiptSeparatorStyle.DOTTED -> line(".".repeat(cols))
                ReceiptSeparatorStyle.EQUALS -> line("=".repeat(cols))
                ReceiptSeparatorStyle.CLEAN -> line("")
            }
        }

        fun kv(key: String, value: String) {
            val ck = sanitizeAscii(key)
            val cv = sanitizeAscii(value)
            line(ck + " ".repeat((cols - ck.length - cv.length).coerceAtLeast(1)) + cv)
        }
    }

    private fun sanitizeAscii(input: String): String =
        input.replace('\n', ' ').replace('\r', ' ').map { ch -> if (ch.code in 32..126) ch else '?' }.joinToString("")

    private fun formatMoney(amount: Long): String =
        "Rp " + NumberFormat.getIntegerInstance(ID_LOCALE).format(amount.coerceAtLeast(0L))

    private fun humanizeReceiptCode(raw: String): String =
        when (raw.trim().uppercase(Locale.US)) {
            "CASH" -> "Tunai"
            "DEBIT", "CARD", "EDC" -> "Debit / EDC"
            "QRIS" -> "QRIS"
            "TRANSFER", "BANK_TRANSFER" -> "Transfer Bank"
            "QRIS_REVERSAL" -> "QRIS Reversal"
            "CARD_REVERSAL" -> "Kartu Reversal"
            "EXCHANGE" -> "Tukar Barang"
            "CASHIER_MISTAKE" -> "Kesalahan Input Kasir"
            "CUSTOMER_CANCEL", "CUSTOMER_REQUEST", "CUSTOMER_CHANGED_MIND" -> "Permintaan Pelanggan"
            "WRONG_ORDER", "WRONG_ITEM" -> "Salah Input Pesanan"
            "DEFECTIVE", "DAMAGED" -> "Produk Rusak"
            "EXPIRED" -> "Kedaluwarsa"
            "SPILL", "SPILLAGE" -> "Tumpah / Gagal Buat"
            "CUSTOMER_DISSATISFIED" -> "Keluhan Pelanggan"
            "ITEM_UNAVAILABLE", "OUT_OF_STOCK" -> "Stok Kosong"
            "OTHER" -> "Lainnya"
            else -> raw.trim().replace('_', ' ')
        }

    private fun formatDateTime(epochMs: Long): String =
        SimpleDateFormat("dd/MM/yy HH:mm", Locale.getDefault()).format(Date(epochMs))
}
