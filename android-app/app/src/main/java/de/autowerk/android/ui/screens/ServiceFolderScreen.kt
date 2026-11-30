package de.autowerk.android.ui.screens

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Build
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.PhotoCamera
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.UploadFile
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import de.autowerk.android.data.DocumentFolders
import de.autowerk.android.data.Formatters
import de.autowerk.android.data.MaintenanceRecord
import de.autowerk.android.data.VehicleDetails
import de.autowerk.android.data.VehicleDocument
import de.autowerk.android.ui.components.SectionHeader
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private data class PendingUpload(
    val filename: String,
    val mimeType: String,
    val bytes: ByteArray,
    val suggestedTitle: String,
)

@Composable
fun ServiceFolderScreen(
    details: VehicleDetails,
    isActionRunning: Boolean,
    documentFileUrl: (String) -> String,
    onUploadDocument: (
        folder: String,
        title: String,
        filename: String,
        mimeType: String,
        bytes: ByteArray,
        documentDate: String?,
        notes: String?,
    ) -> Unit,
    onDeleteDocument: (String) -> Unit,
    onMessage: (String) -> Unit,
) {
    val context = LocalContext.current
    var selectedFolder by remember { mutableStateOf(DocumentFolders.TUV) }
    var pendingUpload by remember { mutableStateOf<PendingUpload?>(null) }
    var docPendingDelete by remember { mutableStateOf<VehicleDocument?>(null) }
    var pendingCameraFile by remember { mutableStateOf<File?>(null) }

    val folders = listOf(
        DocumentFolders.TUV to "TÜV-Berichte",
        DocumentFolders.INSPEKTION to "Inspektion",
        DocumentFolders.SONSTIGES to "Sonstige Kleinigkeiten",
    )

    val filteredDocs = remember(details.documents, selectedFolder) {
        details.documents.filter { it.folder == selectedFolder }
    }

    // Native PDF / Image document picker
    val openDocumentLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument(),
    ) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        try {
            val filename = resolveDisplayName(context, uri) ?: "dokument.pdf"
            val mimeType = context.contentResolver.getType(uri) ?: "application/pdf"
            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            if (bytes == null || bytes.isEmpty()) {
                onMessage("Datei konnte nicht gelesen werden.")
                return@rememberLauncherForActivityResult
            }
            val cleanTitle = filename.substringBeforeLast('.').replace('_', ' ').replace('-', ' ').trim()
            pendingUpload = PendingUpload(
                filename = filename,
                mimeType = mimeType,
                bytes = bytes,
                suggestedTitle = cleanTitle.ifBlank { "Dokument" },
            )
        } catch (e: Exception) {
            onMessage("Fehler beim Lesen der Datei: ${e.localizedMessage ?: "Unbekannt"}")
        }
    }

    // Native camera scan via TakePicture + FileProvider
    val takePictureLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture(),
    ) { success ->
        val file = pendingCameraFile
        pendingCameraFile = null
        if (!success || file == null || !file.exists() || file.length() == 0L) {
            return@rememberLauncherForActivityResult
        }
        try {
            val bytes = file.readBytes()
            val stamp = SimpleDateFormat("dd.MM.yyyy HH:mm", Locale.GERMANY).format(Date())
            pendingUpload = PendingUpload(
                filename = file.name,
                mimeType = "image/jpeg",
                bytes = bytes,
                suggestedTitle = "Scan $stamp",
            )
        } catch (e: Exception) {
            onMessage("Kamera-Scan konnte nicht verarbeitet werden: ${e.localizedMessage}")
        } finally {
            file.delete()
        }
    }

    fun launchCameraScan() {
        try {
            val scansDir = File(context.cacheDir, "scans").apply { mkdirs() }
            val photoFile = File(scansDir, "scan_${System.currentTimeMillis()}.jpg")
            pendingCameraFile = photoFile
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                photoFile,
            )
            takePictureLauncher.launch(uri)
        } catch (e: Exception) {
            onMessage("Kamera konnte nicht gestartet werden: ${e.localizedMessage}")
        }
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) {
            launchCameraScan()
        } else {
            onMessage("Kameraberechtigung wird für den Dokumenten-Scan benötigt.")
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            SectionHeader(
                title = "Digitaler Service-Ordner",
                subtitle = "PDFs & Kamera-Scans direkt auf deinem Autowerk-Server ablegen",
            )
        }

        // 3 Material 3 FilterChips
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                folders.forEach { (folderKey, label) ->
                    val count = details.documents.count { it.folder == folderKey }
                    val selected = selectedFolder == folderKey
                    FilterChip(
                        selected = selected,
                        onClick = { selectedFolder = folderKey },
                        label = { Text("$label ($count)") },
                        leadingIcon = if (selected) {
                            {
                                Icon(
                                    imageVector = Icons.Rounded.Check,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp),
                                )
                            }
                        } else {
                            null
                        },
                    )
                }
            }
        }

        // Upload Actions (PDF Picker + Camera Scan)
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Button(
                    onClick = {
                        openDocumentLauncher.launch(
                            arrayOf("application/pdf", "image/jpeg", "image/png", "image/webp")
                        )
                    },
                    enabled = !isActionRunning,
                    modifier = Modifier.weight(1f),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.UploadFile,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(6.dp))
                    Text("PDF / Datei", maxLines = 1)
                }
                FilledTonalButton(
                    onClick = {
                        val granted = ContextCompat.checkSelfPermission(
                            context,
                            Manifest.permission.CAMERA,
                        ) == PackageManager.PERMISSION_GRANTED
                        if (granted) {
                            launchCameraScan()
                        } else {
                            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                        }
                    },
                    enabled = !isActionRunning,
                    modifier = Modifier.weight(1f),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.PhotoCamera,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(6.dp))
                    Text("Kamera-Scan", maxLines = 1)
                }
            }
        }

        // Documents in Selected Folder
        if (filteredDocs.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                    ),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(18.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.FolderOpen,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(28.dp),
                        )
                        Column {
                            Text(
                                text = "Noch keine Dokumente in „${DocumentFolders.label(selectedFolder)}“",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Medium,
                            )
                            Text(
                                text = "Tippe oben auf PDF / Datei oder Kamera-Scan.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        } else {
            items(filteredDocs, key = { it.id }) { doc ->
                DocumentRowCard(
                    doc = doc,
                    onOpen = {
                        val url = documentFileUrl(doc.id)
                        try {
                            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                            context.startActivity(intent)
                        } catch (_: ActivityNotFoundException) {
                            onMessage("Keine App zum Öffnen dieses Dokuments gefunden.")
                        }
                    },
                    onDelete = { docPendingDelete = doc },
                )
            }
        }

        // Maintenance History
        item {
            Spacer(Modifier.height(6.dp))
            HorizontalDivider()
            Spacer(Modifier.height(6.dp))
            SectionHeader(
                title = "Wartungshistorie",
                subtitle = "${details.maintenance.size} erfasste Werkstatt- & Serviceeinträge",
            )
        }

        if (details.maintenance.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                    ),
                ) {
                    Text(
                        text = "Noch keine Wartungseinträge vorhanden.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(16.dp),
                    )
                }
            }
        } else {
            items(details.maintenance, key = { it.id }) { record ->
                MaintenanceRecordCard(record)
            }
        }
    }

    pendingUpload?.let { upload ->
        UploadDocumentDialog(
            pending = upload,
            initialFolder = selectedFolder,
            onDismiss = { pendingUpload = null },
            onConfirm = { folder, title, date, notes ->
                pendingUpload = null
                selectedFolder = folder
                onUploadDocument(
                    folder,
                    title,
                    upload.filename,
                    upload.mimeType,
                    upload.bytes,
                    date,
                    notes,
                )
            },
        )
    }

    docPendingDelete?.let { doc ->
        AlertDialog(
            onDismissRequest = { docPendingDelete = null },
            title = { Text("Dokument löschen?") },
            text = {
                Text("„${doc.title}“ wird dauerhaft vom Autowerk-Server entfernt.")
            },
            confirmButton = {
                Button(
                    onClick = {
                        val id = doc.id
                        docPendingDelete = null
                        onDeleteDocument(id)
                    },
                ) {
                    Text("Löschen")
                }
            },
            dismissButton = {
                TextButton(onClick = { docPendingDelete = null }) {
                    Text("Abbrechen")
                }
            },
        )
    }
}

