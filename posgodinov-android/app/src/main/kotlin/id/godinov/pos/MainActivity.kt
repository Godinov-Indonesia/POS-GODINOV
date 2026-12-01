package id.godinov.pos

import android.app.ActivityManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import id.godinov.pos.ui.PosAppRoot
import id.godinov.pos.ui.theme.GodinovPosTheme
import kotlinx.coroutines.flow.MutableStateFlow

class MainActivity : ComponentActivity() {
    private val isAppPinned = MutableStateFlow(false)
    private val isPinningSettingEnabled = MutableStateFlow(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        applyImmersiveFullscreen()
        refreshPinningState()

        ViewCompat.setOnApplyWindowInsetsListener(window.decorView) { view, insets ->
            if (!insets.isVisible(WindowInsetsCompat.Type.ime()) &&
                insets.isVisible(WindowInsetsCompat.Type.systemBars())
            ) {
                applyImmersiveFullscreen()
            }
            ViewCompat.onApplyWindowInsets(view, insets)
        }

        setContent {
            val pinned by isAppPinned.collectAsState()
            val settingEnabled by isPinningSettingEnabled.collectAsState()
            GodinovPosTheme {
                PosAppRoot(
                    isAppPinned = pinned,
                    isPinningSettingEnabled = settingEnabled,
                    onRequestPin = ::requestAppPinning,
                    onOpenPinSettings = ::openPinningSettings,
                    onRefreshPinStatus = ::refreshPinningState,
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        applyImmersiveFullscreen()
        refreshPinningState()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveFullscreen()
            refreshPinningState()
        }
    }

    private fun refreshPinningState() {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        isAppPinned.value = am?.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
        isPinningSettingEnabled.value =
            try {
                Settings.System.getInt(contentResolver, "lock_to_app_enabled", 0) == 1 ||
                    Settings.Secure.getInt(contentResolver, "lock_to_app_enabled", 0) == 1
            } catch (_: SecurityException) {
                false
            }
    }

    private fun requestAppPinning() {
        try {
            startLockTask()
        } catch (_: IllegalStateException) {
            // Device/task not yet in foreground eligible state; user can retry via button.
        } catch (_: SecurityException) {
            // App pinning disallowed or disabled in system settings.
        }
        window.decorView.postDelayed({ refreshPinningState() }, 400L)
    }

    private fun openPinningSettings() {
        val securityIntent = Intent(Settings.ACTION_SECURITY_SETTINGS)
        try {
            startActivity(securityIntent)
        } catch (_: ActivityNotFoundException) {
            startActivity(Intent(Settings.ACTION_SETTINGS))
        }
    }

    private fun applyImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }
}
