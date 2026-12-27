import { useEffect, useMemo, useState } from 'react';
import { parseUnits } from 'viem';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Layers,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  assessCollateral,
  decomposeCompositeRecursive,
  minUnitsUsdFloor,
} from '../lib/analytics';
import { fetchAssets, fetchCompositeDetail } from '../lib/api';
import {
  ADDRESSES,
  ELYSIUM_RPC,
  encodeCreateCompositeCalldata,
  sendCreateCompositeTx,
} from '../lib/elysium';
import {
  explorerTxUrl,
  formatHype,
  formatTokenAmount,
  formatUsd,
  maskToBinary,
  shortAddress,
} from '../lib/format';
import type {
  Address,
  CatalogAsset,
  CompositeDetail,
  CompositeSummary,
} from '../lib/types';
import { CompositionBar, CopyButton, VerifiedBadge } from './Icons';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  Card,
  CardAction,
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
import { Separator } from './ui/separator';
import { Skeleton } from './ui/skeleton';
import { Slider } from './ui/slider';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';

type LabTab = 'designer' | 'collateral';

interface RecipeDraftLeg {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  kind: string;
  usd: number | null;
  rewardAsset: Address | null;
  hasRoute: boolean;
  pct: number;
}

interface BasketLabProps {
  composites: CompositeSummary[];
  byAddress: Map<string, CompositeSummary>;
  factoryAddress: Address;
  walletAddress: Address | null;
  initialMode?: LabTab;
  onModeChange?: (mode: LabTab) => void;
  onConnectWallet: () => void;
}

const MIN_UNITS = 1_000_000n;
const SHARE_PRESETS = ['1', '10', '100', '1000'];

function toCatalogLike(c: CompositeSummary): RecipeDraftLeg {
  return {
    address: c.address,
    symbol: c.symbol,
    name: c.name,
    decimals: 18,
    kind: 'composite',
    usd: c.value.usd,
    rewardAsset: null,
    hasRoute: false,
    pct: 25,
  };
}

