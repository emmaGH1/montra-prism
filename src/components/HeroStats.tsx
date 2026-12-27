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
  let nameFlaggedCount = 0;
  let bestSpread: { composite: CompositeSummary; spreadBps: number } | null = null;

  for (const c of composites) {
    if (c.rewardsInside.length > 0) rewardsCount += 1;
    if (c.stranded.length > 0) strandedCount += 1;
    if (c.nameShared || c.linkName) nameFlaggedCount += 1;
    const audit = audits.get(c.address);
    if (audit?.hasDeepPool && audit.spreadBps !== null) {
      if (!bestSpread || Math.abs(audit.spreadBps) > Math.abs(bestSpread.spreadBps)) {
        bestSpread = { composite: c, spreadBps: audit.spreadBps };
      }
    }
  }

  return (
    <section className="pt-10 pb-8 sm:pt-14 sm:pb-10">
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--line-2)] bg-[var(--bg-1)] px-3 py-1 text-[11px] text-[var(--fg-2)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--gold)]" />
            <span>Montra Holidays · Composites Competition</span>
            <a
              href="https://composites.montramarkets.xyz/competition"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-[var(--silver)] hover:underline"
            >
              Details <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
          <h1 className="font-display text-4xl leading-[1.06] tracking-tight text-[var(--fg)] sm:text-5xl lg:text-[56px]">
            Every composite, <em className="italic text-[var(--silver)]">decomposed.</em>
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--fg-2)] sm:text-[15px]">
            Real-time pool-vs-NAV arbitrage desk, full ecosystem safety audit, and a trustless{' '}
            <code className="rounded border border-[var(--line-2)] bg-[var(--bg-2)] px-1.5 py-0.5 font-mono-tab text-[12px] text-[var(--silver)]">
              skipMask
            </code>{' '}
            exit console reading directly from Elysium chain{' '}
            <span className="font-mono-tab text-[var(--silver)]">99901</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--fg-2)]">
          <a
            href="https://composites.montramarkets.xyz"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-3.5 py-2 text-[var(--silver)] transition hover:border-[var(--silver)]/40"
          >
            <span>Open Montra Composites</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className="rounded-xl border border-[var(--line)] p-4"
          style={{ backgroundImage: 'var(--sheen-soft)', backgroundColor: 'var(--bg-1)' }}
        >
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--fg-3)]">
            Total Held
          </p>
          <p className="mt-2 font-mono-tab text-2xl font-medium tracking-tight text-[var(--fg)]">
            {formatUsd(totals.heldUsd, { compact: true })}
          </p>
          <p className="mt-1.5 text-xs text-[var(--fg-2)]">
            <span className="font-mono-tab text-[var(--silver)]">{totals.composites}</span> baskets ·{' '}
            <span className="font-mono-tab text-[var(--silver)]">{totals.holders}</span> holders
          </p>
        </div>

        <button
          type="button"
          onClick={() => bestSpread && onSelectComposite(bestSpread.composite.address)}
          className="cursor-pointer rounded-xl border border-[var(--line)] p-4 text-left transition hover:border-[var(--gold)]/40"
          style={{ backgroundImage: 'var(--sheen-soft)', backgroundColor: 'var(--bg-1)' }}
        >
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--fg-3)]">
            Widest Deep Spread
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="font-mono-tab text-2xl font-medium tracking-tight text-[var(--gold-2)]">
              {bestSpread ? formatBps(bestSpread.spreadBps) : '—'}
            </p>
            {bestSpread && (
              <span className="font-mono-tab text-xs font-medium text-[var(--silver)]">
                {bestSpread.composite.symbol}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs text-[var(--fg-2)]">
            {bestSpread
              ? bestSpread.spreadBps > 0
                ? 'Pool above NAV · Mint & sell candidate'
                : 'Pool below NAV · Buy & redeem candidate'
              : 'Across pools with ≥1 HYPE depth'}
          </p>
        </button>

        <div
          className="rounded-xl border border-[var(--line)] p-4"
          style={{ backgroundImage: 'var(--sheen-soft)', backgroundColor: 'var(--bg-1)' }}
        >
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--fg-3)]">
            Audit Diagnostics
          </p>
          <div className="mt-2 flex items-baseline gap-3 font-mono-tab">
            <span className="text-2xl font-medium text-[var(--bad)]">{strandedCount}</span>
            <span className="text-xs text-[var(--fg-2)]">stranded</span>
            <span className="text-lg font-medium text-[var(--gold)]">{rewardsCount}</span>
            <span className="text-xs text-[var(--fg-2)]">rewards</span>
          </div>
          <p className="mt-1.5 text-xs text-[var(--fg-2)]">
            <span className="font-mono-tab text-[var(--warn)]">{nameFlaggedCount}</span> shared or look-alike names flagged
          </p>
        </div>

        <div
          className="rounded-xl border border-[var(--line)] p-4"
          style={{ backgroundImage: 'var(--sheen-soft)', backgroundColor: 'var(--bg-1)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--fg-3)]">
              On-Chain Factory
            </p>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--good)]">
              <ShieldCheck className="h-3 w-3" />
              {factoryState ? 'Verified RPC' : factoryError ? 'RPC Unavailable' : 'Checking…'}
            </span>
          </div>
          <p className="mt-2 font-mono-tab text-2xl font-medium tracking-tight text-[var(--fg)]">
            {factoryState ? `${factoryState.count} deployed` : '—'}
          </p>
          <p className="mt-1.5 text-xs text-[var(--fg-2)]">
            {factoryState ? (
              <a
                href={explorerAddressUrl(factoryState.factoryAddress)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono-tab text-[var(--silver)] hover:underline"
              >
                {shortAddress(factoryState.factoryAddress)}
                <ArrowUpRight className="h-3 w-3" />
              </a>
            ) : (
              factoryError ?? 'Querying CompositeFactory.count()'
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
