import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchCompositeSeries } from '../lib/api';
import { formatBps, formatHype, formatUsd, safeNum, weiToNumber } from '../lib/format';
import type { CompositeSummary, SeriesPoint, SeriesRange } from '../lib/types';
import { Card, CardContent } from './ui/card';
import { Skeleton } from './ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';

type ChartMode = 'hype' | 'spread' | 'usd';

interface DriftChartProps {
  composite: CompositeSummary | null;
}

const RANGES: SeriesRange[] = ['24h', '7d', '30d'];
const MODES: Array<{ id: ChartMode; label: string }> = [
  { id: 'hype', label: 'NAV vs Pool' },
  { id: 'spread', label: 'Spread (bps)' },
  { id: 'usd', label: 'USD Value' },
];

function formatAxisTime(tsMs: number, range: SeriesRange): string {
  const d = new Date(tsMs);
  if (range === '24h') {
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatTooltipTime(tsMs: number): string {
  const d = new Date(tsMs);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function buildSegmentedPath(points: Array<{ x: number; y: number | null }>): string {
  let d = '';
  let penDown = false;
  for (const pt of points) {
    if (pt.y === null || !Number.isFinite(pt.y)) {
      penDown = false;
      continue;
    }
    if (!penDown) {
      d += `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} `;
      penDown = true;
    } else {
      d += `L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} `;
    }
  }
  return d.trim();
}

export function DriftChart({ composite }: DriftChartProps) {
  const [range, setRange] = useState<SeriesRange>('7d');
  const [mode, setMode] = useState<ChartMode>('hype');
  const [points, setPoints] = useState<SeriesPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!composite) return;
    let active = true;
    setLoading(true);
    setError(null);
    setHoverIdx(null);

    fetchCompositeSeries(composite.address, range)
      .then((res) => {
        if (!active) return;
        setPoints(res.points ?? []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load series');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [composite?.address, range]);

  const W = 880;
  const H = 260;
  const PAD = { top: 20, right: 20, bottom: 28, left: 68 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const chart = useMemo(() => {
    if (points.length === 0) return null;

    const minT = points[0].t;
    const maxT = points[points.length - 1].t;
    const spanT = Math.max(1, maxT - minT);
    const xOf = (t: number) => PAD.left + ((t - minT) / spanT) * plotW;

    if (mode === 'spread') {
      const vals = points
        .map((p) => p.premiumBps)
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (vals.length === 0) {
        return { emptyReason: 'No secondary pool spread samples recorded in this window.' as const };
      }
      const maxAbs = Math.max(25, ...vals.map((v) => Math.abs(v))) * 1.15;
      const yOf = (v: number) => PAD.top + ((maxAbs - v) / (maxAbs * 2)) * plotH;
      const zeroY = yOf(0);
      const barW = Math.max(2, Math.min(14, (plotW / Math.max(1, points.length)) * 0.72));
      const yTicks = [maxAbs, maxAbs / 2, 0, -maxAbs / 2, -maxAbs];
      return {
        mode,
        xOf,
        yOf,
        zeroY,
        barW,
        yTicks,
        hasPoolLine: true,
        navPath: '',
        poolPath: '',
        usdAreaPath: '',
      };
    }

    if (mode === 'usd') {
      const vals = points
        .map((p) => p.usd)
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
      if (vals.length === 0) {
        return { emptyReason: 'No USD price history available in this window.' as const };
      }
      const rawMin = Math.min(...vals);
      const rawMax = Math.max(...vals);
      const pad = (rawMax - rawMin || rawMax * 0.05 || 1) * 0.14;
      const minY = Math.max(0, rawMin - pad);
      const maxY = rawMax + pad;
      const yOf = (v: number) => PAD.top + ((maxY - v) / Math.max(1e-9, maxY - minY)) * plotH;
      const navPts = points.map((p) => ({ x: xOf(p.t), y: p.usd !== null ? yOf(p.usd) : null }));
      const validPts = navPts.filter((p): p is { x: number; y: number } => p.y !== null);
      const navPath = buildSegmentedPath(navPts);
      const usdAreaPath =
        validPts.length >= 2
          ? `${navPath} L ${validPts[validPts.length - 1].x.toFixed(1)} ${(PAD.top + plotH).toFixed(1)} L ${validPts[0].x.toFixed(1)} ${(PAD.top + plotH).toFixed(1)} Z`
          : '';
      const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => minY + (maxY - minY) * r);
      return {
        mode,
        xOf,
        yOf,
        zeroY: PAD.top + plotH,
        barW: 0,
        yTicks,
        hasPoolLine: false,
        navPath,
        poolPath: '',
        usdAreaPath,
      };
    }

    const navVals = points.map((p) => (p.hype ? safeNum(p.hype, NaN) : NaN)).filter(Number.isFinite);
    const poolVals = points
      .map((p) => (p.pool ? safeNum(p.pool, NaN) : NaN))
      .filter(Number.isFinite);
    const allVals = [...navVals, ...poolVals];
    if (allVals.length === 0) {
      return { emptyReason: 'No HYPE price history available in this window.' as const };
    }
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const pad = (rawMax - rawMin || rawMax * 0.02 || 0.01) * 0.16;
    const minY = Math.max(0, rawMin - pad);
    const maxY = rawMax + pad;
    const yOf = (v: number) => PAD.top + ((maxY - v) / Math.max(1e-9, maxY - minY)) * plotH;

    const navPath = buildSegmentedPath(
      points.map((p) => {
        const v = p.hype ? safeNum(p.hype, NaN) : NaN;
        return { x: xOf(p.t), y: Number.isFinite(v) ? yOf(v) : null };
      }),
    );
    const poolPath = buildSegmentedPath(
      points.map((p) => {
        const v = p.pool ? safeNum(p.pool, NaN) : NaN;
        return { x: xOf(p.t), y: Number.isFinite(v) ? yOf(v) : null };
      }),
    );
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => minY + (maxY - minY) * r);

    return {
      mode,
      xOf,
      yOf,
      zeroY: PAD.top + plotH,
      barW: 0,
      yTicks,
      hasPoolLine: poolVals.length > 0,
      navPath,
      poolPath,
      usdAreaPath: '',
    };
  }, [points, mode]);

  const activePoint =
    hoverIdx !== null ? points[hoverIdx] ?? null : points[points.length - 1] ?? null;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current || points.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const clamped = Math.max(PAD.left, Math.min(W - PAD.right, relX));
    const ratio = (clamped - PAD.left) / plotW;
    const idx = Math.round(ratio * (points.length - 1));
    setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
  };

  if (!composite) return null;

  return (
    <section className="pb-12">
      <Card>
        <CardContent className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">Historical price &amp; drift</h2>
                <span className="font-mono-tab text-xs text-muted-foreground">
                  {composite.symbol}
                </span>
              </div>
              {activePoint ? (
                <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono-tab text-xs">
                  <span className="text-muted-foreground">{formatTooltipTime(activePoint.t)}</span>
                  <span>
                    NAV{' '}
                    <span className="text-foreground">
                      {activePoint.hype ? formatHype(safeNum(activePoint.hype)) : '—'}
                    </span>
                  </span>
                  <span>
                    Pool{' '}
                    <span className="text-amber-400">
                      {activePoint.pool ? formatHype(safeNum(activePoint.pool)) : 'No sample'}
                    </span>
                  </span>
                  <span>
                    Spread{' '}
                    <span
                      className={
                        activePoint.premiumBps === null
                          ? 'text-muted-foreground'
                          : activePoint.premiumBps >= 0
                            ? 'text-emerald-400'
                            : 'text-blue-300'
                      }
                    >
                      {formatBps(activePoint.premiumBps)}
                    </span>
                  </span>
                  <span className="text-muted-foreground">
                    {formatUsd(activePoint.usd)} · Vol{' '}
                    {formatHype(weiToNumber(activePoint.volumeHype, 18), { suffix: false })}
                  </span>
                </div>
              ) : loading ? (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-3.5 w-16" />
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Tabs value={mode} onValueChange={(v) => setMode(v as ChartMode)}>
                <TabsList className="h-8">
                  {MODES.map((m) => (
                    <TabsTrigger key={m.id} value={m.id} className="px-2.5 text-[11px]">
                      {m.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <Tabs value={range} onValueChange={(v) => setRange(v as SeriesRange)}>
                <TabsList className="h-8">
                  {RANGES.map((r) => (
                    <TabsTrigger key={r} value={r} className="px-2.5 font-mono-tab text-[11px]">
                      {r}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>
          </div>

          <div className="relative mt-4">
            {loading ? (
              <div className="flex h-[240px] flex-col justify-between py-3">
                <div className="relative flex flex-1 flex-col justify-between border-b border-border/70 pb-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <Skeleton className="h-2.5 w-10 shrink-0" />
                      <div className="h-px flex-1 bg-border/60" />
                    </div>
                  ))}
                  <div className="absolute inset-x-12 inset-y-2 flex items-end justify-between gap-2">
                    {[38, 56, 48, 72, 61, 80, 52, 68, 44, 75, 58, 66, 42, 70, 54, 62].map(
                      (pct, idx) => (
                        <Skeleton
                          key={idx}
                          className="w-full max-w-[28px] rounded-sm"
                          style={{ height: `${pct}%` }}
                        />
                      ),
                    )}
                  </div>
                </div>
                <div className="flex justify-between px-12 pt-2">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-2.5 w-12" />
                  ))}
                </div>
              </div>
            ) : error ? (
              <div className="flex h-[240px] items-center justify-center text-xs text-red-400">
                {error}
              </div>
            ) : !chart || 'emptyReason' in chart ? (
              <div className="flex h-[240px] items-center justify-center text-xs text-muted-foreground">
                {chart && 'emptyReason' in chart
                  ? chart.emptyReason
                  : 'No historical points available.'}
              </div>
            ) : (
              <svg
                ref={svgRef}
                viewBox={`0 0 ${W} ${H}`}
                className="h-[240px] w-full select-none overflow-visible"
                onPointerMove={handlePointerMove}
                onPointerLeave={() => setHoverIdx(null)}
              >
                <defs>
                  <linearGradient id="prismUsdFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fafafa" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#fafafa" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {chart.yTicks.map((tick, idx) => {
                  const y = chart.yOf(tick);
                  const label =
                    mode === 'spread'
                      ? `${tick > 0 ? '+' : ''}${Math.round(tick)}`
                      : mode === 'usd'
                        ? formatUsd(tick)
                        : formatHype(tick, { suffix: false });
                  return (
                    <g key={idx}>
                      <line
                        x1={PAD.left}
                        x2={W - PAD.right}
                        y1={y}
                        y2={y}
                        stroke={mode === 'spread' && tick === 0 ? '#3f3f46' : '#18181b'}
                        strokeDasharray={mode === 'spread' && tick === 0 ? '0' : '3 3'}
                      />
                      <text
                        x={PAD.left - 10}
                        y={y + 3.5}
                        textAnchor="end"
                        fill="#71717a"
                        fontSize="10"
                        fontFamily="Geist Mono, monospace"
                      >
                        {label}
                      </text>
                    </g>
                  );
                })}

                {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                  const ptIdx = Math.min(
                    points.length - 1,
                    Math.round(ratio * (points.length - 1)),
                  );
                  const pt = points[ptIdx];
                  if (!pt) return null;
                  return (
                    <text
                      key={idx}
                      x={chart.xOf(pt.t)}
                      y={H - 8}
                      textAnchor={idx === 0 ? 'start' : idx === 4 ? 'end' : 'middle'}
                      fill="#71717a"
                      fontSize="10"
                      fontFamily="Geist Mono, monospace"
                    >
                      {formatAxisTime(pt.t, range)}
                    </text>
                  );
                })}

                {chart.mode === 'spread' &&
                  points.map((pt, idx) => {
                    if (pt.premiumBps === null || !Number.isFinite(pt.premiumBps)) return null;
                    const x = chart.xOf(pt.t) - chart.barW / 2;
                    const yVal = chart.yOf(pt.premiumBps);
                    const topY = Math.min(yVal, chart.zeroY);
                    const barH = Math.max(1.5, Math.abs(yVal - chart.zeroY));
                    const fill = pt.premiumBps >= 0 ? '#f59e0b' : '#60a5fa';
                    return (
                      <rect
                        key={idx}
                        x={x}
                        y={topY}
                        width={chart.barW}
                        height={barH}
                        rx="1"
                        fill={fill}
                        opacity={hoverIdx === idx ? 1 : 0.78}
                      />
                    );
                  })}

                {chart.mode === 'usd' && (
                  <>
                    {chart.usdAreaPath && <path d={chart.usdAreaPath} fill="url(#prismUsdFill)" />}
                    <path
                      d={chart.navPath}
                      fill="none"
                      stroke="#fafafa"
                      strokeWidth="1.75"
                      strokeLinejoin="round"
                    />
                  </>
                )}

                {chart.mode === 'hype' && (
                  <>
                    <path
                      d={chart.navPath}
                      fill="none"
                      stroke="#fafafa"
                      strokeWidth="1.75"
                      strokeLinejoin="round"
                    />
                    {chart.poolPath && (
                      <path
                        d={chart.poolPath}
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth="1.75"
                        strokeLinejoin="round"
                        strokeDasharray="4 2"
                      />
                    )}
                  </>
                )}

                {hoverIdx !== null && points[hoverIdx] && (
                  <g>
                    <line
                      x1={chart.xOf(points[hoverIdx].t)}
                      x2={chart.xOf(points[hoverIdx].t)}
                      y1={PAD.top}
                      y2={PAD.top + plotH}
                      stroke="#52525b"
                      strokeDasharray="2 2"
                    />
                    {chart.mode === 'hype' && points[hoverIdx].hype && (
                      <circle
                        cx={chart.xOf(points[hoverIdx].t)}
                        cy={chart.yOf(safeNum(points[hoverIdx].hype))}
                        r="3.5"
                        fill="#fafafa"
                        stroke="#09090b"
                        strokeWidth="1.5"
                      />
                    )}
                    {chart.mode === 'hype' && points[hoverIdx].pool && (
                      <circle
                        cx={chart.xOf(points[hoverIdx].t)}
                        cy={chart.yOf(safeNum(points[hoverIdx].pool))}
                        r="3.5"
                        fill="#f59e0b"
                        stroke="#09090b"
                        strokeWidth="1.5"
                      />
                    )}
                    {chart.mode === 'usd' && points[hoverIdx].usd !== null && (
                      <circle
                        cx={chart.xOf(points[hoverIdx].t)}
                        cy={chart.yOf(points[hoverIdx].usd!)}
                        r="3.5"
                        fill="#fafafa"
                        stroke="#09090b"
                        strokeWidth="1.5"
                      />
                    )}
                  </g>
                )}
              </svg>
            )}
          </div>
          {mode === 'hype' && chart && !('emptyReason' in chart) && !chart.hasPoolLine && (
            <p className="mt-2 text-xs text-muted-foreground">
              No secondary pool samples were recorded in this {range} window; showing primary basket
              NAV only.
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
