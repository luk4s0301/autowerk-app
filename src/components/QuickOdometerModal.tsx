import React, { useEffect, useState } from 'react';
import { AlertCircle, Gauge, Loader2, X } from 'lucide-react';
import type { Vehicle } from '@shared/types';
import { api } from '../api/client';
import { formatKm } from '../utils/format';

export interface QuickOdometerModalProps {
  open: boolean;
  vehicle: Vehicle | null;
  onClose: () => void;
  onSaved: () => void;
}

const QUICK_STEPS = [250, 500, 1000, 2500] as const;

export const QuickOdometerModal: React.FC<QuickOdometerModalProps> = ({
  open,
  vehicle,
  onClose,
  onSaved,
}) => {
  const [mileageInput, setMileageInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && vehicle) {
      setMileageInput(String(vehicle.currentMileageKm));
      setNote('');
      setError(null);
    }
  }, [open, vehicle]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open || !vehicle) return null;

  const parsedKm = Number(mileageInput.replace(/\./g, '').trim());
  const isValidNumber = mileageInput.trim() !== '' && Number.isFinite(parsedKm) && parsedKm >= 0;
  const delta = isValidNumber ? Math.round(parsedKm) - vehicle.currentMileageKm : null;

  const handleAddStep = (step: number) => {
    const base = isValidNumber ? Math.round(parsedKm) : vehicle.currentMileageKm;
    setMileageInput(String(base + step));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidNumber) {
      setError('Bitte gib einen gültigen Kilometerstand ein.');
      return;
    }

    setSaving(true);
    try {
      await api.updateMileage(vehicle.id, Math.round(parsedKm), note.trim() || undefined);
      onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Kilometerstand konnte nicht aktualisiert werden.'
      );
    } finally {
      setSaving(false);
    }
  };

  const displayName = vehicle.nickname?.trim() || `${vehicle.make} ${vehicle.model}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="odometer-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
              <Gauge className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="odometer-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Kilometerstand aktualisieren
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {displayName} · Aktuell: <span className="tabular-nums font-medium">{formatKm(vehicle.currentMileageKm)}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Schließen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="quick-km-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Neuer Kilometerstand (km)
            </label>
            <div className="relative">
              <input
                id="quick-km-input"
                type="number"
                min={0}
                autoFocus
                required
                value={mileageInput}
                onChange={(e) => setMileageInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pr-12 pl-4 text-xl font-bold text-slate-900 tabular-nums focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-white dark:focus:border-blue-500"
              />
              <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm font-semibold text-slate-400">
                km
              </span>
            </div>

            {delta != null && delta !== 0 ? (
              <p
                className={`mt-1.5 text-xs font-medium tabular-nums ${
                  delta > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {delta > 0
                  ? `+${delta.toLocaleString('de-DE')} km seit letztem Stand`
                  : `${delta.toLocaleString('de-DE')} km (niedriger als der aktuelle Stand — Korrektur)`}
              </p>
            ) : null}
          </div>

          {/* Quick Add Helper Buttons */}
          <div>
            <span className="mb-1.5 block text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
              Schnell erhöhen
            </span>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_STEPS.map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => handleAddStep(step)}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-700 tabular-nums transition-colors hover:border-blue-600/40 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                >
                  +{step.toLocaleString('de-DE')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="quick-km-note"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Notiz (optional)
            </label>
            <input
              id="quick-km-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="z. B. Nach Urlaubsfahrt, Tankstopp..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving || !isValidNumber}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{saving ? 'Speichert...' : 'Speichern'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
