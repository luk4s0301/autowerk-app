package de.autowerk.android.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import de.autowerk.android.data.AutowerkApi
import de.autowerk.android.data.HealthCheckResult
import de.autowerk.android.data.InsuranceInput
import de.autowerk.android.data.VehicleDetails
import de.autowerk.android.data.VehicleOverview
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AutowerkUiState(
    val serverUrl: String = AutowerkApi.DEFAULT_SERVER_URL,
    val isConnected: Boolean = false,
    val serverVersion: String? = null,
    val isLoading: Boolean = false,
    val isActionRunning: Boolean = false,
    val errorMessage: String? = null,
    val snackbarMessage: String? = null,
    val overviews: List<VehicleOverview> = emptyList(),
    val selectedVehicleId: String? = null,
    val activeDetails: VehicleDetails? = null,
) {
    val activeOverview: VehicleOverview?
        get() = activeDetails?.overview ?: overviews.firstOrNull { it.vehicle.id == selectedVehicleId }
            ?: overviews.firstOrNull()
}

class AutowerkViewModel(application: Application) : AndroidViewModel(application) {

    private val api = AutowerkApi(application)

    private val _uiState = MutableStateFlow(
        AutowerkUiState(serverUrl = api.getServerUrl())
    )
    val uiState: StateFlow<AutowerkUiState> = _uiState.asStateFlow()

    init {
        refreshAll()
    }

    fun documentFileUrl(docId: String): String = api.documentFileUrl(docId)

    fun clearSnackbar() {
        _uiState.update { it.copy(snackbarMessage = null) }
    }

    fun showMessage(message: String) {
        _uiState.update { it.copy(snackbarMessage = message) }
    }

