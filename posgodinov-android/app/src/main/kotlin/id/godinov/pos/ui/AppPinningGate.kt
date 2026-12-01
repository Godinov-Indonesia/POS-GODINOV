package id.godinov.pos.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import id.godinov.pos.ui.components.PosBrandCard
import id.godinov.pos.ui.components.PosPrimaryButton
import id.godinov.pos.ui.components.PosSecondaryButton
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.theme.GodinovPosTheme

@Composable
fun AppPinningGate(
    isPinningSettingEnabled: Boolean,
    onRequestPin: () -> Unit,
    onOpenPinSettings: () -> Unit,
    onRefreshStatus: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme

    LaunchedEffect(isPinningSettingEnabled) {
        if (isPinningSettingEnabled) {
            onRequestPin()
        }
    }

    BoxWithConstraints(
        contentAlignment = Alignment.Center,
        modifier =
            modifier
                .fillMaxSize()
                .background(colorScheme.background)
                .systemBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
    ) {
        val compact = maxWidth < 600.dp

        PosBrandCard(
            title = "Mode Kiosk Wajib Disematkan",
            icon = PosIcons.VerifiedUser,
            compact = compact,
            modifier = Modifier.widthIn(max = 520.dp),
        ) {
            val pillBg = if (isPinningSettingEnabled) colorScheme.secondaryContainer else colorScheme.errorContainer
            val pillFg = if (isPinningSettingEnabled) colorScheme.onSecondaryContainer else colorScheme.error
            val pillIcon = if (isPinningSettingEnabled) PosIcons.VerifiedUser else PosIcons.Warning
            val pillText =
                if (isPinningSettingEnabled) {
                    "Aplikasi Belum Disematkan (Pin)"
                } else {
                    "Izin App Pinning Belum Aktif"
                }

            Surface(
                shape = RoundedCornerShape(12.dp),
                color = pillBg,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                ) {
                    Icon(
                        imageVector = pillIcon,
                        contentDescription = null,
                        tint = pillFg,
                        modifier = Modifier.size(20.dp),
                    )
                    Text(
                        text = pillText,
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                        color = pillFg,
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            if (isPinningSettingEnabled) {
                Text(
                    text = "Untuk menjaga keamanan kasir dan mencegah keluar dari mode layar penuh, aplikasi GODINOV POS harus disematkan (App Pinning) selama digunakan.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colorScheme.onSurfaceVariant,
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "App Pinning pada perangkat belum diaktifkan. Ikuti langkah berikut sebelum masuk ke kasir:",
                        style = MaterialTheme.typography.bodyMedium,
                        color = colorScheme.onSurfaceVariant,
                    )
                    Text(
                        text = "1. Buka Pengaturan Keamanan Android dan aktifkan App pinning / Penyematan aplikasi.",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = colorScheme.onSurface,
                    )
                    Text(
                        text = "2. Kembali ke aplikasi ini lalu tekan Sematkan Aplikasi.",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = colorScheme.onSurface,
                    )
                }
            }

            Spacer(modifier = Modifier.height(24.dp))

            if (isPinningSettingEnabled) {
                PosPrimaryButton(
                    text = "Sematkan Aplikasi (App Pinning)",
                    icon = PosIcons.VerifiedUser,
                    onClick = onRequestPin,
                    modifier = Modifier.fillMaxWidth().height(if (compact) 56.dp else 64.dp),
                )
                Spacer(modifier = Modifier.height(10.dp))
                PosSecondaryButton(
                    text = "Cek Ulang Status",
                    icon = PosIcons.RestartAlt,
                    onClick = onRefreshStatus,
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                )
            } else {
                PosPrimaryButton(
                    text = "Buka Pengaturan Keamanan",
                    icon = PosIcons.Settings,
                    onClick = onOpenPinSettings,
                    modifier = Modifier.fillMaxWidth().height(if (compact) 56.dp else 64.dp),
                )
                Spacer(modifier = Modifier.height(10.dp))
                Box(modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))) {
                    PosSecondaryButton(
                        text = "Sematkan Aplikasi",
                        icon = PosIcons.VerifiedUser,
                        onClick = onRequestPin,
                        modifier = Modifier.fillMaxWidth().height(50.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun PreviewAppPinningGate(isPinningSettingEnabled: Boolean) {
    GodinovPosTheme {
        AppPinningGate(
            isPinningSettingEnabled = isPinningSettingEnabled,
            onRequestPin = {},
            onOpenPinSettings = {},
            onRefreshStatus = {},
        )
    }
}

@Preview(name = "Pinning Gate Tablet", widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun PreviewPinningGateTablet() = PreviewAppPinningGate(isPinningSettingEnabled = true)

@Preview(name = "Pinning Gate Phone", widthDp = 390, heightDp = 844, showBackground = true)
@Composable
private fun PreviewPinningGatePhone() = PreviewAppPinningGate(isPinningSettingEnabled = true)

@Preview(name = "Pinning Gate Disabled Permission", widthDp = 1280, heightDp = 800, showBackground = true)
@Composable
private fun PreviewPinningGateDisabled() = PreviewAppPinningGate(isPinningSettingEnabled = false)
