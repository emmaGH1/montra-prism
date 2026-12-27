import { useEffect, useMemo, useState } from 'react';
import { formatUnits, parseUnits } from 'viem';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Layers,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { fetchCompositeDetail, fetchCompositeHolders } from '../lib/api';
import { assessCollateral, decomposeCompositeRecursive } from '../lib/analytics';
import {
  encodeHarvestCalldata,
  encodeRedeemCalldata,
  ELYSIUM_RPC,
  sendHarvestTx,
  sendRedeemTx,
  verifyCompositeOnChain,
} from '../lib/elysium';
import {
  explorerAddressUrl,
  explorerTxUrl,
  formatFeeTier,
  formatHype,
  formatPct,
  formatRouteHop,
  formatTokenAmount,
  formatUsd,
  maskToBinary,
  montraCompositeUrl,
  safeBigInt,
  shortAddress,
  weiToNumber,
} from '../lib/format';
import type {
  Address,
  CompositeAudit,
  CompositeDetail,
  CompositeSummary,
  HolderEntry,
  OnChainCompositeState,
} from '../lib/types';
import { CompositionBar, CopyButton, FlagPill, GradePill, VerifiedBadge } from './Icons';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card';
import { Checkbox } from './ui/checkbox';
import { Dialog, DialogTitle, SheetContent } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Separator } from './ui/separator';
import { Skeleton } from './ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';

type DrawerTab = 'recipe' | 'exit' | 'holders';

interface CompositeDrawerProps {
  summary: CompositeSummary;
  audit: CompositeAudit;
  byAddress: Map<string, CompositeSummary>;
  factoryAddress: Address;
  walletAddress: Address | null;
  activeWalletAddress: Address | null;
  isWatchMode: boolean;
  initialTab?: DrawerTab;
  onConnectWallet: () => void;
  onClose: () => void;
  onSelectComposite: (address: string) => void;
}

