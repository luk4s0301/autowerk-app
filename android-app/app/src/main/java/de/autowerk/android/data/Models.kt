package de.autowerk.android.data

import java.text.NumberFormat
import java.util.Locale

data class Vehicle(
    val id: String,
    val nickname: String?,
    val make: String,
    val model: String,
    val variant: String?,
    val hsn: String?,
    val tsn: String?,
    val vin: String?,
    val licensePlate: String?,
    val firstRegistration: String?,
    val modelYear: Int?,
    val fuelType: String,
    val transmission: String,
    val powerKw: Int?,
    val displacementCc: Int?,
    val engineCode: String?,
    val color: String?,
    val currentMileageKm: Int,
    val annualMileageKm: Int,
    val mileageUpdatedAt: String,
    val purchaseDate: String?,
    val insuranceInfo: String?,
    val workshopName: String?,
    val workshopPhone: String?,
    val notes: String?,
    val isDemo: Boolean,
) {
    val displayTitle: String
        get() = nickname?.takeIf { it.isNotBlank() } ?: "$make $model"

    val subtitle: String
        get() = listOfNotNull(
            "$make $model".takeIf { nickname != null && nickname.isNotBlank() },
            variant?.takeIf { it.isNotBlank() },
            licensePlate?.takeIf { it.isNotBlank() },
        ).joinToString(" · ")
}

data class IntervalStatus(
    val category: String,
    val label: String,
    val intervalMonths: Int?,
    val intervalKm: Int?,
    val source: String,
    val confidence: String,
    val lastPerformedAt: String?,
    val lastMileageKm: Int?,
    val nextDueDate: String?,
    val nextDueKm: Int?,
    val daysRemaining: Int?,
    val kmRemaining: Int?,
    val estimatedDaysByKm: Int?,
    val effectiveDaysRemaining: Int?,
    val progressPercent: Double,
    val severity: String,
    val humanCountdown: String,
    val recommendation: String,
    val notApplicable: Boolean = false,
)

data class TuvStatus(
    val lastInspectionDate: String?,
    val nextDueDate: String?,
    val dueMonth: Int?,
    val dueYear: Int?,
    val daysRemaining: Int?,
    val severity: String,
    val plaketteColorHex: String,
    val plaketteColorName: String,
    val humanCountdown: String,
    val recommendation: String,
    val lastInspector: String?,
    val lastResult: String?,
)

data class BrakeAxisStatus(
    val axis: String,
    val label: String,
    val padsLastDate: String?,
    val padsLastKm: Int?,
    val padsKmSince: Int?,
    val padsEstimatedLifeKm: Int,
    val padsRemainingKm: Int?,
    val padsWearPercent: Double,
    val padsSeverity: String,
    val discsLastDate: String?,
    val discsLastKm: Int?,
    val discsKmSince: Int?,
    val discsEstimatedLifeKm: Int,
    val discsRemainingKm: Int?,
    val discsWearPercent: Double,
    val discsSeverity: String,
)

data class BrakesOverview(
    val front: BrakeAxisStatus,
    val rear: BrakeAxisStatus,
    val fluidStatus: IntervalStatus?,
)

data class TireAnalysis(
    val tireSetId: String,
    val season: String,
    val brand: String,
    val model: String?,
    val size: String,
    val isMounted: Boolean,
    val dotCode: String?,
    val manufactureYear: Int?,
    val manufactureWeek: Int?,
    val ageYears: Double?,
    val minTreadMm: Double?,
    val avgTreadMm: Double?,
    val severity: String,
    val headline: String,
    val recommendation: String,
    val seasonalMismatch: Boolean,
)

data class TireSet(
    val id: String,
    val vehicleId: String,
    val season: String,
    val brand: String,
    val model: String?,
    val size: String,
    val dotCode: String?,
    val manufactureYear: Int?,
    val manufactureWeek: Int?,
    val isMounted: Boolean,
    val treadDepthFlMm: Double?,
    val treadDepthFrMm: Double?,
    val treadDepthRlMm: Double?,
    val treadDepthRrMm: Double?,
    val kmDriven: Int?,
    val pressureFrontBar: Double?,
    val pressureRearBar: Double?,
    val storageLocation: String?,
    val notes: String?,
)

