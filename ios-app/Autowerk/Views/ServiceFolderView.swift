import SwiftUI
import PhotosUI
import UniformTypeIdentifiers
import SafariServices

private struct PendingDocumentUpload: Identifiable {
    let id = UUID()
    let data: Data
    let filename: String
    let mimeType: String
    var title: String
    var folder: DocumentFolder
}

private struct IdentifiableURL: Identifiable {
    let id = UUID()
    let url: URL
}

public struct ServiceFolderView: View {
    @Environment(AutowerkStore.self) private var store

    @State private var selectedFolder: DocumentFolder = .tuvBerichte
    @State private var showFileImporter = false
    @State private var selectedPhotoItem: PhotosPickerItem?
    @State private var pendingUpload: PendingDocumentUpload?
    @State private var previewURL: IdentifiableURL?
    @State private var documentToDelete: VehicleDocument?
    @State private var localError: String?

    @Namespace private var folderNamespace

    public init() {}

    private var allDocuments: [VehicleDocument] {
        store.selectedDetails?.documents ?? []
    }

    private var filteredDocuments: [VehicleDocument] {
        allDocuments.filter { $0.folder == selectedFolder }
    }

    private var maintenanceRecords: [MaintenanceRecord] {
        store.selectedDetails?.maintenance ?? []
    }

