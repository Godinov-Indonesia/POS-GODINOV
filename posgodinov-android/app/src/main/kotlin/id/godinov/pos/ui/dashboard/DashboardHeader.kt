package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.R
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.theme.LocalGodinovColors
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

@Composable
internal fun DashboardHeader(
    businessName: String,
    outletName: String,
    activeShift: ActiveShiftSession?,
    isOnline: Boolean,
    onOpenSettings: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    val extendedColors = LocalGodinovColors.current
    var currentTimeString by remember { mutableStateOf(getCurrentTimeString()) }

    LaunchedEffect(Unit) {
        while (isActive) {
            currentTimeString = getCurrentTimeString()
            delay(1000L)
        }
    }

    Surface(
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 1.dp,
        modifier = modifier.fillMaxWidth(),
    ) {
        BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
            val isCompactPhone = maxWidth < 600.dp
            if (isCompactPhone) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .height(56.dp)
                            .padding(horizontal = 14.dp),
                ) {
                    val dotColor = if (isOnline) extendedColors.onlineDot else extendedColors.offlineDot
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier =
                            Modifier
                                .size(20.dp)
                                .clip(CircleShape)
                                .background(dotColor.copy(alpha = 0.2f))
                                .semantics {
                                    contentDescription = if (isOnline) "Online" else "Offline"
                                },
                    ) {
                        Box(
                            modifier =
                                Modifier
                                    .size(9.dp)
                                    .clip(CircleShape)
                                    .background(dotColor),
                        )
                    }

                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = businessName.ifBlank { "Nama Bisnis" },
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                            color = colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = outletName.ifBlank { "Nama Outlet" },
                            style = MaterialTheme.typography.labelSmall.copy(fontSize = 11.sp),
                            color = colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }

                    Column(
                        horizontalAlignment = Alignment.End,
                        modifier = Modifier.widthIn(max = 116.dp),
                    ) {
                        Text(
                            text = activeShift?.staffName?.ifBlank { "Kasir Aktif" } ?: "Kasir Aktif",
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = activeShift?.staffRole?.ifBlank { "Cashier" } ?: "Cashier",
                            style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                            color = colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }

                    IconButton(
                        onClick = onOpenSettings,
                        modifier =
                            Modifier
                                .size(36.dp)
                                .clip(MaterialTheme.shapes.medium)
                                .background(colorScheme.surfaceContainerLow)
                                .border(1.dp, colorScheme.surfaceContainerHigh, MaterialTheme.shapes.medium),
                    ) {
                        Icon(
                            imageVector = PosIcons.Settings,
                            contentDescription = "Pengaturan Terminal",
                            tint = colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
            } else {
                Box(
                    modifier = Modifier.fillMaxWidth().height(64.dp).padding(horizontal = 20.dp),
                    contentAlignment = Alignment.CenterStart,
                ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.align(Alignment.CenterStart),
            ) {
                Column {
                    Text(
                        text = businessName.ifBlank { "Nama Bisnis" },
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.onSurface,
                    )
                    Text(
                        text = outletName.ifBlank { "Nama Outlet" },
                        style = MaterialTheme.typography.labelSmall.copy(fontSize = 11.sp),
                        color = colorScheme.onSurfaceVariant,
                    )
                }
            }

            Image(
                painter = painterResource(id = R.drawable.godinov_pos_logo),
                contentDescription = "GODINOV POS",
                contentScale = ContentScale.Fit,
                modifier = Modifier.height(34.dp).align(Alignment.Center),
            )

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.align(Alignment.CenterEnd),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier =
                        Modifier
                            .clip(MaterialTheme.shapes.medium)
                            .background(colorScheme.surfaceContainerLow)
                            .border(1.dp, colorScheme.surfaceContainerHigh, MaterialTheme.shapes.medium)
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                ) {
                    Icon(
                        imageVector = PosIcons.Schedule,
                        contentDescription = null,
                        tint = colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(14.dp),
                    )
                    Text(
                        text = currentTimeString,
                        style = MaterialTheme.typography.titleSmall.copy(
                            fontWeight = FontWeight.Bold,
                            fontFamily = FontFamily.Monospace,
                        ),
                        color = colorScheme.onSurface,
                    )
                }

                // Connection status indicator dot (green = online, red = offline)
                val dotColor = if (isOnline) extendedColors.onlineDot else extendedColors.offlineDot
                Box(
                    contentAlignment = Alignment.Center,
                    modifier =
                        Modifier
                            .size(24.dp)
                            .clip(CircleShape)
                            .background(dotColor.copy(alpha = 0.2f))
                            .semantics {
                                contentDescription = if (isOnline) "Online" else "Offline"
                            },
                ) {
                    Box(
                        modifier =
                            Modifier
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(dotColor),
                    )
                }

                IconButton(
                    onClick = onOpenSettings,
                    modifier =
                        Modifier
                            .size(36.dp)
                            .clip(MaterialTheme.shapes.medium)
                            .background(colorScheme.surfaceContainerLow)
                            .border(1.dp, colorScheme.surfaceContainerHigh, MaterialTheme.shapes.medium),
                ) {
                    Icon(
                        imageVector = PosIcons.Settings,
                        contentDescription = "Pengaturan Terminal",
                        tint = colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(18.dp),
                    )
                }

                VerticalDivider(
                    thickness = 1.dp,
                    color = colorScheme.surfaceContainerHigh,
                    modifier = Modifier.height(24.dp),
                )

                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = activeShift?.staffName?.ifBlank { "Kasir Aktif" } ?: "Kasir Aktif",
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = colorScheme.onSurface,
                    )
                    Text(
                        text = activeShift?.staffRole?.ifBlank { "Head Cashier" } ?: "Head Cashier",
                        style = MaterialTheme.typography.labelSmall.copy(fontSize = 11.sp),
                        color = colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
            }
        }
    }
}

private fun getCurrentTimeString(): String =
    SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
