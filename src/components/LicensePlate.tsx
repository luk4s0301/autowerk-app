import React from 'react';

export interface LicensePlateProps {
  plate: string | null | undefined;
  size?: 'sm' | 'md';
}

const STAR_ANGLES = Array.from({ length: 12 }, (_, i) => (i * 30 * Math.PI) / 180);

export const LicensePlate: React.FC<LicensePlateProps> = ({ plate, size = 'md' }) => {
  const cleaned = plate?.trim();
  if (!cleaned) return null;

  const isSmall = size === 'sm';

  return (
    <span
      className={`inline-flex shrink-0 items-stretch overflow-hidden rounded-[5px] border-[1.5px] border-slate-900 bg-white text-slate-950 shadow-xs select-none dark:border-slate-300 ${
        isSmall ? 'h-6' : 'h-8'
      }`}
      aria-label={`Kennzeichen ${cleaned.toUpperCase()}`}
    >
      {/* EU blue strip with star ring & D */}
      <span
        className={`flex flex-col items-center justify-between bg-[#003399] py-[2px] text-white ${
          isSmall ? 'w-3.5' : 'w-4.5'
        }`}
      >
        <svg
          viewBox="0 0 16 16"
          className={isSmall ? 'h-2.5 w-2.5' : 'h-3 w-3'}
          aria-hidden="true"
        >
          {STAR_ANGLES.map((rad, idx) => (
            <circle
              key={idx}
              cx={8 + 5.2 * Math.cos(rad)}
              cy={8 + 5.2 * Math.sin(rad)}
              r="0.85"
              fill="#FFCC00"
            />
          ))}
        </svg>
        <span
          className={`font-sans leading-none font-bold tracking-tight ${
            isSmall ? 'text-[8px]' : 'text-[10px]'
          }`}
        >
          D
        </span>
      </span>

      {/* White plate text area */}
      <span
        className={`flex items-center font-mono font-bold tracking-[0.09em] uppercase tabular-nums ${
          isSmall ? 'px-1.5 text-[11px]' : 'px-2.5 text-sm'
        }`}
      >
        {cleaned.toUpperCase()}
      </span>
    </span>
  );
};
