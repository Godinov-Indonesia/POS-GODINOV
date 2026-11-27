package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.R
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.data.local.BoundTerminal
import id.godinov.pos.ui.icons.PosIcons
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
    heldOrdersCount: Int,
    unsyncedCount: Int,
    onOpenHeldOrders: () -> Unit,
    onCloseShift: () -> Unit,
    onOpenSettings: () -> Unit = onCloseShift,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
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
        modifier = modifier.fillMaxWidth().height(64.dp),
    ) {
        Box(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            // Left: Real Business & Outlet Name from Master Data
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

            // Center: Brand Mark (Official Resource Logo)
            Image(
                painter = painterResource(id = R.drawable.godinov_pos_logo),
                contentDescription = "GODINOV POS",
                contentScale = ContentScale.Fit,
                modifier = Modifier.height(34.dp).align(Alignment.Center),
            )

            // Right: Clock, Cloud Sync, Settings, Cashier details
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.align(Alignment.CenterEnd),
            ) {
                // Clock widget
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

                // Cloud Sync badge
                Box(
                    contentAlignment = Alignment.Center,
                    modifier =
                        Modifier
                            .size(36.dp)
                            .clip(MaterialTheme.shapes.medium)
                            .background(if (unsyncedCount > 0) colorScheme.secondaryContainer else colorScheme.tertiaryContainer.copy(alpha = 0.2f))
                            .border(
                                1.dp,
                                if (unsyncedCount > 0) colorScheme.primary else colorScheme.tertiary,
                                MaterialTheme.shapes.medium,
                            ),
                ) {
                    Icon(
                        imageVector = if (unsyncedCount > 0) PosIcons.Sensors else PosIcons.CloudDone,
                        contentDescription = if (unsyncedCount > 0) "$unsyncedCount antrean belum tersinkron" else "Cloud Synced",
                        tint = if (unsyncedCount > 0) colorScheme.primary else colorScheme.tertiary,
                        modifier = Modifier.size(18.dp),
                    )
                }

                // Settings icon button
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

                // Cashier name & role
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

private fun getCurrentTimeString(): String =
    SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
