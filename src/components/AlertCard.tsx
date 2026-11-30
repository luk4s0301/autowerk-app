import React from 'react';
import {
  AlertCircle,
  AlertOctagon,
  CheckCircle2,
  ChevronRight,
  Info,
} from 'lucide-react';
import type { AlertSeverity, SmartAlert } from '@shared/types';
import { severityStyles } from '../utils/format';
import type { TabId } from './Layout';

export interface AlertCardProps {
  alert: SmartAlert;
  onNavigate?: (tab: TabId) => void;
}

const VALID_TABS: ReadonlySet<string> = new Set<TabId>([
  'dashboard',
  'vehicle',
  'service',
  'brakes',
  'tires',
  'tuv',
  'insurance',
  'research',
  'mobileapp',
  'homeassistant',
]);

function SeverityIcon({ severity, className }: { severity: AlertSeverity; className: string }) {
  switch (severity) {
    case 'urgent':
      return <AlertOctagon className={className} />;
    case 'warning':
      return <AlertCircle className={className} />;
    case 'info':
      return <Info className={className} />;
    case 'ok':
    default:
      return <CheckCircle2 className={className} />;
  }
}

export const AlertCard: React.FC<AlertCardProps> = ({ alert, onNavigate }) => {
  const styles = severityStyles(alert.severity);
  const canNavigate = Boolean(onNavigate && alert.actionTab && VALID_TABS.has(alert.actionTab));

  return (
    <div
      className={`rounded-xl border p-4 transition-colors ${styles.bg} ${styles.border}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 shrink-0">
            <SeverityIcon severity={alert.severity} className={`h-5 w-5 ${styles.text}`} />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {alert.title}
              </h3>
              {alert.dueInfo ? (
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums ${styles.badge}`}
                >
                  {alert.dueInfo}
                </span>
              ) : null}
            </div>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {alert.message}
            </p>
          </div>
        </div>

        {canNavigate && onNavigate && alert.actionTab ? (
          <button
            type="button"
            onClick={() => onNavigate(alert.actionTab as TabId)}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 sm:self-center"
          >
            <span>{alert.actionLabel || 'Öffnen'}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
    </div>
  );
};
