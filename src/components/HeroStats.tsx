import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { explorerAddressUrl, formatBps, formatUsd, shortAddress } from '../lib/format';
import type { CompositeAudit, CompositeSummary, OnChainFactoryState } from '../lib/types';

interface HeroStatsProps {
  totals: {
    composites: number;
    priced: number;
    heldUsd: number;
    holders: number;
  };
  composites: CompositeSummary[];
  audits: Map<string, CompositeAudit>;
  factoryState: OnChainFactoryState | null;
  factoryError: string | null;
  onSelectComposite: (address: string) => void;
}

export function HeroStats({
  totals,
  composites,
  audits,
  factoryState,
  factoryError,
  onSelectComposite,
}: HeroStatsProps) {
  let rewardsCount = 0;
  let strandedCount = 0;
  let nestedCount = 0;
  let bestSpread: { composite: CompositeSummary; spreadBps: number } | null = null;

  for (const c of composites) {
    if (c.rewardsInside.length > 0) rewardsCount += 1;
    if (c.stranded.length > 0) strandedCount += 1;
    const audit = audits.get(c.address);
    if (audit?.isNested) nestedCount += 1;
    if (audit?.hasDeepPool && audit.spreadBps !== null) {
      if (!bestSpread || Math.abs(audit.spreadBps) > Math.abs(bestSpread.spreadBps)) {
        bestSpread = { composite: c, spreadBps: audit.spreadBps };
      }
    }
  }

  return (
    <section className="pt-6 pb-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono-tab text-[10px] uppercase tracking-[0.14em] text-[var(--fg-3)]">
            Markets · Live Overview
          </p>
          <h1 className="font-display mt-1 text-3xl tracking-tight text-[var(--fg)]">
            Arbitrage &amp; Drift Desk
          </h1>
        </div>
        <a
          href="https://composites.montramarkets.xyz"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line-2)] bg-[var(--bg-1)] px-3 py-1.5 text-xs text-[var(--silver)] transition hover:border-[var(--silver)]/40"
        >
          <span>Montra Composites</span>
          <ArrowUpRight className="h-3 w-3" />
        </a>
      </div>

      {/* Institutional flush hairline KPI grid */}
      <div className="grid grid-cols-2 divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg-1)] sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-4">
          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
            Total Held
          </p>
          <p className="mt-1.5 font-mono-tab text-2xl font-medium tracking-tight text-[var(--fg)]">
            {formatUsd(totals.heldUsd, { compact: true })}
          </p>
          <p className="mt-1 text-[11px] text-[var(--fg-3)]">
            {totals.composites} deployed · {totals.holders} holders
          </p>
        </div>

        <button
          type="button"
          onClick={() => bestSpread && onSelectComposite(bestSpread.composite.address)}
          className="cursor-pointer p-4 text-left transition hover:bg-[var(--bg-2)]/70"
        >
          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
            Widest Deep Spread
          </p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-tab text-2xl font-medium tracking-tight text-[var(--gold-2)]">
              {bestSpread ? formatBps(bestSpread.spreadBps) : '—'}
            </span>
            {bestSpread && (
              <span className="font-mono-tab text-xs text-[var(--silver)]">
                {bestSpread.composite.symbol}
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-[var(--fg-3)]">
            {bestSpread
              ? bestSpread.spreadBps > 0
                ? 'Mint & sell candidate'
                : 'Buy & redeem candidate'
              : 'Across ≥1 HYPE pools'}
          </p>
        </button>

        <div className="p-4">
          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
            Ecosystem Signals
          </p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 font-mono-tab">
            <span className="text-xl font-medium text-[var(--bad)]">{strandedCount}</span>
            <span className="text-[11px] text-[var(--fg-3)]">stranded</span>
            <span className="text-xl font-medium text-[var(--gold)]">{nestedCount}</span>
            <span className="text-[11px] text-[var(--fg-3)]">nested</span>
          </div>
          <p className="mt-1 text-[11px] text-[var(--fg-3)]">
            {rewardsCount} baskets collecting yield
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
              Factory RPC
            </p>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--good)]">
              <ShieldCheck className="h-3 w-3" />
              {factoryState ? 'Verified' : factoryError ? 'Offline' : 'Checking'}
            </span>
          </div>
          <p className="mt-1.5 font-mono-tab text-2xl font-medium tracking-tight text-[var(--fg)]">
            {factoryState ? factoryState.count : '—'}
          </p>
          <p className="mt-1 text-[11px] text-[var(--fg-3)]">
            {factoryState ? (
              <a
                href={explorerAddressUrl(factoryState.factoryAddress)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 font-mono-tab text-[var(--silver)] hover:underline"
              >
                {shortAddress(factoryState.factoryAddress, 6, 4)}
                {factoryState.latencyMs !== undefined && factoryState.latencyMs < 1500 && ` · ${factoryState.latencyMs}ms`}
                <ArrowUpRight className="h-3 w-3" />
              </a>
            ) : (
              factoryError ?? 'Querying Elysium 99901'
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
