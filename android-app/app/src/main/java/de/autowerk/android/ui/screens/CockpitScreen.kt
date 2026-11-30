package de.autowerk.android.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Build
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.TravelExplore
import androidx.compose.material.icons.rounded.Verified
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.autowerk.android.data.Formatters
import de.autowerk.android.data.IntervalStatus
import de.autowerk.android.data.SmartAlert
import de.autowerk.android.data.VehicleOverview
import de.autowerk.android.ui.components.SectionHeader
import de.autowerk.android.ui.components.StatusBadge
import de.autowerk.android.ui.components.severityColor
import de.autowerk.android.ui.components.severityContainerColor
import de.autowerk.android.ui.components.severityIcon
import de.autowerk.android.ui.components.severityOnContainerColor

@Composable
fun CockpitScreen(
    overview: VehicleOverview,
    isActionRunning: Boolean,
    onUpdateMileage: (Int, String?) -> Unit,
    onStartResearch: () -> Unit,
) {
    var showMileageDialog by remember { mutableStateOf(false) }

    val vehicle = overview.vehicle
    val scoreSeverity = when {
        overview.healthScore >= 80 -> "ok"
        overview.healthScore >= 55 -> "warning"
        else -> "urgent"
    }
    val activeIntervals = remember(overview.intervals) {
        overview.intervals
            .filter { !it.notApplicable }
            .sortedByDescending { it.progressPercent }
            .take(5)
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Health Score & Vehicle Identity Card
        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                ),
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier.size(76.dp),
                        ) {
                            CircularProgressIndicator(
                                progress = { (overview.healthScore / 100f).coerceIn(0f, 1f) },
                                modifier = Modifier.fillMaxSize(),
                                strokeWidth = 7.dp,
                                strokeCap = StrokeCap.Round,
                                color = severityColor(scoreSeverity),
                                trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
                            )
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(
                                    text = "${overview.healthScore}",
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    text = "Score",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }

                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Text(
                                text = vehicle.displayTitle,
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                            if (vehicle.subtitle.isNotBlank()) {
                                Text(
                                    text = vehicle.subtitle,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                vehicle.licensePlate?.let { plate ->
                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = MaterialTheme.colorScheme.primaryContainer,
                                        contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                    ) {
                                        Text(
                                            text = plate,
                                            style = MaterialTheme.typography.labelMedium,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                        )
                                    }
                                }
                                vehicle.modelYear?.let { year ->
                                    Text(
                                        text = "BJ $year",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                vehicle.powerKw?.let { kw ->
                                    val ps = (kw * 1.35962).toInt()
                                    Text(
                                        text = "$kw kW ($ps PS)",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }

                    // Assistant Summary
                    if (overview.assistantSummary.isNotBlank()) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.65f),
                            contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.Top,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.AutoAwesome,
                                    contentDescription = null,
                                    modifier = Modifier.size(20.dp),
                                )
                                Text(
                                    text = overview.assistantSummary,
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                            }
                        }
                    }

                    // Quick Action Buttons
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Button(
                            onClick = { showMileageDialog = true },
                            enabled = !isActionRunning,
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Speed,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                            Spacer(Modifier.width(6.dp))
                            Text("km-Stand", maxLines = 1)
                        }
                        FilledTonalButton(
                            onClick = onStartResearch,
                            enabled = !isActionRunning,
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.TravelExplore,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                            Spacer(Modifier.width(6.dp))
                            Text("Recherche", maxLines = 1)
                        }
                    }

                    overview.latestResearch?.let { job ->
                        if (job.status == "running" || job.status == "queued") {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(16.dp),
                                    strokeWidth = 2.dp,
                                )
                                Text(
                                    text = "Online-Recherche läuft (${job.progress}%): ${job.currentStep}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                            }
                        }
                    }
                }
            }
        }

        // KPI Grid (2x2)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    KpiCard(
                        icon = Icons.Rounded.Speed,
                        label = "Kilometerstand",
                        value = Formatters.km(vehicle.currentMileageKm),
                        caption = "~${Formatters.km(vehicle.annualMileageKm)} / Jahr",
                        modifier = Modifier.weight(1f),
                    )
                    KpiCard(
                        icon = Icons.Rounded.Verified,
                        label = "Nächster TÜV / HU",
                        value = overview.tuvStatus.let { tuv ->
                            if (tuv.dueMonth != null && tuv.dueYear != null) {
                                "%02d/%d".format(tuv.dueMonth, tuv.dueYear)
                            } else {
                                "Nicht erfasst"
                            }
                        },
                        caption = overview.tuvStatus.humanCountdown.ifBlank { "Plakette offen" },
                        accentSeverity = overview.tuvStatus.severity,
                        modifier = Modifier.weight(1f),
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    KpiCard(
                        icon = Icons.Rounded.Build,
                        label = "Wartungskosten",
                        value = Formatters.eur(overview.totalMaintenanceCostEur),
                        caption = "${overview.recordsCount} Einträge",
                        modifier = Modifier.weight(1f),
                    )
                    val insStatus = overview.insuranceStatus
                    KpiCard(
                        icon = Icons.Rounded.Shield,
                        label = "Versicherung",
                        value = insStatus.providerName ?: "Nicht hinterlegt",
                        caption = when {
                            insStatus.kmRemainingInPeriod != null ->
                                "Noch ${Formatters.km(insStatus.kmRemainingInPeriod)} frei"
                            insStatus.monthlyCostEur != null ->
                                "${Formatters.eur(insStatus.monthlyCostEur)} / Monat"
                            else -> "Im Tab anlegen"
                        },
                        accentSeverity = if (insStatus.hasInsurance) insStatus.kmSeverity else null,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        // Smart Alerts
        item {
            SectionHeader(
                title = "Hinweise & Fälligkeiten",
                subtitle = if (overview.alerts.isEmpty()) "Alles im grünen Bereich" else "${overview.alerts.size} aktive Hinweise",
            )
        }

        if (overview.alerts.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = severityContainerColor("ok"),
                    ),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = severityIcon("ok"),
                            contentDescription = null,
                            tint = severityOnContainerColor("ok"),
                        )
                        Text(
                            text = "Aktuell liegen keine dringenden Warnungen vor.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = severityOnContainerColor("ok"),
                        )
                    }
                }
            }
        } else {
            items(overview.alerts, key = { it.id }) { alert ->
                SmartAlertCard(alert)
            }
        }

        // Service Intervals Summary
        if (activeIntervals.isNotEmpty()) {
            item {
                Spacer(Modifier.height(2.dp))
                SectionHeader(
                    title = "Wartungsintervalle",
                    subtitle = "Fortschritt nach Zeit & Kilometerstand",
                )
            }
            items(activeIntervals, key = { it.category }) { interval ->
                IntervalProgressCard(interval)
            }
        }
    }

    if (showMileageDialog) {
        MileageUpdateDialog(
            currentMileageKm = vehicle.currentMileageKm,
            onDismiss = { showMileageDialog = false },
            onConfirm = { newKm, note ->
                showMileageDialog = false
                onUpdateMileage(newKm, note)
            },
        )
    }
}

