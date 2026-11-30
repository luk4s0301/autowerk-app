import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
  createMobileApi,
  DEFAULT_SERVER_URL,
  loadSavedServerUrl,
  normalizeServerUrl,
  saveServerUrl,
  type AlertSeverity,
  type DocumentFolder,
  type TireSeason,
  type Vehicle,
  type VehicleDetailsResponse,
  type VehicleDocument,
} from './src/api';

type MobileTab = 'cockpit' | 'folder' | 'tires_tuv' | 'connection';

const FOLDER_META: Array<{
  id: DocumentFolder;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  {
    id: 'tuv_berichte',
    label: 'TÜV-Berichte',
    shortLabel: 'TÜV-Berichte',
    hint: 'HU/AU-Prüfberichte & Nachprüfungen',
  },
  {
    id: 'inspektion',
    label: 'Inspektion',
    shortLabel: 'Inspektion',
    hint: 'Ölwechsel, Serviceheft & Werkstattrechnungen',
  },
  {
    id: 'sonstiges',
    label: 'Sonstige Kleinigkeiten',
    shortLabel: 'Sonstiges',
    hint: 'Reifen, Bremsen, ABE, Kleinteile & Belege',
  },
];

const SEASON_LABELS: Record<TireSeason, string> = {
  sommer: 'Sommerreifen',
  winter: 'Winterreifen',
  ganzjahr: 'Ganzjahresreifen',
};