@Composable
private fun DocumentRowCard(
    doc: VehicleDocument,
    onOpen: () -> Unit,
    onDelete: () -> Unit,
) {
    val isPdf = doc.mimeType.contains("pdf", ignoreCase = true) ||
        doc.originalFilename.endsWith(".pdf", ignoreCase = true)

    Card(
        onClick = onOpen,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        ),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.primaryContainer,
                contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                modifier = Modifier.size(44.dp),
            ) {
                Icon(
                    imageVector = if (isPdf) Icons.Rounded.PictureAsPdf else Icons.Rounded.Image,
                    contentDescription = null,
                    modifier = Modifier.padding(10.dp),
                )
            }
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Text(
                    text = doc.title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                val meta = listOfNotNull(
                    doc.documentDate?.let { Formatters.dateGerman(it) },
                    Formatters.fileSize(doc.fileSizeBytes),
                ).joinToString(" · ")
                Text(
                    text = meta,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (!doc.notes.isNullOrBlank()) {
                    Text(
                        text = doc.notes,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            IconButton(onClick = onOpen) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.OpenInNew,
                    contentDescription = "Öffnen",
                    tint = MaterialTheme.colorScheme.primary,
                )
            }
            IconButton(onClick = onDelete) {
                Icon(
                    imageVector = Icons.Rounded.Delete,
                    contentDescription = "Löschen",
                    tint = MaterialTheme.colorScheme.error,
                )
            }
        }
    }
}

