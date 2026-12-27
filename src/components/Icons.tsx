import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { AuditFlag, HealthGrade } from '../lib/types';

export function VerifiedBadge({ className = '' }: { className?: string }) {
  return (
    <span
      title="Created by Montra"
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${className}`}
      style={{
        background: 'linear-gradient(145deg, var(--badge-hi) 0%, var(--badge-mid) 45%, var(--badge-lo) 100%)',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.45), 0 0 0 1px rgba(0,0,0,0.4)',
      }}
    >
      <Check className="h-2.5 w-2.5 stroke-[3] text-white" />
    </span>
  );
}

export function Sparkline({
  values,
  width = 88,
  height = 28,
  positive,
}: {
  values: Array<number | null>;
  width?: number;
  height?: number;
  positive?: boolean;
}) {
  const clean = values
    .map((v, i) => (typeof v === 'number' && Number.isFinite(v) ? { v, i } : null))
    .filter((x): x is { v: number; i: number } => x !== null);

  if (clean.length < 2) {
    return (
      <div
        className="flex items-center justify-center text-[10px] text-[var(--fg-3)]"
        style={{ width, height }}
      >
        —
      </div>
    );
  }

  const min = Math.min(...clean.map((c) => c.v));
  const max = Math.max(...clean.map((c) => c.v));
  const span = max - min || max * 0.01 || 1;
  const maxIdx = Math.max(1, values.length - 1);
  const pad = 2;

  const pts = clean.map((c) => {
    const x = pad + (c.i / maxIdx) * (width - pad * 2);
    const y = height - pad - ((c.v - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const isUp = positive ?? clean[clean.length - 1].v >= clean[0].v;
  const stroke = isUp ? '#5ec28f' : '#e06c65';
  const last = pts[pts.length - 1].split(',');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts.join(' ')}
        opacity="0.9"
      />
      <circle cx={last[0]} cy={last[1]} r="2" fill={stroke} />
    </svg>
  );
}

export function GradePill({ grade }: { grade: HealthGrade }) {
  const styles: Record<HealthGrade, string> = {
    A: 'border-[#5ec28f]/35 bg-[#5ec28f]/10 text-[#86dbb0]',
    B: 'border-[var(--line-2)] bg-[var(--bg-3)] text-[var(--silver)]',
    C: 'border-[#e3c07b]/35 bg-[#e3c07b]/10 text-[#edd096]',
    Caution: 'border-[#e06c65]/40 bg-[#e06c65]/12 text-[#f0958f]',
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono-tab text-[10px] font-medium tracking-wide ${styles[grade]}`}
    >
      {grade === 'Caution' ? 'CAUTION' : `GRADE ${grade}`}
    </span>
  );
}

export function FlagPill({ flag }: { flag: AuditFlag }) {
  const styles = {
    verified: 'border-[#5f8ff0]/35 bg-[#5f8ff0]/10 text-[#a9c4ff]',
    info: 'border-[#e9b64a]/30 bg-[#e9b64a]/10 text-[#ffd27a]',
    warn: 'border-[#e3c07b]/30 bg-[#e3c07b]/8 text-[#e3c07b]',
    high: 'border-[#e06c65]/40 bg-[#e06c65]/12 text-[#f0958f]',
  } as const;
  return (
    <span
      title={flag.description}
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-medium leading-none ${styles[flag.severity]}`}
    >
      {flag.label}
    </span>
  );
}

export function CopyButton({
  value,
  label = 'Copy',
  className = '',
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--line-2)] bg-[var(--bg-2)] px-2 py-1 text-[11px] text-[var(--fg-2)] transition hover:border-[var(--silver)]/40 hover:text-[var(--fg)] ${className}`}
    >
      {copied ? <Check className="h-3 w-3 text-[var(--good)]" /> : <Copy className="h-3 w-3" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

const LEG_PALETTE = [
  '#e4e6ea',
  '#5f8ff0',
  '#e9b64a',
  '#5ec28f',
  '#a9c4ff',
  '#9ca3af',
  '#c8a45d',
  '#7c8ea6',
];

export function CompositionBar({
  legs,
  height = 4,
}: {
  legs: Array<{ symbol: string; weightBps: number }>;
  height?: number;
}) {
  const total = legs.reduce((acc, l) => acc + Math.max(0, l.weightBps), 0) || 1;
  return (
    <div
      className="flex w-full overflow-hidden rounded-full bg-[var(--bg-3)]"
      style={{ height }}
    >
      {legs.map((leg, i) => {
        const pct = (Math.max(0, leg.weightBps) / total) * 100;
        if (pct <= 0) return null;
        return (
          <div
            key={`${leg.symbol}-${i}`}
            title={`${leg.symbol}: ${(leg.weightBps / 100).toFixed(1)}%`}
            style={{
              width: `${pct}%`,
              background: LEG_PALETTE[i % LEG_PALETTE.length],
              opacity: 0.9,
            }}
          />
        );
      })}
    </div>
  );
}
