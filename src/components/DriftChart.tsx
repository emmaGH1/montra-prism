import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchCompositeSeries } from '../lib/api';
import { formatBps, formatHype, formatUsd, safeNum, weiToNumber } from '../lib/format';
import type { CompositeSummary, SeriesPoint, SeriesRange } from '../lib/types';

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

function buildSegmentedPath(
  points: Array<{ x: number; y: number | null }>,
): string {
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

    // mode === 'hype'
    const navVals = points.map((p) => (p.hype ? safeNum(p.hype, NaN) : NaN)).filter(Number.isFinite);
    const poolVals = points.map((p) => (p.pool ? safeNum(p.pool, NaN) : NaN)).filter(Number.isFinite);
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

  const activePoint = hoverIdx !== null ? points[hoverIdx] ?? null : points[points.length - 1] ?? null;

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
      <div
        className="rounded-xl border border-[var(--line)] p-5"
        style={{ backgroundImage: 'var(--sheen-soft)', backgroundColor: 'var(--bg-1)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--fg-3)]">
                Historical Price &amp; Drift
              </p>
              <span className="font-mono-tab text-xs font-medium text-[var(--silver)]">
                {composite.symbol}
              </span>
            </div>
            {activePoint && (
              <div className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1 font-mono-tab text-xs">
                <span className="text-[var(--fg-3)]">{formatTooltipTime(activePoint.t)}</span>
                <span>
                  <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[var(--silver)]" />
                  NAV <span className="text-[var(--fg)]">{activePoint.hype ? formatHype(safeNum(activePoint.hype)) : '—'}</span>
                </span>
                <span>
                  <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[var(--gold)]" />
                  Pool{' '}
                  <span className="text-[var(--gold-2)]">
                    {activePoint.pool ? formatHype(safeNum(activePoint.pool)) : 'No pool sample'}
                  </span>
                </span>
                <span>
                  Spread{' '}
                  <span
                    className={
                      activePoint.premiumBps === null
                        ? 'text-[var(--fg-3)]'
                        : activePoint.premiumBps >= 0
                          ? 'text-[var(--good)]'
                          : 'text-[var(--badge-hi)]'
                    }
                  >
                    {formatBps(activePoint.premiumBps)}
                  </span>
                </span>
                <span className="text-[var(--fg-2)]">
                  {formatUsd(activePoint.usd)} · Vol {formatHype(weiToNumber(activePoint.volumeHype, 18), { suffix: false })}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    mode === m.id
                      ? 'bg-[var(--bg-3)] text-[var(--fg)]'
                      : 'text-[var(--fg-3)] hover:text-[var(--fg-2)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-mono-tab text-[11px] font-medium transition ${
                    range === r
                      ? 'bg-[var(--bg-3)] text-[var(--fg)]'
                      : 'text-[var(--fg-3)] hover:text-[var(--fg-2)]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="relative mt-4">
          {loading ? (
            <div className="flex h-[240px] items-center justify-center text-xs text-[var(--fg-3)]">
              Loading {range} series for {composite.symbol}…
            </div>
          ) : error ? (
            <div className="flex h-[240px] items-center justify-center text-xs text-[var(--bad)]">
              {error}
            </div>
          ) : !chart || 'emptyReason' in chart ? (
            <div className="flex h-[240px] items-center justify-center text-xs text-[var(--fg-3)]">
              {chart && 'emptyReason' in chart ? chart.emptyReason : 'No historical points available.'}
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
                  <stop offset="0%" stopColor="#e4e6ea" stopOpacity="0.20" />
                  <stop offset="100%" stopColor="#e4e6ea" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal grid lines */}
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
                      stroke={mode === 'spread' && tick === 0 ? '#3a3a3a' : '#1b1b1b'}
                      strokeDasharray={mode === 'spread' && tick === 0 ? '0' : '3 3'}
                    />
                    <text
                      x={PAD.left - 10}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="#6b7280"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* X-axis ticks */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const ptIdx = Math.min(points.length - 1, Math.round(ratio * (points.length - 1)));
                const pt = points[ptIdx];
                if (!pt) return null;
                return (
                  <text
                    key={idx}
                    x={chart.xOf(pt.t)}
                    y={H - 8}
                    textAnchor={idx === 0 ? 'start' : idx === 4 ? 'end' : 'middle'}
                    fill="#6b7280"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatAxisTime(pt.t, range)}
                  </text>
                );
              })}

              {/* Chart content */}
              {chart.mode === 'spread' &&
                points.map((pt, idx) => {
                  if (pt.premiumBps === null || !Number.isFinite(pt.premiumBps)) return null;
                  const x = chart.xOf(pt.t) - chart.barW / 2;
                  const yVal = chart.yOf(pt.premiumBps);
                  const topY = Math.min(yVal, chart.zeroY);
                  const barH = Math.max(1.5, Math.abs(yVal - chart.zeroY));
                  const fill = pt.premiumBps >= 0 ? '#e9b64a' : '#5f8ff0';
                  return (
                    <rect
                      key={idx}
                      x={x}
                      y={topY}
                      width={chart.barW}
                      height={barH}
                      rx="1"
                      fill={fill}
                      opacity={hoverIdx === idx ? 1 : 0.72}
                    />
                  );
                })}

              {chart.mode === 'usd' && (
                <>
                  {chart.usdAreaPath && <path d={chart.usdAreaPath} fill="url(#prismUsdFill)" />}
                  <path
                    d={chart.navPath}
                    fill="none"
                    stroke="#e4e6ea"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </>
              )}

              {chart.mode === 'hype' && (
                <>
                  <path
                    d={chart.navPath}
                    fill="none"
                    stroke="#e4e6ea"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  {chart.poolPath && (
                    <path
                      d={chart.poolPath}
                      fill="none"
                      stroke="#e9b64a"
                      strokeWidth="2"
                      strokeLinejoin="round"
                      strokeDasharray="4 2"
                    />
                  )}
                </>
              )}

              {/* Crosshair */}
              {hoverIdx !== null && points[hoverIdx] && (
                <g>
                  <line
                    x1={chart.xOf(points[hoverIdx].t)}
                    x2={chart.xOf(points[hoverIdx].t)}
                    y1={PAD.top}
                    y2={PAD.top + plotH}
                    stroke="#4b5563"
                    strokeDasharray="2 2"
                  />
                  {chart.mode === 'hype' && points[hoverIdx].hype && (
                    <circle
                      cx={chart.xOf(points[hoverIdx].t)}
                      cy={chart.yOf(safeNum(points[hoverIdx].hype))}
                      r="3.5"
                      fill="#e4e6ea"
                      stroke="#0a0a0a"
                      strokeWidth="1.5"
                    />
                  )}
                  {chart.mode === 'hype' && points[hoverIdx].pool && (
                    <circle
                      cx={chart.xOf(points[hoverIdx].t)}
                      cy={chart.yOf(safeNum(points[hoverIdx].pool))}
                      r="3.5"
                      fill="#e9b64a"
                      stroke="#0a0a0a"
                      strokeWidth="1.5"
                    />
                  )}
                  {chart.mode === 'usd' && points[hoverIdx].usd !== null && (
                    <circle
                      cx={chart.xOf(points[hoverIdx].t)}
                      cy={chart.yOf(points[hoverIdx].usd!)}
                      r="3.5"
                      fill="#e4e6ea"
                      stroke="#0a0a0a"
                      strokeWidth="1.5"
                    />
                  )}
                </g>
              )}
            </svg>
          )}
        </div>
        {mode === 'hype' && chart && !('emptyReason' in chart) && !chart.hasPoolLine && (
          <p className="mt-2 text-[11px] text-[var(--fg-3)]">
            No secondary pool samples were recorded in this {range} window; showing primary basket NAV only.
          </p>
        )}
      </div>
    </section>
  );
}
