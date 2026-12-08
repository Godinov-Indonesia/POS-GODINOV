package id.godinov.pos.data.network

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import id.godinov.pos.data.local.ReceiptConfigState
import id.godinov.pos.data.local.TerminalStorage
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.MalformedURLException
import java.net.URL
import java.util.Locale
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Downloads and caches the Pro merchant receipt logo as a normalized PNG in app-private `filesDir`
 * so both receipt previews and ESC/POS thermal printing work reliably offline.
 */
object ReceiptLogoCache {
    private const val LOGO_FILE_NAME = "receipt_logo_cache.png"
    private const val LOGO_TEMP_NAME = "receipt_logo_cache.tmp"
    private const val MAX_DOWNLOAD_BYTES = 2 * 1024 * 1024
    private const val MAX_CACHED_WIDTH_PX = 576

    fun getCachedLogoFile(context: Context): File? {
        val file = File(context.applicationContext.filesDir, LOGO_FILE_NAME)
        return file.takeIf { it.exists() && it.length() > 0L }
    }

    fun decodeCachedLogoBitmap(context: Context): Bitmap? {
        val file = getCachedLogoFile(context) ?: return null
        return try {
            BitmapFactory.decodeFile(file.absolutePath)
        } catch (_: IllegalArgumentException) {
            null
        }
    }

    suspend fun syncLogoIfNeeded(
        context: Context,
        config: ReceiptConfigState,
        storage: TerminalStorage,
        baseUrl: String = "",
    ): File? =
        withContext(Dispatchers.IO) {
            val appCtx = context.applicationContext
            val targetFile = File(appCtx.filesDir, LOGO_FILE_NAME)
            val cleanUrl = config.logoUrl?.trim().orEmpty()

            if (!config.isCustomEnabled || !config.showLogo || cleanUrl.isBlank()) {
                deleteSafely(targetFile)
                storage.saveCachedReceiptLogoUrl("")
                return@withContext null
            }

            val resolvedUrl = resolveLogoUrl(cleanUrl, baseUrl)
            val savedUrl = storage.getCachedReceiptLogoUrl()
            if (savedUrl == resolvedUrl && targetFile.exists() && targetFile.length() > 0L) {
                return@withContext targetFile
            }

            val downloaded = downloadAndNormalizePng(cleanUrl, appCtx.filesDir, baseUrl)
            if (downloaded != null) {
                if (targetFile.exists()) targetFile.delete()
                if (downloaded.renameTo(targetFile)) {
                    storage.saveCachedReceiptLogoUrl(resolvedUrl)
                    return@withContext targetFile
                }
                deleteSafely(downloaded)
            }

            targetFile.takeIf { it.exists() && it.length() > 0L }
        }

    private fun resolveLogoUrl(rawUrl: String, baseUrl: String): String {
        val trimmed = rawUrl.trim()
        return if (!trimmed.startsWith("http://", ignoreCase = true) &&
            !trimmed.startsWith("https://", ignoreCase = true) &&
            baseUrl.isNotBlank()
        ) {
            "${baseUrl.trimEnd('/')}/${trimmed.trimStart('/')}"
        } else {
            trimmed
        }
    }

    private fun downloadAndNormalizePng(rawUrl: String, filesDir: File, baseUrl: String = ""): File? {
        var conn: HttpURLConnection? = null
        try {
            val resolvedUrl = resolveLogoUrl(rawUrl, baseUrl)
            val parsedUrl = URL(resolvedUrl)
            val scheme = parsedUrl.protocol.lowercase(Locale.US)
            if (scheme != "http" && scheme != "https") return null

            conn =
                (parsedUrl.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 6_000
                    readTimeout = 10_000
                    instanceFollowRedirects = true
                }
            if (conn.responseCode !in 200..299) return null

            val bytes = readBoundedBytes(conn) ?: return null
            val bitmap = decodeScaledBitmap(bytes) ?: return null
            val tempFile = File(filesDir, LOGO_TEMP_NAME)
            return try {
                FileOutputStream(tempFile).use { fos ->
                    if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, fos)) {
                        deleteSafely(tempFile)
                        return null
                    }
                    fos.flush()
                }
                tempFile
            } catch (_: IOException) {
                deleteSafely(tempFile)
                null
            } finally {
                bitmap.recycle()
            }
        } catch (_: MalformedURLException) {
            return null
        } catch (_: IOException) {
            return null
        } catch (_: SecurityException) {
            return null
        } catch (_: IllegalArgumentException) {
            return null
        } finally {
            conn?.disconnect()
        }
    }

    private fun readBoundedBytes(conn: HttpURLConnection): ByteArray? {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(8192)
        var total = 0
        conn.inputStream.use { input ->
            while (true) {
                val read = input.read(buf)
                if (read <= 0) break
                total += read
                if (total > MAX_DOWNLOAD_BYTES) return null
                out.write(buf, 0, read)
            }
        }
        return out.toByteArray().takeIf { it.isNotEmpty() }
    }

    private fun decodeScaledBitmap(bytes: ByteArray): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

        var sample = 1
        while (bounds.outWidth / (sample * 2) >= MAX_CACHED_WIDTH_PX) {
            sample *= 2
        }
        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sample }
        val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts) ?: return null
        if (decoded.width <= MAX_CACHED_WIDTH_PX) return decoded

        val targetHeight = ((decoded.height.toDouble() / decoded.width) * MAX_CACHED_WIDTH_PX).roundToInt().coerceAtLeast(1)
        val scaled = Bitmap.createScaledBitmap(decoded, MAX_CACHED_WIDTH_PX, targetHeight, true)
        if (scaled !== decoded) decoded.recycle()
        return scaled
    }

    private fun deleteSafely(file: File) {
        if (file.exists()) {
            file.delete()
        }
    }
}
