package com.veronica.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.veronica.app.ui.theme.AmberWarn
import com.veronica.app.ui.theme.CyanSignal
import com.veronica.app.ui.theme.Ink800
import com.veronica.app.ui.theme.Ink850
import com.veronica.app.ui.theme.Ink900
import com.veronica.app.ui.theme.LimeSignal
import com.veronica.app.ui.theme.Mist300
import com.veronica.app.ui.theme.Mist400
import com.veronica.app.ui.theme.Mist500
import com.veronica.app.ui.theme.RoseDanger
import com.veronica.app.ui.theme.VioletGlow

enum class Tone { Neutral, Ok, Warn, Danger, Violet, Cyan }

fun toneColor(tone: Tone): Color = when (tone) {
    Tone.Neutral -> Mist400
    Tone.Ok -> LimeSignal
    Tone.Warn -> AmberWarn
    Tone.Danger -> RoseDanger
    Tone.Violet -> VioletGlow
    Tone.Cyan -> CyanSignal
}

@Composable
fun VCard(
    modifier: Modifier = Modifier,
    container: Color = Ink900,
    content: @Composable ColumnScope.() -> Unit,
) {
    Card(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = container),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
    ) {
        Column(modifier = Modifier.padding(16.dp), content = content)
    }
}

@Composable
fun MetaLabel(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text.uppercase(),
        style = MaterialTheme.typography.labelSmall,
        color = Mist500,
        modifier = modifier,
    )
}

@Composable
fun SectionHeading(title: String, hint: String? = null, trailing: (@Composable () -> Unit)? = null) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onBackground)
            if (hint != null) {
                Text(hint, style = MaterialTheme.typography.bodyMedium, color = Mist400)
            }
        }
        trailing?.invoke()
    }
}

@Composable
fun Pill(text: String, tone: Tone = Tone.Neutral, modifier: Modifier = Modifier) {
    val color = toneColor(tone)
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(50))
            .background(color.copy(alpha = 0.12f))
            .padding(horizontal = 10.dp, vertical = 4.dp),
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            color = color,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
fun Dot(color: Color, size: Int = 6) {
    Box(
        modifier = Modifier
            .size(size.dp)
            .clip(CircleShape)
            .background(color),
    )
}

@Composable
fun ProgressTrack(percent: Int, tone: Tone = Tone.Violet, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(5.dp)
            .clip(RoundedCornerShape(50))
            .background(Ink800),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth(percent.coerceIn(0, 100) / 100f)
                .height(5.dp)
                .clip(RoundedCornerShape(50))
                .background(toneColor(tone)),
        )
    }
}

@Composable
fun Divider() {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(1.dp)
            .background(Ink800),
    )
}

@Composable
fun SpacerV(height: Int) = Spacer(modifier = Modifier.height(height.dp))

@Composable
fun SpacerH(width: Int) = Spacer(modifier = Modifier.width(width.dp))

@Composable
fun KeyValueRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = Mist400)
        Text(
            value,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurface,
            fontWeight = FontWeight.Medium,
        )
    }
}

val QuietSurface = Ink850
