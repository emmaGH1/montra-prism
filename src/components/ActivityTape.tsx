import { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { explorerTxUrl, formatHype, formatTokenAmount, relativeTime } from '../lib/format';
import type { ActivityItem } from '../lib/types';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Skeleton } from './ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';

interface ActivityTapeProps {
  items: ActivityItem[];
  loading?: boolean;
  onOpenXRay: (address: string) => void;
}

const KIND_META: Record<
  string,
  { label: string; variant: 'success' | 'destructive' | 'info' | 'warning' | 'secondary' }
> = {
  pool_buy: { label: 'Pool buy', variant: 'success' },
  pool_sell: { label: 'Pool sell', variant: 'destructive' },
  mint: { label: 'Mint', variant: 'info' },
  redeem: { label: 'Redeem', variant: 'warning' },
  zap_in: { label: 'Zap in', variant: 'info' },
  zap_out: { label: 'Zap out', variant: 'warning' },
  harvest: { label: 'Harvest', variant: 'warning' },
};

const FILTERS = [
  { id: 'all', label: 'All events' },
  { id: 'swap', label: 'Swaps' },
  { id: 'primary', label: 'Mint & redeem' },
  { id: 'zap', label: 'Zaps' },
  { id: 'harvest', label: 'Harvests' },
] as const;

type ActivityFilter = (typeof FILTERS)[number]['id'];

export function ActivityTape({ items, loading = false, onOpenXRay }: ActivityTapeProps) {
  const [filter, setFilter] = useState<ActivityFilter>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    if (filter === 'swap') return items.filter((i) => i.kind === 'pool_buy' || i.kind === 'pool_sell');
    if (filter === 'primary') return items.filter((i) => i.kind === 'mint' || i.kind === 'redeem');
    if (filter === 'zap') return items.filter((i) => i.kind === 'zap_in' || i.kind === 'zap_out');
    return items.filter((i) => i.kind === 'harvest');
  }, [items, filter]);

  return (
    <section id="activity" className="scroll-mt-24 space-y-5 pt-6 pb-16">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Activity Tape</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live primary mints, redeems, single-tx zaps, and secondary pool swaps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((f) => (
            <Button
              key={f.id}
              variant={filter === f.id ? 'secondary' : 'outline'}
              size="xs"
              onClick={() => setFilter(f.id)}
              className={
                filter === f.id ? 'border-foreground/35 text-foreground' : 'text-muted-foreground'
              }
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="px-4">Event</TableHead>
              <TableHead className="px-4">Composite</TableHead>
              <TableHead className="px-4 text-right">Shares</TableHead>
              <TableHead className="px-4 text-right">Size</TableHead>
              <TableHead className="px-4 text-right">Time</TableHead>
              <TableHead className="px-4 text-right">Block</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 ? (
              Array.from({ length: 7 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell className="px-4 py-2.5">
                    <Skeleton className="h-5 w-[76px]" />
                  </TableCell>
                  <TableCell className="px-4 py-2.5">
                    <Skeleton className="h-4 w-20" />
                  </TableCell>
                  <TableCell className="px-4 py-2.5">
                    <Skeleton className="ml-auto h-4 w-16" />
                  </TableCell>
                  <TableCell className="px-4 py-2.5">
                    <Skeleton className="ml-auto h-4 w-20" />
                  </TableCell>
                  <TableCell className="px-4 py-2.5">
                    <Skeleton className="ml-auto h-4 w-12" />
                  </TableCell>
                  <TableCell className="px-4 py-2.5">
                    <Skeleton className="ml-auto h-4 w-16" />
                  </TableCell>
                </TableRow>
              ))
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No events match this filter.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((item) => {
                const meta = KIND_META[item.kind] ?? {
                  label: item.kind.replace(/_/g, ' '),
                  variant: 'secondary' as const,
                };
                const hypeNum = item.hype ? Number(item.hype) / 1e18 : null;

                return (
                  <TableRow key={item.id}>
                    <TableCell className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Badge variant={meta.variant} className="w-[76px] justify-center">
                          {meta.label}
                        </Badge>
                        {item.skipped && item.skipped.length > 0 && (
                          <Badge variant="destructive" className="text-[10px]">
                            skipped {item.skipped.length}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenXRay(item.composite)}
                        className="cursor-pointer text-xs font-semibold text-foreground hover:underline"
                      >
                        {item.symbol}
                      </button>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right font-mono-tab text-xs text-muted-foreground">
                      {formatTokenAmount(item.shares, 18, 4)}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right font-mono-tab text-xs text-foreground">
                      {hypeNum !== null && Number.isFinite(hypeNum) && hypeNum > 0
                        ? formatHype(hypeNum)
                        : 'In-kind'}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right font-mono-tab text-xs text-muted-foreground">
                      {relativeTime(item.t)}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right font-mono-tab text-xs">
                      <a
                        href={explorerTxUrl(item.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                      >
                        <span>#{item.block}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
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