    fun refreshAll(preserveSelection: Boolean = true) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            try {
                val health = api.checkHealth()
                val list = api.getVehicles()
                val currentId = _uiState.value.selectedVehicleId
                val nextId = if (preserveSelection && currentId != null && list.any { it.vehicle.id == currentId }) {
                    currentId
                } else {
                    list.firstOrNull()?.vehicle?.id
                }
                val details = nextId?.let { api.getDetails(it) }
                _uiState.update {
                    it.copy(
                        isConnected = true,
                        serverVersion = health.version,
                        isLoading = false,
                        overviews = list,
                        selectedVehicleId = nextId,
                        activeDetails = details,
                        errorMessage = null,
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isConnected = false,
                        isLoading = false,
                        errorMessage = e.message ?: "Autowerk-Server nicht erreichbar.",
                    )
                }
            }
        }
    }

    fun selectVehicle(vehicleId: String) {
        if (vehicleId == _uiState.value.selectedVehicleId && _uiState.value.activeDetails != null) return
        viewModelScope.launch {
            _uiState.update { it.copy(selectedVehicleId = vehicleId, isLoading = true, errorMessage = null) }
            try {
                val details = api.getDetails(vehicleId)
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        activeDetails = details,
                        overviews = it.overviews.map { ov ->
                            if (ov.vehicle.id == vehicleId) details.overview else ov
                        },
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        snackbarMessage = "Fahrzeugdaten konnten nicht geladen werden: ${e.message}",
                    )
                }
            }
        }
    }

    fun updateMileage(mileageKm: Int, note: String? = null) {
        val vehicleId = _uiState.value.selectedVehicleId ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionRunning = true) }
            try {
                api.updateMileage(vehicleId, mileageKm, note)
                val details = api.getDetails(vehicleId)
                _uiState.update {
                    it.copy(
                        isActionRunning = false,
                        activeDetails = details,
                        overviews = it.overviews.map { ov ->
                            if (ov.vehicle.id == vehicleId) details.overview else ov
                        },
                        snackbarMessage = "Kilometerstand gespeichert.",
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isActionRunning = false,
                        snackbarMessage = e.message ?: "Fehler beim Speichern des Kilometerstands.",
                    )
                }
            }
        }
    }

    fun startResearch() {
        val vehicleId = _uiState.value.selectedVehicleId ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionRunning = true) }
            try {
                api.startResearch(vehicleId)
                _uiState.update {
                    it.copy(
                        isActionRunning = false,
                        snackbarMessage = "Online-Recherche gestartet – Daten werden im Hintergrund aktualisiert.",
                    )
                }
                delay(2500)
                val details = api.getDetails(vehicleId)
                _uiState.update {
                    it.copy(
                        activeDetails = details,
                        overviews = it.overviews.map { ov ->
                            if (ov.vehicle.id == vehicleId) details.overview else ov
                        },
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isActionRunning = false,
                        snackbarMessage = e.message ?: "Online-Recherche konnte nicht gestartet werden.",
                    )
                }
            }
        }
    }

    fun saveInsurance(input: InsuranceInput) {
        val vehicleId = _uiState.value.selectedVehicleId ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionRunning = true) }
            try {
                api.saveInsurance(vehicleId, input)
                val details = api.getDetails(vehicleId)
                _uiState.update {
                    it.copy(
                        isActionRunning = false,
                        activeDetails = details,
                        overviews = it.overviews.map { ov ->
                            if (ov.vehicle.id == vehicleId) details.overview else ov
                        },
                        snackbarMessage = "Versicherungsdaten gespeichert.",
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isActionRunning = false,
                        snackbarMessage = e.message ?: "Versicherung konnte nicht gespeichert werden.",
                    )
                }
            }
        }
    }

    fun uploadDocument(
        folder: String,
        title: String,
        filename: String,
        mimeType: String,
        bytes: ByteArray,
        documentDate: String? = null,
        notes: String? = null,
    ) {
        val vehicleId = _uiState.value.selectedVehicleId ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionRunning = true) }
            try {
                api.uploadDocument(
                    vehicleId = vehicleId,
                    folder = folder,
                    title = title,
                    filename = filename,
                    mimeType = mimeType,
                    bytes = bytes,
                    documentDate = documentDate,
                    notes = notes,
                )
                val details = api.getDetails(vehicleId)
                _uiState.update {
                    it.copy(
                        isActionRunning = false,
                        activeDetails = details,
                        snackbarMessage = "Dokument erfolgreich abgelegt.",
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isActionRunning = false,
                        snackbarMessage = e.message ?: "Dokument-Upload fehlgeschlagen.",
                    )
                }
            }
        }
    }

    fun deleteDocument(docId: String) {
        val vehicleId = _uiState.value.selectedVehicleId ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionRunning = true) }
            try {
                api.deleteDocument(docId)
                val details = api.getDetails(vehicleId)
                _uiState.update {
                    it.copy(
                        isActionRunning = false,
                        activeDetails = details,
                        snackbarMessage = "Dokument gelöscht.",
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isActionRunning = false,
                        snackbarMessage = e.message ?: "Dokument konnte nicht gelöscht werden.",
                    )
                }
            }
        }
    }

    fun saveAndTestServerUrl(
        rawUrl: String,
        onResult: (Result<HealthCheckResult>) -> Unit = {},
    ) {
        val normalized = api.saveServerUrl(rawUrl)
        _uiState.update { it.copy(serverUrl = normalized, isActionRunning = true, errorMessage = null) }
        viewModelScope.launch {
            try {
                val health = api.checkHealth(normalized)
                _uiState.update {
                    it.copy(
                        isConnected = true,
                        serverVersion = health.version,
                        isActionRunning = false,
                        snackbarMessage = "Verbunden mit Autowerk v${health.version}",
                    )
                }
                onResult(Result.success(health))
                refreshAll(preserveSelection = false)
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isConnected = false,
                        isActionRunning = false,
                        errorMessage = e.message ?: "Verbindung fehlgeschlagen.",
                        snackbarMessage = "Verbindung fehlgeschlagen: ${e.message}",
                    )
                }
                onResult(Result.failure(e))
            }
        }
    }
}