data class SmartAlert(
    val id: String,
    val vehicleId: String,
    val area: String,
    val severity: String,
    val title: String,
    val message: String,
    val dueInfo: String?,
    val actionLabel: String?,
    val actionTab: String?,
)

data class VehicleInsurance(
    val id: String,
    val vehicleId: String,
    val providerName: String,
    val policyNumber: String?,
    val coverageType: String,
    val deductibleTeilkaskoEur: Double?,
    val deductibleVollkaskoEur: Double?,
    val sfClassHaftpflicht: String?,
    val sfClassVollkasko: String?,
    val premiumAmountEur: Double?,
    val paymentInterval: String,
    val agreedAnnualKm: Int?,
    val kmPeriodStartDate: String?,
    val kmPeriodStartMileage: Int?,
    val contractStartDate: String?,
    val contractRenewalDate: String?,
    val cancellationNoticeDays: Int?,
    val addressStreet: String?,
    val addressZipCity: String?,
    val phoneGeneral: String?,
    val phoneClaims: String?,
    val email: String?,
    val agentName: String?,
    val website: String?,
    val hasRoadsideAssistance: Boolean,
    val roadsidePhone: String?,
    val notes: String?,
    val updatedAt: String,
)

data class InsuranceStatus(
    val hasInsurance: Boolean,
    val providerName: String?,
    val policyNumber: String?,
    val coverageType: String?,
    val monthlyCostEur: Double?,
    val annualCostEur: Double?,
    val agreedAnnualKm: Int?,
    val kmDrivenInPeriod: Int?,
    val kmRemainingInPeriod: Int?,
    val kmUsagePercent: Double?,
    val projectedAnnualKm: Int?,
    val kmSeverity: String,
    val cancellationDeadlineDate: String?,
    val daysUntilCancellationDeadline: Int?,
    val headline: String,
    val recommendation: String,
)

data class InsuranceInput(
    val providerName: String,
    val policyNumber: String? = null,
    val coverageType: String = "teilkasko",
    val deductibleTeilkaskoEur: Double? = null,
    val deductibleVollkaskoEur: Double? = null,
    val sfClassHaftpflicht: String? = null,
    val sfClassVollkasko: String? = null,
    val premiumAmountEur: Double? = null,
    val paymentInterval: String = "jaehrlich",
    val agreedAnnualKm: Int? = null,
    val kmPeriodStartDate: String? = null,
    val kmPeriodStartMileage: Int? = null,
    val contractStartDate: String? = null,
    val contractRenewalDate: String? = null,
    val cancellationNoticeDays: Int? = 30,
    val addressStreet: String? = null,
    val addressZipCity: String? = null,
    val phoneGeneral: String? = null,
    val phoneClaims: String? = null,
    val email: String? = null,
    val agentName: String? = null,
    val website: String? = null,
    val hasRoadsideAssistance: Boolean = false,
    val roadsidePhone: String? = null,
    val notes: String? = null,
)

data class ResearchJob(
    val id: String,
    val vehicleId: String,
    val status: String,
    val progress: Int,
    val currentStep: String,
    val summaryText: String?,
    val errorMessage: String?,
    val completedAt: String?,
)

data class VehicleOverview(
    val vehicle: Vehicle,
    val healthScore: Int,
    val overallSeverity: String,
    val assistantSummary: String,
    val alerts: List<SmartAlert>,
    val intervals: List<IntervalStatus>,
    val tuvStatus: TuvStatus,
    val brakes: BrakesOverview,
    val tireAnalyses: List<TireAnalysis>,
    val insurance: VehicleInsurance?,
    val insuranceStatus: InsuranceStatus,
    val latestResearch: ResearchJob?,
    val totalMaintenanceCostEur: Double,
    val recordsCount: Int,
)

data class MaintenanceRecord(
    val id: String,
    val vehicleId: String,
    val category: String,
    val title: String,
    val performedAt: String,
    val mileageKm: Int?,
    val costEur: Double?,
    val workshop: String?,
    val oilSpec: String?,
    val partsUsed: String?,
    val nextDueDate: String?,
    val nextDueKm: Int?,
    val notes: String?,
)

data class VehicleDocument(
    val id: String,
    val vehicleId: String,
    val folder: String,
    val title: String,
    val originalFilename: String,
    val mimeType: String,
    val fileSizeBytes: Long,
    val documentDate: String?,
    val maintenanceRecordId: String?,
    val notes: String?,
    val createdAt: String,
)

