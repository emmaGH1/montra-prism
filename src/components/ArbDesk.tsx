import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpRight,
  Bell,
  Info,
  Microscope,
  Sparkles,
  X,
} from 'lucide-react';
import { DEEP_POOL_MIN_HYPE, simulateArbitrage } from '../lib/analytics';
import {
  formatBps,
  formatHype,
  formatUsd,
  montraCompositeUrl,
  safeNum,
  weiToNumber,
} from '../lib/format';
import type {
  Address,
  CompositeAudit,
  CompositeDetail,
  CompositeSummary,
  SpreadAlertEvent,
  SpreadAlertRule,
} from '../lib/types';
import { Sparkline, VerifiedBadge } from './Icons';

interface ArbDeskProps {
  composites: CompositeSummary[];
  audits: Map<string, CompositeAudit>;
  selectedAddress: string | null;
  selectedDetail: CompositeDetail | null;
  detailLoading: boolean;
  onSelectComposite: (address: string) => void;
  onOpenXRay: (address: string) => void;
}

const PRESET_SIZES = [0.5, 1, 5, 10];
const ALERT_STORAGE_KEY = 'prism_spread_alerts_v2';

export function ArbDesk({
  composites,
  audits,
  selectedAddress,
  selectedDetail,
  detailLoading,
  onSelectComposite,
  onOpenXRay,
}: ArbDeskProps) {
  const [showThinPools, setShowThinPools] = useState(false);
  const [tradeSize, setTradeSize] = useState(1.0);
  const [alertTarget, setAlertTarget] = useState<'any-deep' | Address>('any-deep');
  const [alertThreshold, setAlertThreshold] = useState(50);
  const [alertRules, setAlertRules] = useState<SpreadAlertRule[]>(() => {
    try {
      const raw = localStorage.getItem(ALERT_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as SpreadAlertRule[];
    } catch {
      // Ignore storage errors
    }
    return [
      {
        id: 'default-deep-50',
        target: 'any-deep',
        symbolLabel: 'Any Deep Pool',
        thresholdBps: 50,
        createdAt: Date.now(),
      },
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem(ALERT_STORAGE_KEY, JSON.stringify(alertRules));
    } catch {
      // Ignore storage errors
    }
  }, [alertRules]);

  const triggeredAlerts = useMemo<SpreadAlertEvent[]>(() => {
    const out: SpreadAlertEvent[] = [];
    for (const rule of alertRules) {
      if (rule.target === 'any-deep') {
        for (const c of composites) {
          const audit = audits.get(c.address);
          if (audit?.hasDeepPool && audit.spreadBps !== null && Math.abs(audit.spreadBps) >= rule.thresholdBps) {
            out.push({
              ruleId: rule.id,
              compositeAddress: c.address,
              symbol: c.symbol,
              spreadBps: audit.spreadBps,
              thresholdBps: rule.thresholdBps,
              direction: audit.spreadBps >= 0 ? 'above' : 'below',
            });
          }
        }
      } else {
        const c = composites.find((x) => x.address.toLowerCase() === rule.target.toLowerCase());
        const audit = c ? audits.get(c.address) : null;
        if (c && audit && audit.spreadBps !== null && Math.abs(audit.spreadBps) >= rule.thresholdBps) {
          out.push({
            ruleId: rule.id,
            compositeAddress: c.address,
            symbol: c.symbol,
            spreadBps: audit.spreadBps,
            thresholdBps: rule.thresholdBps,
            direction: audit.spreadBps >= 0 ? 'above' : 'below',
          });
        }
      }
    }
    return out;
  }, [alertRules, composites, audits]);

  const addAlertRule = () => {
    const label =
      alertTarget === 'any-deep'
        ? 'Any Deep Pool'
        : composites.find((c) => c.address.toLowerCase() === alertTarget.toLowerCase())?.symbol ?? 'Basket';
    setAlertRules((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        target: alertTarget,
        symbolLabel: label,
        thresholdBps: Math.max(5, alertThreshold),
        createdAt: Date.now(),
      },
    ]);
  };

  const pooledList = useMemo(() => {
    const items = composites.filter((c) => {
      if (!c.pool) return false;
      const audit = audits.get(c.address);
      if (showThinPools) return true;
      return Boolean(audit?.hasDeepPool);
    });
    return items.sort((a, b) => {
      const da = audits.get(a.address)?.depthHypeNum ?? 0;
      const db = audits.get(b.address)?.depthHypeNum ?? 0;
      if (!showThinPools) {
        const sa = Math.abs(audits.get(a.address)?.spreadBps ?? 0);
        const sb = Math.abs(audits.get(b.address)?.spreadBps ?? 0);
        if (Math.abs(sb - sa) > 0.5) return sb - sa;
      }
      return db - da;
    });
  }, [composites, audits, showThinPools]);

  const totalPooledCount = useMemo(
    () => composites.filter((c) => Boolean(c.pool)).length,
    [composites],
  );

  const activeComposite = useMemo(() => {
    if (selectedAddress) {
      const match = composites.find((c) => c.address.toLowerCase() === selectedAddress.toLowerCase());
      if (match && match.pool) return match;
    }
    return pooledList[0] ?? null;
  }, [selectedAddress, composites, pooledList]);

  const sim = useMemo(() => {
    if (!activeComposite) return null;
    const matchDetail =
      selectedDetail && selectedDetail.address.toLowerCase() === activeComposite.address.toLowerCase()
        ? selectedDetail
        : null;
    return simulateArbitrage(activeComposite, matchDetail, tradeSize);
  }, [activeComposite, selectedDetail, tradeSize]);

  return (
    <section id="arb" className="scroll-mt-24 pb-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--fg-3)]">
            01 · Secondary vs Primary Market
          </p>
          <h2 className="font-display mt-1 text-2xl tracking-tight text-[var(--fg)] sm:text-3xl">
            Executable Arbitrage &amp; Drift Desk
          </h2>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--bg-1)] px-3 py-1.5 text-xs text-[var(--fg-2)] transition hover:border-[var(--line-2)]">
          <input
            type="checkbox"
            checked={showThinPools}
            onChange={(e) => setShowThinPools(e.target.checked)}
            className="h-3.5 w-3.5 accent-[var(--silver)]"
          />
          <span>
            Show thin pools ({totalPooledCount} pooled)
          </span>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Pooled Composite Selector */}
        <div className="space-y-2.5 lg:col-span-5">
          <div className="max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
            {pooledList.map((c) => {
              const audit = audits.get(c.address);
              const spread = audit?.spreadBps ?? null;
              const isSelected = activeComposite?.address.toLowerCase() === c.address.toLowerCase();
              const poolPrice = safeNum(c.pool?.price, 0);
              const navHype = safeNum(c.value.hype, 0);
              const vol24h = weiToNumber(c.pool?.volume24hHype, 18);
              const depth = audit?.depthHypeNum ?? 0;
              const isThin = depth < DEEP_POOL_MIN_HYPE;

              return (
                <div
                  key={c.address}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectComposite(c.address)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectComposite(c.address);
                    }
                  }}
                  className={`group cursor-pointer rounded-xl border p-4 transition ${
                    isSelected
                      ? 'border-[var(--silver)]/45 bg-[var(--bg-2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'border-[var(--line)] bg-[var(--bg-1)] hover:border-[var(--line-2)] hover:bg-[var(--bg-2)]/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-[var(--fg)]">
                          {c.symbol}
                        </span>
                        {c.byMontra && <VerifiedBadge />}
                        <span className="truncate text-xs text-[var(--fg-3)]">{c.name}</span>
                        {isThin && (
                          <span className="rounded border border-[var(--warn)]/30 bg-[var(--warn)]/10 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-[var(--warn)]">
                            Thin
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-tab text-[11px] text-[var(--fg-2)]">
                        <span>
                          Pool <span className="text-[var(--fg)]">{formatHype(poolPrice, { suffix: false })}</span>
                        </span>
                        <span>
                          NAV <span className="text-[var(--silver)]">{formatHype(navHype, { suffix: false })}</span>
                        </span>
                        {audit?.hcSpreadBps !== null && audit?.hcSpreadBps !== undefined && (
                          <span className="text-[var(--fg-3)]">
                            HC {formatBps(audit.hcSpreadBps)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-mono-tab text-[11px] font-medium ${
                          spread === null
                            ? 'border-[var(--line-2)] text-[var(--fg-3)]'
                            : Math.abs(spread) >= 40
                              ? 'border-[var(--gold)]/45 bg-[var(--gold)]/12 text-[var(--gold-2)]'
                              : spread > 0
                                ? 'border-[var(--good)]/30 bg-[var(--good)]/10 text-[#86dbb0]'
                                : 'border-[var(--badge-mid)]/35 bg-[var(--badge-mid)]/10 text-[var(--badge-hi)]'
                        }`}
                      >
                        {spread !== null && spread > 0 && <ArrowUpRight className="h-3 w-3" />}
                        {spread !== null && spread < 0 && <ArrowDownRight className="h-3 w-3" />}
                        {formatBps(spread)}
                      </span>
                      <Sparkline values={c.spark} width={78} height={22} />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-[11px] text-[var(--fg-3)]">
                    <div className="flex items-center gap-3 font-mono-tab">
                      <span>Depth {formatHype(depth)}</span>
                      <span>24h {formatHype(vol24h, { suffix: false })}</span>
                      <span>{formatUsd(c.heldUsd, { compact: true })}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenXRay(c.address);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 text-[var(--silver)] opacity-80 transition hover:opacity-100"
                    >
                      <Microscope className="h-3 w-3" />
                      <span>X-Ray</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Executable Arb Simulator */}
        <div
          className="rounded-xl border border-[var(--line-2)] p-5 lg:col-span-7"
          style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
        >
          {activeComposite && sim ? (
            <div className="flex h-full flex-col justify-between gap-5">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-2xl text-[var(--fg)]">
                        {activeComposite.name}
                      </h3>
                      {activeComposite.byMontra && <VerifiedBadge />}
                      <span className="font-mono-tab text-xs text-[var(--fg-3)]">
                        {activeComposite.symbol}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--fg-2)]">
                      {sim.direction === 'mint-and-sell'
                        ? 'Secondary pool trades above basket NAV — Mint / Zap in at NAV, sell shares into the pool.'
                        : sim.direction === 'buy-and-redeem'
                          ? 'Secondary pool trades below basket NAV — Buy shares in the pool, redeem in kind or zap out.'
                          : 'Secondary pool price sits near parity with basket NAV.'}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                      sim.verdict === 'executable'
                        ? 'border-[var(--good)]/45 bg-[var(--good)]/12 text-[#86dbb0]'
                        : sim.verdict === 'thin-edge'
                          ? 'border-[var(--gold)]/40 bg-[var(--gold)]/12 text-[var(--gold-2)]'
                          : 'border-[var(--line-2)] bg-[var(--bg-2)] text-[var(--fg-2)]'
                    }`}
                  >
                    <ArrowRightLeft className="h-3 w-3" />
                    {sim.verdict === 'executable'
                      ? 'Positive Net Edge'
                      : sim.verdict === 'thin-edge'
                        ? 'Below Fee Hurdle'
                        : 'No Net Arb at Size'}
                  </span>
                </div>

                {/* Price Reference Row */}
                <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-lg border border-[var(--line)] bg-[var(--bg)]/70 p-3 font-mono-tab">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">
                      Pool Price
                    </p>
                    <p className="mt-1 text-sm font-medium text-[var(--fg)]">
                      {formatHype(sim.poolPriceHype, { suffix: false })}
                    </p>
                    <p className="text-[10px] text-[var(--fg-3)]">HYPE / share</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">
                      On-Chain NAV
                    </p>
                    <p className="mt-1 text-sm font-medium text-[var(--silver)]">
                      {formatHype(sim.navHype, { suffix: false })}
                    </p>
                    <p className="text-[10px] text-[var(--gold-2)]">
                      Δ {formatBps(sim.direction === 'buy-and-redeem' ? -sim.grossSpreadBps : sim.grossSpreadBps)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">
                      HyperCore Ref
                    </p>
                    <p className="mt-1 text-sm font-medium text-[var(--silver)]">
                      {sim.hypercoreHype ? formatHype(sim.hypercoreHype, { suffix: false }) : '—'}
                    </p>
                    <p className="text-[10px] text-[var(--fg-3)]">
                      {sim.hcSpreadBps !== null ? `Pool ${formatBps(sim.hcSpreadBps)}` : 'N/A'}
                    </p>
                  </div>
                </div>

                {/* Size Slider */}
                <div className="mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--silver)]">
                      Trade size:{' '}
                      <span className="font-mono-tab text-[var(--fg)]">
                        {formatHype(tradeSize)}
                      </span>{' '}
                      {sim.hypeUsd !== null && (
                        <span className="font-mono-tab text-[var(--fg-3)]">
                          ({formatUsd(tradeSize * sim.hypeUsd)})
                        </span>
                      )}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PRESET_SIZES.map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setTradeSize(sz)}
                          className={`cursor-pointer rounded-md border px-2 py-0.5 font-mono-tab text-[11px] transition ${
                            Math.abs(tradeSize - sz) < 0.01
                              ? 'border-[var(--silver)]/50 bg-[var(--bg-3)] text-[var(--fg)]'
                              : 'border-[var(--line)] bg-[var(--bg-2)] text-[var(--fg-2)] hover:text-[var(--fg)]'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                      {sim.optimalSizeHype > 0 && (
                        <button
                          type="button"
                          onClick={() => setTradeSize(Number(sim.optimalSizeHype.toFixed(2)))}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--gold)]/40 bg-[var(--gold)]/10 px-2 py-0.5 font-mono-tab text-[11px] text-[var(--gold-2)] transition hover:bg-[var(--gold)]/20"
                        >
                          <Sparkles className="h-3 w-3" />
                          Optimal {sim.optimalSizeHype.toFixed(2)}
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="25"
                    step="0.1"
                    value={tradeSize}
                    onChange={(e) => setTradeSize(Number(e.target.value))}
                    className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--line-2)] accent-[#e4e6ea]"
                  />
                  <div className="mt-1 flex justify-between font-mono-tab text-[10px] text-[var(--fg-3)]">
                    <span>0.1 HYPE</span>
                    <span>Pool depth: {formatHype(sim.depthHype)}</span>
                    <span>25 HYPE</span>
                  </div>
                </div>

                {/* Itemized P&L Ledger */}
                <div className="mt-5 overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--bg)]/65">
                  <div className="divide-y divide-[var(--line)] text-xs">
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-[var(--fg-2)]">
                        Gross spread ({formatBps(sim.grossSpreadBps, { signed: false })})
                      </span>
                      <span className="font-mono-tab text-[var(--good)]">
                        {formatHype(sim.grossProfitHype, { signed: true })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-[var(--fg-2)]">
                        Secondary pool fee ({(sim.poolFeeBps / 100).toFixed(2)}%)
                      </span>
                      <span className="font-mono-tab text-[var(--bad)]">
                        −{formatHype(sim.poolFeeHype)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="flex items-center gap-1.5 text-[var(--fg-2)]">
                        <span>
                          Underlying leg route fees (
                          {detailLoading && !sim.routeFeeReady
                            ? 'loading…'
                            : `${(sim.routeFeeBps / 100).toFixed(2)}%`}
                          )
                        </span>
                        {sim.hasDynamicFeeEstimate && (
                          <span
                            title="One or more underlying Montra launch pools use Uniswap v4 dynamic fee flag (0x800000). Modeled at ~1.00% estimate."
                            className="inline-flex items-center gap-0.5 rounded bg-[var(--warn)]/12 px-1 py-0.5 text-[9px] text-[var(--warn)]"
                          >
                            <Info className="h-2.5 w-2.5" /> est.
                          </span>
                        )}
                      </span>
                      <span className="font-mono-tab text-[var(--bad)]">
                        −{formatHype(sim.routeFeeHype)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-[var(--fg-2)]">
                        Est. pool price impact ({formatBps(sim.priceImpactBps, { signed: false })})
                      </span>
                      <span className="font-mono-tab text-[var(--bad)]">
                        −{formatHype(sim.impactCostHype)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between bg-[var(--bg-2)]/85 px-3.5 py-3">
                      <div>
                        <span className="font-medium text-[var(--fg)]">Net Est. P&amp;L</span>
                        <span className="ml-2 font-mono-tab text-[11px] text-[var(--fg-3)]">
                          Breakeven {formatBps(sim.breakevenSpreadBps, { signed: false })}
                        </span>
                      </div>
                      <div className="text-right font-mono-tab">
                        <p
                          className={`text-sm font-semibold ${
                            sim.netProfitHype > 0 ? 'text-[var(--good)]' : 'text-[var(--bad)]'
                          }`}
                        >
                          {formatHype(sim.netProfitHype, { signed: true })}
                        </p>
                        {sim.netProfitUsd !== null && (
                          <p className="text-[11px] text-[var(--fg-3)]">
                            {formatUsd(sim.netProfitUsd, { signed: true })} · {formatBps(sim.netSpreadBps)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--line)] pt-4">
                <p className="text-[11px] text-[var(--fg-3)]">
                  Est. {sim.sharesEstimate.toFixed(2)} {activeComposite.symbol} shares · gas excluded
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenXRay(activeComposite.address)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-3.5 py-1.5 text-xs font-medium text-[var(--silver)] transition hover:border-[var(--silver)]/45 hover:text-[var(--fg)]"
                  >
                    <Microscope className="h-3.5 w-3.5" />
                    Inspect On-Chain &amp; Exit
                  </button>
                  <a
                    href={montraCompositeUrl(activeComposite.address)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-[#0a0a0a] transition hover:brightness-105"
                    style={{ background: 'var(--metal)' }}
                  >
                    <span>Trade on Montra</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-[var(--fg-3)]">
              Loading pooled composites…
            </div>
          )}
        </div>
      </div>

      {/* Live Spread Alerts Watchbar */}
      <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--bg-1)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--silver)]">
            <Bell className="h-3.5 w-3.5 text-[var(--gold)]" />
            <span>Live Spread Alerts</span>
            {triggeredAlerts.length > 0 && (
              <span className="rounded-full border border-[var(--gold)]/45 bg-[var(--gold)]/15 px-2 py-0.5 font-mono-tab text-[10px] text-[var(--gold-2)]">
                {triggeredAlerts.length} active
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={alertTarget}
              onChange={(e) => setAlertTarget(e.target.value as 'any-deep' | Address)}
              className="cursor-pointer rounded-md border border-[var(--line-2)] bg-[var(--bg)] px-2.5 py-1 text-[11px] text-[var(--silver)] focus:outline-none"
            >
              <option value="any-deep">Any Deep Pool</option>
              {pooledList.map((c) => (
                <option key={c.address} value={c.address}>
                  {c.symbol}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="5"
              step="5"
              value={alertThreshold}
              onChange={(e) => setAlertThreshold(Math.max(5, Number(e.target.value) || 5))}
              className="w-16 rounded-md border border-[var(--line-2)] bg-[var(--bg)] px-2 py-1 font-mono-tab text-[11px] text-[var(--fg)] focus:outline-none"
            />
            <span className="text-[11px] text-[var(--fg-3)]">bps</span>
            <button
              type="button"
              onClick={addAlertRule}
              className="cursor-pointer rounded-full border border-[var(--silver)]/35 bg-[var(--bg-2)] px-3 py-1 text-[11px] font-medium text-[var(--silver)] hover:border-[var(--silver)]/60"
            >
              + Alert
            </button>
          </div>
        </div>

        {(alertRules.length > 0 || triggeredAlerts.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {triggeredAlerts.map((ev, idx) => (
              <button
                key={`${ev.ruleId}-${ev.compositeAddress}-${idx}`}
                type="button"
                onClick={() => onSelectComposite(ev.compositeAddress)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--gold)]/45 bg-[var(--gold)]/12 px-2.5 py-1 font-mono-tab text-[11px] text-[var(--gold-2)] transition hover:bg-[var(--gold)]/20"
              >
                <span>{ev.symbol}</span>
                <span>{formatBps(ev.spreadBps)}</span>
                <span className="text-[var(--gold)]/80">
                  (≥{ev.thresholdBps})
                </span>
              </button>
            ))}

            {alertRules.map((rule) => (
              <span
                key={rule.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line-2)] bg-[var(--bg)] px-2.5 py-1 text-[10px] text-[var(--fg-2)]"
              >
                <span>
                  {rule.symbolLabel} ≥ {rule.thresholdBps} bps
                </span>
                <button
                  type="button"
                  onClick={() => setAlertRules((prev) => prev.filter((r) => r.id !== rule.id))}
                  aria-label="Remove alert rule"
                  className="cursor-pointer text-[var(--fg-3)] hover:text-[var(--fg)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
