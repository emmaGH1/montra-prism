import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpDown, Search } from 'lucide-react';
import { formatBps, formatPct, formatUsd, shortAddress } from '../lib/format';
import type { CompositeAudit, CompositeSummary } from '../lib/types';
import { CompositionBar, FlagPill, GradePill, VerifiedBadge } from './Icons';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Input } from './ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';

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
    { id: 'verified', label: 'Montra verified', count: counts.verified },
    { id: 'nested', label: 'Nested', count: counts.nested },
    { id: 'deep', label: 'Deep pools', count: counts.deep },
    { id: 'rewards', label: 'Rewards inside', count: counts.rewards },
    { id: 'stranded', label: 'Stranded', count: counts.stranded },
    { id: 'inkind', label: 'In-kind only', count: counts.inkind },
    { id: 'flagged', label: 'Name flagged', count: counts.flagged },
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
          const sa =
            aa?.spreadBps !== null && aa?.spreadBps !== undefined ? Math.abs(aa.spreadBps) : -1;
          const sb =
            ab?.spreadBps !== null && ab?.spreadBps !== undefined ? Math.abs(ab.spreadBps) : -1;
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
    <section id="audit" className="scroll-mt-24 space-y-5 pt-6 pb-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Safety Auditor</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Screen all {composites.length} composites for nesting, stranded rewards, name flags, and
            decoy pools.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol, address, or leg…"
            className="pl-9 text-xs"
          />
        </div>
      </div>

      {/* Filters & sort */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <Button
                key={chip.id}
                variant={active ? 'secondary' : 'outline'}
                size="xs"
                onClick={() => setFilter(chip.id)}
                className={active ? 'border-foreground/35 text-foreground' : 'text-muted-foreground'}
              >
                <span>{chip.label}</span>
                <span className="font-mono-tab text-[11px] opacity-70">{chip.count}</span>
              </Button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <ArrowUpDown className="h-3.5 w-3.5" />
          <Select
            value={sortKey}
            onValueChange={(v) => {
              setSortKey(v as SortKey);
              setSortDesc(true);
            }}
          >
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="tvl">Sort: TVL (Held)</SelectItem>
              <SelectItem value="spread">Sort: Abs. spread (bps)</SelectItem>
              <SelectItem value="holders">Sort: Holders</SelectItem>
              <SelectItem value="change24h">Sort: 24h change</SelectItem>
              <SelectItem value="risk">Sort: Risk flags</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table */}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="px-4">Composite</TableHead>
              <TableHead className="px-4">Composition ({rows.length})</TableHead>
              <TableHead
                className="cursor-pointer px-4 text-right hover:text-foreground"
                onClick={() => handleSort('tvl')}
              >
                Held TVL
              </TableHead>
              <TableHead
                className="cursor-pointer px-4 text-right hover:text-foreground"
                onClick={() => handleSort('change24h')}
              >
                Share / 24h
              </TableHead>
              <TableHead
                className="cursor-pointer px-4 text-right hover:text-foreground"
                onClick={() => handleSort('spread')}
              >
                Pool spread
              </TableHead>
              <TableHead
                className="cursor-pointer px-4 hover:text-foreground"
                onClick={() => handleSort('risk')}
              >
                Audit flags
              </TableHead>
              <TableHead className="px-4 text-right">Inspect</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="px-4 py-12 text-center text-sm text-muted-foreground">
                  No composites match your filter criteria.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((c) => {
                const audit = audits.get(c.address)!;
                const topLegs = c.legs.slice(0, 4).map((l) => l.symbol).join(' · ');
                const extraLegs = c.legs.length > 4 ? ` +${c.legs.length - 4}` : '';
                const chg = c.value.change24hPct;

                return (
                  <TableRow
                    key={c.address}
                    onClick={() => onOpenXRay(c.address)}
                    className="cursor-pointer"
                  >
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-foreground">{c.symbol}</span>
                        {c.byMontra && <VerifiedBadge />}
                        <GradePill grade={audit.grade} />
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {c.name} ·{' '}
                        <span className="font-mono-tab">{shortAddress(c.address)}</span>
                      </p>
                    </TableCell>

                    <TableCell className="max-w-[230px] px-4 py-3">
                      <CompositionBar legs={c.legs} height={4} />
                      <p className="mt-1.5 truncate text-xs text-muted-foreground">
                        {topLegs}
                        {extraLegs}
                      </p>
                    </TableCell>

                    <TableCell className="px-4 py-3 text-right font-mono-tab text-xs">
                      <p className="text-foreground">{formatUsd(c.heldUsd, { compact: true })}</p>
                      <p className="mt-0.5 text-muted-foreground">
                        {c.holders} holder{c.holders === 1 ? '' : 's'}
                      </p>
                    </TableCell>

                    <TableCell className="px-4 py-3 text-right font-mono-tab text-xs">
                      <p className="text-foreground">{formatUsd(c.value.usd)}</p>
                      <p
                        className={`mt-0.5 ${
                          chg === null
                            ? 'text-muted-foreground'
                            : chg >= 0
                              ? 'text-emerald-400'
                              : 'text-red-400'
                        }`}
                      >
                        {formatPct(chg)}
                      </p>
                    </TableCell>

                    <TableCell className="px-4 py-3 text-right font-mono-tab text-xs">
                      {audit.spreadBps !== null ? (
                        <>
                          <p
                            className={
                              audit.hasDeepPool
                                ? Math.abs(audit.spreadBps) >= 40
                                  ? 'font-medium text-amber-400'
                                  : 'text-foreground'
                                : 'text-muted-foreground'
                            }
                          >
                            {formatBps(audit.spreadBps)}
                          </p>
                          <p className="mt-0.5 text-muted-foreground">
                            {audit.depthHypeNum > 0
                              ? `${audit.depthHypeNum.toFixed(audit.depthHypeNum >= 1 ? 1 : 3)} HYPE`
                              : '0 depth'}
                          </p>
                        </>
                      ) : (
                        <span className="text-muted-foreground">No pool</span>
                      )}
                    </TableCell>

                    <TableCell className="px-4 py-3">
                      <div className="flex max-w-[260px] flex-wrap gap-1.5">
                        {audit.flags
                          .filter((f) => f.code !== 'verified')
                          .slice(0, 3)
                          .map((flag) => (
                            <FlagPill key={flag.code} flag={flag} />
                          ))}
                        {audit.flags.filter((f) => f.code !== 'verified').length === 0 && (
                          <span className="text-xs text-emerald-400">Clean</span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenXRay(c.address);
                        }}
                      >
                        X-Ray
                        <ArrowRight className="h-3 w-3" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>
    </section>
  );
}