export function BasketLab({
  composites,
  byAddress,
  factoryAddress,
  walletAddress,
  initialMode = 'designer',
  onModeChange,
  onConnectWallet,
}: BasketLabProps) {
  const [tab, setTab] = useState<LabTab>(initialMode);
  useEffect(() => {
    setTab(initialMode);
  }, [initialMode]);
  const switchTab = (next: LabTab) => {
    setTab(next);
    onModeChange?.(next);
  };

  const [catalog, setCatalog] = useState<CatalogAsset[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [assetFilter, setAssetFilter] = useState('');

  // Designer state
  const [name, setName] = useState('Compute & Reserve');
  const [symbol, setSymbol] = useState('CMPRV');
  const [targetUsd, setTargetUsd] = useState(100);
  const [draftLegs, setDraftLegs] = useState<RecipeDraftLeg[]>([]);
  const [txBusy, setTxBusy] = useState(false);
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  // Collateral Valuer state
  const [colAddr, setColAddr] = useState<string>('');
  const [colShares, setColShares] = useState('10');
  const [colDetail, setColDetail] = useState<CompositeDetail | null>(null);

  useEffect(() => {
    let active = true;
    fetchAssets()
      .then((res) => {
        if (!active) return;
        const list = res.assets.filter((a) => !a.blocked);
        setCatalog(list);
        setDraftLegs((prev) => {
          if (prev.length > 0) return prev;
          const bySym = (s: string) => list.find((a) => a.symbol.toUpperCase() === s.toUpperCase());
          const seed: RecipeDraftLeg[] = [];
          for (const [asset, pct] of [
            [bySym('WHYPE'), 40],
            [bySym('wNVDAx'), 30],
            [bySym('MONTRA'), 20],
            [bySym('KNTQ'), 10],
          ] as const) {
            if (asset) {
              seed.push({
                address: asset.address,
                symbol: asset.symbol,
                name: asset.name ?? asset.symbol,
                decimals: asset.decimals,
                kind: asset.kind,
                usd: asset.usd,
                rewardAsset: asset.rewardAsset,
                hasRoute: asset.kind === 'wrapped' || Boolean(asset.route?.hops?.length),
                pct,
              });
            }
          }
          return seed;
        });
      })
      .catch((err: unknown) => {
        if (active)
          setCatalogError(err instanceof Error ? err.message : 'Failed to load asset catalog');
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const houseComposites = useMemo(
    () => composites.filter((c) => c.byMontra).slice(0, 4),
    [composites],
  );

  const filteredCatalog = useMemo(() => {
    const q = assetFilter.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (a) =>
        a.symbol.toLowerCase().includes(q) ||
        (a.name ?? '').toLowerCase().includes(q) ||
        a.address.toLowerCase().includes(q),
    );
  }, [catalog, assetFilter]);

  useEffect(() => {
    if (colAddr) return;
    const def =
      composites.find((c) => c.symbol === 'BEDROCK') ??
      composites.find((c) => c.byMontra) ??
      composites[0];
    if (def) setColAddr(def.address);
  }, [composites, colAddr]);

  useEffect(() => {
    if (!colAddr) return;
    let active = true;
    fetchCompositeDetail(colAddr)
      .then((d) => {
        if (active) setColDetail(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [colAddr]);

  const sortedAnalysis = useMemo(() => {
    const sorted = [...draftLegs].sort((a, b) =>
      a.address.toLowerCase().localeCompare(b.address.toLowerCase()),
    );
    const totalPct = sorted.reduce((acc, l) => acc + Math.max(0, l.pct), 0) || 1;
    const addrSet = new Set(sorted.map((l) => l.address.toLowerCase()));

    let claimMask = 0n;
    const missingRewardTokens: Array<{
      legSymbol: string;
      rewardAddr: Address;
      rewardSymbol: string;
    }> = [];
    const unroutableLegs: string[] = [];
    const units: bigint[] = [];
    const belowMinLegs: Array<{
      symbol: string;
      minLegUsd: number;
      currentLegUsd: number;
      requiredTotalSeedUsd: number;
    }> = [];
    let belowMinFloor = false;

    for (let i = 0; i < sorted.length; i += 1) {
      const leg = sorted[i];
      const legFraction = Math.max(0, leg.pct) / totalPct;
      const legUsd = targetUsd * legFraction;
      const rawUnitsNum = leg.usd && leg.usd > 0 ? legUsd / leg.usd : 0;
      let u = 0n;
      try {
        u =
          rawUnitsNum > 0
            ? parseUnits(rawUnitsNum.toFixed(Math.min(leg.decimals, 8)), leg.decimals)
            : 0n;
      } catch {
        u = 0n;
      }
      if (u < MIN_UNITS) {
        belowMinFloor = true;
        const minLegUsd = minUnitsUsdFloor(leg.decimals, leg.usd);
        const requiredTotalSeedUsd =
          legFraction > 0 && minLegUsd > 0 ? Math.ceil((minLegUsd / legFraction) * 1.02) : 0;
        belowMinLegs.push({
          symbol: leg.symbol,
          minLegUsd,
          currentLegUsd: legUsd,
          requiredTotalSeedUsd,
        });
      }
      units.push(u);

      if (!leg.hasRoute) unroutableLegs.push(leg.symbol);

      if (leg.rewardAsset) {
        const rewardNorm =
          leg.rewardAsset.toLowerCase() === '0x0000000000000000000000000000000000000000'
            ? ADDRESSES.whype.toLowerCase()
            : leg.rewardAsset.toLowerCase();
        if (addrSet.has(rewardNorm)) {
          claimMask |= 1n << BigInt(i);
        } else {
          const catMatch = catalog.find((c) => c.address.toLowerCase() === rewardNorm);
          missingRewardTokens.push({
            legSymbol: leg.symbol,
            rewardAddr: (catMatch?.address ?? ADDRESSES.whype) as Address,
            rewardSymbol: catMatch?.symbol ?? shortAddress(rewardNorm),
          });
        }
      }
    }

    const zapRoutable = sorted.length > 0 && unroutableLegs.length === 0;
    const hasNested = sorted.some((l) => l.kind === 'composite');

    const synthetic: CompositeSummary = {
      address: '0x0000000000000000000000000000000000000001',
      name: name || 'Draft',
      symbol: symbol || 'DRAFT',
      nameShared: false,
      house: false,
      linkName: false,
      byMontra: false,
      creator: '0x0000000000000000000000000000000000000000',
      createdAt: 0,
      legs: sorted.map((l) => ({
        address: l.address,
        symbol: l.symbol,
        kind: l.kind,
        weightBps: Math.round((Math.max(0, l.pct) / totalPct) * 10_000),
        imageUrl: null,
      })),
      rewardsInside: [],
      supply: '0',
      holders: 0,
      value: {
        usd: targetUsd,
        hype: null,
        trusted: true,
        at: 0,
        inputsAt: 0,
        asOfBlock: 0,
        unpriced: [],
        stale: [],
        change24hPct: null,
        hypercore: null,
      },
      heldUsd: null,
      launchUsd: null,
      stranded: [],
      pool: null,
      inKindOnly: !zapRoutable,
      spark: [],
      change30dPct: null,
      barred: false,
      imageUrl: null,
    };
    const leafPreview = decomposeCompositeRecursive(synthetic, byAddress);

    let calldata: `0x${string}` | null = null;
    if (
      sorted.length > 0 &&
      sorted.length <= 16 &&
      missingRewardTokens.length === 0 &&
      !belowMinFloor
    ) {
      try {
        calldata = encodeCreateCompositeCalldata(
          name.trim() || 'Draft Composite',
          symbol.trim() || 'DRAFT',
          sorted.map((l) => l.address),
          units,
          claimMask,
        );
      } catch {
        calldata = null;
      }
    }

    const castCmd = `cast send ${factoryAddress} "create(string,string,address[],uint256[],uint256)" "${name.trim() || 'Draft'}" "${symbol.trim() || 'DRAFT'}" "[${sorted.map((l) => l.address).join(',')}]" "[${units.map(String).join(',')}]" ${claimMask.toString()} --rpc-url ${ELYSIUM_RPC} --private-key $PK`;

    const recommendedSeedUsd = belowMinLegs.reduce(
      (max, item) => Math.max(max, item.requiredTotalSeedUsd),
      0,
    );

    return {
      sorted,
      totalPct,
      claimMask,
      units,
      missingRewardTokens,
      unroutableLegs,
      zapRoutable,
      hasNested,
      belowMinFloor,
      belowMinLegs,
      recommendedSeedUsd,
      leafPreview,
      calldata,
      castCmd,
    };
  }, [draftLegs, targetUsd, catalog, name, symbol, byAddress, factoryAddress]);

  const addAsset = (asset: CatalogAsset) => {
    setDraftLegs((prev) => {
      if (prev.length >= 16) return prev;
      if (prev.some((l) => l.address.toLowerCase() === asset.address.toLowerCase())) return prev;
      return [
        ...prev,
        {
          address: asset.address,
          symbol: asset.symbol,
          name: asset.name ?? asset.symbol,
          decimals: asset.decimals,
          kind: asset.kind,
          usd: asset.usd,
          rewardAsset: asset.rewardAsset,
          hasRoute: asset.kind === 'wrapped' || Boolean(asset.route?.hops?.length),
          pct: 15,
        },
      ];
    });
  };

  const addHouseComposite = (c: CompositeSummary) => {
    setDraftLegs((prev) => {
      if (prev.length >= 16) return prev;
      if (prev.some((l) => l.address.toLowerCase() === c.address.toLowerCase())) return prev;
      return [...prev, toCatalogLike(c)];
    });
  };

  const addMissingRewardToken = (rewardAddr: Address) => {
    const asset = catalog.find((a) => a.address.toLowerCase() === rewardAddr.toLowerCase());
    if (asset) addAsset(asset);
  };

  const normalizeWeights = () => {
    setDraftLegs((prev) => {
      const total = prev.reduce((acc, l) => acc + Math.max(0, l.pct), 0);
      if (total <= 0) return prev;
      return prev.map((l) => ({
        ...l,
        pct: Math.round((Math.max(0, l.pct) / total) * 100 * 10) / 10,
      }));
    });
  };

  const applyTemplate = (kind: 'ai' | 'nested' | 'reward-trap') => {
    const bySym = (s: string) => catalog.find((a) => a.symbol.toUpperCase() === s.toUpperCase());
    if (kind === 'nested') {
      setName('All House Index');
      setSymbol('HOUSE4');
      setDraftLegs(houseComposites.map((c) => ({ ...toCatalogLike(c), pct: 25 })));
      return;
    }
    if (kind === 'reward-trap') {
      setName('Reward Trap Demo');
      setSymbol('TRAP');
      const montra = bySym('MONTRA');
      const whype = bySym('WHYPE');
      const seed: RecipeDraftLeg[] = [];
      if (whype)
        seed.push({
          address: whype.address,
          symbol: whype.symbol,
          name: whype.name ?? whype.symbol,
          decimals: whype.decimals,
          kind: whype.kind,
          usd: whype.usd,
          rewardAsset: whype.rewardAsset,
          hasRoute: true,
          pct: 50,
        });
      if (montra)
        seed.push({
          address: montra.address,
          symbol: montra.symbol,
          name: montra.name ?? montra.symbol,
          decimals: montra.decimals,
          kind: montra.kind,
          usd: montra.usd,
          rewardAsset: montra.rewardAsset,
          hasRoute: Boolean(montra.route?.hops?.length),
          pct: 50,
        });
      setDraftLegs(seed);
      return;
    }
    setName('AI & Compute Reserve');
    setSymbol('AICR');
    const items: Array<[CatalogAsset | undefined, number]> = [
      [bySym('wNVDAx'), 30],
      [bySym('EQSPCX'), 25],
      [bySym('EQANT'), 25],
      [bySym('WHYPE'), 20],
    ];
    setDraftLegs(
      items
        .filter((x): x is [CatalogAsset, number] => Boolean(x[0]))
        .map(([a, pct]) => ({
          address: a.address,
          symbol: a.symbol,
          name: a.name ?? a.symbol,
          decimals: a.decimals,
          kind: a.kind,
          usd: a.usd,
          rewardAsset: a.rewardAsset,
          hasRoute: a.kind === 'wrapped' || Boolean(a.route?.hops?.length),
          pct,
        })),
    );
  };

  const handleDeploy = async () => {
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    if (sortedAnalysis.missingRewardTokens.length > 0 || sortedAnalysis.belowMinFloor) return;
    setTxBusy(true);
    setTxHash(null);
    setTxError(null);
    try {
      const hash = await sendCreateCompositeTx(
        factoryAddress,
        name.trim() || 'Draft Composite',
        symbol.trim() || 'DRAFT',
        sortedAnalysis.sorted.map((l) => l.address),
        sortedAnalysis.units,
        sortedAnalysis.claimMask,
        walletAddress,
      );
      setTxHash(hash);
    } catch (err: unknown) {
      setTxError(err instanceof Error ? err.message : 'Composite deployment failed');
    } finally {
      setTxBusy(false);
    }
  };

  const colSummary = useMemo(
    () => composites.find((c) => c.address.toLowerCase() === colAddr.toLowerCase()) ?? null,
    [composites, colAddr],
  );
  const collateral = useMemo(() => {
    if (!colSummary) return null;
    const matchDetail =
      colDetail && colDetail.address.toLowerCase() === colSummary.address.toLowerCase()
        ? colDetail
        : null;
    return assessCollateral(colSummary, matchDetail);
  }, [colSummary, colDetail]);

  const colSharesNum = Math.max(0, Number(colShares) || 0);
  const colTotalUsd =
    colSummary?.value.usd !== null && colSummary?.value.usd !== undefined
      ? colSummary.value.usd * colSharesNum
      : 0;
  const maxBorrowUsd = collateral ? (colTotalUsd * collateral.maxLtvPct) / 100 : 0;
  const isBalanced = Math.abs(sortedAnalysis.totalPct - 100) < 0.15;

  return (
    <section className="space-y-6 pt-6 pb-16">
      <Tabs value={tab} onValueChange={(v) => switchTab(v as LabTab)} className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {tab === 'designer' ? 'Basket Lab' : 'Collateral Valuer'}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {tab === 'designer'
                ? 'Validate composite recipes, compute claimMask safely, and export deployment calldata.'
                : 'Evaluate any composite as lending collateral under Montra’s oracle and LTV rules.'}
            </p>
          </div>

          <TabsList>
            <TabsTrigger value="designer">Recipe Studio</TabsTrigger>
            <TabsTrigger value="collateral">Collateral Valuer</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="designer">
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            {/* Recipe configuration form */}
            <Card className="lg:col-span-7">
              <CardHeader className="gap-3 sm:flex-row">
                <div>
                  <CardTitle>Recipe configuration</CardTitle>
                  <CardDescription className="mt-1">
                    Define basket metadata, initial seed notional, and target asset weights.
                  </CardDescription>
                </div>
                <CardAction className="flex flex-wrap gap-1.5">
                  <Button variant="outline" size="xs" onClick={() => applyTemplate('ai')}>
                    AI &amp; Compute
                  </Button>
                  <Button variant="outline" size="xs" onClick={() => applyTemplate('nested')}>
                    4× Nested
                  </Button>
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => applyTemplate('reward-trap')}
                    className="border-amber-500/35 text-amber-400 hover:bg-amber-500/10 hover:text-amber-300"
                  >
                    Test claimMask
                  </Button>
                </CardAction>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Metadata & seed */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="lab-name">Name</Label>
                    <Input
                      id="lab-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Compute & Reserve"
                    />
                    <p className="text-[11px] text-muted-foreground">Stored on-chain as ERC-20 name</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="lab-symbol">Symbol</Label>
                    <Input
                      id="lab-symbol"
                      type="text"
                      value={symbol}
                      onChange={(e) => setSymbol(e.target.value)}
                      placeholder="CMPRV"
                      className="font-mono-tab uppercase"
                    />
                    <p className="text-[11px] text-muted-foreground">Short ticker symbol</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="lab-seed">Seed notional</Label>
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs text-muted-foreground">
                        $
                      </span>
                      <Input
                        id="lab-seed"
                        type="number"
                        min="1"
                        step="10"
                        value={targetUsd}
                        onChange={(e) => setTargetUsd(Math.max(1, Number(e.target.value) || 1))}
                        className="pl-7 font-mono-tab"
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">Checked against MIN_UNITS</p>
                  </div>
                </div>

                <Separator />

                {/* Weights editor */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-foreground">
                        Target weights ({draftLegs.length}/16)
                      </span>
                      <Badge
                        variant={isBalanced ? 'success' : 'warning'}
                        className="font-mono-tab text-[11px]"
                      >
                        {sortedAnalysis.totalPct.toFixed(1)}%
                      </Badge>
                    </div>
                    <Button variant="ghost" size="xs" onClick={normalizeWeights}>
                      Normalize to 100%
                    </Button>
                  </div>

                  <CompositionBar
                    legs={sortedAnalysis.sorted.map((l) => ({
                      symbol: l.symbol,
                      weightBps: Math.round((Math.max(0, l.pct) / sortedAnalysis.totalPct) * 10_000),
                    }))}
                    height={6}
                  />

                  <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background">
                    {catalogLoading && draftLegs.length === 0 ? (
                      Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="flex items-center gap-4 px-3.5 py-3">
                          <div className="w-[126px] space-y-1.5">
                            <Skeleton className="h-3.5 w-16" />
                            <Skeleton className="h-3 w-20" />
                          </div>
                          <Skeleton className="h-2 flex-1 rounded-full" />
                          <Skeleton className="h-8 w-20" />
                        </div>
                      ))
                    ) : draftLegs.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                        Add at least one asset below to configure a recipe.
                      </p>
                    ) : (
                      draftLegs.map((leg) => {
                        const normPct = (Math.max(0, leg.pct) / sortedAnalysis.totalPct) * 100;
                        const legUsd = (targetUsd * normPct) / 100;
                        return (
                          <div
                            key={leg.address}
                            className="flex flex-wrap items-center gap-3 px-3.5 py-3 sm:flex-nowrap"
                          >
                            <div className="w-[126px] shrink-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-foreground">
                                  {leg.symbol}
                                </span>
                                {leg.kind === 'composite' && (
                                  <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                                    Nested
                                  </Badge>
                                )}
                                {leg.rewardAsset && (
                                  <Badge variant="success" className="px-1.5 py-0 text-[10px]">
                                    Yield
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-0.5 font-mono-tab text-[11px] text-muted-foreground">
                                {shortAddress(leg.address)}
                              </p>
                            </div>

                            <div className="min-w-[120px] flex-1">
                              <Slider
                                min={1}
                                max={100}
                                step={1}
                                value={[Math.max(1, Math.min(100, leg.pct))]}
                                onValueChange={([val]) => {
                                  setDraftLegs((prev) =>
                                    prev.map((x) =>
                                      x.address === leg.address ? { ...x, pct: val } : x,
                                    ),
                                  );
                                }}
                                aria-label={`${leg.symbol} weight`}
                              />
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="relative w-20">
                                <Input
                                  type="number"
                                  min="1"
                                  max="100"
                                  step="1"
                                  value={leg.pct}
                                  onChange={(e) => {
                                    const v = Math.max(0, Number(e.target.value) || 0);
                                    setDraftLegs((prev) =>
                                      prev.map((x) =>
                                        x.address === leg.address ? { ...x, pct: v } : x,
                                      ),
                                    );
                                  }}
                                  className="h-8 pr-6 text-right font-mono-tab text-xs"
                                  aria-label={`${leg.symbol} weight input`}
                                />
                                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-muted-foreground">
                                  %
                                </span>
                              </div>
                              <span className="w-16 text-right font-mono-tab text-[11px] text-muted-foreground">
                                {formatUsd(legUsd)}
                              </span>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() =>
                                  setDraftLegs((prev) =>
                                    prev.filter((x) => x.address !== leg.address),
                                  )
                                }
                                aria-label={`Remove ${leg.symbol}`}
                                className="h-8 w-8 text-muted-foreground hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <Separator />

                {/* Add assets */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="catalog-filter">Add catalog asset</Label>
                    <Input
                      id="catalog-filter"
                      type="text"
                      value={assetFilter}
                      onChange={(e) => setAssetFilter(e.target.value)}
                      placeholder="Filter assets…"
                      className="h-8 w-44 text-xs"
                    />
                  </div>

                  {catalogLoading ? (
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from({ length: 12 }).map((_, i) => (
                        <Skeleton key={i} className="h-7 w-16 rounded-md" />
                      ))}
                    </div>
                  ) : catalogError ? (
                    <p className="text-xs text-red-400">{catalogError}</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {filteredCatalog.map((asset) => {
                        const added = draftLegs.some(
                          (l) => l.address.toLowerCase() === asset.address.toLowerCase(),
                        );
                        return (
                          <Button
                            key={asset.address}
                            variant={added ? 'secondary' : 'outline'}
                            size="xs"
                            disabled={added || draftLegs.length >= 16}
                            onClick={() => addAsset(asset)}
                          >
                            <Plus className="h-3 w-3" />
                            {asset.symbol}
                          </Button>
                        );
                      })}
                      {filteredCatalog.length === 0 && (
                        <p className="text-xs text-muted-foreground">No matching assets.</p>
                      )}
                    </div>
                  )}

                  {houseComposites.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-medium text-muted-foreground">
                        Nest a verified composite
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {houseComposites.map((hc) => {
                          const added = draftLegs.some(
                            (l) => l.address.toLowerCase() === hc.address.toLowerCase(),
                          );
                          return (
                            <Button
                              key={hc.address}
                              variant="outline"
                              size="xs"
                              disabled={added || draftLegs.length >= 16}
                              onClick={() => addHouseComposite(hc)}
                              className="border-blue-500/30 bg-blue-500/5 text-blue-300 hover:bg-blue-500/15 hover:text-blue-200"
                            >
                              <Plus className="h-3 w-3" />
                              <span>{hc.symbol}</span>
                              <VerifiedBadge className="h-3.5 w-3.5" />
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Pre-flight audit & deployment */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>Pre-flight check</CardTitle>
                  <Badge variant="outline" className="font-mono-tab text-[11px] text-amber-400">
                    claimMask {maskToBinary(sortedAnalysis.claimMask, Math.max(1, sortedAnalysis.sorted.length))}
                  </Badge>
                </div>
                <CardDescription>
                  Automated safety checks run against factory rules before encoding calldata.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                {sortedAnalysis.missingRewardTokens.length > 0 ? (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
                    <div className="flex items-center gap-1.5 font-medium text-red-400">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      <span>Factory would revert (RewardNotHeld)</span>
                    </div>
                    {sortedAnalysis.missingRewardTokens.map((m) => (
                      <div
                        key={`${m.legSymbol}-${m.rewardAddr}`}
                        className="mt-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="text-xs leading-snug">
                          <strong>{m.legSymbol}</strong> pays rewards in{' '}
                          <strong>{m.rewardSymbol}</strong>, which must be included to claim.
                        </span>
                        <Button
                          variant="destructive"
                          size="xs"
                          onClick={() => addMissingRewardToken(m.rewardAddr)}
                        >
                          + Add {m.rewardSymbol}
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span>
                      {sortedAnalysis.claimMask > 0n
                        ? `claimMask auto-set (${sortedAnalysis.claimMask.toString()}) — no stranded rewards.`
                        : 'No missing reward-token dependencies.'}
                    </span>
                  </div>
                )}

                {sortedAnalysis.zapRoutable ? (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span>All legs route via HYPE — eligible for single-tx Zap buys.</span>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      In-kind only: <strong>{sortedAnalysis.unroutableLegs.join(', ')}</strong>{' '}
                      cannot be zapped from HYPE via CompositeZapV3.
                    </span>
                  </div>
                )}

                {sortedAnalysis.belowMinFloor && (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="font-medium text-red-400">
                          Below <code className="font-mono-tab">MIN_UNITS (1,000,000)</code> floor
                        </p>
                        {sortedAnalysis.belowMinLegs.map((item) => (
                          <p key={item.symbol} className="leading-snug">
                            <strong>{item.symbol}</strong> needs at least{' '}
                            <span className="font-mono-tab">{formatUsd(item.minLegUsd)}</span>{' '}
                            (currently{' '}
                            <span className="font-mono-tab">{formatUsd(item.currentLegUsd)}</span>).
                          </p>
                        ))}
                        {sortedAnalysis.recommendedSeedUsd > 0 && (
                          <Button
                            variant="destructive"
                            size="xs"
                            className="mt-1 font-mono-tab"
                            onClick={() => setTargetUsd(sortedAnalysis.recommendedSeedUsd)}
                          >
                            Raise seed to ${sortedAnalysis.recommendedSeedUsd.toLocaleString('en-US')}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {sortedAnalysis.hasNested && (
                  <div className="rounded-lg border border-border bg-background p-3.5">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                        <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                        Effective leaf exposure ({sortedAnalysis.leafPreview.leaves.length})
                      </span>
                      {sortedAnalysis.leafPreview.overlaps.length > 0 && (
                        <Badge variant="warning" className="text-[11px]">
                          {sortedAnalysis.leafPreview.overlaps.length} overlap
                          {sortedAnalysis.leafPreview.overlaps.length > 1 ? 's' : ''}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 font-mono-tab text-[11px]">
                      {sortedAnalysis.leafPreview.leaves.slice(0, 8).map((leaf) => (
                        <Badge key={leaf.address} variant="secondary" className="font-mono-tab">
                          {leaf.symbol} {(leaf.weightBps / 100).toFixed(1)}%
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                <Separator />

                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <Terminal className="h-3.5 w-3.5 text-muted-foreground" />
                      CompositeFactory.create()
                    </span>
                    <div className="flex items-center gap-1.5">
                      {sortedAnalysis.calldata && (
                        <CopyButton value={sortedAnalysis.calldata} label="Calldata" />
                      )}
                      <CopyButton value={sortedAnalysis.castCmd} label="cast send" />
                    </div>
                  </div>
                  <pre className="max-h-24 overflow-auto font-mono-tab text-[11px] leading-relaxed text-muted-foreground">
                    {sortedAnalysis.castCmd}
                  </pre>
                </div>

                {txHash && (
                  <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                    <span>Deployed on Elysium.</span>
                    <a
                      href={explorerTxUrl(txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 underline"
                    >
                      {shortAddress(txHash)} <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
                {txError && (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                    {txError}
                  </div>
                )}
              </CardContent>

              <CardFooter>
                <Button
                  className="w-full"
                  disabled={
                    txBusy ||
                    sortedAnalysis.missingRewardTokens.length > 0 ||
                    sortedAnalysis.belowMinFloor ||
                    draftLegs.length === 0
                  }
                  onClick={handleDeploy}
                >
                  {txBusy
                    ? 'Deploying…'
                    : walletAddress
                      ? 'Deploy composite on Elysium'
                      : 'Connect wallet to deploy'}
                </Button>
              </CardFooter>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="collateral">
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            {/* Collateral parameters form */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Collateral parameters</CardTitle>
                <CardDescription>
                  Model borrowing power using weakest-link leg LTV and oracle checks.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="col-composite">Composite</Label>
                  <Select value={colAddr} onValueChange={setColAddr}>
                    <SelectTrigger id="col-composite">
                      <SelectValue placeholder="Select a composite" />
                    </SelectTrigger>
                    <SelectContent>
                      {composites.map((c) => (
                        <SelectItem key={c.address} value={c.address}>
                          {c.symbol} — {c.name} ({formatUsd(c.value.usd)}/sh)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="col-shares">Posted shares</Label>
                    <div className="flex items-center gap-1">
                      {SHARE_PRESETS.map((preset) => (
                        <Button
                          key={preset}
                          variant={colShares === preset ? 'secondary' : 'ghost'}
                          size="xs"
                          onClick={() => setColShares(preset)}
                          className="h-6 px-2 font-mono-tab text-[11px]"
                        >
                          {Number(preset).toLocaleString('en-US')}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="relative">
                    <Input
                      id="col-shares"
                      type="number"
                      min="0"
                      step="1"
                      value={colShares}
                      onChange={(e) => setColShares(e.target.value)}
                      className="pr-16 font-mono-tab"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                      shares
                    </span>
                  </div>
                </div>

                {colSummary && collateral && (
                  <>
                    <Separator />
                    <div className="space-y-3 rounded-lg border border-border bg-background p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">All-or-nothing oracle</span>
                        <Badge variant={collateral.oraclePass ? 'success' : 'destructive'}>
                          <ShieldCheck className="h-3 w-3" />
                          {collateral.oraclePass ? 'Pass' : 'Reject'}
                        </Badge>
                      </div>
                      <p className="leading-relaxed text-muted-foreground">
                        {collateral.oracleReason}
                      </p>

                      <Separator />

                      <div className="space-y-1">
                        <p className="text-muted-foreground">Weakest-link leg</p>
                        <p className="font-mono-tab font-medium text-foreground">
                          {collateral.weakestLeg?.symbol ?? '—'} (Base LTV{' '}
                          {collateral.weakestLeg?.baseLtvPct ?? 0}%)
                        </p>
                        <p className="text-muted-foreground">{collateral.weakestLeg?.reason}</p>
                      </div>

                      {collateral.penalties.length > 0 && (
                        <>
                          <Separator />
                          <div className="space-y-1 text-amber-400">
                            {collateral.penalties.map((p) => (
                              <p key={p}>{p}</p>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Valuation output */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Valuation &amp; liquidation breakdown</CardTitle>
                <CardDescription>
                  Liquidators seize shares and call{' '}
                  <code className="font-mono-tab text-foreground">redeem()</code> directly without
                  relying on secondary pool depth.
                </CardDescription>
              </CardHeader>

              <CardContent>
                {colSummary && collateral ? (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg border border-border bg-background p-3.5">
                        <p className="text-xs text-muted-foreground">Max LTV</p>
                        <p className="mt-1 font-mono-tab text-2xl font-semibold text-amber-400">
                          {collateral.maxLtvPct}%
                        </p>
                      </div>
                      <div className="rounded-lg border border-border bg-background p-3.5">
                        <p className="text-xs text-muted-foreground">Liq. threshold</p>
                        <p className="mt-1 font-mono-tab text-2xl font-semibold text-foreground">
                          {collateral.liquidationThresholdPct}%
                        </p>
                      </div>
                      <div className="rounded-lg border border-border bg-background p-3.5">
                        <p className="text-xs text-muted-foreground">Haircut</p>
                        <p className="mt-1 font-mono-tab text-2xl font-semibold text-foreground">
                          {collateral.haircutPct}%
                        </p>
                      </div>
                      <div className="rounded-lg border border-border bg-background p-3.5">
                        <p className="text-xs text-muted-foreground">Borrow limit</p>
                        <p className="mt-1 font-mono-tab text-xl font-semibold text-emerald-400">
                          {formatUsd(maxBorrowUsd)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-foreground">
                          In-kind payout ({colSharesNum} {colSummary.symbol} ≈{' '}
                          {formatUsd(colTotalUsd)})
                        </span>
                        <span className="text-muted-foreground">
                          Pool depth:{' '}
                          <span className="font-mono-tab text-foreground">
                            {collateral.maxLiquidatableHype !== null
                              ? formatHype(collateral.maxLiquidatableHype)
                              : 'No pool'}
                          </span>
                        </span>
                      </div>

                      <div className="overflow-hidden rounded-lg border border-border bg-background">
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-muted/40 hover:bg-muted/40">
                              <TableHead>Asset</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead className="text-right">Value</TableHead>
                              <TableHead className="text-right">Tokens / Share</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {colSummary.legs.map((leg) => {
                              const legUsd = (colTotalUsd * leg.weightBps) / 10_000;
                              const detailLeg = colDetail?.recipe?.find(
                                (r) => r.address.toLowerCase() === leg.address.toLowerCase(),
                              );
                              return (
                                <TableRow key={leg.address}>
                                  <TableCell className="text-xs font-medium text-foreground">
                                    {leg.symbol}
                                  </TableCell>
                                  <TableCell className="text-xs capitalize text-muted-foreground">
                                    {leg.kind}
                                  </TableCell>
                                  <TableCell className="text-right font-mono-tab text-xs text-foreground">
                                    {formatUsd(legUsd)}
                                  </TableCell>
                                  <TableCell className="text-right font-mono-tab text-xs text-muted-foreground">
                                    {detailLeg
                                      ? `${formatTokenAmount(
                                          (BigInt(detailLeg.perShare) *
                                            BigInt(Math.round(colSharesNum * 1e6))) /
                                            1_000_000n,
                                          detailLeg.decimals,
                                          4,
                                        )} ${leg.symbol}`
                                      : `${(leg.weightBps / 100).toFixed(1)}%`}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="py-12 text-center text-sm text-muted-foreground">
                    Select a composite to evaluate.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </section>
  );
}
