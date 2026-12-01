package id.godinov.pos.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarVisuals
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.theme.LocalGodinovColors
import kotlinx.coroutines.delay

class PosSnackbarVisuals(
    override val message: String,
    val isError: Boolean,
) : SnackbarVisuals {
    override val actionLabel: String? = null
    override val withDismissAction: Boolean = false
    override val duration: SnackbarDuration = SnackbarDuration.Indefinite
}

/** Replaces the visible message instead of queueing, so rapid taps never show stale feedback. */
suspend fun SnackbarHostState.showPosMessage(
    message: String,
    isError: Boolean = false,
) {
    currentSnackbarData?.dismiss()
    showSnackbar(PosSnackbarVisuals(message, isError))
}

@Composable
fun PosSnackbarHost(
    hostState: SnackbarHostState,
    modifier: Modifier = Modifier,
) {
    val currentData = hostState.currentSnackbarData
    LaunchedEffect(currentData) {
        if (currentData != null) {
            val isError = (currentData.visuals as? PosSnackbarVisuals)?.isError == true
            delay(if (isError) 3200L else 1800L)
            currentData.dismiss()
        }
    }

    SnackbarHost(hostState = hostState, modifier = modifier) { data ->
        val colorScheme = MaterialTheme.colorScheme
        val isError = (data.visuals as? PosSnackbarVisuals)?.isError == true
        val containerColor = if (isError) colorScheme.errorContainer else colorScheme.inverseSurface
        val contentColor = if (isError) colorScheme.onErrorContainer else colorScheme.inverseOnSurface

        Surface(
            onClick = { data.dismiss() },
            shape = RoundedCornerShape(50),
            color = containerColor,
            contentColor = contentColor,
            shadowElevation = 6.dp,
            border =
                BorderStroke(
                    width = 1.dp,
                    color =
                        if (isError) {
                            colorScheme.error.copy(alpha = 0.35f)
                        } else {
                            colorScheme.outlineVariant.copy(alpha = 0.35f)
                        },
                ),
            modifier = Modifier.widthIn(max = 520.dp).heightIn(min = 44.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
            ) {
                Icon(
                    imageVector = if (isError) PosIcons.Warning else PosIcons.CheckCircle,
                    contentDescription = null,
                    tint = if (isError) colorScheme.error else LocalGodinovColors.current.tertiaryFixed,
                    modifier = Modifier.size(18.dp),
                )
                Text(
                    text = data.visuals.message,
                    style = MaterialTheme.typography.labelLarge,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                Icon(
                    imageVector = PosIcons.Close,
                    contentDescription = "Tutup notifikasi",
                    tint = contentColor.copy(alpha = 0.72f),
                    modifier = Modifier.size(16.dp),
                )
            }
        }
    }
}