export function CompositeDrawer({
  summary,
  audit,
  byAddress,
  factoryAddress,
  walletAddress,
  activeWalletAddress,
  isWatchMode,
  initialTab = 'recipe',
  onConnectWallet,
  onClose,
  onSelectComposite,
}: CompositeDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [detail, setDetail] = useState<CompositeDetail | null>(null);
  const [holders, setHolders] = useState<HolderEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // On-chain RPC state
  const [chainState, setChainState] = useState<OnChainCompositeState | null>(null);
  const [chainError, setChainError] = useState<string | null>(null);
  const [chainLoading, setChainLoading] = useState(false);

  // Exit simulator state
  const [sharesInput, setSharesInput] = useState('1');
  const [autoFilledBalanceFor, setAutoFilledBalanceFor] = useState<string | null>(null);
  const [slippagePct, setSlippagePct] = useState(1);
  const [skippedIndices, setSkippedIndices] = useState<Set<number>>(() => new Set());
  const [txBusy, setTxBusy] = useState<'harvest' | 'redeem' | null>(null);
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  useEffect(() => {
    setSkippedIndices(new Set());
    setTxHash(null);
    setTxError(null);
    setSharesInput('1');
    setAutoFilledBalanceFor(null);
    setTab(initialTab);
  }, [summary.address, initialTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    Promise.all([
      fetchCompositeDetail(summary.address),
      fetchCompositeHolders(summary.address),
    ])
      .then(([d, h]) => {
        if (!active) return;
        setDetail(d);
        setHolders(h.holders ?? []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load composite details');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [summary.address]);

  const parsedSharesWei = useMemo(() => {
    const cleaned = sharesInput.trim();
    if (!cleaned || Number(cleaned) <= 0 || !Number.isFinite(Number(cleaned))) return 10n ** 18n;
    try {
      return parseUnits(cleaned, 18);
    } catch {
      return 10n ** 18n;
    }
  }, [sharesInput]);

  useEffect(() => {
    let active = true;
    setChainLoading(true);
    setChainError(null);

    verifyCompositeOnChain(summary.address, parsedSharesWei, activeWalletAddress, factoryAddress)
      .then((res) => {
        if (!active) return;
        setChainState(res);
        const key = `${summary.address}:${activeWalletAddress ?? ''}`;
        if (
          activeWalletAddress &&
          res.userBalance !== null &&
          res.userBalance > 0n &&
          autoFilledBalanceFor !== key
        ) {
          setAutoFilledBalanceFor(key);
          setSharesInput(formatUnits(res.userBalance, 18));
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setChainError(err instanceof Error ? err.message : 'RPC read failed');
      })
      .finally(() => {
        if (active) setChainLoading(false);
      });

    return () => {
      active = false;
    };
  }, [summary.address, parsedSharesWei, activeWalletAddress, factoryAddress, autoFilledBalanceFor]);

  const decomposition = useMemo(
    () => decomposeCompositeRecursive(summary, byAddress),
    [summary, byAddress],
  );

  const collateral = useMemo(
    () => assessCollateral(summary, detail),
    [summary, detail],
  );

  const recipeSorted = useMemo(() => {
    if (!detail?.recipe) return [];
    return [...detail.recipe].sort((a, b) => a.position - b.position);
  }, [detail]);

  const strandedSet = useMemo(
    () => new Set(summary.stranded.map((a) => a.toLowerCase())),
    [summary.stranded],
  );

  const claimMaskBigInt = useMemo(() => {
    if (chainState) return chainState.claimMask;
    return safeBigInt(detail?.claimMask ?? '0');
  }, [chainState, detail]);

  const skipMaskBigInt = useMemo(() => {
    let mask = 0n;
    for (const idx of skippedIndices) {
      mask |= 1n << BigInt(idx);
    }
    return mask;
  }, [skippedIndices]);

  const exitBreakdown = useMemo(() => {
    const bpsKeep = BigInt(Math.round((100 - slippagePct) * 100));
    const rows = recipeSorted.map((leg, i) => {
      const idx = leg.position ?? i;
      const skipped = skippedIndices.has(idx);
      const rawOut =
        chainState && chainState.previewRedeem[idx] !== undefined
          ? chainState.previewRedeem[idx]
          : (safeBigInt(leg.perShare) * parsedSharesWei) / 10n ** 18n;
      const minOut = skipped ? 0n : (rawOut * bpsKeep) / 10_000n;
      const tokensOut = weiToNumber(rawOut, leg.decimals);
      const usdVal = leg.usd !== null ? tokensOut * leg.usd : null;
      return { leg, idx, skipped, rawOut, minOut, tokensOut, usdVal };
    });

    const recoveredUsd = rows
      .filter((r) => !r.skipped && r.usdVal !== null)
      .reduce((acc, r) => acc + (r.usdVal ?? 0), 0);
    const forfeitedUsd = rows
      .filter((r) => r.skipped && r.usdVal !== null)
      .reduce((acc, r) => acc + (r.usdVal ?? 0), 0);

    return {
      rows,
      minOutArray: rows.map((r) => r.minOut),
      recoveredUsd,
      forfeitedUsd,
    };
  }, [recipeSorted, skippedIndices, chainState, parsedSharesWei, slippagePct]);

  const recipientAddr: Address =
    activeWalletAddress ?? '0x000000000000000000000000000000000000dEaD';

  const harvestCalldata = useMemo(
    () => encodeHarvestCalldata(claimMaskBigInt),
    [claimMaskBigInt],
  );

  const redeemCalldata = useMemo(() => {
    if (exitBreakdown.minOutArray.length === 0) return null;
    try {
      return encodeRedeemCalldata(
        parsedSharesWei,
        recipientAddr,
        skipMaskBigInt,
        exitBreakdown.minOutArray,
      );
    } catch {
      return null;
    }
  }, [parsedSharesWei, recipientAddr, skipMaskBigInt, exitBreakdown.minOutArray]);

  const castHarvestCmd = `cast send ${summary.address} "harvest(uint256)" ${claimMaskBigInt.toString()} --rpc-url ${ELYSIUM_RPC} --private-key $PK`;
  const castRedeemCmd = `cast send ${summary.address} "redeem(uint256,address,uint256,uint256[])" ${parsedSharesWei.toString()} ${activeWalletAddress ?? '$YOUR_ADDRESS'} ${skipMaskBigInt.toString()} "[${exitBreakdown.minOutArray.map(String).join(',')}]" --rpc-url ${ELYSIUM_RPC} --private-key $PK`;

  const toggleSkip = (idx: number) => {
    setSkippedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleHarvest = async () => {
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    setTxBusy('harvest');
    setTxError(null);
    setTxHash(null);
    try {
      const hash = await sendHarvestTx(summary.address, claimMaskBigInt, walletAddress);
      setTxHash(hash);
    } catch (err: unknown) {
      setTxError(err instanceof Error ? err.message : 'harvest() transaction failed');
    } finally {
      setTxBusy(null);
    }
  };

  const handleRedeem = async () => {
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    setTxBusy('redeem');
    setTxError(null);
    setTxHash(null);
    try {
      const hash = await sendRedeemTx(
        summary.address,
        parsedSharesWei,
        walletAddress,
        skipMaskBigInt,
        exitBreakdown.minOutArray,
        walletAddress,
      );
      setTxHash(hash);
    } catch (err: unknown) {
      setTxError(err instanceof Error ? err.message : 'redeem() transaction failed');
    } finally {
      setTxBusy(null);
    }
  };

  const userBalanceWei = chainState?.userBalance ?? 0n;
  const userBalanceNum = weiToNumber(userBalanceWei, 18);
  const canExecuteRedeem = walletAddress !== null && userBalanceWei >= parsedSharesWei;

  return (
    <Dialog open modal={false} onOpenChange={(open) => { if (!open) onClose(); }}>
      {/* Custom non-modal backdrop so floating Walkthrough dock at z-[60] stays clickable */}
      <div
        className="fixed inset-0 z-40 bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <SheetContent
        onInteractOutside={(e) => e.preventDefault()}
        className="z-50"
      >
        {/* Header */}
        <div className="border-b border-border bg-card px-5 pt-5 pb-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-xl font-semibold tracking-tight text-foreground">
                  {summary.name}
                </DialogTitle>
                {summary.byMontra && <VerifiedBadge />}
                <span className="font-mono-tab text-xs text-muted-foreground">
                  {summary.symbol}
                </span>
                <GradePill grade={audit.grade} />
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-mono-tab text-foreground">
                  {shortAddress(summary.address, 8, 6)}
                </span>
                <CopyButton value={summary.address} label="Address" />
                <Button variant="outline" size="xs" asChild>
                  <a href={explorerAddressUrl(summary.address)} target="_blank" rel="noreferrer">
                    Explorer <ExternalLink className="h-3 w-3" />
                  </a>
                </Button>
                <Button variant="outline" size="xs" asChild>
                  <a href={montraCompositeUrl(summary.address)} target="_blank" rel="noreferrer">
                    Montra <ArrowUpRight className="h-3 w-3" />
                  </a>
                </Button>
              </div>
            </div>

            <Button
              variant="outline"
              size="icon"
              onClick={onClose}
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Contract proof row */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-border bg-background px-3 py-2 font-mono-tab text-xs">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck
                className={`h-3.5 w-3.5 ${
                  chainState?.isComposite ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              {chainLoading && !chainState ? (
                <span className="inline-flex items-center gap-2">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3.5 w-20" />
                </span>
              ) : chainError
                ? 'RPC verify error'
                : chainState?.isComposite
                  ? 'isComposite = true'
                  : 'Not verified on factory'}
            </span>
            {chainState && (
              <>
                <span className="text-muted-foreground">
                  Supply{' '}
                  <span className="text-foreground">
                    {formatTokenAmount(chainState.totalSupply, 18, 2)}
                  </span>
                </span>
                <span className="text-muted-foreground">
                  claimMask{' '}
                  <span className="text-amber-400">
                    {maskToBinary(chainState.claimMask, Math.max(1, chainState.assets.length))}
                  </span>
                </span>
              </>
            )}
          </div>

          <Tabs
            value={tab}
            onValueChange={(v) => setTab(v as DrawerTab)}
            className="mt-4"
          >
            <TabsList>
              <TabsTrigger value="recipe">Overview</TabsTrigger>
              <TabsTrigger value="exit">Exit &amp; Harvest</TabsTrigger>
              <TabsTrigger value="holders">Holders</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {audit.flags.length > 0 && (
            <div className="mb-5 flex flex-wrap gap-1.5">
              {audit.flags.map((f) => (
                <FlagPill key={f.code} flag={f} />
              ))}
            </div>
          )}

          {loading ? (
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3.5 w-24" />
                </div>
                <Skeleton className="h-2 w-full rounded-full" />
              </div>

              <Card className="p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-44" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                  <div className="flex gap-4">
                    <Skeleton className="h-7 w-12" />
                    <Skeleton className="h-7 w-12" />
                  </div>
                </div>
              </Card>

              <Card className="space-y-3 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-center justify-between gap-4 border-b border-border/60 pb-2.5 last:border-0 last:pb-0">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-5 w-20" />
                  </div>
                ))}
              </Card>

              <div className="space-y-2">
                {Array.from({ length: 2 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-lg" />
                ))}
              </div>
            </div>
          ) : loadError ? (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-400">
              {loadError}
            </div>
          ) : tab === 'recipe' && detail ? (
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">
                    Composition ({recipeSorted.length} fixed legs)
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono-tab text-muted-foreground">
                    {summary.launchUsd !== null && summary.launchUsd > 0 && (
                      <span>
                        Launch {formatUsd(summary.launchUsd)} →{' '}
                        <span className="text-foreground">{formatUsd(summary.value.usd)}</span>
                        {summary.change30dPct !== null && (
                          <span
                            className={`ml-1 ${
                              summary.change30dPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            ({formatPct(summary.change30dPct)})
                          </span>
                        )}
                      </span>
                    )}
                    <span>{formatHype(Number(summary.value.hype ?? 0))}</span>
                  </div>
                </div>
                <CompositionBar legs={recipeSorted} height={8} />
              </div>

              {decomposition.isNested && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
                      <Layers className="h-3.5 w-3.5" />
                      Nested basket · {decomposition.maxDepth} layers ({decomposition.leaves.length}{' '}
                      leaf tokens)
                    </span>
                    {decomposition.overlaps.length > 0 && (
                      <Badge variant="warning" className="font-mono-tab text-[11px]">
                        {decomposition.overlaps.length} overlap
                        {decomposition.overlaps.length > 1 ? 's' : ''}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono-tab text-[11px]">
                    {decomposition.leaves.map((leaf) => (
                      <Badge
                        key={leaf.address}
                        variant={leaf.sources.length >= 2 ? 'warning' : 'secondary'}
                        title={leaf.sources
                          .map((s) => `${s.symbol}: ${(s.contributionBps / 100).toFixed(1)}%`)
                          .join(' + ')}
                        className="font-mono-tab"
                      >
                        {leaf.symbol} {(leaf.weightBps / 100).toFixed(1)}%
                        {leaf.sources.length >= 2 ? ` (×${leaf.sources.length})` : ''}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                  <div>
                    <p className="font-medium text-foreground">Lending collateral assessment</p>
                    <p className="mt-0.5 text-muted-foreground">
                      Oracle{' '}
                      <span
                        className={
                          collateral.oraclePass
                            ? 'font-mono-tab text-emerald-400'
                            : 'font-mono-tab text-red-400'
                        }
                      >
                        {collateral.oraclePass ? 'Pass' : 'Reject'}
                      </span>
                      {collateral.weakestLeg && (
                        <span> · Weakest: {collateral.weakestLeg.symbol}</span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-5 font-mono-tab">
                    <div className="text-right">
                      <p className="text-muted-foreground">Max LTV</p>
                      <p className="text-sm font-medium text-amber-400">{collateral.maxLtvPct}%</p>
                    </div>
                    <div className="text-right">
                      <p className="text-muted-foreground">Haircut</p>
                      <p className="text-sm font-medium text-foreground">{collateral.haircutPct}%</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead>Asset</TableHead>
                      <TableHead
                        className="text-right"
                        title="Compares current weights against birth amounts valued at current prices"
                      >
                        Weight (shift)
                      </TableHead>
                      <TableHead className="text-right">Per share</TableHead>
                      <TableHead>Zap route</TableHead>
                      <TableHead>Rewards</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recipeSorted.map((leg) => {
                      const driftBps = leg.weightBps - leg.birthWeightBps;
                      const isStranded =
                        leg.rewards === 'stranded' || strandedSet.has(leg.address.toLowerCase());
                      const perShareGrew = safeBigInt(leg.perShare) > safeBigInt(leg.birthPerShare);
                      const hops = leg.route?.hops ?? [];

                      return (
                        <TableRow key={leg.address}>
                          <TableCell className="text-xs">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-tab text-muted-foreground">
                                {leg.position}
                              </span>
                              <div>
                                <p className="font-medium text-foreground">{leg.symbol}</p>
                                <p className="font-mono-tab text-[11px] text-muted-foreground">
                                  {shortAddress(leg.address)}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono-tab text-xs">
                            <p className="text-foreground">{(leg.weightBps / 100).toFixed(2)}%</p>
                            <p
                              className={`text-[11px] ${
                                driftBps === 0
                                  ? 'text-muted-foreground'
                                  : driftBps > 0
                                    ? 'text-emerald-400'
                                    : 'text-red-400'
                              }`}
                            >
                              {driftBps === 0
                                ? 'base recipe'
                                : `${driftBps > 0 ? '+' : ''}${(driftBps / 100).toFixed(2)}% bal`}
                            </p>
                          </TableCell>
                          <TableCell className="text-right font-mono-tab text-xs">
                            <p className="text-foreground">
                              {formatTokenAmount(leg.perShare, leg.decimals, 4)}
                            </p>
                            {perShareGrew && (
                              <p className="text-[11px] text-amber-400">↑ accrued</p>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {leg.kind === 'wrapped' ? (
                              <span className="text-foreground">Wrap HYPE</span>
                            ) : hops.length === 0 ? (
                              <span className="text-amber-400">In-kind only</span>
                            ) : (
                              <span className="font-mono-tab text-[11px]">
                                {hops.map((h) => formatRouteHop(h)).join(' → ')}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {isStranded ? (
                              <Badge variant="destructive" className="text-[11px]">
                                <AlertTriangle className="h-3 w-3" />
                                Stranded
                              </Badge>
                            ) : leg.claims ? (
                              <Badge variant="success" className="text-[11px]">
                                <CheckCircle2 className="h-3 w-3" />
                                Collected
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">None</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">
                    Secondary Uniswap v4 pools ({detail.pools.length})
                  </h3>
                  {detail.pools.length > 1 && (
                    <span className="text-xs text-amber-400">Inspect fee tiers before swapping</span>
                  )}
                </div>

                {detail.pools.length === 0 ? (
                  <Card className="p-4 text-xs text-muted-foreground">
                    No secondary pool exists yet. Use primary mint/redeem or Zap (if supported).
                  </Card>
                ) : (
                  <div className="space-y-2">
                    {detail.pools.map((pool) => {
                      const depth = weiToNumber(pool.depthHype, 18);
                      const highFee = pool.fee !== 8388608 && pool.fee >= 30_000;
                      const isEmpty = depth === 0;
                      return (
                        <div
                          key={pool.poolId}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5 text-xs ${
                            pool.main
                              ? 'border-foreground/30 bg-secondary/50'
                              : highFee || isEmpty
                                ? 'border-red-500/30 bg-red-500/5'
                                : 'border-border bg-card'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-tab font-medium text-foreground">
                                Fee {formatFeeTier(pool.fee)}
                              </span>
                              {pool.main && <Badge variant="success">Main pool</Badge>}
                              {!pool.main && (highFee || isEmpty) && (
                                <Badge variant="destructive">
                                  {isEmpty ? 'Empty / decoy' : 'High fee'}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-1 font-mono-tab text-[11px] text-muted-foreground">
                              ID {shortAddress(pool.poolId, 10, 6)} · {pool.swaps} swaps
                            </p>
                          </div>

                          <div className="text-right font-mono-tab">
                            <p className="text-foreground">
                              {pool.price ? formatHype(Number(pool.price)) : '—'}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Depth {formatHype(depth)} · Vol{' '}
                              {formatHype(weiToNumber(pool.volumeHype, 18), { suffix: false })}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Mints', val: String(detail.totals.mints ?? 0) },
                  { label: 'Redeems', val: String(detail.totals.redeems ?? 0) },
                  { label: 'Zap buys', val: String(detail.totals.zapBuys ?? 0) },
                  {
                    label: 'Zap HYPE in',
                    val: formatHype(weiToNumber(detail.totals.zapHypeIn, 18), { suffix: false }),
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-border bg-card p-3"
                  >
                    <p className="text-xs text-muted-foreground">{stat.label}</p>
                    <p className="mt-1 font-mono-tab text-sm font-semibold text-foreground">
                      {stat.val}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'exit' ? (
            <div className="space-y-5">
              {txHash && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
                  <span>Transaction submitted on Elysium.</span>
                  <a
                    href={explorerTxUrl(txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono-tab underline"
                  >
                    {shortAddress(txHash)} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
              {txError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-400">
                  {txError}
                </div>
              )}

              {/* Harvest card */}
              <Card>
                <CardHeader className="gap-3 sm:flex-row sm:items-start">
                  <div>
                    <CardTitle className="flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-amber-400" />
                      Permissionless reward harvest
                    </CardTitle>
                    <CardDescription className="mt-1">
                      Anyone can call{' '}
                      <code className="font-mono-tab text-foreground">
                        harvest({claimMaskBigInt.toString()})
                      </code>{' '}
                      to pull pending Montra launch-token holder rewards into this basket.
                    </CardDescription>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleHarvest}
                    disabled={txBusy !== null || claimMaskBigInt === 0n}
                  >
                    {txBusy === 'harvest'
                      ? 'Sending…'
                      : claimMaskBigInt === 0n
                        ? 'No claim legs'
                        : walletAddress
                          ? 'Call harvest()'
                          : 'Connect to harvest'}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {summary.rewardsInside.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {summary.rewardsInside.map((r) => (
                        <Badge key={r.address} variant="outline" className="font-mono-tab">
                          {r.symbol}: {formatTokenAmount(r.perShare, r.decimals, 5)} / sh (
                          {formatUsd(r.usd)})
                        </Badge>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <CopyButton value={harvestCalldata} label="Copy harvest calldata" />
                    <CopyButton value={castHarvestCmd} label="Copy cast command" />
                  </div>
                </CardContent>
              </Card>

              {/* Exit form card */}
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle>Unstoppable in-kind exit</CardTitle>
                      <CardDescription className="mt-1">
                        Redeeming cannot be paused. Uncheck any frozen ERC-20 leg to leave it behind
                        and withdraw every other asset directly from chain.
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="font-mono-tab text-[11px] text-amber-400">
                      skipMask {maskToBinary(skipMaskBigInt, Math.max(1, recipeSorted.length))} (
                      {skipMaskBigInt.toString()})
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="exit-shares">Shares to redeem</Label>
                        <span className="font-mono-tab text-[11px] text-muted-foreground">
                          {activeWalletAddress
                            ? `${isWatchMode ? 'Watching' : 'Bal'}: ${userBalanceNum.toFixed(4)}`
                            : 'Simulation mode'}
                        </span>
                      </div>
                      <div className="relative">
                        <Input
                          id="exit-shares"
                          type="text"
                          value={sharesInput}
                          onChange={(e) => setSharesInput(e.target.value)}
                          className="pr-16 font-mono-tab text-xs"
                        />
                        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[10px] font-medium text-muted-foreground">
                          SHARES
                        </span>
                      </div>
                      {activeWalletAddress && userBalanceWei > 0n && (
                        <div className="flex gap-1.5">
                          {[25, 50, 75, 100].map((pct) => (
                            <Button
                              key={pct}
                              variant="outline"
                              size="xs"
                              className="h-6 px-2 font-mono-tab text-[11px]"
                              onClick={() => {
                                const part = (userBalanceWei * BigInt(pct)) / 100n;
                                setSharesInput(formatUnits(part, 18));
                              }}
                            >
                              {pct === 100 ? 'Max' : `${pct}%`}
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label>minOut slippage buffer</Label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[0.5, 1, 2].map((s) => (
                          <Button
                            key={s}
                            variant={slippagePct === s ? 'secondary' : 'outline'}
                            size="sm"
                            onClick={() => setSlippagePct(s)}
                            className={`h-9 font-mono-tab text-xs ${
                              slippagePct === s ? 'border-foreground/40 text-foreground' : ''
                            }`}
                          >
                            {s}%
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Leg toggle list with Radix Checkbox */}
                  <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background">
                    {exitBreakdown.rows.map((row) => (
                      <div
                        key={row.leg.address}
                        onClick={() => toggleSkip(row.idx)}
                        className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-xs transition-colors ${
                          row.skipped ? 'bg-red-500/5 opacity-80' : 'hover:bg-secondary/40'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Checkbox
                            id={`skip-leg-${row.idx}`}
                            checked={!row.skipped}
                            onCheckedChange={() => toggleSkip(row.idx)}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <div>
                            <Label
                              htmlFor={`skip-leg-${row.idx}`}
                              className="cursor-pointer text-xs font-medium"
                            >
                              <span className="font-mono-tab text-muted-foreground">
                                bit {row.idx}
                              </span>
                              <span className={row.skipped ? 'text-red-400 line-through' : ''}>
                                {row.leg.symbol}
                              </span>
                            </Label>
                            <p className="mt-0.5 font-mono-tab text-[11px] text-muted-foreground">
                              {row.skipped
                                ? 'Skipped (forfeited to remaining holders)'
                                : `minOut: ${formatTokenAmount(row.minOut, row.leg.decimals, 5)}`}
                            </p>
                          </div>
                        </div>
                        <div className="text-right font-mono-tab">
                          <p
                            className={
                              row.skipped ? 'text-muted-foreground line-through' : 'text-foreground'
                            }
                          >
                            {formatTokenAmount(row.rawOut, row.leg.decimals, 5)}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatUsd(row.usdVal)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Summary bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background px-4 py-3 text-xs">
                    <div className="flex items-center gap-6 font-mono-tab">
                      <div>
                        <p className="text-muted-foreground">Recovered</p>
                        <p className="text-sm font-semibold text-emerald-400">
                          {formatUsd(exitBreakdown.recoveredUsd)}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Forfeited</p>
                        <p
                          className={`text-sm font-semibold ${
                            exitBreakdown.forfeitedUsd > 0
                              ? 'text-red-400'
                              : 'text-muted-foreground'
                          }`}
                        >
                          {formatUsd(exitBreakdown.forfeitedUsd)}
                        </p>
                      </div>
                    </div>

                    <Button
                      size="sm"
                      onClick={handleRedeem}
                      disabled={txBusy !== null || (walletAddress !== null && !canExecuteRedeem)}
                    >
                      {txBusy === 'redeem'
                        ? 'Sending…'
                        : !walletAddress
                          ? 'Connect to redeem'
                          : canExecuteRedeem
                            ? 'Execute redeem()'
                            : 'Insufficient balance'}
                    </Button>
                  </div>

                  <Separator />

                  {/* Calldata & cast snippet */}
                  <div className="rounded-lg border border-border bg-background p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <Terminal className="h-3.5 w-3.5 text-muted-foreground" />
                        Recovery payload
                      </span>
                      <div className="flex items-center gap-1.5">
                        {redeemCalldata && (
                          <CopyButton value={redeemCalldata} label="Calldata" />
                        )}
                        <CopyButton value={castRedeemCmd} label="cast send" />
                      </div>
                    </div>
                    <pre className="overflow-x-auto font-mono-tab text-[11px] leading-relaxed text-muted-foreground">
                      {castRedeemCmd}
                    </pre>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="space-y-6">
              <Card className="overflow-hidden">
                <CardHeader className="py-3.5">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    Largest holders ({holders.length} shown)
                  </CardTitle>
                </CardHeader>
                <div className="divide-y divide-border text-xs">
                  {holders.length === 0 ? (
                    <div className="p-6 text-center text-muted-foreground">
                      No holder rows available.
                    </div>
                  ) : (
                    holders.slice(0, 15).map((h) => (
                      <div
                        key={h.address}
                        className="flex items-center justify-between gap-3 px-5 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <a
                              href={explorerAddressUrl(h.address)}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono-tab text-foreground hover:underline"
                            >
                              {shortAddress(h.address, 8, 6)}
                            </a>
                            {h.label && (
                              <Badge variant="secondary" className="capitalize">
                                {h.label}
                              </Badge>
                            )}
                          </div>
                          <div className="mt-1.5 h-1 w-36 overflow-hidden rounded-full bg-secondary">
                            <div
                              className="h-full bg-foreground/80"
                              style={{ width: `${Math.min(100, Math.max(1, h.pct))}%` }}
                            />
                          </div>
                        </div>
                        <div className="text-right font-mono-tab">
                          <p className="text-foreground">{h.pct.toFixed(2)}%</p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatTokenAmount(h.balance, 18, 3)} sh
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>

              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Layers className="h-4 w-4 text-muted-foreground" />
                  Composites holding {summary.symbol} ({detail?.usedIn?.length ?? 0})
                </div>
                {!detail?.usedIn || detail.usedIn.length === 0 ? (
                  <Card className="p-4 text-xs text-muted-foreground">
                    No other composite currently holds {summary.symbol} inside its recipe.
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {detail.usedIn.map((parent) => (
                      <Card
                        key={parent.address}
                        className="cursor-pointer flex-row items-center justify-between p-3.5 text-xs transition-colors hover:border-zinc-700 hover:bg-secondary/40"
                        onClick={() => onSelectComposite(parent.address)}
                      >
                        <div>
                          <p className="font-semibold text-foreground">{parent.symbol}</p>
                          <p className="font-mono-tab text-[11px] text-muted-foreground">
                            {shortAddress(parent.address)}
                          </p>
                        </div>
                        <span className="font-medium text-foreground">Open →</span>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Dialog>
  );
}
