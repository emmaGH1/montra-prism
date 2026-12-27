import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { AuditFlag, HealthGrade } from '../lib/types';
import { Badge } from './ui/badge';
import { Button } from './ui/button';

export function VerifiedBadge({ className = '' }: { className?: string }) {
  return (
    <span
      title="Created by Montra"
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-500 text-white ${className}`}
    >
      <Check className="h-2.5 w-2.5 stroke-[3]" />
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
        className="flex items-center justify-center text-[10px] text-muted-foreground"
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
  const stroke = isUp ? '#34d399' : '#f87171';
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
  const variantMap: Record<HealthGrade, 'success' | 'secondary' | 'warning' | 'destructive'> = {
    A: 'success',
    B: 'secondary',
    C: 'warning',
    Caution: 'destructive',
  };
  return (
    <Badge variant={variantMap[grade]} className="font-mono-tab text-[11px]">
      {grade === 'Caution' ? 'Caution' : `Grade ${grade}`}
    </Badge>
  );
}

export function FlagPill({ flag }: { flag: AuditFlag }) {
  const variantMap = {
    verified: 'info',
    info: 'warning',
    warn: 'warning',
    high: 'destructive',
  } as const;
  return (
    <Badge variant={variantMap[flag.severity]} title={flag.description} className="text-[11px]">
      {flag.label}
    </Badge>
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
    <Button
      variant="outline"
      size="xs"
      onClick={handleCopy}
      className={className}
    >
      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
      <span>{copied ? 'Copied' : label}</span>
    </Button>
  );
}

const LEG_PALETTE = [
  '#fafafa',
  '#60a5fa',
  '#fbbf24',
  '#34d399',
  '#93c5fd',
  '#a1a1aa',
  '#d97706',
  '#71717a',
];

export function CompositionBar({
  legs,
  height = 5,
}: {
  legs: Array<{ symbol: string; weightBps: number }>;
  height?: number;
}) {
  const total = legs.reduce((acc, l) => acc + Math.max(0, l.weightBps), 0) || 1;
  return (
    <div
      className="flex w-full overflow-hidden rounded-full bg-secondary"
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
