package de.autowerk.android.ui.screens

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AcUnit
import androidx.compose.material.icons.rounded.AllInclusive
import androidx.compose.material.icons.rounded.WbSunny
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import de.autowerk.android.data.BrakeAxisStatus
import de.autowerk.android.data.Formatters
import de.autowerk.android.data.TireAnalysis
import de.autowerk.android.data.TireSet
import de.autowerk.android.data.TuvStatus
import de.autowerk.android.data.VehicleDetails
import de.autowerk.android.ui.components.SectionHeader
import de.autowerk.android.ui.components.StatusBadge
import de.autowerk.android.ui.components.severityColor
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun TiresTuvScreen(details: VehicleDetails) {
    val overview = details.overview
    val tireSetMap = remember(details.tires) { details.tires.associateBy { it.id } }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // StVZO TÜV-Plakette Card
        item {
            TuvPlaketteCard(overview.tuvStatus)
        }

        // Brakes (VA / HA) Card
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
                    SectionHeader(
                        title = "Bremsanlage (VA / HA)",
                        subtitle = "Geschätzter Verschleiß anhand der Laufleistung",
                    )
                    BrakeAxisSection(overview.brakes.front)
                    HorizontalDivider()
                    BrakeAxisSection(overview.brakes.rear)

                    overview.brakes.fluidStatus?.let { fluid ->
                        HorizontalDivider()
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Bremsflüssigkeit",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(
                                    text = fluid.recommendation.ifBlank { fluid.humanCountdown },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            StatusBadge(
                                text = fluid.humanCountdown.ifBlank { "${fluid.progressPercent.toInt()} %" },
                                severity = fluid.severity,
                            )
                        }
                    }
                }
            }
        }

        // Tire Sets
        item {
            SectionHeader(
                title = "Reifensätze & Profiltiefe",
                subtitle = "${overview.tireAnalyses.size} erfasste Sätze inkl. DOT-Alter",
            )
        }

        if (overview.tireAnalyses.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                    ),
                ) {
                    Text(
                        text = "Noch keine Reifensätze für dieses Fahrzeug hinterlegt.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(16.dp),
                    )
                }
            }
        } else {
            items(overview.tireAnalyses, key = { it.tireSetId }) { analysis ->
                TireCard(
                    analysis = analysis,
                    tireSet = tireSetMap[analysis.tireSetId],
                )
            }
        }
    }
}

