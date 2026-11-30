import React from 'react';

export interface TuvPlaketteProps {
  month: number | null;
  year: number | null;
  colorHex: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<TuvPlaketteProps['size']>, string> = {
  sm: 'h-14 w-14',
  md: 'h-24 w-24',
  lg: 'h-32 w-32',
};

function isDarkHex(hex: string): boolean {
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 6 && clean.length !== 3) return false;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  if ([r, g, b].some((v) => Number.isNaN(v))) return false;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 0.3;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, radius: number, startDeg: number, endDeg: number): string {
  const start = polarToCartesian(cx, cy, radius, startDeg);
  const end = polarToCartesian(cx, cy, radius, endDeg);
  const sweep = endDeg - startDeg;
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export const TuvPlakette: React.FC<TuvPlaketteProps> = ({
  month,
  year,
  colorHex,
  size = 'md',
}) => {
  const sizeClass = SIZE_CLASSES[size];
  const valid =
    month != null &&
    year != null &&
    Number.isFinite(month) &&
    Number.isFinite(year) &&
    month >= 1 &&
    month <= 12;

  if (!valid) {
    return (
      <div
        className={`relative inline-flex shrink-0 items-center justify-center ${sizeClass}`}
        role="img"
        aria-label="Kein TÜV- / HU-Termin hinterlegt"
      >
        <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-xs">
          <title>Kein HU/TÜV-Termin hinterlegt</title>
          <circle
            cx="60"
            cy="60"
            r="56"
            className="fill-slate-100 stroke-slate-300 dark:fill-slate-800 dark:stroke-slate-600"
            strokeWidth="3"
          />
          <circle
            cx="60"
            cy="60"
            r="48"
            fill="none"
            className="stroke-slate-300 dark:stroke-slate-600"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="60"
            cy="60"
            r="26"
            fill="none"
            className="stroke-slate-300 dark:stroke-slate-600"
            strokeWidth="1.5"
          />
          <text
            x="60"
            y="62"
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-slate-400 dark:fill-slate-500"
            fontSize="30"
            fontWeight="800"
          >
            ?
          </text>
        </svg>
      </div>
    );
  }

  const dueMonth = Math.min(12, Math.max(1, Math.round(month)));
  const yearTwoDigit = String(Math.round(year)).slice(-2).padStart(2, '0');
  const safeColor = colorHex && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(colorHex.trim())
    ? colorHex.trim()
    : '#eab308';
  const darkBg = isDarkHex(safeColor);
  const inkColor = darkBg ? '#ffffff' : '#0f172a';
  const ringStroke = darkBg ? 'rgba(255,255,255,0.45)' : 'rgba(15,23,42,0.45)';

  // Position of number 12 on the rotated sticker:
  // dueMonth sits at -90 deg (12 o'clock top).
  const angleOfTwelve = -90 + (12 - dueMonth) * 30;
  // Black sector arc flanking the 12-position (spanning 11 -> 12 -> 1, 60 degrees total).
  const blackSectorPath = describeArc(60, 60, 50.5, angleOfTwelve - 30, angleOfTwelve + 30);

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${sizeClass}`}
      role="img"
      aria-label={`HU/TÜV-Plakette fällig ${String(dueMonth).padStart(2, '0')}/${year}`}
    >
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-sm">
        <title>{`HU/TÜV-Plakette: ${String(dueMonth).padStart(2, '0')}/${year}`}</title>

        {/* Outer metallic/white sticker border */}
        <circle cx="60" cy="60" r="57.5" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />

        {/* Colored main Plakette body */}
        <circle cx="60" cy="60" r="54" fill={safeColor} />

        {/* Subtle inner structural circle */}
        <circle cx="60" cy="60" r="46.5" fill="none" stroke={ringStroke} strokeWidth="0.9" />

        {/* Authentic black sector arc around 11–12–1 marking the 12 position */}
        <path
          d={blackSectorPath}
          fill="none"
          stroke="#0f172a"
          strokeWidth="7.5"
          strokeLinecap="butt"
        />

        {/* Subtle 12 o'clock top orientation pip marking the due month */}
        <polygon points="60,2 56.5,7.5 63.5,7.5" fill="#0f172a" opacity="0.8" />

        {/* 12 month numbers arranged clockwise around the perimeter */}
        {MONTHS.map((m) => {
          const deg = -90 + (m - dueMonth) * 30;
          const pos = polarToCartesian(60, 60, 38, deg);
          const isDue = m === dueMonth;
          return (
            <text
              key={m}
              x={pos.x}
              y={pos.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill={inkColor}
              fontSize={isDue ? '12.5' : '9.8'}
              fontWeight={isDue ? '900' : '700'}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {m}
            </text>
          );
        })}

        {/* Central ring surrounding the two-digit year */}
        <circle
          cx="60"
          cy="60"
          r="24.5"
          fill={safeColor}
          stroke={inkColor}
          strokeWidth="1.6"
          strokeOpacity="0.65"
        />

        {/* Two-digit due year in center */}
        <text
          x="60"
          y="61"
          textAnchor="middle"
          dominantBaseline="central"
          fill={inkColor}
          fontSize="27"
          fontWeight="800"
          letterSpacing="-0.5"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {yearTwoDigit}
        </text>
      </svg>
    </div>
  );
};
