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
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { Slider } from './ui/slider';
import { Skeleton } from './ui/skeleton';
import { Switch } from './ui/switch';
import { Table, TableBody, TableCell, TableRow } from './ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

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
        symbolLabel: 'Any deep pool',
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
          if (
            audit?.hasDeepPool &&
            audit.spreadBps !== null &&
            Math.abs(audit.spreadBps) >= rule.thresholdBps
          ) {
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
        ? 'Any deep pool'
        : composites.find((c) => c.address.toLowerCase() === alertTarget.toLowerCase())?.symbol ??
          'Basket';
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
      const match = composites.find(
        (c) => c.address.toLowerCase() === selectedAddress.toLowerCase(),
      );
      if (match && match.pool) return match;
    }
    return pooledList[0] ?? null;
  }, [selectedAddress, composites, pooledList]);

  const sim = useMemo(() => {
    if (!activeComposite) return null;
    const matchDetail =
      selectedDetail &&
      selectedDetail.address.toLowerCase() === activeComposite.address.toLowerCase()
        ? selectedDetail
        : null;
    return simulateArbitrage(activeComposite, matchDetail, tradeSize);
  }, [activeComposite, selectedDetail, tradeSize]);

  return (
    <section id="arb" className="scroll-mt-24 space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-foreground">
          {showThinPools
            ? `All pooled composites (${pooledList.length})`
            : `Deep pools ≥ 1 HYPE (${pooledList.length})`}
        </p>

        <div className="flex items-center gap-2.5">
          <Switch
            id="show-thin-pools"
            checked={showThinPools}
            onCheckedChange={setShowThinPools}
          />
          <Label htmlFor="show-thin-pools" className="cursor-pointer font-normal text-muted-foreground">
            Include thin pools ({totalPooledCount} pooled)
          </Label>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Pool selector list */}
        <div className="lg:col-span-5">
          <div className="max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
            {pooledList.length === 0 ? (
              Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3.5 w-44" />
                    </div>
                    <div className="space-y-1.5">
                      <Skeleton className="ml-auto h-5 w-16" />
                      <Skeleton className="h-5 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-3 w-48" />
                </Card>
              ))
            ) : pooledList.map((c) => {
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
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    isSelected
                      ? 'border-foreground/40 bg-secondary/75'
                      : 'border-border bg-card hover:bg-secondary/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {c.symbol}
                        </span>
                        {c.byMontra && <VerifiedBadge />}
                        <span className="truncate text-xs text-muted-foreground">{c.name}</span>
                        {isThin && (
                          <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                            Thin
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-tab text-xs text-muted-foreground">
                        <span>
                          Pool{' '}
                          <span className="text-foreground">
                            {formatHype(poolPrice, { suffix: false })}
                          </span>
                        </span>
                        <span>
                          NAV{' '}
                          <span className="text-foreground">
                            {formatHype(navHype, { suffix: false })}
                          </span>
                        </span>
                        {audit?.hcSpreadBps !== null && audit?.hcSpreadBps !== undefined && (
                          <span>HC {formatBps(audit.hcSpreadBps)}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <Badge
                        variant={
                          spread === null
                            ? 'secondary'
                            : Math.abs(spread) >= 40
                              ? 'warning'
                              : spread > 0
                                ? 'success'
                                : 'info'
                        }
                        className="font-mono-tab text-[11px]"
                      >
                        {spread !== null && spread > 0 && <ArrowUpRight className="h-3 w-3" />}
                        {spread !== null && spread < 0 && <ArrowDownRight className="h-3 w-3" />}
                        {formatBps(spread)}
                      </Badge>
                      <Sparkline values={c.spark} width={78} height={22} />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
                    <div className="flex items-center gap-3 font-mono-tab">
                      <span>Depth {formatHype(depth)}</span>
                      <span>24h {formatHype(vol24h, { suffix: false })}</span>
                      <span>{formatUsd(c.heldUsd, { compact: true })}</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenXRay(c.address);
                      }}
                    >
                      <Microscope className="h-3 w-3" />
                      X-Ray
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Executable arbitrage calculator */}
        <Card className="lg:col-span-7">
          {activeComposite && sim ? (
            <>
              <CardHeader className="gap-3 sm:flex-row">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-lg">{activeComposite.name}</CardTitle>
                    {activeComposite.byMontra && <VerifiedBadge />}
                    <span className="font-mono-tab text-xs text-muted-foreground">
                      {activeComposite.symbol}
                    </span>
                  </div>
                  <CardDescription className="mt-1">
                    {sim.direction === 'mint-and-sell'
                      ? 'Secondary pool trades above basket NAV — mint or zap in at NAV, sell shares into the pool.'
                      : sim.direction === 'buy-and-redeem'
                        ? 'Secondary pool trades below basket NAV — buy shares in the pool, redeem in kind or zap out.'
                        : 'Secondary pool price sits near parity with basket NAV.'}
                  </CardDescription>
                </div>

                <Badge
                  variant={
                    sim.verdict === 'executable'
                      ? 'success'
                      : sim.verdict === 'thin-edge'
                        ? 'warning'
                        : 'secondary'
                  }
                >
                  <ArrowRightLeft className="h-3 w-3" />
                  {sim.verdict === 'executable'
                    ? 'Positive edge'
                    : sim.verdict === 'thin-edge'
                      ? 'Below fee hurdle'
                      : 'No net arb'}
                </Badge>
              </CardHeader>

              <CardContent className="space-y-5">
                {/* Price reference strip */}
                <div className="grid grid-cols-3 gap-3 rounded-lg border border-border bg-background p-3.5">
                  <div>
                    <p className="text-xs text-muted-foreground">Pool price</p>
                    <p className="mt-1 font-mono-tab text-sm font-medium text-foreground">
                      {formatHype(sim.poolPriceHype, { suffix: false })}
                    </p>
                    <p className="text-[11px] text-muted-foreground">HYPE / share</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">On-chain NAV</p>
                    <p className="mt-1 font-mono-tab text-sm font-medium text-foreground">
                      {formatHype(sim.navHype, { suffix: false })}
                    </p>
                    <p className="font-mono-tab text-[11px] text-amber-400">
                      Δ{' '}
                      {formatBps(
                        sim.direction === 'buy-and-redeem'
                          ? -sim.grossSpreadBps
                          : sim.grossSpreadBps,
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">HyperCore ref</p>
                    <p className="mt-1 font-mono-tab text-sm font-medium text-foreground">
                      {sim.hypercoreHype ? formatHype(sim.hypercoreHype, { suffix: false }) : '—'}
                    </p>
                    <p className="font-mono-tab text-[11px] text-muted-foreground">
                      {sim.hcSpreadBps !== null ? `Pool ${formatBps(sim.hcSpreadBps)}` : 'N/A'}
                    </p>
                  </div>
                </div>

                {/* Trade size form control */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Label htmlFor="arb-trade-size">Trade size</Label>
                      <div className="relative w-28">
                        <Input
                          id="arb-trade-size"
                          type="number"
                          min="0.1"
                          max="50"
                          step="0.1"
                          value={tradeSize}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            if (Number.isFinite(v) && v >= 0) setTradeSize(v);
                          }}
                          className="h-8 pr-12 font-mono-tab text-xs"
                        />
                        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[10px] text-muted-foreground">
                          HYPE
                        </span>
                      </div>
                      {sim.hypeUsd !== null && (
                        <span className="font-mono-tab text-xs text-muted-foreground">
                          ({formatUsd(tradeSize * sim.hypeUsd)})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {PRESET_SIZES.map((sz) => (
                        <Button
                          key={sz}
                          variant={Math.abs(tradeSize - sz) < 0.01 ? 'secondary' : 'outline'}
                          size="xs"
                          onClick={() => setTradeSize(sz)}
                          className="font-mono-tab"
                        >
                          {sz}
                        </Button>
                      ))}
                      {sim.optimalSizeHype > 0 && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => setTradeSize(Number(sim.optimalSizeHype.toFixed(2)))}
                          className="border-amber-500/35 font-mono-tab text-amber-400 hover:bg-amber-500/10 hover:text-amber-300"
                        >
                          <Sparkles className="h-3 w-3" />
                          Optimal {sim.optimalSizeHype.toFixed(2)}
                        </Button>
                      )}
                    </div>
                  </div>

                  <Slider
                    min={0.1}
                    max={25}
                    step={0.1}
                    value={[Math.max(0.1, Math.min(25, tradeSize))]}
                    onValueChange={([v]) => setTradeSize(v)}
                    aria-label="Trade size in HYPE"
                  />
                  <div className="flex justify-between font-mono-tab text-[11px] text-muted-foreground">
                    <span>0.1 HYPE</span>
                    <span>Pool depth: {formatHype(sim.depthHype)}</span>
                    <span>25 HYPE</span>
                  </div>
                </div>

                {/* Itemized P&L ledger */}
                <div className="overflow-hidden rounded-lg border border-border bg-background">
                  <Table>
                    <TableBody>
                      <TableRow>
                        <TableCell className="text-xs text-muted-foreground">
                          Gross spread ({formatBps(sim.grossSpreadBps, { signed: false })})
                        </TableCell>
                        <TableCell className="text-right font-mono-tab text-xs text-emerald-400">
                          {formatHype(sim.grossProfitHype, { signed: true })}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-xs text-muted-foreground">
                          Secondary pool fee ({(sim.poolFeeBps / 100).toFixed(2)}%)
                        </TableCell>
                        <TableCell className="text-right font-mono-tab text-xs text-red-400">
                          −{formatHype(sim.poolFeeHype)}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <span>
                              Underlying leg route fees (
                              {detailLoading && !sim.routeFeeReady ? (
                                <Skeleton className="inline-block h-3.5 w-12 align-middle" />
                              ) : (
                                `${(sim.routeFeeBps / 100).toFixed(2)}%`
                              )}
                              )
                            </span>
                            {sim.hasDynamicFeeEstimate && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Badge
                                    variant="warning"
                                    className="cursor-help px-1.5 py-0 text-[10px]"
                                  >
                                    <Info className="h-2.5 w-2.5" />
                                    est.
                                  </Badge>
                                </TooltipTrigger>
                                <TooltipContent>
                                  One or more underlying Montra launch pools use Uniswap v4 dynamic
                                  fee flag (0x800000), modeled at ~1.00% estimate.
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono-tab text-xs text-red-400">
                          −{formatHype(sim.routeFeeHype)}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-xs text-muted-foreground">
                          Est. pool price impact (
                          {formatBps(sim.priceImpactBps, { signed: false })})
                        </TableCell>
                        <TableCell className="text-right font-mono-tab text-xs text-red-400">
                          −{formatHype(sim.impactCostHype)}
                        </TableCell>
                      </TableRow>
                      <TableRow className="bg-secondary/60 hover:bg-secondary/60">
                        <TableCell className="py-3 text-xs">
                          <span className="font-semibold text-foreground">Net est. P&amp;L</span>
                          <span className="ml-2 font-mono-tab text-muted-foreground">
                            Breakeven {formatBps(sim.breakevenSpreadBps, { signed: false })}
                          </span>
                        </TableCell>
                        <TableCell className="py-3 text-right font-mono-tab">
                          <p
                            className={`text-sm font-semibold ${
                              sim.netProfitHype > 0 ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {formatHype(sim.netProfitHype, { signed: true })}
                          </p>
                          {sim.netProfitUsd !== null && (
                            <p className="text-[11px] text-muted-foreground">
                              {formatUsd(sim.netProfitUsd, { signed: true })} ·{' '}
                              {formatBps(sim.netSpreadBps)}
                            </p>
                          )}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </CardContent>

              <CardFooter className="flex-wrap justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Est. {sim.sharesEstimate.toFixed(2)} {activeComposite.symbol} shares · gas excluded
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenXRay(activeComposite.address)}
                  >
                    <Microscope className="h-3.5 w-3.5" />
                    Inspect &amp; exit
                  </Button>
                  <Button size="sm" asChild>
                    <a
                      href={montraCompositeUrl(activeComposite.address)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Trade on Montra
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>
              </CardFooter>
            </>
          ) : (
            <CardContent className="space-y-5 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-44" />
                  <Skeleton className="h-3.5 w-72 max-w-full" />
                </div>
                <Skeleton className="h-6 w-24" />
              </div>
              <div className="grid grid-cols-3 gap-3 rounded-lg border border-border bg-background p-3.5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
              <div className="space-y-2.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-center justify-between gap-4">
                    <Skeleton className="h-3.5 w-40" />
                    <Skeleton className="h-3.5 w-20" />
                  </div>
                ))}
              </div>
            </CardContent>
          )}
        </Card>
      </div>

      {/* Spread alerts bar */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-foreground">
              <Bell className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Spread alerts</span>
              {triggeredAlerts.length > 0 && (
                <Badge variant="warning" className="font-mono-tab text-[11px]">
                  {triggeredAlerts.length} active
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={alertTarget}
                onValueChange={(v) => setAlertTarget(v as 'any-deep' | Address)}
              >
                <SelectTrigger className="h-8 w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any-deep">Any deep pool</SelectItem>
                  {pooledList.map((c) => (
                    <SelectItem key={c.address} value={c.address}>
                      {c.symbol}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="relative w-24">
                <Input
                  type="number"
                  min="5"
                  step="5"
                  value={alertThreshold}
                  onChange={(e) => setAlertThreshold(Math.max(5, Number(e.target.value) || 5))}
                  className="h-8 pr-9 font-mono-tab text-xs"
                  aria-label="Alert threshold in bps"
                />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-muted-foreground">
                  bps
                </span>
              </div>

              <Button variant="secondary" size="sm" onClick={addAlertRule}>
                Add alert
              </Button>
            </div>
          </div>

          {(alertRules.length > 0 || triggeredAlerts.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {triggeredAlerts.map((ev, idx) => (
                <button
                  key={`${ev.ruleId}-${ev.compositeAddress}-${idx}`}
                  type="button"
                  onClick={() => onSelectComposite(ev.compositeAddress)}
                  className="cursor-pointer"
                >
                  <Badge variant="warning" className="font-mono-tab text-[11px]">
                    {ev.symbol} {formatBps(ev.spreadBps)} (≥{ev.thresholdBps})
                  </Badge>
                </button>
              ))}

              {alertRules.map((rule) => (
                <Badge key={rule.id} variant="outline" className="gap-1.5 text-[11px]">
                  <span>
                    {rule.symbolLabel} ≥ {rule.thresholdBps} bps
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAlertRules((prev) => prev.filter((r) => r.id !== rule.id))
                    }
                    aria-label="Remove alert rule"
                    className="cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