@Composable
private fun TuvPlaketteCard(tuv: TuvStatus) {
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
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SectionHeader(
                    title = "Hauptuntersuchung (TÜV / HU)",
                    subtitle = "StVZO-Plakettenfarbe: ${tuv.plaketteColorName}",
                    modifier = Modifier.weight(1f),
                )
                StatusBadge(
                    text = tuv.humanCountdown.ifBlank { "Offen" },
                    severity = tuv.severity,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(18.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                StvzoPlaketteCanvas(
                    plaketteHex = tuv.plaketteColorHex,
                    dueMonth = tuv.dueMonth,
                    dueYear = tuv.dueYear,
                    modifier = Modifier.size(116.dp),
                )

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = if (tuv.dueMonth != null && tuv.dueYear != null) {
                            "Fällig %02d/%d".format(tuv.dueMonth, tuv.dueYear)
                        } else {
                            "Noch kein Termin"
                        },
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                    )
                    if (!tuv.lastInspectionDate.isNullOrBlank()) {
                        Text(
                            text = "Letzte HU: ${Formatters.dateGerman(tuv.lastInspectionDate)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    val inspectorMeta = listOfNotNull(
                        tuv.lastInspector?.takeIf { it.isNotBlank() },
                        tuv.lastResult?.replace('_', ' ')?.replaceFirstChar { it.uppercase() },
                    ).joinToString(" · ")
                    if (inspectorMeta.isNotBlank()) {
                        Text(
                            text = inspectorMeta,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    if (tuv.recommendation.isNotBlank()) {
                        Text(
                            text = tuv.recommendation,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun StvzoPlaketteCanvas(
    plaketteHex: String,
    dueMonth: Int?,
    dueYear: Int?,
    modifier: Modifier = Modifier,
) {
    val plaketteColor = remember(plaketteHex) {
        runCatching { Color(android.graphics.Color.parseColor(plaketteHex)) }
            .getOrElse { Color(0xFF64748B) }
    }
    val targetMonth = dueMonth?.coerceIn(1, 12) ?: 12
    val yearLabel = dueYear?.let { "%02d".format(it % 100) } ?: "--"

    Canvas(modifier = modifier) {
        val diameter = size.minDimension
        val radius = diameter / 2f
        val center = Offset(size.width / 2f, size.height / 2f)

        // Outer colored sticker circle
        drawCircle(
            color = plaketteColor,
            radius = radius - 2.dp.toPx(),
            center = center,
        )

        // Authentic StVZO black 11-to-1 top orientation arc on outer rim
        val rimStroke = 5.dp.toPx()
        val rimInset = rimStroke / 2f + 2.dp.toPx()
        drawArc(
            color = Color(0xFF111827),
            startAngle = -120f,
            sweepAngle = 60f,
            useCenter = false,
            topLeft = Offset(center.x - radius + rimInset, center.y - radius + rimInset),
            size = Size((radius - rimInset) * 2f, (radius - rimInset) * 2f),
            style = Stroke(width = rimStroke, cap = StrokeCap.Butt),
        )

        // Outer border ring
        drawCircle(
            color = Color(0xFF111827),
            radius = radius - 2.dp.toPx(),
            center = center,
            style = Stroke(width = 2.dp.toPx()),
        )

        // Inner center ring separating month ring & year
        val innerRadius = radius * 0.44f
        drawCircle(
            color = Color(0xFF111827),
            radius = innerRadius,
            center = center,
            style = Stroke(width = 1.6.dp.toPx()),
        )

        val monthRingRadius = radius * 0.68f
        val monthPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.parseColor("#111827")
            textAlign = Paint.Align.CENTER
            textSize = radius * 0.21f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val yearPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.parseColor("#111827")
            textAlign = Paint.Align.CENTER
            textSize = radius * 0.48f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }

        // Draw 12 months rotated so targetMonth sits at 12 o'clock (-90 deg)
        val nativeCanvas = drawContext.canvas.nativeCanvas
        val monthMetrics = monthPaint.fontMetrics
        val monthTextOffsetY = -(monthMetrics.ascent + monthMetrics.descent) / 2f

        for (month in 1..12) {
            val offsetSteps = month - targetMonth
            val angleDeg = -90.0 + offsetSteps * 30.0
            val angleRad = angleDeg * PI / 180.0
            val x = center.x + (monthRingRadius * cos(angleRad)).toFloat()
            val y = center.y + (monthRingRadius * sin(angleRad)).toFloat() + monthTextOffsetY
            nativeCanvas.drawText(month.toString(), x, y, monthPaint)
        }

        // Center 2-digit year
        val yearMetrics = yearPaint.fontMetrics
        val yearY = center.y - (yearMetrics.ascent + yearMetrics.descent) / 2f
        nativeCanvas.drawText(yearLabel, center.x, yearY, yearPaint)
    }
}

@Composable
private fun BrakeAxisSection(axis: BrakeAxisStatus) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
            text = axis.label,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.SemiBold,
        )
        WearBarRow(
            label = "Bremsbeläge",
            wearPercent = axis.padsWearPercent,
            remainingKm = axis.padsRemainingKm,
            severity = axis.padsSeverity,
        )
        WearBarRow(
            label = "Bremsscheiben",
            wearPercent = axis.discsWearPercent,
            remainingKm = axis.discsRemainingKm,
            severity = axis.discsSeverity,
        )
    }
}

@Composable
private fun WearBarRow(
    label: String,
    wearPercent: Double,
    remainingKm: Int?,
    severity: String,
) {
    val pct = wearPercent.coerceIn(0.0, 100.0)
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            val rightText = if (remainingKm != null) {
                "${pct.toInt()} % · noch ~${Formatters.km(remainingKm)}"
            } else {
                "${pct.toInt()} % Verschleiß"
            }
            Text(
                text = rightText,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = severityColor(severity),
            )
        }
        LinearProgressIndicator(
            progress = { (pct / 100.0).toFloat() },
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp),
            color = severityColor(severity),
            trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
            strokeCap = StrokeCap.Round,
        )
    }
}

