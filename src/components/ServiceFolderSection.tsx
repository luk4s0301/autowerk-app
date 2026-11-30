import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileImage,
  FileText,
  Folder,
  FolderOpen,
  Link2,
  Loader2,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  DocumentFolder,
  MaintenanceCategory,
  MaintenanceRecord,
  VehicleDocument,
} from '@shared/types';
import { api } from '../api/client';
import { CATEGORY_LABELS, formatDateDe } from '../utils/format';

export interface ServiceFolderSectionProps {
  vehicleId: string;
  documents: VehicleDocument[];
  maintenanceRecords: MaintenanceRecord[];
  onRefresh: () => void;
  defaultFolder?: DocumentFolder | 'all';
  preselectedMaintenanceId?: string | null;
  preselectedFolder?: DocumentFolder | null;
  uploadTriggerNonce?: number; // incrementing opens upload modal pre-filled
  previewDocumentId?: string | null;
  previewTriggerNonce?: number; // incrementing opens inline preview modal
  compact?: boolean;
  sectionId?: string;
}

interface FolderMeta {
  id: DocumentFolder;
  label: string;
  shortLabel: string;
  description: string;
  accentCardActive: string;
  accentIconBg: string;
  accentIconText: string;
  pillClass: string;
  dotClass: string;
}

