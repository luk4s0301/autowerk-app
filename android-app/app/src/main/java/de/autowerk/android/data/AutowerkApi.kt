package de.autowerk.android.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

class AutowerkApi(context: Context) {

    private val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private val client = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    fun getServerUrl(): String {
        val stored = prefs.getString(KEY_SERVER_URL, DEFAULT_SERVER_URL) ?: DEFAULT_SERVER_URL
        return normalizeUrl(stored)
    }

    fun saveServerUrl(rawUrl: String): String {
        val normalized = normalizeUrl(rawUrl)
        prefs.edit().putString(KEY_SERVER_URL, normalized).apply()
        return normalized
    }

    fun documentFileUrl(docId: String): String = "${getServerUrl()}/api/documents/$docId/file"

    suspend fun checkHealth(overrideUrl: String? = null): HealthCheckResult = withContext(Dispatchers.IO) {
        val base = normalizeUrl(overrideUrl ?: getServerUrl())
        val request = Request.Builder()
            .url("$base/api/health")
            .get()
            .build()
        val json = executeJson(request)
        HealthCheckResult(
            status = json.str("status", "ok"),
            version = json.str("version", "1.0.0"),
            timestamp = json.str("timestamp"),
        )
    }

    suspend fun getVehicles(): List<VehicleOverview> = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${getServerUrl()}/api/vehicles")
            .get()
            .build()
        val json = executeJson(request)
        val overviewsArray = json.optJSONArray("overviews") ?: JSONArray()
        (0 until overviewsArray.length()).map { idx ->
            parseVehicleOverview(overviewsArray.getJSONObject(idx))
        }
    }

    suspend fun getDetails(vehicleId: String): VehicleDetails = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${getServerUrl()}/api/vehicles/$vehicleId/details")
            .get()
            .build()
        val json = executeJson(request)
        val overview = parseVehicleOverview(json.getJSONObject("overview"))
        val maintenance = parseArray(json.optJSONArray("maintenance")) { parseMaintenance(it) }
        val tires = parseArray(json.optJSONArray("tires")) { parseTireSet(it) }
        val documents = parseArray(json.optJSONArray("documents")) { parseDocument(it) }
        VehicleDetails(
            overview = overview,
            maintenance = maintenance,
            tires = tires,
            documents = documents,
        )
    }

    suspend fun updateMileage(
        vehicleId: String,
        mileageKm: Int,
        note: String? = null,
    ): VehicleOverview = withContext(Dispatchers.IO) {
        val payload = JSONObject().apply {
            put("mileageKm", mileageKm)
            if (!note.isNullOrBlank()) put("note", note.trim())
        }
        val request = Request.Builder()
            .url("${getServerUrl()}/api/vehicles/$vehicleId/mileage")
            .post(payload.toString().toRequestBody(JSON_MEDIA_TYPE))
            .build()
        val json = executeJson(request)
        parseVehicleOverview(json.getJSONObject("overview"))
    }

    suspend fun saveInsurance(
        vehicleId: String,
        input: InsuranceInput,
    ): VehicleOverview = withContext(Dispatchers.IO) {
        val payload = JSONObject().apply {
            put("providerName", input.providerName.trim())
            putOptOrNull("policyNumber", input.policyNumber)
            put("coverageType", input.coverageType)
            putOptOrNull("deductibleTeilkaskoEur", input.deductibleTeilkaskoEur)
            putOptOrNull("deductibleVollkaskoEur", input.deductibleVollkaskoEur)
            putOptOrNull("sfClassHaftpflicht", input.sfClassHaftpflicht)
            putOptOrNull("sfClassVollkasko", input.sfClassVollkasko)
            putOptOrNull("premiumAmountEur", input.premiumAmountEur)
            put("paymentInterval", input.paymentInterval)
            putOptOrNull("agreedAnnualKm", input.agreedAnnualKm)
            putOptOrNull("kmPeriodStartDate", input.kmPeriodStartDate)
            putOptOrNull("kmPeriodStartMileage", input.kmPeriodStartMileage)
            putOptOrNull("contractStartDate", input.contractStartDate)
            putOptOrNull("contractRenewalDate", input.contractRenewalDate)
            putOptOrNull("cancellationNoticeDays", input.cancellationNoticeDays)
            putOptOrNull("addressStreet", input.addressStreet)
            putOptOrNull("addressZipCity", input.addressZipCity)
            putOptOrNull("phoneGeneral", input.phoneGeneral)
            putOptOrNull("phoneClaims", input.phoneClaims)
            putOptOrNull("email", input.email)
            putOptOrNull("agentName", input.agentName)
            putOptOrNull("website", input.website)
            put("hasRoadsideAssistance", input.hasRoadsideAssistance)
            putOptOrNull("roadsidePhone", input.roadsidePhone)
            putOptOrNull("notes", input.notes)
        }
        val request = Request.Builder()
            .url("${getServerUrl()}/api/vehicles/$vehicleId/insurance")
            .put(payload.toString().toRequestBody(JSON_MEDIA_TYPE))
            .build()
        val json = executeJson(request)
        parseVehicleOverview(json.getJSONObject("overview"))
    }

    suspend fun startResearch(vehicleId: String): ResearchJob = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${getServerUrl()}/api/vehicles/$vehicleId/research")
            .post("{}".toRequestBody(JSON_MEDIA_TYPE))
            .build()
        val json = executeJson(request)
        parseResearchJob(json.getJSONObject("job"))
    }

    suspend fun uploadDocument(
        vehicleId: String,
        folder: String,
        title: String,
        filename: String,
        mimeType: String,
        bytes: ByteArray,
        documentDate: String? = null,
        notes: String? = null,
    ): VehicleDocument = withContext(Dispatchers.IO) {
        val safeFilename = ensureAllowedExtension(filename, mimeType)
        val fileMediaType = (mimeType.ifBlank { "application/pdf" }).toMediaTypeOrNull()
        val multipart = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart(
                name = "file",
                filename = safeFilename,
                body = bytes.toRequestBody(fileMediaType),
            )
            .addFormDataPart("folder", folder)
            .addFormDataPart("title", title.trim().ifBlank { safeFilename })
            .apply {
                if (!documentDate.isNullOrBlank()) {
                    addFormDataPart("documentDate", documentDate.trim())
                }
                if (!notes.isNullOrBlank()) {
                    addFormDataPart("notes", notes.trim())
                }
            }
            .build()

        val request = Request.Builder()
            .url("${getServerUrl()}/api/vehicles/$vehicleId/documents")
            .post(multipart)
            .build()
        val json = executeJson(request)
        parseDocument(json.getJSONObject("document"))
    }

    suspend fun deleteDocument(docId: String): Unit = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${getServerUrl()}/api/documents/$docId")
            .delete()
            .build()
        executeJson(request)
    }

    private fun executeJson(request: Request): JSONObject {
        try {
            client.newCall(request).execute().use { response ->
                val rawBody = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    val serverError = try {
                        JSONObject(rawBody).strOrNull("error")
                    } catch (_: Exception) {
                        null
                    }
                    throw IOException(
                        serverError ?: "Serverfehler (${response.code}): ${response.message}"
                    )
                }
                if (rawBody.isBlank()) return JSONObject()
                return JSONObject(rawBody)
            }
        } catch (e: IOException) {
            throw e
        } catch (e: Exception) {
            throw IOException("Verbindungsfehler: ${e.localizedMessage ?: "Server nicht erreichbar"}", e)
        }
    }

    private fun ensureAllowedExtension(filename: String, mimeType: String): String {
        val trimmed = filename.trim().ifEmpty { "dokument" }
        val lower = trimmed.lowercase()
        val allowed = listOf(".pdf", ".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif")
        if (allowed.any { lower.endsWith(it) }) return trimmed
        val ext = when {
            mimeType.contains("pdf", ignoreCase = true) -> ".pdf"
            mimeType.contains("png", ignoreCase = true) -> ".png"
            mimeType.contains("webp", ignoreCase = true) -> ".webp"
            mimeType.contains("heic", ignoreCase = true) -> ".heic"
            else -> ".jpg"
        }
        return "$trimmed$ext"
    }

    private fun parseVehicleOverview(obj: JSONObject): VehicleOverview {
        val brakesObj = obj.getJSONObject("brakes")
        val researchObj = obj.optJSONObject("latestResearch")
        val insuranceObj = obj.optJSONObject("insurance")
        return VehicleOverview(
            vehicle = parseVehicle(obj.getJSONObject("vehicle")),
            healthScore = obj.optInt("healthScore", 100),
            overallSeverity = obj.str("overallSeverity", "ok"),
            assistantSummary = obj.str("assistantSummary"),
            alerts = parseArray(obj.optJSONArray("alerts")) { parseAlert(it) },
            intervals = parseArray(obj.optJSONArray("intervals")) { parseIntervalStatus(it) },
            tuvStatus = parseTuvStatus(obj.getJSONObject("tuvStatus")),
            brakes = BrakesOverview(
                front = parseBrakeAxis(brakesObj.getJSONObject("front")),
                rear = parseBrakeAxis(brakesObj.getJSONObject("rear")),
                fluidStatus = brakesObj.optJSONObject("fluidStatus")?.let { parseIntervalStatus(it) },
            ),
            tireAnalyses = parseArray(obj.optJSONArray("tireAnalyses")) { parseTireAnalysis(it) },
            insurance = insuranceObj?.let { parseInsurance(it) },
            insuranceStatus = parseInsuranceStatus(obj.getJSONObject("insuranceStatus")),
            latestResearch = researchObj?.let { parseResearchJob(it) },
            totalMaintenanceCostEur = obj.doubleOrNull("totalMaintenanceCostEur") ?: 0.0,
            recordsCount = obj.optInt("recordsCount", 0),
        )
    }

    private fun parseVehicle(obj: JSONObject) = Vehicle(
        id = obj.str("id"),
        nickname = obj.strOrNull("nickname"),
        make = obj.str("make"),
        model = obj.str("model"),
        variant = obj.strOrNull("variant"),
        hsn = obj.strOrNull("hsn"),
        tsn = obj.strOrNull("tsn"),
        vin = obj.strOrNull("vin"),
        licensePlate = obj.strOrNull("licensePlate"),
        firstRegistration = obj.strOrNull("firstRegistration"),
        modelYear = obj.intOrNull("modelYear"),
        fuelType = obj.str("fuelType", "benzin"),
        transmission = obj.str("transmission", "schaltgetriebe"),
        powerKw = obj.intOrNull("powerKw"),
        displacementCc = obj.intOrNull("displacementCc"),
        engineCode = obj.strOrNull("engineCode"),
        color = obj.strOrNull("color"),
        currentMileageKm = obj.optInt("currentMileageKm", 0),
        annualMileageKm = obj.optInt("annualMileageKm", 15000),
        mileageUpdatedAt = obj.str("mileageUpdatedAt"),
        purchaseDate = obj.strOrNull("purchaseDate"),
        insuranceInfo = obj.strOrNull("insuranceInfo"),
        workshopName = obj.strOrNull("workshopName"),
        workshopPhone = obj.strOrNull("workshopPhone"),
        notes = obj.strOrNull("notes"),
        isDemo = obj.optBoolean("isDemo", false),
    )

    private fun parseIntervalStatus(obj: JSONObject) = IntervalStatus(
        category = obj.str("category"),
        label = obj.str("label"),
        intervalMonths = obj.intOrNull("intervalMonths"),
        intervalKm = obj.intOrNull("intervalKm"),
        source = obj.str("source", "default"),
        confidence = obj.str("confidence", "estimate"),
        lastPerformedAt = obj.strOrNull("lastPerformedAt"),
        lastMileageKm = obj.intOrNull("lastMileageKm"),
        nextDueDate = obj.strOrNull("nextDueDate"),
        nextDueKm = obj.intOrNull("nextDueKm"),
        daysRemaining = obj.intOrNull("daysRemaining"),
        kmRemaining = obj.intOrNull("kmRemaining"),
        estimatedDaysByKm = obj.intOrNull("estimatedDaysByKm"),
        effectiveDaysRemaining = obj.intOrNull("effectiveDaysRemaining"),
        progressPercent = obj.doubleOrNull("progressPercent") ?: 0.0,
        severity = obj.str("severity", "ok"),
        humanCountdown = obj.str("humanCountdown"),
        recommendation = obj.str("recommendation"),
        notApplicable = obj.optBoolean("notApplicable", false),
    )

    private fun parseTuvStatus(obj: JSONObject) = TuvStatus(
        lastInspectionDate = obj.strOrNull("lastInspectionDate"),
        nextDueDate = obj.strOrNull("nextDueDate"),
        dueMonth = obj.intOrNull("dueMonth"),
        dueYear = obj.intOrNull("dueYear"),
        daysRemaining = obj.intOrNull("daysRemaining"),
        severity = obj.str("severity", "info"),
        plaketteColorHex = obj.str("plaketteColorHex", "#64748B"),
        plaketteColorName = obj.str("plaketteColorName", "Unbekannt"),
        humanCountdown = obj.str("humanCountdown"),
        recommendation = obj.str("recommendation"),
        lastInspector = obj.strOrNull("lastInspector"),
        lastResult = obj.strOrNull("lastResult"),
    )

    private fun parseBrakeAxis(obj: JSONObject) = BrakeAxisStatus(
        axis = obj.str("axis"),
        label = obj.str("label"),
        padsLastDate = obj.strOrNull("padsLastDate"),
        padsLastKm = obj.intOrNull("padsLastKm"),
        padsKmSince = obj.intOrNull("padsKmSince"),
        padsEstimatedLifeKm = obj.optInt("padsEstimatedLifeKm", 60000),
        padsRemainingKm = obj.intOrNull("padsRemainingKm"),
        padsWearPercent = obj.doubleOrNull("padsWearPercent") ?: 0.0,
        padsSeverity = obj.str("padsSeverity", "ok"),
        discsLastDate = obj.strOrNull("discsLastDate"),
        discsLastKm = obj.intOrNull("discsLastKm"),
        discsKmSince = obj.intOrNull("discsKmSince"),
        discsEstimatedLifeKm = obj.optInt("discsEstimatedLifeKm", 110000),
        discsRemainingKm = obj.intOrNull("discsRemainingKm"),
        discsWearPercent = obj.doubleOrNull("discsWearPercent") ?: 0.0,
        discsSeverity = obj.str("discsSeverity", "ok"),
    )

    private fun parseTireAnalysis(obj: JSONObject) = TireAnalysis(
        tireSetId = obj.str("tireSetId"),
        season = obj.str("season"),
        brand = obj.str("brand"),
        model = obj.strOrNull("model"),
        size = obj.str("size"),
        isMounted = obj.optBoolean("isMounted", false),
        dotCode = obj.strOrNull("dotCode"),
        manufactureYear = obj.intOrNull("manufactureYear"),
        manufactureWeek = obj.intOrNull("manufactureWeek"),
        ageYears = obj.doubleOrNull("ageYears"),
        minTreadMm = obj.doubleOrNull("minTreadMm"),
        avgTreadMm = obj.doubleOrNull("avgTreadMm"),
        severity = obj.str("severity", "ok"),
        headline = obj.str("headline"),
        recommendation = obj.str("recommendation"),
        seasonalMismatch = obj.optBoolean("seasonalMismatch", false),
    )

    private fun parseTireSet(obj: JSONObject) = TireSet(
        id = obj.str("id"),
        vehicleId = obj.str("vehicleId"),
        season = obj.str("season"),
        brand = obj.str("brand"),
        model = obj.strOrNull("model"),
        size = obj.str("size"),
        dotCode = obj.strOrNull("dotCode"),
        manufactureYear = obj.intOrNull("manufactureYear"),
        manufactureWeek = obj.intOrNull("manufactureWeek"),
        isMounted = obj.optBoolean("isMounted", false),
        treadDepthFlMm = obj.doubleOrNull("treadDepthFlMm"),
        treadDepthFrMm = obj.doubleOrNull("treadDepthFrMm"),
        treadDepthRlMm = obj.doubleOrNull("treadDepthRlMm"),
        treadDepthRrMm = obj.doubleOrNull("treadDepthRrMm"),
        kmDriven = obj.intOrNull("kmDriven"),
        pressureFrontBar = obj.doubleOrNull("pressureFrontBar"),
        pressureRearBar = obj.doubleOrNull("pressureRearBar"),
        storageLocation = obj.strOrNull("storageLocation"),
        notes = obj.strOrNull("notes"),
    )

    private fun parseAlert(obj: JSONObject) = SmartAlert(
        id = obj.str("id"),
        vehicleId = obj.str("vehicleId"),
        area = obj.str("area"),
        severity = obj.str("severity", "info"),
        title = obj.str("title"),
        message = obj.str("message"),
        dueInfo = obj.strOrNull("dueInfo"),
        actionLabel = obj.strOrNull("actionLabel"),
        actionTab = obj.strOrNull("actionTab"),
    )

    private fun parseInsurance(obj: JSONObject) = VehicleInsurance(
        id = obj.str("id"),
        vehicleId = obj.str("vehicleId"),
        providerName = obj.str("providerName"),
        policyNumber = obj.strOrNull("policyNumber"),
        coverageType = obj.str("coverageType", "teilkasko"),
        deductibleTeilkaskoEur = obj.doubleOrNull("deductibleTeilkaskoEur"),
        deductibleVollkaskoEur = obj.doubleOrNull("deductibleVollkaskoEur"),
        sfClassHaftpflicht = obj.strOrNull("sfClassHaftpflicht"),
        sfClassVollkasko = obj.strOrNull("sfClassVollkasko"),
        premiumAmountEur = obj.doubleOrNull("premiumAmountEur"),
        paymentInterval = obj.str("paymentInterval", "jaehrlich"),
        agreedAnnualKm = obj.intOrNull("agreedAnnualKm"),
        kmPeriodStartDate = obj.strOrNull("kmPeriodStartDate"),
        kmPeriodStartMileage = obj.intOrNull("kmPeriodStartMileage"),
        contractStartDate = obj.strOrNull("contractStartDate"),
        contractRenewalDate = obj.strOrNull("contractRenewalDate"),
        cancellationNoticeDays = obj.intOrNull("cancellationNoticeDays"),
        addressStreet = obj.strOrNull("addressStreet"),
        addressZipCity = obj.strOrNull("addressZipCity"),
        phoneGeneral = obj.strOrNull("phoneGeneral"),
        phoneClaims = obj.strOrNull("phoneClaims"),
        email = obj.strOrNull("email"),
        agentName = obj.strOrNull("agentName"),
        website = obj.strOrNull("website"),
        hasRoadsideAssistance = obj.optBoolean("hasRoadsideAssistance", false),
        roadsidePhone = obj.strOrNull("roadsidePhone"),
        notes = obj.strOrNull("notes"),
        updatedAt = obj.str("updatedAt"),
    )

    private fun parseInsuranceStatus(obj: JSONObject) = InsuranceStatus(
        hasInsurance = obj.optBoolean("hasInsurance", false),
        providerName = obj.strOrNull("providerName"),
        policyNumber = obj.strOrNull("policyNumber"),
        coverageType = obj.strOrNull("coverageType"),
        monthlyCostEur = obj.doubleOrNull("monthlyCostEur"),
        annualCostEur = obj.doubleOrNull("annualCostEur"),
        agreedAnnualKm = obj.intOrNull("agreedAnnualKm"),
        kmDrivenInPeriod = obj.intOrNull("kmDrivenInPeriod"),
        kmRemainingInPeriod = obj.intOrNull("kmRemainingInPeriod"),
        kmUsagePercent = obj.doubleOrNull("kmUsagePercent"),
        projectedAnnualKm = obj.intOrNull("projectedAnnualKm"),
        kmSeverity = obj.str("kmSeverity", "ok"),
        cancellationDeadlineDate = obj.strOrNull("cancellationDeadlineDate"),
        daysUntilCancellationDeadline = obj.intOrNull("daysUntilCancellationDeadline"),
        headline = obj.str("headline"),
        recommendation = obj.str("recommendation"),
    )

    private fun parseResearchJob(obj: JSONObject): ResearchJob {
        val findingsObj = obj.optJSONObject("findings")
        return ResearchJob(
            id = obj.str("id"),
            vehicleId = obj.str("vehicleId"),
            status = obj.str("status"),
            progress = obj.optInt("progress", 0),
            currentStep = obj.str("currentStep"),
            summaryText = findingsObj?.strOrNull("summaryText"),
            errorMessage = obj.strOrNull("errorMessage"),
            completedAt = obj.strOrNull("completedAt"),
        )
    }

    private fun parseMaintenance(obj: JSONObject) = MaintenanceRecord(
        id = obj.str("id"),
        vehicleId = obj.str("vehicleId"),
        category = obj.str("category"),
        title = obj.str("title"),
        performedAt = obj.str("performedAt"),
        mileageKm = obj.intOrNull("mileageKm"),
        costEur = obj.doubleOrNull("costEur"),
        workshop = obj.strOrNull("workshop"),
        oilSpec = obj.strOrNull("oilSpec"),
        partsUsed = obj.strOrNull("partsUsed"),
        nextDueDate = obj.strOrNull("nextDueDate"),
        nextDueKm = obj.intOrNull("nextDueKm"),
        notes = obj.strOrNull("notes"),
    )

    private fun parseDocument(obj: JSONObject) = VehicleDocument(
        id = obj.str("id"),
        vehicleId = obj.str("vehicleId"),
        folder = obj.str("folder", DocumentFolders.SONSTIGES),
        title = obj.str("title"),
        originalFilename = obj.str("originalFilename"),
        mimeType = obj.str("mimeType", "application/pdf"),
        fileSizeBytes = obj.longOrNull("fileSizeBytes") ?: 0L,
        documentDate = obj.strOrNull("documentDate"),
        maintenanceRecordId = obj.strOrNull("maintenanceRecordId"),
        notes = obj.strOrNull("notes"),
        createdAt = obj.str("createdAt"),
    )

    private inline fun <T> parseArray(array: JSONArray?, transform: (JSONObject) -> T): List<T> {
        if (array == null) return emptyList()
        return (0 until array.length()).mapNotNull { idx ->
            array.optJSONObject(idx)?.let(transform)
        }
    }

    companion object {
        private const val PREFS_NAME = "autowerk_prefs"
        private const val KEY_SERVER_URL = "server_url"
        const val DEFAULT_SERVER_URL = "http://192.168.178.20:3140"
        private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()

        fun normalizeUrl(raw: String): String {
            val trimmed = raw.trim().trimEnd('/')
            if (trimmed.isEmpty()) return DEFAULT_SERVER_URL
            return if (trimmed.startsWith("http://", ignoreCase = true) ||
                trimmed.startsWith("https://", ignoreCase = true)
            ) {
                trimmed
            } else {
                "http://$trimmed"
            }
        }
    }
}

private fun JSONObject.strOrNull(key: String): String? =
    if (isNull(key)) null else optString(key).takeIf { it.isNotEmpty() }

private fun JSONObject.str(key: String, fallback: String = ""): String =
    if (isNull(key)) fallback else optString(key, fallback)

private fun JSONObject.intOrNull(key: String): Int? =
    if (isNull(key)) null else opt(key)?.let { (it as? Number)?.toInt() ?: it.toString().toIntOrNull() }

private fun JSONObject.doubleOrNull(key: String): Double? =
    if (isNull(key)) null else opt(key)?.let { (it as? Number)?.toDouble() ?: it.toString().toDoubleOrNull() }

private fun JSONObject.longOrNull(key: String): Long? =
    if (isNull(key)) null else opt(key)?.let { (it as? Number)?.toLong() ?: it.toString().toLongOrNull() }

private fun JSONObject.putOptOrNull(key: String, value: Any?) {
    if (value == null) {
        put(key, JSONObject.NULL)
    } else if (value is String) {
        val trimmed = value.trim()
        put(key, if (trimmed.isEmpty()) JSONObject.NULL else trimmed)
    } else {
        put(key, value)
    }
}
