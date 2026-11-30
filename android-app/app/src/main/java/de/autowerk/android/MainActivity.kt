package de.autowerk.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Verified
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import de.autowerk.android.ui.AutowerkViewModel
import de.autowerk.android.ui.components.OfflineEmptyState
import de.autowerk.android.ui.screens.CockpitScreen
import de.autowerk.android.ui.screens.InsuranceScreen
import de.autowerk.android.ui.screens.ServiceFolderScreen
import de.autowerk.android.ui.screens.SettingsScreen
import de.autowerk.android.ui.screens.TiresTuvScreen
import de.autowerk.android.ui.theme.AutowerkTheme

private enum class AutowerkTab(
    val label: String,
    val icon: ImageVector,
) {
    COCKPIT("Cockpit", Icons.Rounded.DirectionsCar),
    FOLDER("Ordner", Icons.Rounded.FolderOpen),
    INSURANCE("Versicherung", Icons.Rounded.Shield),
    TIRES_TUV("TÜV & Räder", Icons.Rounded.Verified),
    SERVER("Server", Icons.Rounded.Dns),
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            AutowerkTheme {
                AutowerkApp()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AutowerkApp(
    viewModel: AutowerkViewModel = viewModel(),
) {
    val uiState by viewModel.uiState.collectAsState()
    var activeTab by rememberSaveable { mutableStateOf(AutowerkTab.COCKPIT) }
    var vehicleMenuExpanded by remember { mutableStateOf(false) }
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(uiState.snackbarMessage) {
        val message = uiState.snackbarMessage ?: return@LaunchedEffect
        snackbarHostState.showSnackbar(message)
        viewModel.clearSnackbar()
    }

    Scaffold(
        snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
        topBar = {
            TopAppBar(
                title = {
                    val activeVehicle = uiState.activeOverview?.vehicle
                    if (uiState.overviews.isNotEmpty() && activeVehicle != null) {
                        Box {
                            Surface(
                                onClick = {
                                    if (uiState.overviews.size > 1) {
                                        vehicleMenuExpanded = true
                                    }
                                },
                                color = MaterialTheme.colorScheme.surface,
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Column {
                                        Text(
                                            text = "Autowerk",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.primary,
                                            fontWeight = FontWeight.SemiBold,
                                        )
                                        Text(
                                            text = activeVehicle.displayTitle,
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                    if (uiState.overviews.size > 1) {
                                        Spacer(Modifier.width(4.dp))
                                        Icon(
                                            imageVector = Icons.Rounded.KeyboardArrowDown,
                                            contentDescription = "Fahrzeug wechseln",
                                            modifier = Modifier.size(20.dp),
                                        )
                                    }
                                }
                            }
                            DropdownMenu(
                                expanded = vehicleMenuExpanded,
                                onDismissRequest = { vehicleMenuExpanded = false },
                            ) {
                                uiState.overviews.forEach { overview ->
                                    val vehicle = overview.vehicle
                                    val selected = vehicle.id == uiState.selectedVehicleId
                                    DropdownMenuItem(
                                        text = {
                                            Column {
                                                Text(
                                                    text = vehicle.displayTitle,
                                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                                                )
                                                vehicle.licensePlate?.let { plate ->
                                                    Text(
                                                        text = plate,
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    )
                                                }
                                            }
                                        },
                                        trailingIcon = if (selected) {
                                            {
                                                Icon(
                                                    imageVector = Icons.Rounded.Check,
                                                    contentDescription = null,
                                                    modifier = Modifier.size(18.dp),
                                                )
                                            }
                                        } else {
                                            null
                                        },
                                        onClick = {
                                            vehicleMenuExpanded = false
                                            viewModel.selectVehicle(vehicle.id)
                                        },
                                    )
                                }
                            }
                        }
                    } else {
                        Text(
                            text = "Autowerk",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                },
                actions = {
                    if (uiState.isLoading || uiState.isActionRunning) {
                        CircularProgressIndicator(
                            modifier = Modifier
                                .padding(end = 12.dp)
                                .size(20.dp),
                            strokeWidth = 2.dp,
                        )
                    } else {
                        IconButton(onClick = { viewModel.refreshAll() }) {
                            Icon(
                                imageVector = Icons.Rounded.Refresh,
                                contentDescription = "Aktualisieren",
                            )
                        }
                    }
                },
            )
        },
        bottomBar = {
            NavigationBar {
                AutowerkTab.entries.forEach { tab ->
                    NavigationBarItem(
                        selected = activeTab == tab,
                        onClick = { activeTab = tab },
                        icon = {
                            Icon(
                                imageVector = tab.icon,
                                contentDescription = tab.label,
                            )
                        },
                        label = {
                            Text(
                                text = tab.label,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis,
                            )
                        },
                    )
                }
            }
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            if (activeTab == AutowerkTab.SERVER) {
                SettingsScreen(
                    uiState = uiState,
                    onSaveAndTest = { url -> viewModel.saveAndTestServerUrl(url) },
                    onRefresh = { viewModel.refreshAll() },
                )
            } else {
                val details = uiState.activeDetails
                val overview = uiState.activeOverview
                when {
                    uiState.isLoading && overview == null -> {
                        Box(
                            modifier = Modifier.fillMaxSize(),
                            contentAlignment = Alignment.Center,
                        ) {
                            CircularProgressIndicator()
                        }
                    }
                    overview == null || details == null -> {
                        OfflineEmptyState(
                            errorMessage = uiState.errorMessage,
                            serverUrl = uiState.serverUrl,
                            onRetry = { viewModel.refreshAll() },
                            onOpenSettings = { activeTab = AutowerkTab.SERVER },
                        )
                    }
                    else -> {
                        when (activeTab) {
                            AutowerkTab.COCKPIT -> CockpitScreen(
                                overview = overview,
                                isActionRunning = uiState.isActionRunning,
                                onUpdateMileage = { km, note -> viewModel.updateMileage(km, note) },
                                onStartResearch = { viewModel.startResearch() },
                            )
                            AutowerkTab.FOLDER -> ServiceFolderScreen(
                                details = details,
                                isActionRunning = uiState.isActionRunning,
                                documentFileUrl = { id -> viewModel.documentFileUrl(id) },
                                onUploadDocument = { folder, title, filename, mime, bytes, date, notes ->
                                    viewModel.uploadDocument(folder, title, filename, mime, bytes, date, notes)
                                },
                                onDeleteDocument = { id -> viewModel.deleteDocument(id) },
                                onMessage = { msg -> viewModel.showMessage(msg) },
                            )
                            AutowerkTab.INSURANCE -> InsuranceScreen(
                                overview = overview,
                                isActionRunning = uiState.isActionRunning,
                                onSaveInsurance = { input -> viewModel.saveInsurance(input) },
                                onMessage = { msg -> viewModel.showMessage(msg) },
                            )
                            AutowerkTab.TIRES_TUV -> TiresTuvScreen(details = details)
                            AutowerkTab.SERVER -> Unit
                        }
                    }
                }
            }
        }
    }
}
