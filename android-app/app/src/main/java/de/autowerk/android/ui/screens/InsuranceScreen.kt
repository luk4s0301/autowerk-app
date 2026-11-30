package de.autowerk.android.ui.screens

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.CarRepair
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Email
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import de.autowerk.android.data.Formatters
import de.autowerk.android.data.InsuranceInput
import de.autowerk.android.data.VehicleInsurance
import de.autowerk.android.data.VehicleOverview
import de.autowerk.android.ui.components.SectionHeader
import de.autowerk.android.ui.components.StatusBadge
import de.autowerk.android.ui.components.severityColor
import de.autowerk.android.ui.components.severityContainerColor
import de.autowerk.android.ui.components.severityOnContainerColor
import kotlin.math.abs

@Composable
fun InsuranceScreen(
    overview: VehicleOverview,
    isActionRunning: Boolean,
    onSaveInsurance: (InsuranceInput) -> Unit,
    onMessage: (String) -> Unit,
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var showEditDialog by remember { mutableStateOf(false) }

    val insurance = overview.insurance
    val status = overview.insuranceStatus

    fun dialPhone(rawNumber: String) {
        val cleaned = rawNumber.trim()
        if (cleaned.isEmpty()) return
        try {
            val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$cleaned"))
            context.startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            onMessage("Telefon-App konnte nicht geöffnet werden.")
        }
    }

    if (insurance == null) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(16.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                ),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Shield,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(48.dp),
                    )
                    Text(
                        text = "Noch keine Kfz-Versicherung hinterlegt",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        text = "Hinterlege Gesellschaft, Vertragsnummer, Schadenhotline und dein jährliches Kilometer-Kontingent – im Notfall alles mit einem Tipp griffbereit.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(4.dp))
                    Button(
                        onClick = { showEditDialog = true },
                        enabled = !isActionRunning,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Add,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(Modifier.width(6.dp))
                        Text("Versicherung anlegen")
                    }
                }
            }
        }
    } else {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Provider + Coverage Header + Policy Number + 1-Tap Hotline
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
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top,
                        ) {
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(
                                    text = insurance.providerName,
                                    style = MaterialTheme.typography.headlineSmall,
                                    fontWeight = FontWeight.Bold,
                                )
                                Surface(
                                    shape = RoundedCornerShape(999.dp),
                                    color = MaterialTheme.colorScheme.primaryContainer,
                                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                ) {
                                    Text(
                                        text = Formatters.coverageLabel(insurance.coverageType),
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = FontWeight.SemiBold,
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                                    )
                                }
                            }
                            FilledTonalButton(
                                onClick = { showEditDialog = true },
                                enabled = !isActionRunning,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Edit,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp),
                                )
                                Spacer(Modifier.width(6.dp))
                                Text("Bearbeiten")
                            }
                        }

                        // Policy Number with 1-Tap Copy
                        if (!insurance.policyNumber.isNullOrBlank()) {
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = MaterialTheme.colorScheme.surfaceContainer,
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "Versicherungs- / Policennummer",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                        Text(
                                            text = insurance.policyNumber,
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.SemiBold,
                                        )
                                    }
                                    IconButton(
                                        onClick = {
                                            clipboard.setText(AnnotatedString(insurance.policyNumber))
                                            onMessage("Policennummer kopiert.")
                                        },
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.ContentCopy,
                                            contentDescription = "Kopieren",
                                            tint = MaterialTheme.colorScheme.primary,
                                        )
                                    }
                                }
                            }
                        }

                        // 1-Tap Schadenhotline & Pannenhilfe
                        val claimsNumber = insurance.phoneClaims ?: insurance.phoneGeneral
                        if (!claimsNumber.isNullOrBlank()) {
                            Button(
                                onClick = { dialPhone(claimsNumber) },
                                modifier = Modifier.fillMaxWidth(),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.error,
                                    contentColor = MaterialTheme.colorScheme.onError,
                                ),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Call,
                                    contentDescription = null,
                                    modifier = Modifier.size(20.dp),
                                )
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = if (!insurance.phoneClaims.isNullOrBlank()) {
                                        "Schadenhotline anrufen · ${insurance.phoneClaims}"
                                    } else {
                                        "Versicherung anrufen · $claimsNumber"
                                    },
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                        }

                        if (insurance.hasRoadsideAssistance && !insurance.roadsidePhone.isNullOrBlank()) {
                            FilledTonalButton(
                                onClick = { dialPhone(insurance.roadsidePhone) },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.CarRepair,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp),
                                )
                                Spacer(Modifier.width(8.dp))
                                Text("Schutzbrief / Pannenhilfe · ${insurance.roadsidePhone}")
                            }
                        }
                    }
                }
            }

            // Kilometer-Kontingent Progress Card
            if (status.agreedAnnualKm != null) {
                item {
                    val remaining = status.kmRemainingInPeriod
                    val usagePct = (status.kmUsagePercent ?: 0.0).coerceAtLeast(0.0)
                    val progressFraction = (usagePct / 100.0).toFloat().coerceIn(0f, 1f)

                    Card(
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                        ),
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = "Kilometer-Kontingent",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                StatusBadge(
                                    text = "${usagePct.toInt()} % genutzt",
                                    severity = status.kmSeverity,
                                )
                            }

                            val remainingHeadline = when {
                                remaining == null -> "Kontingent: ${Formatters.km(status.agreedAnnualKm)} / Jahr"
                                remaining >= 0 -> "Noch ${Formatters.km(remaining)} frei"
                                else -> "${Formatters.km(abs(remaining))} über Limit"
                            }
                            Text(
                                text = remainingHeadline,
                                style = MaterialTheme.typography.headlineSmall,
                                fontWeight = FontWeight.Bold,
                                color = severityColor(status.kmSeverity),
                            )

                            LinearProgressIndicator(
                                progress = { progressFraction },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(10.dp),
                                color = severityColor(status.kmSeverity),
                                trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
                                strokeCap = StrokeCap.Round,
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(
                                    text = "Gefahren: ${Formatters.km(status.kmDrivenInPeriod)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Text(
                                    text = "Vereinbart: ${Formatters.km(status.agreedAnnualKm)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }

                            if (status.projectedAnnualKm != null) {
                                Text(
                                    text = "Hochrechnung: ca. ${Formatters.km(status.projectedAnnualKm)} / Jahr",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            if (status.recommendation.isNotBlank()) {
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = severityContainerColor(status.kmSeverity),
                                    contentColor = severityOnContainerColor(status.kmSeverity),
                                ) {
                                    Text(
                                        text = status.recommendation,
                                        style = MaterialTheme.typography.bodySmall,
                                        modifier = Modifier.padding(10.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Beitrag, Selbstbeteiligung, SF-Klassen & Kündigungsfrist
            item {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                    ),
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        SectionHeader(title = "Beitrag & Vertrag")
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Surface(
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(14.dp),
                                color = MaterialTheme.colorScheme.surfaceContainer,
                            ) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text(
                                        text = "Monatlich",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    Text(
                                        text = Formatters.eur(status.monthlyCostEur),
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                            }
                            Surface(
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(14.dp),
                                color = MaterialTheme.colorScheme.surfaceContainer,
                            ) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text(
                                        text = "Jährlich",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    Text(
                                        text = Formatters.eur(status.annualCostEur),
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                            }
                        }

                        if (insurance.premiumAmountEur != null) {
                            InfoRow(
                                label = "Zahlweise",
                                value = "${Formatters.eur(insurance.premiumAmountEur)} (${Formatters.paymentIntervalLabel(insurance.paymentInterval)})",
                            )
                        }
                        if (insurance.deductibleTeilkaskoEur != null || insurance.deductibleVollkaskoEur != null) {
                            val sbText = listOfNotNull(
                                insurance.deductibleTeilkaskoEur?.let { "TK ${Formatters.eur(it)}" },
                                insurance.deductibleVollkaskoEur?.let { "VK ${Formatters.eur(it)}" },
                            ).joinToString(" · ")
                            InfoRow(label = "Selbstbeteiligung", value = sbText)
                        }
                        if (!insurance.sfClassHaftpflicht.isNullOrBlank() || !insurance.sfClassVollkasko.isNullOrBlank()) {
                            val sfText = listOfNotNull(
                                insurance.sfClassHaftpflicht?.let { "KH $it" },
                                insurance.sfClassVollkasko?.let { "VK $it" },
                            ).joinToString(" · ")
                            InfoRow(label = "SF-Klasse", value = sfText)
                        }
                        if (!insurance.contractRenewalDate.isNullOrBlank()) {
                            InfoRow(
                                label = "Hauptfälligkeit",
                                value = Formatters.dateGerman(insurance.contractRenewalDate),
                            )
                        }
                        if (!status.cancellationDeadlineDate.isNullOrBlank()) {
                            val daysText = status.daysUntilCancellationDeadline?.let { days ->
                                when {
                                    days < 0 -> "Frist abgelaufen"
                                    days == 0 -> "Heute letzter Tag"
                                    else -> "noch $days Tage"
                                }
                            }
                            InfoRow(
                                label = "Kündigungsfrist",
                                value = listOfNotNull(
                                    Formatters.dateGerman(status.cancellationDeadlineDate),
                                    daysText,
                                ).joinToString(" · "),
                            )
                        }
                    }
                }
            }

            // Adresse & Kontakte
            val hasContactInfo = listOf(
                insurance.addressStreet,
                insurance.addressZipCity,
                insurance.phoneGeneral,
                insurance.email,
                insurance.agentName,
                insurance.website,
                insurance.notes,
            ).any { !it.isNullOrBlank() }

            if (hasContactInfo) {
                item {
                    Card(
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                        ),
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            SectionHeader(title = "Adresse & Kontakte")

                            val address = listOfNotNull(
                                insurance.addressStreet?.takeIf { it.isNotBlank() },
                                insurance.addressZipCity?.takeIf { it.isNotBlank() },
                            ).joinToString(", ")
                            if (address.isNotBlank()) {
                                ContactRow(icon = Icons.Rounded.LocationOn, label = "Adresse", value = address)
                            }
                            if (!insurance.phoneGeneral.isNullOrBlank()) {
                                ContactRow(
                                    icon = Icons.Rounded.Phone,
                                    label = "Telefon allgemein",
                                    value = insurance.phoneGeneral,
                                    onClick = { dialPhone(insurance.phoneGeneral) },
                                )
                            }
                            if (!insurance.email.isNullOrBlank()) {
                                ContactRow(
                                    icon = Icons.Rounded.Email,
                                    label = "E-Mail",
                                    value = insurance.email,
                                    onClick = {
                                        try {
                                            context.startActivity(
                                                Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:${insurance.email.trim()}"))
                                            )
                                        } catch (_: ActivityNotFoundException) {
                                            onMessage("Keine E-Mail-App verfügbar.")
                                        }
                                    },
                                )
                            }
                            if (!insurance.agentName.isNullOrBlank()) {
                                ContactRow(
                                    icon = Icons.Rounded.Person,
                                    label = "Ansprechpartner",
                                    value = insurance.agentName,
                                )
                            }
                            if (!insurance.website.isNullOrBlank()) {
                                ContactRow(
                                    icon = Icons.Rounded.Language,
                                    label = "Website",
                                    value = insurance.website,
                                    onClick = {
                                        val url = if (insurance.website.startsWith("http", ignoreCase = true)) {
                                            insurance.website
                                        } else {
                                            "https://${insurance.website}"
                                        }
                                        try {
                                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                        } catch (_: ActivityNotFoundException) {
                                            onMessage("Browser konnte nicht geöffnet werden.")
                                        }
                                    },
                                )
                            }
                            if (!insurance.notes.isNullOrBlank()) {
                                HorizontalDivider()
                                Text(
                                    text = insurance.notes,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showEditDialog) {
        InsuranceEditDialog(
            initial = insurance,
            currentVehicleMileage = overview.vehicle.currentMileageKm,
            onDismiss = { showEditDialog = false },
            onSave = { input ->
                showEditDialog = false
                onSaveInsurance(input)
            },
        )
    }
}

@Composable
private fun InfoRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.Medium,
        )
    }
}

@Composable
private fun ContactRow(
    icon: ImageVector,
    label: String,
    value: String,
    onClick: (() -> Unit)? = null,
) {
    val content: @Composable () -> Unit = {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(20.dp),
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    text = value,
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (onClick != null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                )
            }
        }
    }

    if (onClick != null) {
        Surface(
            onClick = onClick,
            shape = RoundedCornerShape(10.dp),
            color = MaterialTheme.colorScheme.surfaceContainerLow,
        ) {
            content()
        }
    } else {
        content()
    }
}

@Composable
private fun InsuranceEditDialog(
    initial: VehicleInsurance?,
    currentVehicleMileage: Int,
    onDismiss: () -> Unit,
    onSave: (InsuranceInput) -> Unit,
) {
    var providerName by remember { mutableStateOf(initial?.providerName.orEmpty()) }
    var policyNumber by remember { mutableStateOf(initial?.policyNumber.orEmpty()) }
    var coverageType by remember { mutableStateOf(initial?.coverageType ?: "teilkasko") }
    var premiumAmount by remember { mutableStateOf(initial?.premiumAmountEur?.toString().orEmpty()) }
    var paymentInterval by remember { mutableStateOf(initial?.paymentInterval ?: "jaehrlich") }
    var deductibleTk by remember { mutableStateOf(initial?.deductibleTeilkaskoEur?.toString().orEmpty()) }
    var deductibleVk by remember { mutableStateOf(initial?.deductibleVollkaskoEur?.toString().orEmpty()) }
    var sfKh by remember { mutableStateOf(initial?.sfClassHaftpflicht.orEmpty()) }
    var sfVk by remember { mutableStateOf(initial?.sfClassVollkasko.orEmpty()) }
    var agreedAnnualKm by remember { mutableStateOf(initial?.agreedAnnualKm?.toString().orEmpty()) }
    var kmPeriodStartDate by remember { mutableStateOf(initial?.kmPeriodStartDate.orEmpty()) }
    var kmPeriodStartMileage by remember {
        mutableStateOf(
            initial?.kmPeriodStartMileage?.toString()
                ?: if (initial == null) currentVehicleMileage.toString() else ""
        )
    }
    var contractRenewalDate by remember { mutableStateOf(initial?.contractRenewalDate.orEmpty()) }
    var cancellationNoticeDays by remember {
        mutableStateOf((initial?.cancellationNoticeDays ?: 30).toString())
    }
    var phoneClaims by remember { mutableStateOf(initial?.phoneClaims.orEmpty()) }
    var phoneGeneral by remember { mutableStateOf(initial?.phoneGeneral.orEmpty()) }
    var hasRoadside by remember { mutableStateOf(initial?.hasRoadsideAssistance ?: false) }
    var roadsidePhone by remember { mutableStateOf(initial?.roadsidePhone.orEmpty()) }
    var addressStreet by remember { mutableStateOf(initial?.addressStreet.orEmpty()) }
    var addressZipCity by remember { mutableStateOf(initial?.addressZipCity.orEmpty()) }
    var email by remember { mutableStateOf(initial?.email.orEmpty()) }
    var agentName by remember { mutableStateOf(initial?.agentName.orEmpty()) }
    var website by remember { mutableStateOf(initial?.website.orEmpty()) }
    var notes by remember { mutableStateOf(initial?.notes.orEmpty()) }
    var providerError by remember { mutableStateOf<String?>(null) }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth(0.94f)
                .heightIn(max = 680.dp),
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    text = if (initial == null) "Versicherung anlegen" else "Versicherung bearbeiten",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                )
                Spacer(Modifier.height(12.dp))

                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    OutlinedTextField(
                        value = providerName,
                        onValueChange = {
                            providerName = it
                            providerError = null
                        },
                        label = { Text("Versicherungsgesellschaft *") },
                        placeholder = { Text("z. B. HUK24, Allianz, Check24") },
                        isError = providerError != null,
                        supportingText = providerError?.let { msg -> { Text(msg) } },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    Text(
                        text = "Deckungsart",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        listOf(
                            "haftpflicht" to "Haftpflicht",
                            "teilkasko" to "Teilkasko",
                            "vollkasko" to "Vollkasko",
                        ).forEach { (key, label) ->
                            FilterChip(
                                selected = coverageType == key,
                                onClick = { coverageType = key },
                                label = { Text(label) },
                            )
                        }
                    }

                    OutlinedTextField(
                        value = policyNumber,
                        onValueChange = { policyNumber = it },
                        label = { Text("Policen- / Vertragsnummer") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = premiumAmount,
                            onValueChange = { premiumAmount = it },
                            label = { Text("Beitrag (€)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = agreedAnnualKm,
                            onValueChange = { agreedAnnualKm = it.filter { ch -> ch.isDigit() } },
                            label = { Text("Jahres-km") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                    }

                    Text(
                        text = "Zahlungsintervall",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        listOf(
                            "monatlich" to "Monatlich",
                            "vierteljaehrlich" to "1/4-jährl.",
                            "halbjaehrlich" to "1/2-jährl.",
                            "jaehrlich" to "Jährlich",
                        ).forEach { (key, label) ->
                            FilterChip(
                                selected = paymentInterval == key,
                                onClick = { paymentInterval = key },
                                label = { Text(label) },
                            )
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = kmPeriodStartDate,
                            onValueChange = { kmPeriodStartDate = it },
                            label = { Text("km-Startdatum") },
                            placeholder = { Text("JJJJ-MM-TT") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = kmPeriodStartMileage,
                            onValueChange = { kmPeriodStartMileage = it.filter { ch -> ch.isDigit() } },
                            label = { Text("Start-km") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = deductibleTk,
                            onValueChange = { deductibleTk = it },
                            label = { Text("SB Teilkasko (€)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = deductibleVk,
                            onValueChange = { deductibleVk = it },
                            label = { Text("SB Vollkasko (€)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = sfKh,
                            onValueChange = { sfKh = it },
                            label = { Text("SF-Klasse KH") },
                            placeholder = { Text("z. B. SF 12") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = sfVk,
                            onValueChange = { sfVk = it },
                            label = { Text("SF-Klasse VK") },
                            placeholder = { Text("z. B. SF 10") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = contractRenewalDate,
                            onValueChange = { contractRenewalDate = it },
                            label = { Text("Verlängerung") },
                            placeholder = { Text("JJJJ-MM-TT") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = cancellationNoticeDays,
                            onValueChange = { cancellationNoticeDays = it.filter { ch -> ch.isDigit() } },
                            label = { Text("Frist (Tage)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                    }

                    OutlinedTextField(
                        value = phoneClaims,
                        onValueChange = { phoneClaims = it },
                        label = { Text("Schadenhotline (1-Tap Anruf)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = phoneGeneral,
                        onValueChange = { phoneGeneral = it },
                        label = { Text("Telefon allgemein") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Schutzbrief / Pannenhilfe enthalten")
                        Switch(
                            checked = hasRoadside,
                            onCheckedChange = { hasRoadside = it },
                        )
                    }
                    if (hasRoadside) {
                        OutlinedTextField(
                            value = roadsidePhone,
                            onValueChange = { roadsidePhone = it },
                            label = { Text("Pannenhilfe-Telefon") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }

                    OutlinedTextField(
                        value = addressStreet,
                        onValueChange = { addressStreet = it },
                        label = { Text("Straße & Hausnummer") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = addressZipCity,
                        onValueChange = { addressZipCity = it },
                        label = { Text("PLZ & Ort") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it },
                        label = { Text("E-Mail") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = agentName,
                        onValueChange = { agentName = it },
                        label = { Text("Ansprechpartner") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = website,
                        onValueChange = { website = it },
                        label = { Text("Website") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text("Notizen") },
                        maxLines = 3,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                Spacer(Modifier.height(14.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                ) {
                    TextButton(onClick = onDismiss) {
                        Text("Abbrechen")
                    }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        onClick = {
                            if (providerName.trim().isEmpty()) {
                                providerError = "Bitte Gesellschaft angeben."
                                return@Button
                            }
                            onSave(
                                InsuranceInput(
                                    providerName = providerName.trim(),
                                    policyNumber = policyNumber.trim().ifEmpty { null },
                                    coverageType = coverageType,
                                    deductibleTeilkaskoEur = parseDecimal(deductibleTk),
                                    deductibleVollkaskoEur = parseDecimal(deductibleVk),
                                    sfClassHaftpflicht = sfKh.trim().ifEmpty { null },
                                    sfClassVollkasko = sfVk.trim().ifEmpty { null },
                                    premiumAmountEur = parseDecimal(premiumAmount),
                                    paymentInterval = paymentInterval,
                                    agreedAnnualKm = agreedAnnualKm.toIntOrNull(),
                                    kmPeriodStartDate = kmPeriodStartDate.trim().ifEmpty { null },
                                    kmPeriodStartMileage = kmPeriodStartMileage.toIntOrNull(),
                                    contractStartDate = initial?.contractStartDate,
                                    contractRenewalDate = contractRenewalDate.trim().ifEmpty { null },
                                    cancellationNoticeDays = cancellationNoticeDays.toIntOrNull() ?: 30,
                                    addressStreet = addressStreet.trim().ifEmpty { null },
                                    addressZipCity = addressZipCity.trim().ifEmpty { null },
                                    phoneGeneral = phoneGeneral.trim().ifEmpty { null },
                                    phoneClaims = phoneClaims.trim().ifEmpty { null },
                                    email = email.trim().ifEmpty { null },
                                    agentName = agentName.trim().ifEmpty { null },
                                    website = website.trim().ifEmpty { null },
                                    hasRoadsideAssistance = hasRoadside,
                                    roadsidePhone = roadsidePhone.trim().ifEmpty { null },
                                    notes = notes.trim().ifEmpty { null },
                                )
                            )
                        },
                    ) {
                        Text("Speichern")
                    }
                }
            }
        }
    }
}

private fun parseDecimal(raw: String): Double? =
    raw.trim().replace(',', '.').toDoubleOrNull()
