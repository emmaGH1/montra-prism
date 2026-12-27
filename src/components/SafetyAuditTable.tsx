import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpDown, Search } from 'lucide-react';
import { formatBps, formatPct, formatUsd, shortAddress } from '../lib/format';
import type { CompositeAudit, CompositeSummary } from '../lib/types';
import { CompositionBar, FlagPill, GradePill, VerifiedBadge } from './Icons';

type FilterId =
  | 'all'
  | 'verified'
  | 'nested'
  | 'deep'
  | 'rewards'
  | 'stranded'
  | 'inkind'
  | 'flagged';

type SortKey = 'tvl' | 'spread' | 'holders' | 'change24h' | 'risk';

interface SafetyAuditTableProps {
  composites: CompositeSummary[];
  audits: Map<string, CompositeAudit>;
  onOpenXRay: (address: string) => void;
}

export function SafetyAuditTable({ composites, audits, onOpenXRay }: SafetyAuditTableProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterId>('all');
  const [sortKey, setSortKey] = useState<SortKey>('tvl');
  const [sortDesc, setSortDesc] = useState(true);

  const counts = useMemo(() => {
    const c = {
      all: composites.length,
      verified: 0,
      nested: 0,
      deep: 0,
      rewards: 0,
      stranded: 0,
      inkind: 0,
      flagged: 0,
    };
    for (const item of composites) {
      const a = audits.get(item.address);
      if (item.byMontra) c.verified += 1;
      if (a?.isNested) c.nested += 1;
      if (a?.hasDeepPool) c.deep += 1;
      if (item.rewardsInside.length > 0) c.rewards += 1;
      if (item.stranded.length > 0) c.stranded += 1;
      if (item.inKindOnly) c.inkind += 1;
      if (item.nameShared || item.linkName) c.flagged += 1;
    }
    return c;
  }, [composites, audits]);

  const filterChips: Array<{ id: FilterId; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'verified', label: 'Montra Verified', count: counts.verified },
    { id: 'nested', label: 'Nested', count: counts.nested },
    { id: 'deep', label: 'Deep Pools', count: counts.deep },
    { id: 'rewards', label: 'Rewards Inside', count: counts.rewards },
    { id: 'stranded', label: 'Stranded Rewards', count: counts.stranded },
    { id: 'inkind', label: 'In-Kind Only', count: counts.inkind },
    { id: 'flagged', label: 'Name Flagged', count: counts.flagged },
  ];

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = composites.filter((c) => {
      const audit = audits.get(c.address);
      if (filter === 'verified' && !c.byMontra) return false;
      if (filter === 'nested' && !audit?.isNested) return false;
      if (filter === 'deep' && !audit?.hasDeepPool) return false;
      if (filter === 'rewards' && c.rewardsInside.length === 0) return false;
      if (filter === 'stranded' && c.stranded.length === 0) return false;
      if (filter === 'inkind' && !c.inKindOnly) return false;
      if (filter === 'flagged' && !(c.nameShared || c.linkName)) return false;

      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.legs.some((l) => l.symbol.toLowerCase().includes(q))
      );
    });

    const dir = sortDesc ? -1 : 1;
    return filtered.sort((a, b) => {
      const aa = audits.get(a.address);
      const ab = audits.get(b.address);
      switch (sortKey) {
        case 'spread': {
          const sa = aa?.spreadBps !== null && aa?.spreadBps !== undefined ? Math.abs(aa.spreadBps) : -1;
          const sb = ab?.spreadBps !== null && ab?.spreadBps !== undefined ? Math.abs(ab.spreadBps) : -1;
          return (sa - sb) * dir;
        }
        case 'holders':
          return (a.holders - b.holders) * dir;
        case 'change24h': {
          const ca = a.value.change24hPct ?? -9999;
          const cb = b.value.change24hPct ?? -9999;
          return (ca - cb) * dir;
        }
        case 'risk':
          return ((aa?.riskCount ?? 0) - (ab?.riskCount ?? 0)) * dir;
        case 'tvl':
        default:
          return ((a.heldUsd ?? 0) - (b.heldUsd ?? 0)) * dir;
      }
    });
  }, [composites, audits, query, filter, sortKey, sortDesc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDesc((v) => !v);
    else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  return (
    <section id="audit" className="scroll-mt-24 pb-12">
      <div className="mb-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono-tab text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--fg-3)]">
            Intelligence · Ecosystem Screen
          </p>
          <h2 className="font-display mt-1 text-3xl tracking-tight text-[var(--fg)]">
            All {composites.length} composites, audited.
          </h2>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-3)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol, address, or leg (e.g. wNVDAx)…"
            className="w-full rounded-full border border-[var(--line-2)] bg-[var(--bg-1)] py-2 pr-3 pl-9 text-xs text-[var(--fg)] placeholder:text-[var(--fg-3)] focus:border-[var(--silver)]/50 focus:outline-none"
          />
        </div>
      </div>

      {/* Filter pills + sort */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-[var(--silver)]/55 bg-[var(--bg-3)] text-[var(--fg)]'
                    : 'border-[var(--line)] bg-[var(--bg-1)] text-[var(--fg-2)] hover:border-[var(--line-2)] hover:text-[var(--fg)]'
                }`}
              >
                <span>{chip.label}</span>
                <span className="font-mono-tab text-[10px] text-[var(--fg-3)]">{chip.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--fg-3)]">
          <ArrowUpDown className="h-3.5 w-3.5" />
          <select
            value={sortKey}
            onChange={(e) => {
              setSortKey(e.target.value as SortKey);
              setSortDesc(true);
            }}
            className="cursor-pointer rounded-md border border-[var(--line-2)] bg-[var(--bg-1)] px-2.5 py-1 text-xs text-[var(--silver)] focus:outline-none"
          >
            <option value="tvl">Sort: TVL (Held)</option>
            <option value="spread">Sort: Abs. Spread (bps)</option>
            <option value="holders">Sort: Holders</option>
            <option value="change24h">Sort: 24h Change</option>
            <option value="risk">Sort: Risk Flags</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg-1)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--bg-2)]/60 text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--fg-3)]">
                <th className="px-4 py-3">Composite</th>
                <th className="px-4 py-3">Composition ({rows.length} shown)</th>
                <th className="cursor-pointer px-4 py-3 text-right hover:text-[var(--silver)]" onClick={() => handleSort('tvl')}>
                  Held TVL
                </th>
                <th className="cursor-pointer px-4 py-3 text-right hover:text-[var(--silver)]" onClick={() => handleSort('change24h')}>
                  Share / 24h
                </th>
                <th className="cursor-pointer px-4 py-3 text-right hover:text-[var(--silver)]" onClick={() => handleSort('spread')}>
                  Pool Spread
                </th>
                <th className="cursor-pointer px-4 py-3 hover:text-[var(--silver)]" onClick={() => handleSort('risk')}>
                  Audit Flags
                </th>
                <th className="px-4 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-sm text-[var(--fg-3)]">
                    No composites match your filter criteria.
                  </td>
                </tr>
              ) : (
                rows.map((c) => {
                  const audit = audits.get(c.address)!;
                  const topLegs = c.legs.slice(0, 4).map((l) => l.symbol).join(' · ');
                  const extraLegs = c.legs.length > 4 ? ` +${c.legs.length - 4}` : '';
                  const chg = c.value.change24hPct;

                  return (
                    <tr
                      key={c.address}
                      onClick={() => onOpenXRay(c.address)}
                      className="cursor-pointer transition hover:bg-[var(--bg-2)]/80"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--fg)]">{c.symbol}</span>
                          {c.byMontra && <VerifiedBadge />}
                          <GradePill grade={audit.grade} />
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--fg-3)]">
                          {c.name} ·{' '}
                          <span className="font-mono-tab">{shortAddress(c.address)}</span>
                        </p>
                      </td>

                      <td className="max-w-[230px] px-4 py-3">
                        <CompositionBar legs={c.legs} height={4} />
                        <p className="mt-1.5 truncate text-[11px] text-[var(--fg-2)]">
                          {topLegs}
                          {extraLegs && <span className="text-[var(--fg-3)]">{extraLegs}</span>}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right font-mono-tab">
                        <p className="text-[var(--fg)]">{formatUsd(c.heldUsd, { compact: true })}</p>
                        <p className="mt-0.5 text-[10px] text-[var(--fg-3)]">
                          {c.holders} holder{c.holders === 1 ? '' : 's'}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right font-mono-tab">
                        <p className="text-[var(--silver)]">{formatUsd(c.value.usd)}</p>
                        <p
                          className={`mt-0.5 text-[10px] ${
                            chg === null
                              ? 'text-[var(--fg-3)]'
                              : chg >= 0
                                ? 'text-[var(--good)]'
                                : 'text-[var(--bad)]'
                          }`}
                        >
                          {formatPct(chg)}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right font-mono-tab">
                        {audit.spreadBps !== null ? (
                          <>
                            <p
                              className={
                                audit.hasDeepPool
                                  ? Math.abs(audit.spreadBps) >= 40
                                    ? 'font-medium text-[var(--gold-2)]'
                                    : 'text-[var(--fg)]'
                                  : 'text-[var(--fg-3)]'
                              }
                            >
                              {formatBps(audit.spreadBps)}
                            </p>
                            <p className="mt-0.5 text-[10px] text-[var(--fg-3)]">
                              {audit.depthHypeNum > 0
                                ? `${audit.depthHypeNum.toFixed(audit.depthHypeNum >= 1 ? 1 : 3)} HYPE`
                                : '0 depth'}
                            </p>
                          </>
                        ) : (
                          <span className="text-[var(--fg-3)]">No pool</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex max-w-[260px] flex-wrap gap-1">
                          {audit.flags
                            .filter((f) => f.code !== 'verified')
                            .slice(0, 3)
                            .map((flag) => (
                              <FlagPill key={flag.code} flag={flag} />
                            ))}
                          {audit.flags.filter((f) => f.code !== 'verified').length === 0 && (
                            <span className="text-[11px] text-[var(--good)]">Clean</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenXRay(c.address);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-2.5 py-1 text-[11px] text-[var(--silver)] transition hover:border-[var(--silver)]/45 hover:text-[var(--fg)]"
                        >
                          <span>X-Ray</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