data class VehicleDetails(
    val overview: VehicleOverview,
    val maintenance: List<MaintenanceRecord>,
    val tires: List<TireSet>,
    val documents: List<VehicleDocument>,
)

data class HealthCheckResult(
    val status: String,
    val version: String,
    val timestamp: String,
)

object DocumentFolders {
    const val TUV = "tuv_berichte"
    const val INSPEKTION = "inspektion"
    const val SONSTIGES = "sonstiges"

    fun label(folder: String): String = when (folder) {
        TUV -> "TÜV-Berichte"
        INSPEKTION -> "Inspektion"
        else -> "Sonstige Kleinigkeiten"
    }
}

object Formatters {
    private val germanInt: NumberFormat
        get() = NumberFormat.getIntegerInstance(Locale.GERMANY)

    private val germanDec: NumberFormat
        get() = NumberFormat.getNumberInstance(Locale.GERMANY).apply {
            minimumFractionDigits = 0
            maximumFractionDigits = 2
        }

    private val germanCurrency: NumberFormat
        get() = NumberFormat.getNumberInstance(Locale.GERMANY).apply {
            minimumFractionDigits = 2
            maximumFractionDigits = 2
        }

    fun km(value: Int?): String = value?.let { "${germanInt.format(it)} km" } ?: "–"

    fun eur(value: Double?): String = value?.let { "${germanCurrency.format(it)} €" } ?: "–"

    fun decimal(value: Double?, unit: String = ""): String {
        if (value == null) return "–"
        val formatted = germanDec.format(value)
        return if (unit.isNotEmpty()) "$formatted $unit" else formatted
    }

    fun fileSize(bytes: Long): String {
        if (bytes < 1024L) return "$bytes B"
        val kb = bytes / 1024.0
        if (kb < 1024.0) return String.format(Locale.GERMANY, "%.0f KB", kb)
        return String.format(Locale.GERMANY, "%.1f MB", kb / 1024.0)
    }

    fun dateGerman(iso: String?): String {
        if (iso.isNullOrBlank()) return "–"
        val clean = iso.take(10)
        val parts = clean.split("-")
        return when (parts.size) {
            3 -> "${parts[2]}.${parts[1]}.${parts[0]}"
            2 -> "${parts[1]}/${parts[0]}"
            else -> iso
        }
    }

    fun coverageLabel(type: String?): String = when (type) {
        "vollkasko" -> "Vollkasko"
        "teilkasko" -> "Teilkasko"
        "haftpflicht" -> "Haftpflicht"
        else -> "Unbekannt"
    }

    fun paymentIntervalLabel(interval: String?): String = when (interval) {
        "monatlich" -> "monatlich"
        "vierteljaehrlich" -> "vierteljährlich"
        "halbjaehrlich" -> "halbjährlich"
        "jaehrlich" -> "jährlich"
        else -> interval ?: "jährlich"
    }

    fun seasonLabel(season: String): String = when (season) {
        "sommer" -> "Sommerreifen"
        "winter" -> "Winterreifen"
        "ganzjahr" -> "Ganzjahresreifen"
        else -> season
    }

    fun categoryLabel(category: String): String = when (category) {
        "oil_service" -> "Ölservice"
        "inspection" -> "Inspektion"
        "brake_fluid" -> "Bremsflüssigkeit"
        "brakes_front_pads" -> "Bremsbeläge VA"
        "brakes_front_discs" -> "Bremsscheiben VA"
        "brakes_rear_pads" -> "Bremsbeläge HA"
        "brakes_rear_discs" -> "Bremsscheiben HA"
        "timing_belt" -> "Zahnriemen / Kette"
        "spark_plugs" -> "Zündkerzen"
        "air_filter" -> "Luftfilter"
        "cabin_filter" -> "Innenraumfilter"
        "fuel_filter" -> "Kraftstofffilter"
        "ac_service" -> "Klimaservice"
        "transmission_oil" -> "Getriebeöl"
        "battery" -> "Batterie"
        "tires" -> "Reifen / Räder"
        "tuv_hu" -> "TÜV / HU"
        "repair" -> "Reparatur"
        else -> "Sonstiges"
    }
}