    public var body: some View {
        NavigationStack {
            ZStack {
                AutowerkAmbientBackground()

                ScrollView {
                    VStack(spacing: 18) {
                        if store.activeVehicle != nil {
                            folderPickerBar
                            uploadActionRow
                            documentsListSection
                            maintenanceHistorySection
                        } else {
                            ContentUnavailableView(
                                "Kein Fahrzeug geladen",
                                systemImage: "folder.badge.questionmark",
                                description: Text("Verbinde dich zuerst mit deinem Autowerk-Server.")
                            )
                            .padding(.top, 60)
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .padding(.bottom, 32)
                }
                .refreshable {
                    await store.refreshAll()
                }
            }
            .navigationTitle("Service-Ordner")
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    VehicleSwitcherMenu()
                }
            }
            .fileImporter(
                isPresented: $showFileImporter,
                allowedContentTypes: [.pdf, .image],
                allowsMultipleSelection: false
            ) { result in
                handleFileImport(result)
            }
            .onChange(of: selectedPhotoItem) { _, newItem in
                guard let newItem else { return }
                Task { await handlePhotoSelection(newItem) }
            }
            .sheet(item: $pendingUpload) { item in
                if let vehicleId = store.activeVehicle?.id {
                    DocumentUploadSheet(vehicleId: vehicleId, pending: item)
                }
            }
            .sheet(item: $previewURL) { item in
                SafariDocumentSheet(url: item.url)
                    .ignoresSafeArea()
            }
            .confirmationDialog(
                "Dokument wirklich löschen?",
                isPresented: Binding(
                    get: { documentToDelete != nil },
                    set: { if !$0 { documentToDelete = nil } }
                ),
                titleVisibility: .visible
            ) {
                Button("Löschen", role: .destructive) {
                    if let doc = documentToDelete {
                        Task {
                            do {
                                try await store.deleteDocument(docId: doc.id)
                            } catch {
                                localError = error.localizedDescription
                            }
                        }
                    }
                    documentToDelete = nil
                }
                Button("Abbrechen", role: .cancel) {
                    documentToDelete = nil
                }
            } message: {
                Text(documentToDelete?.title ?? "")
            }
            .alert("Upload-Hinweis", isPresented: Binding(
                get: { localError != nil },
                set: { if !$0 { localError = nil } }
            )) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(localError ?? "")
            }
        }
    }

    // MARK: - Morphing Liquid Glass Folder Pills

    private var folderPickerBar: some View {
        AdaptiveGlassContainer(spacing: 10) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 10) {
                    ForEach(DocumentFolder.allCases) { folder in
                        let isSelected = selectedFolder == folder
                        let count = allDocuments.filter { $0.folder == folder }.count

                        Button {
                            withAnimation(.spring(duration: 0.35, bounce: 0.2)) {
                                selectedFolder = folder
                            }
                        } label: {
                            HStack(spacing: 7) {
                                Image(systemName: folder.iconName)
                                    .font(.caption.weight(.semibold))
                                Text(folder.displayName)
                                    .font(.subheadline.weight(isSelected ? .bold : .medium))
                                Text("\(count)")
                                    .font(.caption2.monospacedDigit().weight(.bold))
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(
                                        isSelected ? Color.white.opacity(0.24) : Color.primary.opacity(0.08),
                                        in: Capsule()
                                    )
                            }
                            .foregroundStyle(isSelected ? Color.accentColor : Color.primary)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                        }
                        .buttonStyle(.plain)
                        .liquidGlassCapsule(
                            tint: isSelected ? Color.accentColor.opacity(0.28) : nil,
                            interactive: true
                        )
                        .liquidGlassMorphID(folder, in: folderNamespace)
                    }
                }
                .padding(.vertical, 4)
            }
        }
    }

    // MARK: - Upload Bar (PDF / Datei + Foto)

    private var uploadActionRow: some View {
        AdaptiveGlassContainer(spacing: 12) {
            HStack(spacing: 10) {
                Button {
                    showFileImporter = true
                } label: {
                    Label("PDF / Datei wählen", systemImage: "doc.badge.plus")
                        .font(.subheadline.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 4)
                }
                .liquidGlassProminentButton()

                PhotosPicker(selection: $selectedPhotoItem, matching: .images) {
                    Label("Foto scannen", systemImage: "photo.badge.plus")
                        .font(.subheadline.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 4)
                }
                .liquidGlassButton()
            }
        }
    }

    // MARK: - Documents List

    private var documentsListSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label(selectedFolder.displayName, systemImage: selectedFolder.iconName)
                    .font(.headline)
                Spacer()
                Text("\(filteredDocuments.count) Dateien")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            if filteredDocuments.isEmpty {
                VStack(spacing: 10) {
                    Image(systemName: "doc.text.magnifyingglass")
                        .font(.system(size: 32))
                        .foregroundStyle(.secondary)
                    Text("Noch keine Dokumente in „\(selectedFolder.displayName)“")
                        .font(.subheadline.weight(.semibold))
                    Text("Lade gescannte TÜV-Berichte, Werkstatt-Rechnungen oder Fotos direkt vom iPhone hoch.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 12)
                .autowerkContentCard()
            } else {
                VStack(spacing: 10) {
                    ForEach(filteredDocuments) { doc in
                        documentRow(doc)
                    }
                }
            }
        }
    }

    private func documentRow(_ doc: VehicleDocument) -> some View {
        HStack(spacing: 12) {
            ZStack {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill((doc.isPDF ? Color.red : Color.blue).opacity(0.14))
                    .frame(width: 44, height: 44)
                Image(systemName: doc.isPDF ? "doc.richtext.fill" : "photo.fill")
                    .font(.title3)
                    .foregroundStyle(doc.isPDF ? .red : .blue)
            }

            VStack(alignment: .leading, spacing: 3) {
                Text(doc.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.primary)
                    .lineLimit(2)

                HStack(spacing: 8) {
                    Text(AutowerkFormat.shortDate(doc.documentDate ?? doc.createdAt))
                    Text("·")
                    Text(doc.formattedSize)
                }
                .font(.caption2)
                .foregroundStyle(.secondary)

                if let notes = doc.notes, !notes.isEmpty {
                    Text(notes)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }

            Spacer()

            Menu {
                if let url = store.documentFileURL(docId: doc.id) {
                    Button {
                        previewURL = IdentifiableURL(url: url)
                    } label: {
                        Label("Dokument öffnen", systemImage: "eye")
                    }
                }
                Button(role: .destructive) {
                    documentToDelete = doc
                } label: {
                    Label("Löschen", systemImage: "trash")
                }
            } label: {
                Image(systemName: "ellipsis.circle")
                    .font(.title3)
                    .foregroundStyle(.secondary)
                    .padding(4)
            }
        }
        .contentShape(Rectangle())
        .onTapGesture {
            if let url = store.documentFileURL(docId: doc.id) {
                previewURL = IdentifiableURL(url: url)
            }
        }
        .autowerkContentCard()
    }

    // MARK: - Maintenance History

    private var maintenanceHistorySection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label("Wartungshistorie", systemImage: "clock.arrow.circlepath")
                    .font(.headline)
                Spacer()
                Text("\(maintenanceRecords.count) Einträge")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            if maintenanceRecords.isEmpty {
                Text("Noch keine Wartungseinträge vorhanden.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .autowerkContentCard()
            } else {
                VStack(spacing: 10) {
                    ForEach(maintenanceRecords) { record in
                        VStack(alignment: .leading, spacing: 8) {
                            HStack(alignment: .top) {
                                Label(record.title, systemImage: record.category.iconName)
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(.primary)
                                Spacer()
                                if let cost = record.costEur {
                                    Text(AutowerkFormat.euro(cost))
                                        .font(.subheadline.monospacedDigit().weight(.bold))
                                        .foregroundStyle(.primary)
                                }
                            }

                            HStack(spacing: 10) {
                                Text(AutowerkFormat.shortDate(record.performedAt))
                                if let km = record.mileageKm {
                                    Text("·")
                                    Text(AutowerkFormat.km(km))
                                }
                                if let workshop = record.workshop, !workshop.isEmpty {
                                    Text("·")
                                    Text(workshop)
                                        .lineLimit(1)
                                }
                            }
                            .font(.caption)
                            .foregroundStyle(.secondary)

                            if let oil = record.oilSpec, !oil.isEmpty {
                                Text("Öl-Spezifikation: \(oil)")
                                    .font(.caption2.weight(.medium))
                                    .foregroundStyle(.blue)
                            }
                        }
                        .autowerkContentCard()
                    }
                }
            }
        }
    }

    // MARK: - File & Photo Handlers

    private func handleFileImport(_ result: Result<[URL], Error>) {
        switch result {
        case .failure(let error):
            localError = "Datei konnte nicht geöffnet werden: \(error.localizedDescription)"
        case .success(let urls):
            guard let url = urls.first else { return }
            let didAccess = url.startAccessingSecurityScopedResource()
            defer {
                if didAccess { url.stopAccessingSecurityScopedResource() }
            }
            do {
                let data = try Data(contentsOf: url)
                let filename = url.lastPathComponent
                let ext = url.pathExtension.lowercased()
                let mimeType = inferMimeType(forExtension: ext)
                let cleanTitle = url.deletingPathExtension().lastPathComponent
                    .replacingOccurrences(of: "_", with: " ")
                    .replacingOccurrences(of: "-", with: " ")

                pendingUpload = PendingDocumentUpload(
                    data: data,
                    filename: filename,
                    mimeType: mimeType,
                    title: cleanTitle.isEmpty ? "Neues Dokument" : cleanTitle,
                    folder: selectedFolder
                )
            } catch {
                localError = "Datei konnte nicht gelesen werden: \(error.localizedDescription)"
            }
        }
    }

    private func handlePhotoSelection(_ item: PhotosPickerItem) async {
        defer { selectedPhotoItem = nil }
        do {
            guard let data = try await item.loadTransferable(type: Data.self) else {
                localError = "Foto konnte nicht geladen werden."
                return
            }
            let contentType = item.supportedContentTypes.first
            let ext = contentType?.preferredFilenameExtension?.lowercased() ?? "jpg"
            let normalizedExt = ["jpg", "jpeg", "png", "webp", "heic", "heif"].contains(ext) ? ext : "jpg"
            let mimeType = contentType?.preferredMIMEType ?? inferMimeType(forExtension: normalizedExt)
            let stamp = Self.filenameDateString()

            pendingUpload = PendingDocumentUpload(
                data: data,
                filename: "Scan_\(stamp).\(normalizedExt)",
                mimeType: mimeType,
                title: "\(selectedFolder.shortName) Scan \(AutowerkFormat.shortDate(stamp))",
                folder: selectedFolder
            )
        } catch {
            localError = "Foto-Import fehlgeschlagen: \(error.localizedDescription)"
        }
    }

    private func inferMimeType(forExtension ext: String) -> String {
        switch ext {
        case "pdf": return "application/pdf"
        case "png": return "image/png"
        case "webp": return "image/webp"
        case "heic": return "image/heic"
        case "heif": return "image/heif"
        default: return "image/jpeg"
        }
    }

    private static func filenameDateString() -> String {
        let formatter = DateFormatter()
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: Date())
    }
}