@Composable
private fun MaintenanceRecordCard(record: MaintenanceRecord) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        ),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Build,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(18.dp),
                    )
                    Text(
                        text = record.title,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                if (record.costEur != null) {
                    Text(
                        text = Formatters.eur(record.costEur),
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
            }

            val meta = listOfNotNull(
                Formatters.dateGerman(record.performedAt),
                record.mileageKm?.let { Formatters.km(it) },
                Formatters.categoryLabel(record.category),
                record.workshop?.takeIf { it.isNotBlank() },
            ).joinToString(" · ")
            Text(
                text = meta,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            if (!record.oilSpec.isNullOrBlank()) {
                Text(
                    text = "Ölspezifikation: ${record.oilSpec}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            if (!record.notes.isNullOrBlank()) {
                Text(
                    text = record.notes,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun UploadDocumentDialog(
    pending: PendingUpload,
    initialFolder: String,
    onDismiss: () -> Unit,
    onConfirm: (folder: String, title: String, documentDate: String?, notes: String?) -> Unit,
) {
    val todayIso = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()) }
    var title by remember { mutableStateOf(pending.suggestedTitle) }
    var folder by remember { mutableStateOf(initialFolder) }
    var dateText by remember { mutableStateOf(todayIso) }
    var notes by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Dokument ablegen") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "${pending.filename} (${Formatters.fileSize(pending.bytes.size.toLong())})",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    listOf(
                        DocumentFolders.TUV to "TÜV",
                        DocumentFolders.INSPEKTION to "Inspektion",
                        DocumentFolders.SONSTIGES to "Sonstiges",
                    ).forEach { (key, label) ->
                        FilterChip(
                            selected = folder == key,
                            onClick = { folder = key },
                            label = { Text(label) },
                        )
                    }
                }
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Titel") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = dateText,
                    onValueChange = { dateText = it },
                    label = { Text("Dokumentdatum (JJJJ-MM-TT)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text("Notiz (optional)") },
                    maxLines = 2,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val cleanDate = dateText.trim().takeIf { Regex("""^\d{4}-\d{2}-\d{2}$""").matches(it) }
                    onConfirm(
                        folder,
                        title.trim().ifBlank { pending.suggestedTitle },
                        cleanDate,
                        notes.trim().takeIf { it.isNotEmpty() },
                    )
                },
            ) {
                Text("Hochladen")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Abbrechen")
            }
        },
    )
}

private fun resolveDisplayName(context: Context, uri: Uri): String? {
    context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
        if (cursor.moveToFirst()) {
            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx >= 0) return cursor.getString(idx)
        }
    }
    return uri.lastPathSegment?.substringAfterLast('/')
}