@Composable
private fun TireCard(
    analysis: TireAnalysis,
    tireSet: TireSet?,
) {
    val seasonIcon = when (analysis.season) {
        "winter" -> Icons.Rounded.AcUnit
        "sommer" -> Icons.Rounded.WbSunny
        else -> Icons.Rounded.AllInclusive
    }

    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        ),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f),
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = if (analysis.isMounted) {
                            MaterialTheme.colorScheme.primaryContainer
                        } else {
                            MaterialTheme.colorScheme.surfaceContainerHighest
                        },
                        contentColor = if (analysis.isMounted) {
                            MaterialTheme.colorScheme.onPrimaryContainer
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        },
                        modifier = Modifier.size(40.dp),
                    ) {
                        Icon(
                            imageVector = seasonIcon,
                            contentDescription = null,
                            modifier = Modifier.padding(8.dp),
                        )
                    }
                    Column {
                        Text(
                            text = listOfNotNull(analysis.brand, analysis.model).joinToString(" "),
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            text = "${Formatters.seasonLabel(analysis.season)} · ${analysis.size}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                Column(
                    horizontalAlignment = Alignment.End,
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    if (analysis.isMounted) {
                        StatusBadge(text = "Montiert", severity = "ok")
                    }
                    if (analysis.seasonalMismatch) {
                        StatusBadge(text = "Saison prüfen", severity = "warning")
                    }
                }
            }

            // DOT age & Min/Avg Tread Depth
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                MetricTile(
                    label = "DOT / Alter",
                    value = listOfNotNull(
                        analysis.dotCode?.let { "DOT $it" },
                        analysis.ageYears?.let { "${Formatters.decimal(it)} J." },
                    ).joinToString(" · ").ifBlank { "–" },
                    modifier = Modifier.weight(1f),
                )
                MetricTile(
                    label = "Profiltiefe (Min)",
                    value = analysis.minTreadMm?.let { Formatters.decimal(it, "mm") } ?: "–",
                    accentColor = severityColor(analysis.severity),
                    modifier = Modifier.weight(1f),
                )
            }

            // Individual 4-wheel tread depths if recorded
            if (tireSet != null && listOf(
                    tireSet.treadDepthFlMm,
                    tireSet.treadDepthFrMm,
                    tireSet.treadDepthRlMm,
                    tireSet.treadDepthRrMm,
                ).any { it != null }
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    WheelChip("VL", tireSet.treadDepthFlMm, Modifier.weight(1f))
                    WheelChip("VR", tireSet.treadDepthFrMm, Modifier.weight(1f))
                    WheelChip("HL", tireSet.treadDepthRlMm, Modifier.weight(1f))
                    WheelChip("HR", tireSet.treadDepthRrMm, Modifier.weight(1f))
                }
            }

            val extraMeta = listOfNotNull(
                tireSet?.pressureFrontBar?.let { "Druck VA ${Formatters.decimal(it, "bar")}" },
                tireSet?.pressureRearBar?.let { "HA ${Formatters.decimal(it, "bar")}" },
                tireSet?.storageLocation?.takeIf { it.isNotBlank() }?.let { "Lager: $it" },
            ).joinToString(" · ")
            if (extraMeta.isNotBlank()) {
                Text(
                    text = extraMeta,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            if (analysis.recommendation.isNotBlank()) {
                Text(
                    text = analysis.recommendation,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface,
                )
            }
        }
    }
}

@Composable
private fun MetricTile(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    accentColor: Color? = null,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceContainer,
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(2.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = accentColor ?: MaterialTheme.colorScheme.onSurface,
            )
        }
    }
}

@Composable
private fun WheelChip(label: String, depthMm: Double?, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Column(
            modifier = Modifier.padding(vertical = 6.dp, horizontal = 4.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                text = depthMm?.let { "${Formatters.decimal(it)} mm" } ?: "–",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}
