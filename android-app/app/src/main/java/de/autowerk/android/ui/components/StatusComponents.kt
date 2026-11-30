package de.autowerk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Error
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import de.autowerk.android.ui.theme.AutowerkColors

@Composable
fun severityColor(severity: String): Color {
    val status = AutowerkColors.status
    return when (severity) {
        "urgent" -> status.urgent
        "warning" -> status.warning
        "ok" -> status.ok
        else -> status.info
    }
}

@Composable
fun severityContainerColor(severity: String): Color {
    val status = AutowerkColors.status
    return when (severity) {
        "urgent" -> status.urgentContainer
        "warning" -> status.warningContainer
        "ok" -> status.okContainer
        else -> status.infoContainer
    }
}

@Composable
fun severityOnContainerColor(severity: String): Color {
    val status = AutowerkColors.status
    return when (severity) {
        "urgent" -> status.onUrgentContainer
        "warning" -> status.onWarningContainer
        "ok" -> status.onOkContainer
        else -> status.onInfoContainer
    }
}

fun severityIcon(severity: String): ImageVector = when (severity) {
    "urgent" -> Icons.Rounded.Error
    "warning" -> Icons.Rounded.Warning
    "ok" -> Icons.Rounded.CheckCircle
    else -> Icons.Rounded.Info
}

@Composable
fun StatusBadge(
    text: String,
    severity: String,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(999.dp),
        color = severityContainerColor(severity),
        contentColor = severityOnContainerColor(severity),
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        )
    }
}

@Composable
fun SectionHeader(
    title: String,
    subtitle: String? = null,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier.fillMaxWidth()) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurface,
        )
        if (!subtitle.isNullOrBlank()) {
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
fun OfflineEmptyState(
    errorMessage: String?,
    serverUrl: String,
    onRetry: () -> Unit,
    onOpenSettings: () -> Unit,
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .padding(16.dp),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        ),
    ) {
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(
                imageVector = Icons.Rounded.CloudOff,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.error,
                modifier = Modifier.size(44.dp),
            )
            Text(
                text = "Keine Verbindung zum Autowerk-Server",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold,
            )
            Text(
                text = errorMessage ?: "Prüfe, ob Autowerk im gleichen WLAN läuft.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                text = "Aktuelle Adresse: $serverUrl",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.primary,
            )
            Spacer(Modifier.height(4.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Button(onClick = onOpenSettings) {
                    Text("Server einrichten")
                }
                Button(onClick = onRetry) {
                    Text("Erneut versuchen")
                }
            }
        }
    }
}