export const FOLDER_META: Record<DocumentFolder, FolderMeta> = {
  tuv_berichte: {
    id: 'tuv_berichte',
    label: 'TÜV-Berichte',
    shortLabel: 'TÜV-Berichte',
    description: 'HU/AU-Berichte, Änderungsabnahmen',
    accentCardActive:
      'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20 dark:border-emerald-500/80 dark:bg-emerald-950/35',
    accentIconBg: 'bg-emerald-100 dark:bg-emerald-950/70',
    accentIconText: 'text-emerald-700 dark:text-emerald-300',
    pillClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  inspektion: {
    id: 'inspektion',
    label: 'Inspektion',
    shortLabel: 'Inspektion',
    description: 'Inspektionsberichte, Ölservice & Wartungsnachweise',
    accentCardActive:
      'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20 dark:border-blue-500/80 dark:bg-blue-950/35',
    accentIconBg: 'bg-blue-100 dark:bg-blue-950/70',
    accentIconText: 'text-blue-700 dark:text-blue-300',
    pillClass:
      'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/70 dark:bg-blue-950/60 dark:text-blue-300',
    dotClass: 'bg-blue-600',
  },
  sonstiges: {
    id: 'sonstiges',
    label: 'Sonstige Kleinigkeiten',
    shortLabel: 'Sonstiges',
    description: 'Bremsen, Reifen, Rechnungen, ABEs & Belege',
    accentCardActive:
      'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/20 dark:border-amber-500/80 dark:bg-amber-950/30',
    accentIconBg: 'bg-amber-100 dark:bg-amber-950/70',
    accentIconText: 'text-amber-700 dark:text-amber-300',
    pillClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/60 dark:text-amber-300',
    dotClass: 'bg-amber-500',
  },
};

const FOLDER_ORDER: DocumentFolder[] = ['tuv_berichte', 'inspektion', 'sonstiges'];

const ACCEPTED_FILE_TYPES =
  '.pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500';

const LABEL_CLASS =
  'mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300';

export function folderForMaintenanceCategory(category: MaintenanceCategory): DocumentFolder {
  if (category === 'tuv_hu') return 'tuv_berichte';
  if (category === 'inspection' || category === 'oil_service') return 'inspektion';
  return 'sonstiges';
}

export function formatFileSizeDe(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toLocaleString('de-DE', {
      minimumFractionDigits: kb < 10 ? 1 : 0,
      maximumFractionDigits: kb < 10 ? 1 : 0,
    })} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toLocaleString('de-DE', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} MB`;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function cleanFileTitle(filename: string): string {
  return (
    filename
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Dokument'
  );
}

function isPdfDocument(doc: VehicleDocument): boolean {
  return (
    doc.mimeType === 'application/pdf' ||
    doc.originalFilename.toLowerCase().endsWith('.pdf')
  );
}

function isImageDocument(doc: VehicleDocument): boolean {
  return doc.mimeType.startsWith('image/');
}

function FolderGlyph({
  folder,
  active,
  className = 'h-5 w-5',
}: {
  folder: DocumentFolder;
  active?: boolean;
  className?: string;
}) {
  if (folder === 'tuv_berichte') {
    return <ShieldCheck className={className} />;
  }
  if (folder === 'inspektion') {
    return <Wrench className={className} />;
  }
  return active ? <FolderOpen className={className} /> : <Folder className={className} />;
}

export const ServiceFolderSection: React.FC<ServiceFolderSectionProps> = ({
  vehicleId,
  documents,
  maintenanceRecords,
  onRefresh,
  defaultFolder = 'all',
  preselectedMaintenanceId = null,
  preselectedFolder = null,
  uploadTriggerNonce = 0,
  previewDocumentId = null,
  previewTriggerNonce = 0,
  compact = false,
  sectionId,
}) => {
  const [activeFolder, setActiveFolder] = useState<DocumentFolder | 'all'>(defaultFolder);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Quick drag & drop upload status
  const [quickUploading, setQuickUploading] = useState(false);
  const [quickUploadLabel, setQuickUploadLabel] = useState('');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<{
    message: string;
    lastDoc?: VehicleDocument;
  } | null>(null);

  // Upload Modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadFolder, setUploadFolder] = useState<DocumentFolder>(
    defaultFolder === 'all' ? 'tuv_berichte' : defaultFolder
  );
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDate, setUploadDate] = useState(todayIso());
  const [uploadMaintenanceId, setUploadMaintenanceId] = useState<string>('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploadSaving, setUploadSaving] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [modalDragging, setModalDragging] = useState(false);

  // Edit Modal state
  const [editingDoc, setEditingDoc] = useState<VehicleDocument | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editFolder, setEditFolder] = useState<DocumentFolder>('sonstiges');
  const [editDate, setEditDate] = useState('');
  const [editMaintenanceId, setEditMaintenanceId] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete inline confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Preview Modal state
  const [previewDoc, setPreviewDoc] = useState<VehicleDocument | null>(null);
  const [imageZoom, setImageZoom] = useState<number>(1);
  const [imageLoadError, setImageLoadError] = useState(false);

  // Hidden file inputs
  const dropzoneInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const modalFileInputRef = useRef<HTMLInputElement | null>(null);
  const modalCameraInputRef = useRef<HTMLInputElement | null>(null);

  // Track last handled trigger nonces
  const lastUploadNonceRef = useRef(uploadTriggerNonce);
  const lastPreviewNonceRef = useRef(previewTriggerNonce);

  const maintenanceById = useMemo(() => {
    const map = new Map<string, MaintenanceRecord>();
    for (const rec of maintenanceRecords) {
      map.set(rec.id, rec);
    }
    return map;
  }, [maintenanceRecords]);

  const sortedMaintenance = useMemo(
    () => [...maintenanceRecords].sort((a, b) => b.performedAt.localeCompare(a.performedAt)),
    [maintenanceRecords]
  );

  // Reset UI states on vehicle switch
  useEffect(() => {
    setActiveFolder(defaultFolder);
    setSearchQuery('');
    setConfirmDeleteId(null);
    setBannerError(null);
    setBannerSuccess(null);
    setPreviewDoc(null);
    setEditingDoc(null);
  }, [vehicleId, defaultFolder]);

  // External trigger: open upload modal pre-filled (e.g. from ServicePage paperclip button)
  useEffect(() => {
    if (uploadTriggerNonce > 0 && uploadTriggerNonce !== lastUploadNonceRef.current) {
      lastUploadNonceRef.current = uploadTriggerNonce;
      const linkedRec = preselectedMaintenanceId
        ? maintenanceById.get(preselectedMaintenanceId) ?? null
        : null;
      const resolvedFolder: DocumentFolder =
        preselectedFolder ??
        (linkedRec
          ? folderForMaintenanceCategory(linkedRec.category)
          : activeFolder !== 'all'
            ? activeFolder
            : defaultFolder !== 'all'
              ? defaultFolder
              : 'sonstiges');

      setUploadFiles([]);
      setUploadFolder(resolvedFolder);
      setUploadTitle(linkedRec ? linkedRec.title : '');
      setUploadDate(linkedRec?.performedAt || todayIso());
      setUploadMaintenanceId(linkedRec?.id ?? preselectedMaintenanceId ?? '');
      setUploadNotes('');
      setUploadError(null);
      setUploadProgressText('');
      setUploadModalOpen(true);
    }
  }, [
    uploadTriggerNonce,
    preselectedMaintenanceId,
    preselectedFolder,
    maintenanceById,
    activeFolder,
    defaultFolder,
  ]);

  // External trigger: open preview modal (e.g. clicking a linked PDF chip on ServicePage)
  useEffect(() => {
    if (previewTriggerNonce > 0 && previewTriggerNonce !== lastPreviewNonceRef.current) {
      lastPreviewNonceRef.current = previewTriggerNonce;
      if (previewDocumentId) {
        const found = documents.find((d) => d.id === previewDocumentId) ?? null;
        if (found) {
          setImageZoom(1);
          setImageLoadError(false);
          setPreviewDoc(found);
        }
      }
    }
  }, [previewTriggerNonce, previewDocumentId, documents]);

  // Escape key handling for modals
  useEffect(() => {
    if (!uploadModalOpen && !editingDoc && !previewDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (previewDoc) {
        setPreviewDoc(null);
      } else if (editingDoc && !editSaving) {
        setEditingDoc(null);
      } else if (uploadModalOpen && !uploadSaving) {
        setUploadModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [uploadModalOpen, uploadSaving, editingDoc, editSaving, previewDoc]);

  // Folder counts & total byte sizes
  const folderStats = useMemo(() => {
    const stats: Record<DocumentFolder, { count: number; bytes: number }> = {
      tuv_berichte: { count: 0, bytes: 0 },
      inspektion: { count: 0, bytes: 0 },
      sonstiges: { count: 0, bytes: 0 },
    };
    let totalBytes = 0;
    for (const doc of documents) {
      const bucket = stats[doc.folder] ?? stats.sonstiges;
      bucket.count += 1;
      bucket.bytes += doc.fileSizeBytes || 0;
      totalBytes += doc.fileSizeBytes || 0;
    }
    return { byFolder: stats, totalCount: documents.length, totalBytes };
  }, [documents]);

  // Filtered documents
  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (activeFolder !== 'all' && doc.folder !== activeFolder) {
        return false;
      }
      if (!q) return true;
      const linked = doc.maintenanceRecordId ? maintenanceById.get(doc.maintenanceRecordId) : null;
      const haystack = [
        doc.title,
        doc.originalFilename,
        doc.notes ?? '',
        FOLDER_META[doc.folder]?.label ?? '',
        linked?.title ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [documents, activeFolder, searchQuery, maintenanceById]);

  const targetQuickUploadFolder: DocumentFolder =
    activeFolder !== 'all'
      ? activeFolder
      : defaultFolder !== 'all'
        ? defaultFolder
        : 'sonstiges';

  const openUploadModal = (initialFiles: File[] = [], explicitFolder?: DocumentFolder) => {
    const chosenFolder: DocumentFolder =
      explicitFolder ??
      (activeFolder !== 'all'
        ? activeFolder
        : defaultFolder !== 'all'
          ? defaultFolder
          : 'tuv_berichte');
    setUploadFiles(initialFiles);
    setUploadFolder(chosenFolder);
    setUploadTitle(initialFiles.length === 1 ? cleanFileTitle(initialFiles[0].name) : '');
    setUploadDate(todayIso());
    setUploadMaintenanceId('');
    setUploadNotes('');
    setUploadError(null);
    setUploadProgressText('');
    setUploadModalOpen(true);
  };

  const handleQuickUploadFiles = async (files: File[], folder: DocumentFolder) => {
    if (files.length === 0) return;
    setBannerError(null);
    setBannerSuccess(null);
    setQuickUploading(true);

    let lastUploaded: VehicleDocument | undefined;
    const errors: string[] = [];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setQuickUploadLabel(
          files.length === 1
            ? `Lade „${file.name}“ hoch...`
            : `Lade Datei ${i + 1} von ${files.length} hoch (${file.name})...`
        );
        try {
          const res = await api.uploadDocument(vehicleId, {
            file,
            folder,
            title: cleanFileTitle(file.name),
            documentDate: todayIso(),
          });
          lastUploaded = res.document;
        } catch (err) {
          errors.push(
            `${file.name}: ${err instanceof Error ? err.message : 'Upload fehlgeschlagen'}`
          );
        }
      }

      if (errors.length > 0) {
        setBannerError(errors.join(' · '));
      }
      const successCount = files.length - errors.length;
      if (successCount > 0) {
        setBannerSuccess({
          message:
            successCount === 1
              ? `„${lastUploaded?.title ?? files[0].name}“ wurde im Ordner „${FOLDER_META[folder].label}“ gespeichert.`
              : `${successCount} Dokumente wurden im Ordner „${FOLDER_META[folder].label}“ gespeichert.`,
          lastDoc: successCount === 1 ? lastUploaded : undefined,
        });
        onRefresh();
      }
    } finally {
      setQuickUploading(false);
      setQuickUploadLabel('');
    }
  };

  const handleDropOnZone = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files ?? []);
    if (droppedFiles.length === 0) return;

    // If a concrete folder is active, upload smoothly directly into that folder.
    // If "Alle Dokumente" is active, open the modal pre-filled so the user picks the right folder.
    if (activeFolder !== 'all') {
      void handleQuickUploadFiles(droppedFiles, activeFolder);
    } else {
      openUploadModal(droppedFiles, 'tuv_berichte');
    }
  };

  const handleDropzoneFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0) return;
    if (activeFolder !== 'all') {
      void handleQuickUploadFiles(picked, activeFolder);
    } else {
      openUploadModal(picked, 'tuv_berichte');
    }
  };

  const handleCameraCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0) return;
    const folder = targetQuickUploadFolder;
    const file = picked[0];
    const folderLabel = FOLDER_META[folder].shortLabel;
    const dateDe = formatDateDe(todayIso());
    setUploadFiles([file]);
    setUploadFolder(folder);
    setUploadTitle(`${folderLabel} Scan (${dateDe})`);
    setUploadDate(todayIso());
    setUploadMaintenanceId('');
    setUploadNotes('');
    setUploadError(null);
    setUploadProgressText('');
    setUploadModalOpen(true);
  };

  const addFilesToModal = (incoming: File[]) => {
    if (incoming.length === 0) return;
    setUploadFiles((prev) => {
      const next = [...prev, ...incoming];
      if (prev.length === 0 && next.length === 1 && !uploadTitle.trim()) {
        setUploadTitle(cleanFileTitle(next[0].name));
      }
      return next;
    });
    setUploadError(null);
  };

  const removeModalFile = (index: number) => {
    setUploadFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    if (uploadFiles.length === 0) {
      setUploadError('Bitte wähle mindestens eine PDF- oder Bilddatei aus.');
      return;
    }

    setUploadSaving(true);
    const failed: string[] = [];
    let uploadedCount = 0;
    let lastUploaded: VehicleDocument | undefined;

    try {
      for (let i = 0; i < uploadFiles.length; i += 1) {
        const file = uploadFiles[i];
        setUploadProgressText(
          uploadFiles.length === 1
            ? 'Wird hochgeladen...'
            : `Datei ${i + 1} von ${uploadFiles.length}...`
        );

        const resolvedTitle =
          uploadFiles.length === 1
            ? uploadTitle.trim() || cleanFileTitle(file.name)
            : uploadTitle.trim()
              ? `${uploadTitle.trim()} (${i + 1})`
              : cleanFileTitle(file.name);

        try {
          const res = await api.uploadDocument(vehicleId, {
            file,
            folder: uploadFolder,
            title: resolvedTitle,
            documentDate: uploadDate.trim() || undefined,
            maintenanceRecordId: uploadMaintenanceId || null,
            notes: uploadNotes.trim() || undefined,
          });
          uploadedCount += 1;
          lastUploaded = res.document;
        } catch (err) {
          failed.push(
            `${file.name}: ${err instanceof Error ? err.message : 'Upload fehlgeschlagen'}`
          );
        }
      }

      if (failed.length > 0) {
        setUploadError(failed.join(' · '));
        if (uploadedCount > 0) {
          onRefresh();
        }
        return;
      }

      setUploadModalOpen(false);
      setBannerError(null);
      setBannerSuccess({
        message:
          uploadedCount === 1
            ? `„${lastUploaded?.title ?? 'Dokument'}“ erfolgreich im Ordner „${FOLDER_META[uploadFolder].label}“ abgelegt.`
            : `${uploadedCount} Dokumente erfolgreich im Ordner „${FOLDER_META[uploadFolder].label}“ abgelegt.`,
        lastDoc: uploadedCount === 1 ? lastUploaded : undefined,
      });
      onRefresh();
    } finally {
      setUploadSaving(false);
      setUploadProgressText('');
    }
  };

  const openEditModal = (doc: VehicleDocument) => {
    setEditingDoc(doc);
    setEditTitle(doc.title);
    setEditFolder(doc.folder);
    setEditDate(doc.documentDate ?? '');
    setEditMaintenanceId(doc.maintenanceRecordId ?? '');
    setEditNotes(doc.notes ?? '');
    setEditError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) {
      setEditError('Bitte gib einen Titel für das Dokument ein.');
      return;
    }

    setEditSaving(true);
    setEditError(null);
    try {
      await api.updateDocument(editingDoc.id, {
        title: trimmedTitle,
        folder: editFolder,
        documentDate: editDate.trim() || null,
        maintenanceRecordId: editMaintenanceId || null,
        notes: editNotes.trim() || null,
      });
      setEditingDoc(null);
      setBannerSuccess({
        message: `„${trimmedTitle}“ wurde aktualisiert (Ordner: ${FOLDER_META[editFolder].label}).`,
      });
      onRefresh();
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Änderungen konnten nicht gespeichert werden.'
      );
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteDocument = async (doc: VehicleDocument) => {
    setDeletingId(doc.id);
    setBannerError(null);
    try {
      await api.deleteDocument(doc.id);
      setConfirmDeleteId(null);
      if (previewDoc?.id === doc.id) setPreviewDoc(null);
      setBannerSuccess({
        message: `„${doc.title}“ wurde dauerhaft gelöscht.`,
      });
      onRefresh();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Dokument konnte nicht gelöscht werden.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const openPreview = (doc: VehicleDocument) => {
    setImageZoom(1);
    setImageLoadError(false);
    setPreviewDoc(doc);
  };

  const sectionHeading =
    compact && defaultFolder === 'tuv_berichte'
      ? 'Gescannte TÜV-Berichte (PDF-Ordner)'
      : 'Digitaler Service-Ordner';

  const sectionSubtitle =
    compact && defaultFolder === 'tuv_berichte'
      ? 'HU/AU-Berichte, Änderungsabnahmen & Scans – automatisch synchronisiert mit dem Service-Ordner.'
      : 'Alle PDFs, Rechnungen, HU-Berichte und Fotos ordentlich in 3 Unterordnern archiviert.';

  return (
    <section
      id={sectionId}
      className="scroll-mt-20 rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Hidden native inputs for quick upload & mobile camera scan */}
      <input
        ref={dropzoneInputRef}
        type="file"
        accept={ACCEPTED_FILE_TYPES}
        multiple
        onChange={handleDropzoneFilePick}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleCameraCapture}
        className="hidden"
      />

      {/* Section Header */}
      <div className="border-b border-slate-200/80 p-5 dark:border-slate-800">
        <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                compact && defaultFolder === 'tuv_berichte'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400'
              }`}
            >
              {compact && defaultFolder === 'tuv_berichte' ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <FolderOpen className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {sectionHeading}
                </h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {compact && activeFolder !== 'all'
                    ? `${folderStats.byFolder[activeFolder].count} ${
                        folderStats.byFolder[activeFolder].count === 1 ? 'Datei' : 'Dateien'
                      } · ${formatFileSizeDe(folderStats.byFolder[activeFolder].bytes)}`
                    : `${folderStats.totalCount} ${
                        folderStats.totalCount === 1 ? 'Datei' : 'Dateien'
                      } · ${formatFileSizeDe(folderStats.totalBytes)}`}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {sectionSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={quickUploading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-600 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
              title="Papierbeleg direkt mit der Handykamera abfotografieren"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Mit Kamera abfotografieren</span>
            </button>

            <button
              type="button"
              onClick={() => openUploadModal()}
              disabled={quickUploading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>PDF / Scan hochladen</span>
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-5">
        {/* Feedback Banners */}
        {bannerError ? (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{bannerError}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="cursor-pointer rounded-md p-0.5 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/50"
              aria-label="Hinweis schließen"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {bannerSuccess ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{bannerSuccess.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {bannerSuccess.lastDoc ? (
                <button
                  type="button"
                  onClick={() => openEditModal(bannerSuccess.lastDoc!)}
                  className="cursor-pointer rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
                >
                  Details bearbeiten
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setBannerSuccess(null)}
                className="cursor-pointer rounded-md p-0.5 text-emerald-600 hover:bg-emerald-100 dark:text-emerald-400 dark:hover:bg-emerald-900/50"
                aria-label="Meldung schließen"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Folder Cards (full mode) or Compact Folder Switcher */}
        {!compact ? (
          <div className="space-y-3">
            {/* 3 Visual Folder Cards */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {FOLDER_ORDER.map((folderId) => {
                const meta = FOLDER_META[folderId];
                const stat = folderStats.byFolder[folderId];
                const isActive = activeFolder === folderId;

                return (
                  <button
                    key={folderId}
                    type="button"
                    onClick={() => setActiveFolder(isActive ? 'all' : folderId)}
                    className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition ${
                      isActive
                        ? meta.accentCardActive
                        : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-800/35 dark:hover:border-slate-700 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${meta.accentIconBg} ${meta.accentIconText}`}
                      >
                        <FolderGlyph folder={folderId} active={isActive} className="h-5 w-5" />
                      </div>
                      <div className="flex flex-col items-end gap-0.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            isActive
                              ? meta.pillClass
                              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          }`}
                        >
                          {stat.count} {stat.count === 1 ? 'Datei' : 'Dateien'}
                        </span>
                        <span className="text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                          {formatFileSizeDe(stat.bytes)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                        <span>{meta.label}</span>
                        {isActive ? (
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {meta.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveFolder('all')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    activeFolder === 'all'
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Alle Dokumente</span>
                  <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[10px] tabular-nums dark:bg-black/15">
                    {folderStats.totalCount}
                  </span>
                </button>

                {FOLDER_ORDER.map((folderId) => {
                  const meta = FOLDER_META[folderId];
                  const isActive = activeFolder === folderId;
                  return (
                    <button
                      key={folderId}
                      type="button"
                      onClick={() => setActiveFolder(folderId)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? meta.pillClass
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                      <span>{meta.shortLabel}</span>
                      <span className="text-[11px] opacity-75 tabular-nums">
                        ({folderStats.byFolder[folderId].count})
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative min-w-[220px] sm:max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Dokumente durchsuchen..."
                  className={`${INPUT_CLASS} py-1.5 pl-8.5 text-xs`}
                />
              </div>
            </div>
          </div>
        ) : (
          /* Compact mode: streamlined pills + search */
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {FOLDER_ORDER.map((folderId) => {
                const meta = FOLDER_META[folderId];
                const isActive = activeFolder === folderId;
                const stat = folderStats.byFolder[folderId];
                return (
                  <button
                    key={folderId}
                    type="button"
                    onClick={() => setActiveFolder(folderId)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? meta.pillClass
                        : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <FolderGlyph folder={folderId} active={isActive} className="h-3.5 w-3.5" />
                    <span>{meta.shortLabel}</span>
                    <span className="text-[11px] opacity-80 tabular-nums">
                      ({stat.count})
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setActiveFolder('all')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                  activeFolder === 'all'
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                    : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                <span>Alle ({folderStats.totalCount})</span>
              </button>
            </div>

            {documents.length > 2 ? (
              <div className="relative min-w-[190px] sm:max-w-[230px]">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Berichte suchen..."
                  className={`${INPUT_CLASS} py-1.5 pl-8.5 text-xs`}
                />
              </div>
            ) : null}
          </div>
        )}

        {/* Drag & Drop Quick Upload Zone */}
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!isDragging) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
            setIsDragging(false);
          }}
          onDrop={handleDropOnZone}
          className={`rounded-2xl border-2 border-dashed transition ${
            compact ? 'px-4 py-3.5' : 'px-5 py-4.5'
          } ${
            isDragging
              ? 'border-blue-500 bg-blue-50/80 dark:border-blue-400 dark:bg-blue-950/40'
              : 'border-slate-200/90 bg-slate-50/50 hover:border-blue-300 hover:bg-blue-50/25 dark:border-slate-700/80 dark:bg-slate-800/30 dark:hover:border-blue-700 dark:hover:bg-blue-950/20'
          }`}
        >
          {quickUploading ? (
            <div className="flex items-center justify-center gap-2.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{quickUploadLabel || 'Lade Dokument hoch...'}</span>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
              <div className="flex items-center gap-3 text-center sm:text-left">
                <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 shadow-2xs ring-1 ring-slate-200/80 sm:flex dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700">
                  <Upload className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {isDragging
                      ? activeFolder !== 'all'
                        ? `Jetzt loslassen für Ordner „${FOLDER_META[activeFolder].label}“`
                        : 'Jetzt loslassen, um Ordner & Details festzulegen'
                      : activeFolder !== 'all'
                        ? `PDFs oder Fotos hierher ziehen für „${FOLDER_META[activeFolder].label}“`
                        : 'PDFs oder Scans hierher ziehen – oder Datei auswählen'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    PDF, JPG, PNG, WebP oder HEIC (bis 25 MB) · mehrere Dateien gleichzeitig möglich
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => dropzoneInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-600 dark:hover:text-blue-300"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {activeFolder !== 'all' ? 'Schnell-Upload' : 'Dateien wählen'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Document List */}
        {filteredDocuments.length > 0 ? (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
            {filteredDocuments.map((doc) => {
              const meta = FOLDER_META[doc.folder] ?? FOLDER_META.sonstiges;
              const isPdf = isPdfDocument(doc);
              const linkedRecord = doc.maintenanceRecordId
                ? maintenanceById.get(doc.maintenanceRecordId) ?? null
                : null;
              const isConfirming = confirmDeleteId === doc.id;
              const isDeleting = deletingId === doc.id;

              return (
                <div
                  key={doc.id}
                  className="flex flex-col gap-3 bg-white p-3.5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between sm:px-4 dark:bg-slate-900 dark:hover:bg-slate-800/40"
                >
                  {/* Left: Icon + Metadata */}
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <button
                      type="button"
                      onClick={() => openPreview(doc)}
                      className={`mt-0.5 flex h-10 w-10 shrink-0 cursor-pointer flex-col items-center justify-center rounded-xl border transition hover:scale-[1.03] ${
                        isPdf
                          ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300'
                          : 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/70 dark:bg-sky-950/50 dark:text-sky-300'
                      }`}
                      title="Dokument ansehen"
                    >
                      {isPdf ? (
                        <FileText className="h-4.5 w-4.5" />
                      ) : (
                        <FileImage className="h-4.5 w-4.5" />
                      )}
                      <span className="mt-0.5 text-[8px] leading-none font-extrabold tracking-wider uppercase">
                        {isPdf ? 'PDF' : 'Scan'}
                      </span>
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openPreview(doc)}
                          className="cursor-pointer truncate text-left text-sm font-bold text-slate-900 transition hover:text-blue-700 dark:text-white dark:hover:text-blue-400"
                        >
                          {doc.title}
                        </button>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.pillClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        <span>{formatFileSizeDe(doc.fileSizeBytes)}</span>
                        <span>·</span>
                        <span>
                          {doc.documentDate
                            ? `Datum: ${formatDateDe(doc.documentDate)}`
                            : `Hochgeladen: ${formatDateDe(doc.createdAt)}`}
                        </span>
                        {doc.originalFilename &&
                        cleanFileTitle(doc.originalFilename).toLowerCase() !==
                          doc.title.toLowerCase() ? (
                          <>
                            <span className="hidden sm:inline">·</span>
                            <span className="hidden max-w-[220px] truncate text-[11px] text-slate-400 sm:inline dark:text-slate-500">
                              {doc.originalFilename}
                            </span>
                          </>
                        ) : null}
                      </div>

                      {linkedRecord || doc.notes ? (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {linkedRecord ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/70 px-2 py-0.5 text-[11px] font-medium text-indigo-800 dark:border-indigo-900/70 dark:bg-indigo-950/40 dark:text-indigo-300">
                              <Link2 className="h-3 w-3 shrink-0" />
                              <span className="truncate">
                                {linkedRecord.title} ({formatDateDe(linkedRecord.performedAt)})
                              </span>
                            </span>
                          ) : null}
                          {doc.notes ? (
                            <span className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                              {doc.notes}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={isDeleting}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDocument(doc)}
                          disabled={isDeleting}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          <span>Löschen</span>
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openPreview(doc)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-blue-950/60 dark:hover:text-blue-300"
                          title="Dokument im Vorschau-Fenster ansehen"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Ansehen</span>
                        </button>

                        <a
                          href={api.documentFileUrl(doc.id, true)}
                          download={doc.originalFilename}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                          title="Datei herunterladen"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span className="hidden md:inline">Herunterladen</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => openEditModal(doc)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400 dark:hover:border-blue-700 dark:hover:text-blue-300"
                          title="Ordner wechseln / Bearbeiten"
                          aria-label="Ordner wechseln oder bearbeiten"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          className="inline-flex cursor-pointer items-center rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          title="Dokument löschen"
                          aria-label="Dokument löschen"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50/40 px-6 py-8 text-center dark:border-slate-800 dark:bg-slate-800/20">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
              {activeFolder !== 'all' ? (
                <FolderGlyph folder={activeFolder} active className="h-5 w-5" />
              ) : (
                <FolderOpen className="h-5 w-5" />
              )}
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-100">
              {searchQuery.trim()
                ? 'Keine passenden Dokumente gefunden'
                : activeFolder !== 'all'
                  ? `Noch keine Dokumente in „${FOLDER_META[activeFolder].label}“`
                  : 'Dein Digitaler Service-Ordner ist noch leer'}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              {searchQuery.trim()
                ? 'Probiere einen anderen Suchbegriff oder wechsle auf „Alle Dokumente“.'
                : activeFolder !== 'all'
                  ? `Lege hier ${FOLDER_META[activeFolder].description} als PDF oder Foto ab.`
                  : 'Lade HU-Berichte, Inspektionsrechnungen, ABEs oder Fotos von Belegen hoch – immer griffbereit auf PC und Handy.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {searchQuery.trim() ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Suche zurücksetzen
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openUploadModal()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-800"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Erstes PDF / Foto hochladen</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal 1: PDF / Scan hochladen */}
      {uploadModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-doc-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !uploadSaving) setUploadModalOpen(false);
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
                  <Upload className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3
                    id="upload-doc-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    PDF / Scan hochladen
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Lokal gespeichert in deinem Digitalen Service-Ordner (max. 25 MB pro Datei).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                disabled={uploadSaving}
                className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
                {uploadError ? (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                ) : null}

                {/* File Drop / Picker inside modal */}
                <div>
                  <label className={LABEL_CLASS}>
                    Datei(en) auswählen <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={modalFileInputRef}
                    type="file"
                    accept={ACCEPTED_FILE_TYPES}
                    multiple
                    onChange={(e) => {
                      addFilesToModal(Array.from(e.target.files ?? []));
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <input
                    ref={modalCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      addFilesToModal(Array.from(e.target.files ?? []));
                      e.target.value = '';
                    }}
                    className="hidden"
                  />

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setModalDragging(true);
                    }}
                    onDragLeave={() => setModalDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setModalDragging(false);
                      addFilesToModal(Array.from(e.dataTransfer.files ?? []));
                    }}
                    className={`rounded-xl border-2 border-dashed p-4 text-center transition ${
                      modalDragging
                        ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/35'
                        : 'border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-800/40'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      PDF oder Foto hier ablegen oder auswählen
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      PDF, JPG, PNG, WebP, HEIC
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => modalFileInputRef.current?.click()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Datei wählen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => modalCameraInputRef.current?.click()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Kamera</span>
                      </button>
                    </div>
                  </div>

                  {uploadFiles.length > 0 ? (
                    <ul className="mt-2.5 space-y-1.5">
                      {uploadFiles.map((file, idx) => {
                        const pdf =
                          file.type === 'application/pdf' ||
                          file.name.toLowerCase().endsWith('.pdf');
                        return (
                          <li
                            key={`${file.name}-${file.size}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/70"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              {pdf ? (
                                <FileText className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                              ) : (
                                <FileImage className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                              )}
                              <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                                {file.name}
                              </span>
                              <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                                ({formatFileSizeDe(file.size)})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeModalFile(idx)}
                              disabled={uploadSaving}
                              className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-700"
                              aria-label="Datei entfernen"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>

                {/* Ordner selector */}
                <div>
                  <label className={LABEL_CLASS}>
                    Unterordner <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {FOLDER_ORDER.map((folderId) => {
                      const meta = FOLDER_META[folderId];
                      const selected = uploadFolder === folderId;
                      return (
                        <button
                          key={folderId}
                          type="button"
                          onClick={() => setUploadFolder(folderId)}
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left transition ${
                            selected
                              ? meta.accentCardActive
                              : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${meta.accentIconBg} ${meta.accentIconText}`}
                          >
                            <FolderGlyph folder={folderId} active={selected} className="h-4 w-4" />
                          </div>
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Title & Date */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="doc-upload-title" className={LABEL_CLASS}>
                      {uploadFiles.length > 1 ? 'Gemeinsamer Titel (optional)' : 'Titel'}
                    </label>
                    <input
                      id="doc-upload-title"
                      type="text"
                      value={uploadTitle}
                      onChange={(e) => setUploadTitle(e.target.value)}
                      placeholder={
                        uploadFiles.length > 1
                          ? 'Leer lassen für Dateinamen'
                          : 'z. B. HU-Bericht TÜV SÜD 2026'
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="doc-upload-date" className={LABEL_CLASS}>
                      Dokument-Datum
                    </label>
                    <input
                      id="doc-upload-date"
                      type="date"
                      value={uploadDate}
                      onChange={(e) => setUploadDate(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>

                {/* Link to Maintenance Record */}
                <div>
                  <label htmlFor="doc-upload-maint" className={LABEL_CLASS}>
                    Mit Wartungseintrag verknüpfen (optional)
                  </label>
                  <select
                    id="doc-upload-maint"
                    value={uploadMaintenanceId}
                    onChange={(e) => setUploadMaintenanceId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Keine Verknüpfung</option>
                    {sortedMaintenance.map((rec) => (
                      <option key={rec.id} value={rec.id}>
                        {formatDateDe(rec.performedAt)} · {rec.title} ({CATEGORY_LABELS[rec.category]})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Notes */}
                <div>
                  <label htmlFor="doc-upload-notes" className={LABEL_CLASS}>
                    Notizen (optional)
                  </label>
                  <textarea
                    id="doc-upload-notes"
                    rows={2}
                    value={uploadNotes}
                    onChange={(e) => setUploadNotes(e.target.value)}
                    placeholder="z. B. Rechnungsnr., Prüfergebnis, Hinweise..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 bg-slate-50/80 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/90">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  disabled={uploadSaving}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={uploadSaving || uploadFiles.length === 0}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-50"
                >
                  {uploadSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  <span>
                    {uploadSaving
                      ? uploadProgressText || 'Lädt hoch...'
                      : uploadFiles.length > 1
                        ? `${uploadFiles.length} Dateien speichern`
                        : 'Dokument speichern'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal 2: Ordner wechseln / Dokument bearbeiten */}
      {editingDoc ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-doc-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !editSaving) setEditingDoc(null);
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
                  <Pencil className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="edit-doc-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    Dokument bearbeiten / verschieben
                  </h3>
                  <p className="max-w-[300px] truncate text-xs text-slate-500 dark:text-slate-400">
                    {editingDoc.originalFilename}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                disabled={editSaving}
                className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
                {editError ? (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{editError}</span>
                  </div>
                ) : null}

                <div>
                  <label className={LABEL_CLASS}>Unterordner</label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {FOLDER_ORDER.map((folderId) => {
                      const meta = FOLDER_META[folderId];
                      const selected = editFolder === folderId;
                      return (
                        <button
                          key={folderId}
                          type="button"
                          onClick={() => setEditFolder(folderId)}
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left transition ${
                            selected
                              ? meta.accentCardActive
                              : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${meta.accentIconBg} ${meta.accentIconText}`}
                          >
                            <FolderGlyph folder={folderId} active={selected} className="h-4 w-4" />
                          </div>
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="doc-edit-title" className={LABEL_CLASS}>
                      Titel <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="doc-edit-title"
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="doc-edit-date" className={LABEL_CLASS}>
                      Dokument-Datum
                    </label>
                    <input
                      id="doc-edit-date"
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="doc-edit-maint" className={LABEL_CLASS}>
                    Verknüpfter Wartungseintrag
                  </label>
                  <select
                    id="doc-edit-maint"
                    value={editMaintenanceId}
                    onChange={(e) => setEditMaintenanceId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Keine Verknüpfung</option>
                    {sortedMaintenance.map((rec) => (
                      <option key={rec.id} value={rec.id}>
                        {formatDateDe(rec.performedAt)} · {rec.title} ({CATEGORY_LABELS[rec.category]})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="doc-edit-notes" className={LABEL_CLASS}>
                    Notizen
                  </label>
                  <textarea
                    id="doc-edit-notes"
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Optionale Hinweise zum Dokument..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 bg-slate-50/80 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/90">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  disabled={editSaving}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-50"
                >
                  {editSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>{editSaving ? 'Speichert...' : 'Änderungen speichern'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal 3: Inline Vorschau-Modal (PDF & Bild) */}
      {previewDoc ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 backdrop-blur-xs sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-doc-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
        >
          <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            {/* Preview Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-3 sm:px-5 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isPdfDocument(previewDoc)
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                      : 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                  }`}
                >
                  {isPdfDocument(previewDoc) ? (
                    <FileText className="h-4.5 w-4.5" />
                  ) : (
                    <FileImage className="h-4.5 w-4.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      id="preview-doc-modal-title"
                      className="truncate text-sm font-bold text-slate-900 sm:text-base dark:text-white"
                    >
                      {previewDoc.title}
                    </h3>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        (FOLDER_META[previewDoc.folder] ?? FOLDER_META.sonstiges).pillClass
                      }`}
                    >
                      {(FOLDER_META[previewDoc.folder] ?? FOLDER_META.sonstiges).label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {formatFileSizeDe(previewDoc.fileSizeBytes)}
                    {previewDoc.documentDate
                      ? ` · Datum: ${formatDateDe(previewDoc.documentDate)}`
                      : ` · Hochgeladen: ${formatDateDe(previewDoc.createdAt)}`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {isImageDocument(previewDoc) && !imageLoadError ? (
                  <div className="mr-1 inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setImageZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
                      className="cursor-pointer rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700"
                      title="Verkleinern"
                      aria-label="Verkleinern"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageZoom(1)}
                      className="cursor-pointer px-2 text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200"
                      title="Zoom zurücksetzen"
                    >
                      {Math.round(imageZoom * 100)} %
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100))}
                      className="cursor-pointer rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700"
                      title="Vergrößern"
                      aria-label="Vergrößern"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}

                <a
                  href={api.documentFileUrl(previewDoc.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>In neuem Tab öffnen</span>
                </a>

                <a
                  href={api.documentFileUrl(previewDoc.id, true)}
                  download={previewDoc.originalFilename}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Herunterladen</span>
                </a>

                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="ml-1 cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                  aria-label="Vorschau schließen"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Preview Viewport */}
            <div className="min-h-0 flex-1 overflow-auto bg-slate-100/90 p-3 sm:p-4 dark:bg-slate-950/70">
              {isPdfDocument(previewDoc) ? (
                <iframe
                  src={api.documentFileUrl(previewDoc.id)}
                  title={previewDoc.title}
                  className="h-full min-h-[60vh] w-full rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800"
                />
              ) : isImageDocument(previewDoc) && !imageLoadError ? (
                <div className="flex min-h-full items-center justify-center">
                  <img
                    src={api.documentFileUrl(previewDoc.id)}
                    alt={previewDoc.title}
                    onError={() => setImageLoadError(true)}
                    onClick={() => setImageZoom((z) => (z === 1 ? 1.75 : 1))}
                    style={
                      imageZoom === 1
                        ? undefined
                        : {
                            width: `${Math.round(imageZoom * 100)}%`,
                            maxWidth: 'none',
                            maxHeight: 'none',
                          }
                    }
                    className={`rounded-xl bg-white object-contain shadow-md transition-all duration-150 ${
                      imageZoom === 1
                        ? 'max-h-[74vh] max-w-full cursor-zoom-in'
                        : 'cursor-zoom-out'
                    }`}
                  />
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/80 p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
                  <FileImage className="h-10 w-10 text-slate-400" />
                  <p className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-100">
                    Direktvorschau für dieses Format im Browser nicht verfügbar
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                    Öffne die Datei in einem neuen Tab oder lade sie direkt herunter ({previewDoc.originalFilename}).
                  </p>
                  <a
                    href={api.documentFileUrl(previewDoc.id, true)}
                    download={previewDoc.originalFilename}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Datei herunterladen</span>
                  </a>
                </div>
              )}
            </div>

            {/* Optional Notes / Link Footer */}
            {previewDoc.notes || previewDoc.maintenanceRecordId ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white px-5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                <div className="flex flex-wrap items-center gap-3">
                  {previewDoc.maintenanceRecordId &&
                  maintenanceById.get(previewDoc.maintenanceRecordId) ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300">
                      <Link2 className="h-3.5 w-3.5" />
                      Verknüpft mit:{' '}
                      {maintenanceById.get(previewDoc.maintenanceRecordId)!.title} (
                      {formatDateDe(
                        maintenanceById.get(previewDoc.maintenanceRecordId)!.performedAt
                      )}
                      )
                    </span>
                  ) : null}
                  {previewDoc.notes ? <span>{previewDoc.notes}</span> : null}
                </div>
                <span className="text-[11px] text-slate-400">
                  {previewDoc.originalFilename}
                </span>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
};
