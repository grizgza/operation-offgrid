package com.glowview.offgrid

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/** Debug-only preview of the real guide composable. No installation is simulated. */
class TermuxGuidePreviewActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val dark = intent.getBooleanExtra("dark", false)
        val colors = if (dark) darkColorScheme(
            primary = Color(0xFFB2B76B), onPrimary = Color(0xFF222710),
            secondary = Color(0xFFD9BE83), background = Color(0xFF171B12),
            surface = Color(0xFF23291C), onBackground = Color(0xFFF1E9D6),
            onSurface = Color(0xFFF1E9D6), surfaceVariant = Color(0xFF343B2B),
            surfaceContainerHigh = Color(0xFF2C3424), outline = Color(0xFF858B73),
            onSurfaceVariant = Color(0xFFD0CDB7)
        ) else lightColorScheme(
            primary = Color(0xFF545D25), onPrimary = Color.White,
            secondary = Color(0xFF765D32), background = Color(0xFFF6F2E7),
            surface = Color(0xFFFFFAEF), onBackground = Color(0xFF202518),
            onSurface = Color(0xFF202518), surfaceVariant = Color(0xFFE8E4D5),
            surfaceContainerHigh = Color(0xFFFFFAEF), outline = Color(0xFF777B64),
            onSurfaceVariant = Color(0xFF494C3C)
        )
        window.statusBarColor = if (dark) 0xff171b12.toInt() else 0xfff6f2e7.toInt()
        window.navigationBarColor = window.statusBarColor
        setContent {
            MaterialTheme(colorScheme = colors) {
                CompositionLocalProvider(LocalContentColor provides colors.onBackground) {
                Column(Modifier.fillMaxSize().background(colors.background).windowInsetsPadding(WindowInsets.safeDrawing)
                    .verticalScroll(rememberScrollState()).padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    OffgridBrand(dark)
                    HorizontalDivider()
                    Text("Guided setup", style = MaterialTheme.typography.headlineMedium)
                    Text("Step 4 of 4", style = MaterialTheme.typography.labelLarge)
                    LinearProgressIndicator(progress = { 1f }, modifier = Modifier.fillMaxWidth())
                    InstallReadyDescription()
                    InstallConsentRow(false) {}
                    Button(onClick = {}) { Text("Install & Start OFFGRID") }
                }
                }
            }
        }
    }
}
