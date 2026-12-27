import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { explorerAddressUrl, formatBps, formatUsd, shortAddress } from '../lib/format';
import type { CompositeAudit, CompositeSummary, OnChainFactoryState } from '../lib/types';
import { Button } from './ui/button';
import { Card } from './ui/card';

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
    <section className="pt-6 pb-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Arbitrage &amp; Drift
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare secondary pool prices against live basket NAV and HyperCore references.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <a href="https://composites.montramarkets.xyz" target="_blank" rel="noreferrer">
            Montra Composites
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 divide-y divide-border sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          <div className="p-4">
            <p className="text-xs text-muted-foreground">Total held</p>
            <p className="mt-1.5 font-mono-tab text-2xl font-semibold tracking-tight text-foreground">
              {formatUsd(totals.heldUsd, { compact: true })}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {totals.composites} deployed · {totals.holders} holders
            </p>
          </div>

          <button
            type="button"
            onClick={() => bestSpread && onSelectComposite(bestSpread.composite.address)}
            className="cursor-pointer p-4 text-left transition-colors hover:bg-secondary/50"
          >
            <p className="text-xs text-muted-foreground">Widest deep spread</p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono-tab text-2xl font-semibold tracking-tight text-amber-400">
                {bestSpread ? formatBps(bestSpread.spreadBps) : '—'}
              </span>
              {bestSpread && (
                <span className="font-mono-tab text-xs text-muted-foreground">
                  {bestSpread.composite.symbol}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {bestSpread
                ? bestSpread.spreadBps > 0
                  ? 'Mint & sell candidate'
                  : 'Buy & redeem candidate'
                : 'Across ≥1 HYPE pools'}
            </p>
          </button>

          <div className="p-4">
            <p className="text-xs text-muted-foreground">Ecosystem signals</p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 font-mono-tab">
              <span className="text-2xl font-semibold text-red-400">{strandedCount}</span>
              <span className="text-xs text-muted-foreground">stranded</span>
              <span className="text-2xl font-semibold text-amber-400">{nestedCount}</span>
              <span className="text-xs text-muted-foreground">nested</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {rewardsCount} baskets collecting yield
            </p>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">Factory RPC</p>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                {factoryState ? 'Verified' : factoryError ? 'Offline' : 'Checking'}
              </span>
            </div>
            <p className="mt-1.5 font-mono-tab text-2xl font-semibold tracking-tight text-foreground">
              {factoryState ? factoryState.count : '—'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {factoryState ? (
                <a
                  href={explorerAddressUrl(factoryState.factoryAddress)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-mono-tab text-foreground hover:underline"
                >
                  {shortAddress(factoryState.factoryAddress, 6, 4)}
                  <ArrowUpRight className="h-3 w-3 text-muted-foreground" />
                </a>
              ) : (
                factoryError ?? 'Querying Elysium 99901'
              )}
            </p>
          </div>
        </div>
      </Card>
    </section>
  );
}