function formatKm(km: number | null | undefined): string {
  if (km == null || !Number.isFinite(km)) return '–';
  return `${Math.round(km).toLocaleString('de-DE')} km`;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateDe(iso: string | null | undefined): string {
  if (!iso) return '–';
  if (/^\d{4}-\d{2}$/.test(iso)) {
    const [y, m] = iso.split('-');
    return `${m}/${y}`;
  }
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function severityColors(severity: AlertSeverity): {
  bg: string;
  border: string;
  text: string;
  dot: string;
  label: string;
} {
  switch (severity) {
    case 'urgent':
      return {
        bg: '#fef2f2',
        border: '#fecaca',
        text: '#b91c1c',
        dot: '#dc2626',
        label: 'Dringend',
      };
    case 'warning':
      return {
        bg: '#fffbeb',
        border: '#fde68a',
        text: '#b45309',
        dot: '#f59e0b',
        label: 'Bald fällig',
      };
    case 'info':
      return {
        bg: '#f0f9ff',
        border: '#bae6fd',
        text: '#0369a1',
        dot: '#0ea5e9',
        label: 'Hinweis',
      };
    case 'ok':
    default:
      return {
        bg: '#ecfdf5',
        border: '#a7f3d0',
        text: '#047857',
        dot: '#10b981',
        label: 'Alles OK',
      };
  }
}

function vehicleTitle(v: Vehicle): string {
  if (v.nickname && v.nickname.trim()) return v.nickname.trim();
  return `${v.make} ${v.model}`.trim();
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MobileTab>('cockpit');
  const [serverUrl, setServerUrl] = useState<string>(DEFAULT_SERVER_URL);
  const [urlInput, setUrlInput] = useState<string>(DEFAULT_SERVER_URL);
  const [connectionOk, setConnectionOk] = useState<boolean | null>(null);
  const [serverVersion, setServerVersion] = useState<string | null>(null);
  const [connectionMessage, setConnectionMessage] = useState<string | null>(null);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [details, setDetails] = useState<VehicleDetailsResponse | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Quick odometer state
  const [mileageInput, setMileageInput] = useState<string>('');
  const [savingMileage, setSavingMileage] = useState<boolean>(false);

  // Service-Ordner state
  const [selectedFolder, setSelectedFolder] = useState<DocumentFolder>('inspektion');
  const [docTitleInput, setDocTitleInput] = useState<string>('');
  const [uploadingDoc, setUploadingDoc] = useState<boolean>(false);

  // Connection test state
  const [testingConnection, setTestingConnection] = useState<boolean>(false);

  const api = useMemo(() => createMobileApi(serverUrl), [serverUrl]);

  const loadData = useCallback(
    async (baseUrlOverride?: string, preferredVehicleId?: string | null, isRefresh = false) => {
      const client = createMobileApi(baseUrlOverride ?? serverUrl);
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const health = await client.health();
        setConnectionOk(true);
        setServerVersion(health.version);

        const list = await client.listVehicles();
        setVehicles(list.vehicles);

        const targetId =
          preferredVehicleId && list.vehicles.some((v) => v.id === preferredVehicleId)
            ? preferredVehicleId
            : selectedVehicleId && list.vehicles.some((v) => v.id === selectedVehicleId)
              ? selectedVehicleId
              : list.vehicles[0]?.id ?? null;

        setSelectedVehicleId(targetId);

        if (targetId) {
          const detailRes = await client.getVehicleDetails(targetId);
          setDetails(detailRes);
          setMileageInput(String(detailRes.overview.vehicle.currentMileageKm));
        } else {
          setDetails(null);
        }
      } catch (err) {
        setConnectionOk(false);
        setError(
          err instanceof Error
            ? err.message
            : 'Verbindung zum Autowerk-Server im WLAN fehlgeschlagen.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [serverUrl, selectedVehicleId]
  );

  // Initial startup: load stored server URL and connect
  useEffect(() => {
    let active = true;
    void (async () => {
      const storedUrl = await loadSavedServerUrl();
      if (!active) return;
      setServerUrl(storedUrl);
      setUrlInput(storedUrl);
      await loadData(storedUrl, null, false);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectVehicle = useCallback(
    async (id: string) => {
      setSelectedVehicleId(id);
      setLoading(true);
      try {
        const detailRes = await api.getVehicleDetails(id);
        setDetails(detailRes);
        setMileageInput(String(detailRes.overview.vehicle.currentMileageKm));
      } catch (err) {
        Alert.alert(
          'Fehler',
          err instanceof Error ? err.message : 'Fahrzeugdaten konnten nicht geladen werden.'
        );
      } finally {
        setLoading(false);
      }
    },
    [api]
  );

  const handleUpdateMileage = useCallback(async () => {
    if (!selectedVehicleId) return;
    const cleaned = mileageInput.replace(/[^\d]/g, '');
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      Alert.alert('Ungültiger Kilometerstand', 'Bitte gib eine gültige Kilometerzahl ein.');
      return;
    }

    setSavingMileage(true);
    try {
      await api.updateMileage(selectedVehicleId, parsed, 'Unterwegs per Autowerk Handy-App');
      await loadData(serverUrl, selectedVehicleId, true);
      Alert.alert('Gespeichert', `Neuer Kilometerstand: ${formatKm(parsed)}`);
    } catch (err) {
      Alert.alert(
        'Fehler',
        err instanceof Error ? err.message : 'Kilometerstand konnte nicht gespeichert werden.'
      );
    } finally {
      setSavingMileage(false);
    }
  }, [api, loadData, mileageInput, selectedVehicleId, serverUrl]);

  const performDocumentUpload = useCallback(
    async (file: { uri: string; name: string; mimeType: string }) => {
      if (!selectedVehicleId) {
        Alert.alert('Kein Fahrzeug', 'Bitte wähle zuerst ein Fahrzeug aus.');
        return;
      }

      setUploadingDoc(true);
      try {
        await api.uploadDocument(selectedVehicleId, {
          uri: file.uri,
          name: file.name,
          mimeType: file.mimeType,
          folder: selectedFolder,
          title: docTitleInput.trim() || undefined,
          documentDate: todayIso(),
        });
        setDocTitleInput('');
        await loadData(serverUrl, selectedVehicleId, true);
        Alert.alert('Hochgeladen', 'Dokument wurde sicher in deinem Service-Ordner abgelegt.');
      } catch (err) {
        Alert.alert(
          'Upload fehlgeschlagen',
          err instanceof Error ? err.message : 'Die Datei konnte nicht hochgeladen werden.'
        );
      } finally {
        setUploadingDoc(false);
      }
    },
    [api, docTitleInput, loadData, selectedFolder, selectedVehicleId, serverUrl]
  );

  const handleCameraScan = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Kamera-Berechtigung',
        'Bitte erlaube den Kamera-Zugriff in den Systemeinstellungen, um Belege direkt zu scannen.'
      );
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) return;

    const asset = result.assets[0];
    const stamp = todayIso();
    await performDocumentUpload({
      uri: asset.uri,
      name: asset.fileName || `scan-${selectedFolder}-${stamp}.jpg`,
      mimeType: asset.mimeType || 'image/jpeg',
    });
  }, [performDocumentUpload, selectedFolder]);

  const handlePickPhoto = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Foto-Berechtigung',
        'Bitte erlaube den Foto-Zugriff, um gespeicherte Belege auszuwählen.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) return;

    const asset = result.assets[0];
    await performDocumentUpload({
      uri: asset.uri,
      name: asset.fileName || `foto-${selectedFolder}-${todayIso()}.jpg`,
      mimeType: asset.mimeType || 'image/jpeg',
    });
  }, [performDocumentUpload, selectedFolder]);

  const handlePickPdf = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) return;

    const asset = result.assets[0];
    await performDocumentUpload({
      uri: asset.uri,
      name: asset.name || `dokument-${todayIso()}.pdf`,
      mimeType: asset.mimeType || 'application/pdf',
    });
  }, [performDocumentUpload]);

  const handleDeleteDocument = useCallback(
    (doc: VehicleDocument) => {
      Alert.alert(
        'Dokument löschen?',
        `Möchtest du „${doc.title}“ wirklich aus dem Service-Ordner entfernen?`,
        [
          { text: 'Abbrechen', style: 'cancel' },
          {
            text: 'Löschen',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                try {
                  await api.deleteDocument(doc.id);
                  await loadData(serverUrl, selectedVehicleId, true);
                } catch (err) {
                  Alert.alert(
                    'Fehler',
                    err instanceof Error ? err.message : 'Dokument konnte nicht gelöscht werden.'
                  );
                }
              })();
            },
          },
        ]
      );
    },
    [api, loadData, selectedVehicleId, serverUrl]
  );

  const handleTestAndSaveUrl = useCallback(async () => {
    const normalized = normalizeServerUrl(urlInput);
    setTestingConnection(true);
    setConnectionMessage(null);
    try {
      const testApi = createMobileApi(normalized);
      const health = await testApi.health();
      await saveServerUrl(normalized);
      setServerUrl(normalized);
      setUrlInput(normalized);
      setConnectionOk(true);
      setServerVersion(health.version);
      setConnectionMessage(`Verbunden mit Autowerk Server v${health.version} (${normalized})`);
      await loadData(normalized, selectedVehicleId, true);
    } catch (err) {
      setConnectionOk(false);
      setConnectionMessage(
        err instanceof Error
          ? err.message
          : 'Server nicht erreichbar. Prüfe WLAN, IP-Adresse und Windows-Firewall.'
      );
    } finally {
      setTestingConnection(false);
    }
  }, [loadData, selectedVehicleId, urlInput]);

  const folderCounts = useMemo(() => {
    const counts: Record<DocumentFolder, number> = {
      tuv_berichte: 0,
      inspektion: 0,
      sonstiges: 0,
    };
    for (const doc of details?.documents ?? []) {
      counts[doc.folder] = (counts[doc.folder] ?? 0) + 1;
    }
    return counts;
  }, [details?.documents]);

  const filteredDocs = useMemo(
    () => (details?.documents ?? []).filter((d) => d.folder === selectedFolder),
    [details?.documents, selectedFolder]
  );

  const renderConnectionErrorBanner = () => {
    if (!error) return null;
    return (
      <View style={styles.errorCard}>
        <Text style={styles.errorTitle}>Server nicht erreichbar</Text>
        <Text style={styles.errorText}>{error}</Text>
        <View style={styles.rowGap}>
          <TouchableOpacity
            style={styles.primaryButtonSmall}
            onPress={() => void loadData(serverUrl, selectedVehicleId, false)}
          >
            <Text style={styles.primaryButtonText}>Erneut prüfen</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryButtonSmall}
            onPress={() => setActiveTab('connection')}
          >
            <Text style={styles.secondaryButtonText}>Server-URL ändern</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderCockpitTab = () => {
    if (!details) {
      return (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Kein Fahrzeug geladen</Text>
          <Text style={styles.mutedText}>
            Prüfe im Tab „Verbindung“, ob dein Autowerk-Server erreichbar ist und mindestens ein
            Fahrzeug angelegt wurde.
          </Text>
        </View>
      );
    }

    const { overview } = details;
    const sev = severityColors(overview.overallSeverity);
    const activeIntervals = overview.intervals.filter((i) => !i.notApplicable).slice(0, 5);

    return (
      <View style={styles.sectionStack}>
        {/* Health Score & Assistant Summary */}
        <View style={styles.card}>
          <View style={styles.scoreHeader}>
            <View style={[styles.scoreCircle, { borderColor: sev.dot, backgroundColor: sev.bg }]}>
              <Text style={[styles.scoreNumber, { color: sev.text }]}>
                {Math.round(overview.healthScore)}
              </Text>
              <Text style={[styles.scoreSub, { color: sev.text }]}>Punkte</Text>
            </View>
            <View style={styles.flex1}>
              <View style={[styles.pill, { backgroundColor: sev.bg, borderColor: sev.border }]}>
                <View style={[styles.pillDot, { backgroundColor: sev.dot }]} />
                <Text style={[styles.pillText, { color: sev.text }]}>{sev.label}</Text>
              </View>
              <Text style={styles.vehicleHeadline}>{vehicleTitle(overview.vehicle)}</Text>
              <Text style={styles.mutedText}>
                {overview.vehicle.make} {overview.vehicle.model}
                {overview.vehicle.licensePlate ? ` · ${overview.vehicle.licensePlate}` : ''}
              </Text>
            </View>
          </View>

          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Assistenten-Kurzcheck</Text>
            <Text style={styles.summaryText}>{overview.assistantSummary}</Text>
          </View>
        </View>

        {/* Quick Kilometerstand Update */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Kilometerstand aktualisieren</Text>
          <Text style={styles.mutedText}>
            Aktuell: {formatKm(overview.vehicle.currentMileageKm)} · schnell an der Tankstelle
            eintragen
          </Text>
          <View style={styles.kmRow}>
            <TextInput
              style={styles.inputFlex}
              value={mileageInput}
              onChangeText={setMileageInput}
              keyboardType="number-pad"
              placeholder="z. B. 114200"
              placeholderTextColor="#94a3b8"
            />
            <TouchableOpacity
              style={[styles.primaryButton, savingMileage && styles.buttonDisabled]}
              disabled={savingMileage}
              onPress={() => void handleUpdateMileage()}
            >
              {savingMileage ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>Speichern</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Smart Alerts */}
        {overview.alerts.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Wichtige Hinweise ({overview.alerts.length})</Text>
            <View style={styles.listGap}>
              {overview.alerts.slice(0, 5).map((alert) => {
                const style = severityColors(alert.severity);
                return (
                  <View
                    key={alert.id}
                    style={[
                      styles.alertItem,
                      { backgroundColor: style.bg, borderColor: style.border },
                    ]}
                  >
                    <Text style={[styles.alertTitle, { color: style.text }]}>{alert.title}</Text>
                    <Text style={styles.alertMessage}>{alert.message}</Text>
                    {alert.dueInfo ? (
                      <Text style={[styles.alertDue, { color: style.text }]}>{alert.dueInfo}</Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Upcoming Service Intervals */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Nächste Wartungsintervalle</Text>
          <View style={styles.listGap}>
            {activeIntervals.map((item) => {
              const style = severityColors(item.severity);
              return (
                <View key={item.category} style={styles.intervalRow}>
                  <View style={styles.flex1}>
                    <Text style={styles.itemTitle}>{item.label}</Text>
                    <Text style={styles.mutedSmall}>{item.humanCountdown}</Text>
                  </View>
                  <View
                    style={[styles.pillSmall, { backgroundColor: style.bg, borderColor: style.border }]}
                  >
                    <Text style={[styles.pillSmallText, { color: style.text }]}>{style.label}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </View>
    );
  };

  const renderFolderTab = () => {
    const activeFolderMeta =
      FOLDER_META.find((f) => f.id === selectedFolder) ?? FOLDER_META[1];

    return (
      <View style={styles.sectionStack}>
        {/* 3 Folder Selector Tabs */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Digitaler Service-Ordner</Text>
          <Text style={styles.mutedText}>
            Sortiere Werkstattrechnungen, TÜV-Berichte &amp; Belege direkt vom Handy in 3 Ordner.
          </Text>

          <View style={styles.folderTabRow}>
            {FOLDER_META.map((folder) => {
              const active = folder.id === selectedFolder;
              return (
                <TouchableOpacity
                  key={folder.id}
                  style={[styles.folderChip, active && styles.folderChipActive]}
                  onPress={() => setSelectedFolder(folder.id)}
                >
                  <Text style={[styles.folderChipText, active && styles.folderChipTextActive]}>
                    {folder.shortLabel} ({folderCounts[folder.id]})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.folderHint}>{activeFolderMeta.hint}</Text>

          {/* Optional Document Title + Upload Actions */}
          <TextInput
            style={[styles.input, { marginTop: 12 }]}
            value={docTitleInput}
            onChangeText={setDocTitleInput}
            placeholder="Optionaler Titel (z. B. Ölwechsel 2026)"
            placeholderTextColor="#94a3b8"
          />

          <View style={styles.uploadButtonsRow}>
            <TouchableOpacity
              style={[styles.uploadButtonPrimary, uploadingDoc && styles.buttonDisabled]}
              disabled={uploadingDoc || !selectedVehicleId}
              onPress={() => void handleCameraScan()}
            >
              <Text style={styles.uploadButtonPrimaryText}>Kamera-Scan</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.uploadButtonSecondary, uploadingDoc && styles.buttonDisabled]}
              disabled={uploadingDoc || !selectedVehicleId}
              onPress={() => void handlePickPhoto()}
            >
              <Text style={styles.uploadButtonSecondaryText}>Foto wählen</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.uploadButtonSecondary, uploadingDoc && styles.buttonDisabled]}
              disabled={uploadingDoc || !selectedVehicleId}
              onPress={() => void handlePickPdf()}
            >
              <Text style={styles.uploadButtonSecondaryText}>PDF / Datei</Text>
            </TouchableOpacity>
          </View>

          {uploadingDoc ? (
            <View style={styles.uploadingRow}>
              <ActivityIndicator size="small" color="#1d4ed8" />
              <Text style={styles.uploadingText}>Wird in den Service-Ordner hochgeladen…</Text>
            </View>
          ) : null}
        </View>

        {/* Document List */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {activeFolderMeta.label} ({filteredDocs.length})
          </Text>

          {filteredDocs.length === 0 ? (
            <Text style={[styles.mutedText, { marginTop: 6 }]}>
              In diesem Ordner liegen noch keine Dateien. Scanne oben einfach den ersten Beleg mit
              der Kamera oder wähle eine PDF-Datei aus.
            </Text>
          ) : (
            <View style={[styles.listGap, { marginTop: 10 }]}>
              {filteredDocs.map((doc) => (
                <View key={doc.id} style={styles.docRow}>
                  <TouchableOpacity
                    style={styles.flex1}
                    onPress={() => void Linking.openURL(api.documentFileUrl(doc.id))}
                  >
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {doc.title}
                    </Text>
                    <Text style={styles.mutedSmall} numberOfLines={1}>
                      {doc.documentDate ? formatDateDe(doc.documentDate) : formatDateDe(doc.createdAt)} ·{' '}
                      {formatFileSize(doc.fileSizeBytes)} · {doc.originalFilename}
                    </Text>
                  </TouchableOpacity>

                  <View style={styles.docActions}>
                    <TouchableOpacity
                      style={styles.docOpenBtn}
                      onPress={() => void Linking.openURL(api.documentFileUrl(doc.id))}
                    >
                      <Text style={styles.docOpenText}>Öffnen</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.docDeleteBtn}
                      onPress={() => handleDeleteDocument(doc)}
                    >
                      <Text style={styles.docDeleteText}>×</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderTiresAndTuvTab = () => {
    if (!details) {
      return (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Keine Fahrzeugdaten</Text>
          <Text style={styles.mutedText}>Bitte verbinde dich zuerst mit deinem Autowerk-Server.</Text>
        </View>
      );
    }

    const { tuvStatus, brakes, tireAnalyses } = details.overview;
    const tuvSev = severityColors(tuvStatus.severity);

    return (
      <View style={styles.sectionStack}>
        {/* TÜV / HU Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>TÜV / HU &amp; Plakette</Text>

          <View style={styles.tuvRow}>
            <View
              style={[
                styles.plaketteBadge,
                { backgroundColor: tuvStatus.plaketteColorHex || '#1d4ed8' },
              ]}
            >
              <Text style={styles.plaketteMonth}>
                {tuvStatus.dueMonth ? String(tuvStatus.dueMonth).padStart(2, '0') : '--'}
              </Text>
              <Text style={styles.plaketteYear}>
                {tuvStatus.dueYear ? String(tuvStatus.dueYear).slice(-2) : '--'}
              </Text>
            </View>

            <View style={styles.flex1}>
              <View style={[styles.pill, { backgroundColor: tuvSev.bg, borderColor: tuvSev.border }]}>
                <Text style={[styles.pillText, { color: tuvSev.text }]}>
                  {tuvStatus.humanCountdown}
                </Text>
              </View>
              <Text style={[styles.itemTitle, { marginTop: 6 }]}>
                Plakette: {tuvStatus.plaketteColorName}
              </Text>
              {tuvStatus.lastInspectionDate ? (
                <Text style={styles.mutedSmall}>
                  Letzte Prüfung: {formatDateDe(tuvStatus.lastInspectionDate)}
                  {tuvStatus.lastInspector ? ` (${tuvStatus.lastInspector})` : ''}
                </Text>
              ) : null}
            </View>
          </View>

          <Text style={[styles.mutedText, { marginTop: 10 }]}>{tuvStatus.recommendation}</Text>
        </View>

        {/* Brakes Quick Check */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bremsen-Status</Text>
          <View style={[styles.listGap, { marginTop: 8 }]}>
            {[brakes.front, brakes.rear].map((axis) => {
              const padSev = severityColors(axis.padsSeverity);
              return (
                <View key={axis.axis} style={styles.intervalRow}>
                  <View style={styles.flex1}>
                    <Text style={styles.itemTitle}>{axis.label}</Text>
                    <Text style={styles.mutedSmall}>
                      Beläge: {Math.round(axis.padsWearPercent)} % Verschleiß
                      {axis.padsRemainingKm != null
                        ? ` (ca. ${formatKm(axis.padsRemainingKm)} Rest)`
                        : ''}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.pillSmall,
                      { backgroundColor: padSev.bg, borderColor: padSev.border },
                    ]}
                  >
                    <Text style={[styles.pillSmallText, { color: padSev.text }]}>
                      {padSev.label}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Tires Analysis */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Reifen &amp; Räder ({tireAnalyses.length})</Text>
          {tireAnalyses.length === 0 ? (
            <Text style={[styles.mutedText, { marginTop: 6 }]}>
              Noch keine Reifensätze hinterlegt.
            </Text>
          ) : (
            <View style={[styles.listGap, { marginTop: 10 }]}>
              {tireAnalyses.map((tire) => {
                const style = severityColors(tire.severity);
                return (
                  <View key={tire.tireSetId} style={styles.tireCard}>
                    <View style={styles.tireHeader}>
                      <Text style={styles.itemTitle}>
                        {SEASON_LABELS[tire.season]} · {tire.brand}
                        {tire.model ? ` ${tire.model}` : ''}
                      </Text>
                      {tire.isMounted ? (
                        <View style={styles.mountedBadge}>
                          <Text style={styles.mountedBadgeText}>Montiert</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.mutedSmall}>
                      Größe: {tire.size}
                      {tire.dotCode ? ` · DOT ${tire.dotCode}` : ''}
                      {tire.ageYears != null ? ` (${tire.ageYears} J.)` : ''}
                      {tire.minTreadMm != null ? ` · Min. ${tire.minTreadMm.toFixed(1)} mm` : ''}
                    </Text>
                    <Text style={[styles.tireRec, { color: style.text }]}>{tire.recommendation}</Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderConnectionTab = () => (
    <View style={styles.sectionStack}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Autowerk-Server im WLAN</Text>
        <Text style={styles.mutedText}>
          Trage hier die lokale WLAN-Adresse deines PCs, Laptops oder Home-Assistant-Servers ein
          (zu finden in der Autowerk Web-App unter „Handy-App“).
        </Text>

        <Text style={styles.inputLabel}>Server-URL</Text>
        <TextInput
          style={styles.input}
          value={urlInput}
          onChangeText={setUrlInput}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="http://192.168.178.20:3140"
          placeholderTextColor="#94a3b8"
        />

        <TouchableOpacity
          style={[styles.primaryButtonFull, testingConnection && styles.buttonDisabled]}
          disabled={testingConnection}
          onPress={() => void handleTestAndSaveUrl()}
        >
          {testingConnection ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <Text style={styles.primaryButtonText}>Verbindung testen &amp; speichern</Text>
          )}
        </TouchableOpacity>

        {connectionMessage ? (
          <View
            style={[
              styles.statusBanner,
              connectionOk ? styles.statusBannerOk : styles.statusBannerErr,
            ]}
          >
            <Text
              style={[
                styles.statusBannerText,
                connectionOk ? styles.statusTextOk : styles.statusTextErr,
              ]}
            >
              {connectionMessage}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Verbindungsstatus</Text>
        <Text style={styles.mutedText}>
          Aktive Adresse: {serverUrl}
          {'\n'}
          Status:{' '}
          {connectionOk === true
            ? `Verbunden${serverVersion ? ` (v${serverVersion})` : ''}`
            : connectionOk === false
              ? 'Nicht erreichbar'
              : 'Wird geprüft…'}
        </Text>
        <Text style={[styles.mutedSmall, { marginTop: 10 }]}>
          Tipp: Smartphone und Rechner müssen im selben WLAN sein. Unter Windows ggf. den Zugriff
          für Node.js im privaten Netzwerk in der Firewall zulassen.
        </Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />

      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.headerTitle}>Autowerk</Text>
            <Text style={styles.headerSubtitle}>
              {details ? vehicleTitle(details.overview.vehicle) : 'Lokaler Fahrzeug-Assistent'}
            </Text>
          </View>
          <View
            style={[
              styles.connBadge,
              connectionOk ? styles.connBadgeOk : styles.connBadgeOffline,
            ]}
          >
            <View
              style={[
                styles.connDot,
                { backgroundColor: connectionOk ? '#34d399' : '#fbbf24' },
              ]}
            />
            <Text style={styles.connBadgeText}>{connectionOk ? 'WLAN aktiv' : 'Offline'}</Text>
          </View>
        </View>

        {/* Vehicle Switcher Pills (if > 1 vehicle) */}
        {vehicles.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.vehicleStrip}
          >
            {vehicles.map((v) => {
              const selected = v.id === selectedVehicleId;
              return (
                <TouchableOpacity
                  key={v.id}
                  style={[styles.vehicleChip, selected && styles.vehicleChipActive]}
                  onPress={() => void handleSelectVehicle(v.id)}
                >
                  <Text style={[styles.vehicleChipText, selected && styles.vehicleChipTextActive]}>
                    {vehicleTitle(v)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* Main Scrollable Content */}
      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentInner}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadData(serverUrl, selectedVehicleId, true)}
            tintColor="#1d4ed8"
          />
        }
      >
        {renderConnectionErrorBanner()}

        {loading && !details && activeTab !== 'connection' ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#1d4ed8" />
            <Text style={styles.mutedText}>Fahrzeugdaten werden geladen…</Text>
          </View>
        ) : (
          <>
            {activeTab === 'cockpit' ? renderCockpitTab() : null}
            {activeTab === 'folder' ? renderFolderTab() : null}
            {activeTab === 'tires_tuv' ? renderTiresAndTuvTab() : null}
            {activeTab === 'connection' ? renderConnectionTab() : null}
          </>
        )}
      </ScrollView>

      {/* Native 4-Tab Bottom Bar */}
      <View style={styles.tabBar}>
        {(
          [
            { id: 'cockpit', label: 'Cockpit' },
            { id: 'folder', label: 'Service-Ordner' },
            { id: 'tires_tuv', label: 'Reifen & TÜV' },
            { id: 'connection', label: 'Verbindung' },
          ] as Array<{ id: MobileTab; label: string }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.tabItem, active && styles.tabItemActive]}
              onPress={() => setActiveTab(tab.id)}
            >
              <View style={[styles.tabIndicator, active && styles.tabIndicatorActive]} />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]} numberOfLines={1}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  header: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? 36 : 10,
    paddingBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 2,
  },
  connBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  connBadgeOk: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
  },
  connBadgeOffline: {
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
  },
  connDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  connBadgeText: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '600',
  },
  vehicleStrip: {
    gap: 8,
    paddingTop: 12,
  },
  vehicleChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#1e293b',
  },
  vehicleChipActive: {
    backgroundColor: '#1d4ed8',
  },
  vehicleChipText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '600',
  },
  vehicleChipTextActive: {
    color: '#ffffff',
  },
  content: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },
  contentInner: {
    padding: 16,
    paddingBottom: 28,
    gap: 14,
  },
  sectionStack: {
    gap: 14,
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    gap: 12,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  mutedText: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748b',
    marginTop: 4,
  },
  mutedSmall: {
    fontSize: 12,
    lineHeight: 17,
    color: '#64748b',
    marginTop: 2,
  },
  flex1: {
    flex: 1,
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  scoreCircle: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNumber: {
    fontSize: 24,
    fontWeight: '800',
  },
  scoreSub: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  vehicleHeadline: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 6,
  },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pillSmall: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillSmallText: {
    fontSize: 11,
    fontWeight: '700',
  },
  summaryBox: {
    marginTop: 14,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: '#1d4ed8',
    marginBottom: 4,
  },
  summaryText: {
    fontSize: 13,
    lineHeight: 19,
    color: '#334155',
  },
  kmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  inputFlex: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  primaryButton: {
    backgroundColor: '#1d4ed8',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonFull: {
    marginTop: 12,
    backgroundColor: '#1d4ed8',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonSmall: {
    backgroundColor: '#1d4ed8',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  secondaryButtonSmall: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryButtonText: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  listGap: {
    gap: 10,
    marginTop: 10,
  },
  alertItem: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  alertMessage: {
    fontSize: 13,
    color: '#334155',
    marginTop: 3,
    lineHeight: 18,
  },
  alertDue: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  intervalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  folderTabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  folderChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  folderChipActive: {
    backgroundColor: '#1d4ed8',
    borderColor: '#1d4ed8',
  },
  folderChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  folderChipTextActive: {
    color: '#ffffff',
  },
  folderHint: {
    fontSize: 12,
    color: '#475569',
    marginTop: 8,
  },
  uploadButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  uploadButtonPrimary: {
    flex: 1,
    backgroundColor: '#1d4ed8',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  uploadButtonPrimaryText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  uploadButtonSecondary: {
    flex: 1,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  uploadButtonSecondaryText: {
    color: '#1e40af',
    fontSize: 12,
    fontWeight: '700',
  },
  uploadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  uploadingText: {
    fontSize: 12,
    color: '#1d4ed8',
    fontWeight: '600',
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  docActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  docOpenBtn: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  docOpenText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  docDeleteBtn: {
    backgroundColor: '#fef2f2',
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docDeleteText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#dc2626',
  },
  tuvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 12,
  },
  plaketteBadge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#0f172a',
  },
  plaketteMonth: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  plaketteYear: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a',
  },
  tireCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tireHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mountedBadge: {
    backgroundColor: '#dbeafe',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  mountedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  tireRec: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  errorCard: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  errorTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#991b1b',
  },
  errorText: {
    fontSize: 13,
    color: '#7f1d1d',
    marginTop: 4,
    lineHeight: 18,
  },
  statusBanner: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusBannerOk: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  statusBannerErr: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  statusBannerText: {
    fontSize: 13,
    fontWeight: '600',
  },
  statusTextOk: {
    color: '#065f46',
  },
  statusTextErr: {
    color: '#991b1b',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingBottom: Platform.OS === 'ios' ? 4 : 8,
    paddingTop: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 4,
  },
  tabItemActive: {},
  tabIndicator: {
    width: 24,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'transparent',
  },
  tabIndicatorActive: {
    backgroundColor: '#1d4ed8',
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  tabLabelActive: {
    color: '#1d4ed8',
    fontWeight: '800',
  },
});
