package de.autowerk.android.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext

private val FallbackLightColorScheme = lightColorScheme(
    primary = Color(0xFF0F5288),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFD2E4FF),
    onPrimaryContainer = Color(0xFF001C37),
    secondary = Color(0xFF4F6070),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFD2E4F7),
    onSecondaryContainer = Color(0xFF0B1D2B),
    tertiary = Color(0xFF286A54),
    onTertiary = Color(0xFFFFFFFF),
    tertiaryContainer = Color(0xFFADF1D5),
    onTertiaryContainer = Color(0xFF002116),
    background = Color(0xFFF7F9FC),
    onBackground = Color(0xFF181C20),
    surface = Color(0xFFF7F9FC),
    onSurface = Color(0xFF181C20),
    surfaceVariant = Color(0xFFDFE3EB),
    onSurfaceVariant = Color(0xFF42474E),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF1F4F9),
    surfaceContainer = Color(0xFFEBEEF3),
    surfaceContainerHigh = Color(0xFFE5E8ED),
    surfaceContainerHighest = Color(0xFFE0E3E8),
    outline = Color(0xFF72777F),
    outlineVariant = Color(0xFFC2C7CF),
    error = Color(0xFFBA1A1A),
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFFFFDAD6),
    onErrorContainer = Color(0xFF410002),
)

private val FallbackDarkColorScheme = darkColorScheme(
    primary = Color(0xFFA0CAFD),
    onPrimary = Color(0xFF003258),
    primaryContainer = Color(0xFF00497D),
    onPrimaryContainer = Color(0xFFD2E4FF),
    secondary = Color(0xFFB7C8DB),
    onSecondary = Color(0xFF213241),
    secondaryContainer = Color(0xFF384958),
    onSecondaryContainer = Color(0xFFD2E4F7),
    tertiary = Color(0xFF92D5BA),
    onTertiary = Color(0xFF003828),
    tertiaryContainer = Color(0xFF08513C),
    onTertiaryContainer = Color(0xFFADF1D5),
    background = Color(0xFF101418),
    onBackground = Color(0xFFE0E2E8),
    surface = Color(0xFF101418),
    onSurface = Color(0xFFE0E2E8),
    surfaceVariant = Color(0xFF42474E),
    onSurfaceVariant = Color(0xFFC2C7CF),
    surfaceContainerLowest = Color(0xFF0B0F13),
    surfaceContainerLow = Color(0xFF181C20),
    surfaceContainer = Color(0xFF1C2024),
    surfaceContainerHigh = Color(0xFF272A2F),
    surfaceContainerHighest = Color(0xFF31353A),
    outline = Color(0xFF8C9199),
    outlineVariant = Color(0xFF42474E),
    error = Color(0xFFFFB4AB),
    onError = Color(0xFF690005),
    errorContainer = Color(0xFF93000A),
    onErrorContainer = Color(0xFFFFDAD6),
)

@Immutable
data class StatusPalette(
    val ok: Color,
    val okContainer: Color,
    val onOkContainer: Color,
    val warning: Color,
    val warningContainer: Color,
    val onWarningContainer: Color,
    val urgent: Color,
    val urgentContainer: Color,
    val onUrgentContainer: Color,
    val info: Color,
    val infoContainer: Color,
    val onInfoContainer: Color,
)

private val LightStatusPalette = StatusPalette(
    ok = Color(0xFF1B7D4F),
    okContainer = Color(0xFFD3F5E2),
    onOkContainer = Color(0xFF073B22),
    warning = Color(0xFFB26A00),
    warningContainer = Color(0xFFFFECC7),
    onWarningContainer = Color(0xFF3E2200),
    urgent = Color(0xFFC62828),
    urgentContainer = Color(0xFFFFDAD6),
    onUrgentContainer = Color(0xFF410002),
    info = Color(0xFF1565C0),
    infoContainer = Color(0xFFD6E6FF),
    onInfoContainer = Color(0xFF00214D),
)

private val DarkStatusPalette = StatusPalette(
    ok = Color(0xFF6EE7B7),
    okContainer = Color(0xFF0B3D26),
    onOkContainer = Color(0xFFCFFAEA),
    warning = Color(0xFFFBBF24),
    warningContainer = Color(0xFF4A3000),
    onWarningContainer = Color(0xFFFFE7A3),
    urgent = Color(0xFFFF897D),
    urgentContainer = Color(0xFF5C1111),
    onUrgentContainer = Color(0xFFFFDAD6),
    info = Color(0xFF93C5FD),
    infoContainer = Color(0xFF10325A),
    onInfoContainer = Color(0xFFD8E9FF),
)

val LocalStatusPalette = staticCompositionLocalOf { LightStatusPalette }

object AutowerkColors {
    val status: StatusPalette
        @Composable get() = LocalStatusPalette.current
}

@Composable
fun AutowerkTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    dynamicColor: Boolean = true,
    content: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val colorScheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            if (darkTheme) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        darkTheme -> FallbackDarkColorScheme
        else -> FallbackLightColorScheme
    }

    val statusPalette = if (darkTheme) DarkStatusPalette else LightStatusPalette

    CompositionLocalProvider(LocalStatusPalette provides statusPalette) {
        MaterialTheme(
            colorScheme = colorScheme,
            content = content,
        )
    }
}