@Composable
private fun KpiCard(
    icon: ImageVector,
    label: String,
    value: String,
    caption: String,
    modifier: Modifier = Modifier,
    accentSeverity: String? = null,
) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        ),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = accentSeverity?.let { severityColor(it) } ?: MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(18.dp),
                )
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Text(
                text = value,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = caption,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun SmartAlertCard(alert: SmartAlert) {
    val containerColor = severityContainerColor(alert.severity)
    val contentColor = severityOnContainerColor(alert.severity)
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = containerColor),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top,
        ) {
            Icon(
                imageVector = severityIcon(alert.severity),
                contentDescription = null,
                tint = contentColor,
                modifier = Modifier
                    .padding(top = 2.dp)
                    .size(22.dp),
            )
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = alert.title,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = contentColor,
                        modifier = Modifier.weight(1f),
                    )
                    if (!alert.dueInfo.isNullOrBlank()) {
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = alert.dueInfo,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = contentColor,
                        )
                    }
                }
                Text(
                    text = alert.message,
                    style = MaterialTheme.typography.bodySmall,
                    color = contentColor.copy(alpha = 0.9f),
                )
            }
        }
    }
}

@Composable
private fun IntervalProgressCard(interval: IntervalStatus) {
    val fraction = (interval.progressPercent / 100.0).toFloat().coerceIn(0f, 1f)
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        ),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = interval.label,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.weight(1f),
                )
                StatusBadge(
                    text = interval.humanCountdown.ifBlank { "${interval.progressPercent.toInt()}%" },
                    severity = interval.severity,
                )
            }
            LinearProgressIndicator(
                progress = { fraction },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(7.dp),
                color = severityColor(interval.severity),
                trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
                strokeCap = StrokeCap.Round,
            )
            if (interval.recommendation.isNotBlank()) {
                Text(
                    text = interval.recommendation,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun MileageUpdateDialog(
    currentMileageKm: Int,
    onDismiss: () -> Unit,
    onConfirm: (Int, String?) -> Unit,
) {
    var kmText by remember { mutableStateOf(currentMileageKm.toString()) }
    var noteText by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Kilometerstand aktualisieren") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = "Aktuell gespeichert: ${Formatters.km(currentMileageKm)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                OutlinedTextField(
                    value = kmText,
                    onValueChange = {
                        kmText = it.filter { ch -> ch.isDigit() }
                        error = null
                    },
                    label = { Text("Neuer Kilometerstand (km)") },
                    singleLine = true,
                    isError = error != null,
                    supportingText = error?.let { msg -> { Text(msg) } },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = noteText,
                    onValueChange = { noteText = it },
                    label = { Text("Notiz (optional)") },
                    placeholder = { Text("z. B. Nach dem Tanken") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val parsed = kmText.toIntOrNull()
                    if (parsed == null || parsed < 0 || parsed > 5_000_000) {
                        error = "Bitte gültigen Kilometerstand eingeben."
                    } else {
                        onConfirm(parsed, noteText.takeIf { it.isNotBlank() })
                    }
                },
            ) {
                Text("Speichern")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Abbrechen")
            }
        },
    )
}