// MARK: - Upload Confirmation Sheet

private struct DocumentUploadSheet: View {
    @Environment(AutowerkStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let vehicleId: String
    @State var pending: PendingDocumentUpload
    @State private var includeDate = true
    @State private var documentDate = Date()
    @State private var notes = ""
    @State private var uploadError: String?

    var body: some View {
        NavigationStack {
            Form {
                Section("Dokument") {
                    TextField("Titel (z. B. HU-Bericht 2026)", text: $pending.title)
                    Picker("Ordner", selection: $pending.folder) {
                        ForEach(DocumentFolder.allCases) { folder in
                            Label(folder.displayName, systemImage: folder.iconName)
                                .tag(folder)
                        }
                    }
                    LabeledContent("Dateiname", value: pending.filename)
                    LabeledContent(
                        "Größe",
                        value: ByteCountFormatter.string(fromByteCount: Int64(pending.data.count), countStyle: .file)
                    )
                }

                Section("Details") {
                    Toggle("Dokumentdatum speichern", isOn: $includeDate)
                    if includeDate {
                        DatePicker("Datum", selection: $documentDate, displayedComponents: .date)
                    }
                    TextField("Notizen (optional)", text: $notes, axis: .vertical)
                        .lineLimit(2...4)
                }

                if let uploadError {
                    Section {
                        Text(uploadError)
                            .foregroundStyle(.red)
                            .font(.footnote)
                    }
                }
            }
            .navigationTitle("Dokument hochladen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(store.isUploading ? "Lädt…" : "Hochladen") {
                        Task { await upload() }
                    }
                    .disabled(store.isUploading || pending.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
    }

    private func upload() async {
        uploadError = nil
        let dateFormatter = DateFormatter()
        dateFormatter.dateFormat = "yyyy-MM-dd"
        let dateStr = includeDate ? dateFormatter.string(from: documentDate) : nil

        do {
            _ = try await store.uploadDocument(
                vehicleId: vehicleId,
                data: pending.data,
                filename: pending.filename,
                mimeType: pending.mimeType,
                folder: pending.folder,
                title: pending.title,
                documentDate: dateStr,
                notes: notes
            )
            dismiss()
        } catch {
            uploadError = error.localizedDescription
        }
    }
}

// MARK: - In-App PDF / Document Viewer (SFSafariViewController)

private struct SafariDocumentSheet: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        let controller = SFSafariViewController(url: url)
        controller.dismissButtonStyle = .done
        return controller
    }

    func updateUIViewController(_ uiViewController: SFSafariViewController, context: Context) {}
}
