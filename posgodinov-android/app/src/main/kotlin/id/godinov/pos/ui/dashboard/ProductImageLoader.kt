package id.godinov.pos.ui.dashboard

import android.graphics.BitmapFactory
import androidx.collection.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import id.godinov.pos.ui.icons.PosIcons
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val imageMemoryCache = LruCache<String, ImageBitmap>(120)

/**
 * Asynchronously loads an outlet product photo with in-memory [LruCache] and placeholder fallback.
 * Uses pure Kotlin coroutines and [BitmapFactory] on [Dispatchers.IO] without heavy third-party libs.
 */
@Composable
internal fun ProductAsyncImage(
    url: String?,
    contentDescription: String?,
    modifier: Modifier = Modifier,
) {
    val cleanUrl = url?.trim().orEmpty()
    var bitmap by remember(cleanUrl) { mutableStateOf(imageMemoryCache[cleanUrl]) }

    LaunchedEffect(cleanUrl) {
        if (cleanUrl.isBlank() || bitmap != null) return@LaunchedEffect
        val loaded =
            withContext(Dispatchers.IO) {
                var conn: HttpURLConnection? = null
                try {
                    conn = (URL(cleanUrl).openConnection() as HttpURLConnection).apply {
                        connectTimeout = 4000
                        readTimeout = 6000
                        instanceFollowRedirects = true
                    }
                    if (conn.responseCode in 200..299) {
                        conn.inputStream.use { stream ->
                            BitmapFactory.decodeStream(stream)?.asImageBitmap()
                        }
                    } else {
                        null
                    }
                } catch (_: IOException) {
                    null
                } catch (_: SecurityException) {
                    null
                } finally {
                    conn?.disconnect()
                }
            }
        if (loaded != null) {
            imageMemoryCache.put(cleanUrl, loaded)
            bitmap = loaded
        }
    }

    val currentBitmap = bitmap
    if (currentBitmap != null) {
        Image(
            bitmap = currentBitmap,
            contentDescription = contentDescription,
            contentScale = ContentScale.Crop,
            modifier = modifier,
        )
    } else {
        Box(
            contentAlignment = Alignment.Center,
            modifier = modifier.background(MaterialTheme.colorScheme.surfaceContainerHigh),
        ) {
            Icon(
                imageVector = PosIcons.Storefront,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.outline,
                modifier = Modifier.size(24.dp),
            )
        }
    }
}
