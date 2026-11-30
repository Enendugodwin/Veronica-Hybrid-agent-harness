package com.veronica.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

// Palette mirrors apps/web/src/index.css so the two clients feel like one product.
val Ink950 = Color(0xFF07070D)
val Ink900 = Color(0xFF0B0B14)
val Ink850 = Color(0xFF10101B)
val Ink800 = Color(0xFF151524)
val Ink700 = Color(0xFF1E1E31)

val Mist100 = Color(0xFFF4F4FB)
val Mist200 = Color(0xFFDEDEEF)
val Mist300 = Color(0xFFB9B9D2)
val Mist400 = Color(0xFF8F8FAE)
val Mist500 = Color(0xFF6B6B88)

val VioletGlow = Color(0xFF8B7CFF)
val VioletDeep = Color(0xFF5B46F5)
val CyanSignal = Color(0xFF4FD8E8)
val LimeSignal = Color(0xFFA8E86B)
val AmberWarn = Color(0xFFF2B45C)
val RoseDanger = Color(0xFFF2708A)

private val VeronicaColors = darkColorScheme(
    primary = VioletGlow,
    onPrimary = Color.White,
    primaryContainer = VioletDeep,
    onPrimaryContainer = Color.White,
    secondary = CyanSignal,
    onSecondary = Ink950,
    tertiary = LimeSignal,
    onTertiary = Ink950,
    background = Ink950,
    onBackground = Mist100,
    surface = Ink900,
    onSurface = Mist100,
    surfaceVariant = Ink800,
    onSurfaceVariant = Mist300,
    outline = Color(0xFF2A2A42),
    error = RoseDanger,
    onError = Color.White,
)

private val VeronicaType = Typography(
    headlineLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 28.sp,
        lineHeight = 34.sp,
        letterSpacing = (-0.4).sp,
    ),
    headlineSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 15.sp,
        lineHeight = 20.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontSize = 15.sp,
        lineHeight = 22.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontSize = 13.sp,
        lineHeight = 19.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontSize = 10.sp,
        letterSpacing = 1.2.sp,
    ),
)

@Composable
fun VeronicaTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = VeronicaColors,
        typography = VeronicaType,
        content = content,
    )
}
