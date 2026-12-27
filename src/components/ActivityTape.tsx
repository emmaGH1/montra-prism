import { ArrowUpRight } from 'lucide-react';
import { explorerTxUrl, formatHype, formatTokenAmount, relativeTime } from '../lib/format';
import type { ActivityItem } from '../lib/types';

interface ActivityTapeProps {
  items: ActivityItem[];
  onOpenXRay: (address: string) => void;
}

const KIND_META: Record<string, { label: string; style: string }> = {
  pool_buy: {
    label: 'Pool Buy',
    style: 'border-[#5ec28f]/35 bg-[#5ec28f]/10 text-[#86dbb0]',
  },
  pool_sell: {
    label: 'Pool Sell',
    style: 'border-[#e06c65]/35 bg-[#e06c65]/10 text-[#f0958f]',
  },
  mint: {
    label: 'Mint',
    style: 'border-[#5f8ff0]/35 bg-[#5f8ff0]/10 text-[#a9c4ff]',
  },
  redeem: {
    label: 'Redeem',
    style: 'border-[#e3c07b]/35 bg-[#e3c07b]/10 text-[#edd096]',
  },
  zap_in: {
    label: 'Zap In',
    style: 'border-[#5f8ff0]/40 bg-[#5f8ff0]/15 text-[#c7d9ff]',
  },
  zap_out: {
    label: 'Zap Out',
    style: 'border-[#e9b64a]/35 bg-[#e9b64a]/12 text-[#ffd27a]',
  },
  harvest: {
    label: 'Harvest',
    style: 'border-[#e9b64a]/45 bg-[#e9b64a]/15 text-[#ffd27a]',
  },
};

export function ActivityTape({ items, onOpenXRay }: ActivityTapeProps) {
  return (
    <section id="activity" className="scroll-mt-24 pb-16">
      <div className="mb-4">
        <p className="font-mono-tab text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--fg-3)]">
          Markets · On-Chain Tape
        </p>
        <h2 className="font-display mt-1 text-3xl tracking-tight text-[var(--fg)]">
          Live Primary &amp; Pool Activity
        </h2>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg-1)]">
        <div className="divide-y divide-[var(--line)]">
          {items.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-[var(--fg-3)]">
              Loading recent Elysium activity…
            </div>
          ) : (
            items.map((item) => {
              const meta = KIND_META[item.kind] ?? {
                label: item.kind.replace(/_/g, ' '),
                style: 'border-[var(--line-2)] bg-[var(--bg-2)] text-[var(--fg-2)]',
              };
              const hypeNum = item.hype ? Number(item.hype) / 1e18 : null;

              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs transition hover:bg-[var(--bg-2)]/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`inline-flex w-20 shrink-0 justify-center rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize ${meta.style}`}
                    >
                      {meta.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenXRay(item.composite)}
                      className="cursor-pointer font-semibold text-[var(--fg)] hover:underline"
                    >
                      {item.symbol}
                    </button>
                    <span className="font-mono-tab text-[var(--fg-2)]">
                      {formatTokenAmount(item.shares, 18, 4)} sh
                    </span>
                    {item.skipped && item.skipped.length > 0 && (
                      <span className="rounded border border-[var(--bad)]/40 bg-[var(--bad)]/12 px-1.5 py-0.5 text-[10px] text-[#f0958f]">
                        skipped {item.skipped.length}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4 font-mono-tab text-[11px]">
                    <span className="text-[var(--silver)]">
                      {hypeNum !== null && Number.isFinite(hypeNum) && hypeNum > 0
                        ? formatHype(hypeNum)
                        : 'In-kind'}
                    </span>
                    <span className="w-14 text-right text-[var(--fg-3)]">
                      {relativeTime(item.t)}
                    </span>
                    <a
                      href={explorerTxUrl(item.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--fg-3)] transition hover:text-[var(--silver)]"
                    >
                      <span>#{item.block}</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
