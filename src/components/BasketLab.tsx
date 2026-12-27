import { useEffect, useMemo, useState } from 'react';
import { parseUnits } from 'viem';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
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

function toCatalogLike(c: CompositeSummary): RecipeDraftLeg {
  return {
    address: c.address,
    symbol: c.symbol,
    name: c.name,
    decimals: 18,
    kind: 'composite',
    usd: c.value.usd,
    rewardAsset: null,
    hasRoute: false, // Composites cannot be zapped inside another composite via ZapV3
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
  const [catalogError, setCatalogError] = useState<string | null>(null);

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
        // Seed initial clean template once
        setDraftLegs((prev) => {
          if (prev.length > 0) return prev;
          const bySym = (s: string) => list.find((a) => a.symbol.toUpperCase() === s.toUpperCase());
          const whype = bySym('WHYPE');
          const nvda = bySym('wNVDAx');
          const montra = bySym('MONTRA');
          const kntq = bySym('KNTQ');
          const seed: RecipeDraftLeg[] = [];
          for (const [asset, pct] of [
            [whype, 40],
            [nvda, 30],
            [montra, 20],
            [kntq, 10],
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
        if (active) setCatalogError(err instanceof Error ? err.message : 'Failed to load asset catalog');
      });
    return () => {
      active = false;
    };
  }, []);

  const houseComposites = useMemo(
    () => composites.filter((c) => c.byMontra).slice(0, 4),
    [composites],
  );

  // Default collateral composite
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

  // Sorted legs matching CompositeFactory requirement (strictly ascending address)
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
        u = rawUnitsNum > 0 ? parseUnits(rawUnitsNum.toFixed(Math.min(leg.decimals, 8)), leg.decimals) : 0n;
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

    // Compute recursive leaf preview if any leg is a composite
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
    if (sorted.length > 0 && sorted.length <= 16 && missingRewardTokens.length === 0 && !belowMinFloor) {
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
        pct: Math.round(((Math.max(0, l.pct) / total) * 100) * 10) / 10,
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
      if (whype) seed.push({ address: whype.address, symbol: whype.symbol, name: whype.name ?? whype.symbol, decimals: whype.decimals, kind: whype.kind, usd: whype.usd, rewardAsset: whype.rewardAsset, hasRoute: true, pct: 50 });
      if (montra) seed.push({ address: montra.address, symbol: montra.symbol, name: montra.name ?? montra.symbol, decimals: montra.decimals, kind: montra.kind, usd: montra.usd, rewardAsset: montra.rewardAsset, hasRoute: Boolean(montra.route?.hops?.length), pct: 50 });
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
  const colTotalUsd = colSummary?.value.usd !== null && colSummary?.value.usd !== undefined
    ? colSummary.value.usd * colSharesNum
    : 0;
  const maxBorrowUsd = collateral ? (colTotalUsd * collateral.maxLtvPct) / 100 : 0;

  return (
    <section className="space-y-6 pb-16 pt-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--fg-3)]">
            Builder Studio &amp; DeFi Primitives
          </p>
          <h1 className="font-display mt-1 text-3xl tracking-tight text-[var(--fg)] sm:text-4xl">
            Basket Lab &amp; <em className="italic text-[var(--silver)]">Collateral Valuer.</em>
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--fg-2)]">
            Pre-flight composite recipes with an automatic{' '}
            <code className="font-mono-tab text-[var(--silver)]">claimMask</code> safety guard
            before deploying on chain, or evaluate any composite as lending collateral per Montra’s{' '}
            <code className="font-mono-tab text-[var(--silver)]">/docs/lending</code> specification.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[var(--line)] bg-[var(--bg-1)] p-1">
          <button
            type="button"
            onClick={() => switchTab('designer')}
            className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium transition ${
              tab === 'designer'
                ? 'bg-[var(--bg-3)] text-[var(--fg)] shadow-[inset_0_0_0_1px_var(--line-2)]'
                : 'text-[var(--fg-2)] hover:text-[var(--fg)]'
            }`}
          >
            Recipe Studio
          </button>
          <button
            type="button"
            onClick={() => switchTab('collateral')}
            className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium transition ${
              tab === 'collateral'
                ? 'bg-[var(--bg-3)] text-[var(--fg)] shadow-[inset_0_0_0_1px_var(--line-2)]'
                : 'text-[var(--fg-2)] hover:text-[var(--fg)]'
            }`}
          >
            Collateral Valuer
          </button>
        </div>
      </div>

      {tab === 'designer' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Builder Controls */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg-1)] p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--fg-2)]">
                  <FlaskConical className="h-3.5 w-3.5 text-[var(--gold)]" />
                  Recipe Draft
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <button type="button" onClick={() => applyTemplate('ai')} className="cursor-pointer rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-2.5 py-1 text-[var(--silver)] hover:border-[var(--silver)]/45">
                    AI &amp; Compute
                  </button>
                  <button type="button" onClick={() => applyTemplate('nested')} className="cursor-pointer rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-2.5 py-1 text-[var(--silver)] hover:border-[var(--silver)]/45">
                    4× House Nested
                  </button>
                  <button type="button" onClick={() => applyTemplate('reward-trap')} className="cursor-pointer rounded-full border border-[var(--warn)]/35 bg-[var(--warn)]/10 px-2.5 py-1 text-[var(--warn)] hover:bg-[var(--warn)]/20">
                    Test claimMask Guard
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--fg-3)]">Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line-2)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--fg)] focus:border-[var(--silver)]/50 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--fg-3)]">Symbol</label>
                  <input
                    type="text"
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line-2)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-xs text-[var(--fg)] focus:border-[var(--silver)]/50 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--fg-3)]">Seed Value ($)</label>
                  <input
                    type="number"
                    min="1"
                    step="10"
                    value={targetUsd}
                    onChange={(e) => setTargetUsd(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-lg border border-[var(--line-2)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-xs text-[var(--fg)] focus:border-[var(--silver)]/50 focus:outline-none"
                  />
                </div>
              </div>

              {/* Active legs */}
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="text-[var(--fg-2)]">
                    Legs ({draftLegs.length}/16) · Total{' '}
                    <span className="font-mono-tab text-[var(--silver)]">
                      {sortedAnalysis.totalPct.toFixed(1)}%
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={normalizeWeights}
                    className="cursor-pointer text-[11px] text-[var(--silver)] hover:underline"
                  >
                    Normalize to 100%
                  </button>
                </div>

                <CompositionBar
                  legs={sortedAnalysis.sorted.map((l) => ({
                    symbol: l.symbol,
                    weightBps: Math.round((Math.max(0, l.pct) / sortedAnalysis.totalPct) * 10_000),
                  }))}
                  height={6}
                />

                <div className="mt-3 space-y-2">
                  {draftLegs.map((leg) => (
                    <div
                      key={leg.address}
                      className="flex items-center gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
                    >
                      <div className="min-w-[110px]">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[var(--fg)]">{leg.symbol}</span>
                          {leg.kind === 'composite' && (
                            <span className="rounded bg-[var(--gold)]/15 px-1 py-0.5 text-[9px] text-[var(--gold-2)]">
                              NESTED
                            </span>
                          )}
                          {leg.rewardAsset && (
                            <span className="rounded bg-[var(--good)]/15 px-1 py-0.5 text-[9px] text-[#86dbb0]">
                              YIELD
                            </span>
                          )}
                        </div>
                        <p className="font-mono-tab text-[10px] text-[var(--fg-3)]">
                          {shortAddress(leg.address)}
                        </p>
                      </div>

                      <input
                        type="range"
                        min="1"
                        max="100"
                        value={leg.pct}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setDraftLegs((prev) =>
                            prev.map((x) => (x.address === leg.address ? { ...x, pct: v } : x)),
                          );
                        }}
                        className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[var(--line-2)] accent-[#e4e6ea]"
                      />

                      <span className="w-12 text-right font-mono-tab text-[var(--silver)]">
                        {((Math.max(0, leg.pct) / sortedAnalysis.totalPct) * 100).toFixed(1)}%
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          setDraftLegs((prev) => prev.filter((x) => x.address !== leg.address))
                        }
                        aria-label={`Remove ${leg.symbol}`}
                        className="cursor-pointer text-[var(--fg-3)] hover:text-[var(--bad)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Add from catalog + house composites */}
              <div className="mt-5 border-t border-[var(--line)] pt-4">
                <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
                  Add Catalog Asset
                </p>
                {catalogError ? (
                  <p className="text-xs text-[var(--bad)]">{catalogError}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {catalog.map((asset) => {
                      const added = draftLegs.some(
                        (l) => l.address.toLowerCase() === asset.address.toLowerCase(),
                      );
                      return (
                        <button
                          key={asset.address}
                          type="button"
                          disabled={added || draftLegs.length >= 16}
                          onClick={() => addAsset(asset)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition disabled:cursor-not-allowed disabled:opacity-40 ${
                            added
                              ? 'border-[var(--silver)]/30 bg-[var(--bg-3)] text-[var(--fg-3)]'
                              : 'border-[var(--line-2)] bg-[var(--bg)] text-[var(--silver)] hover:border-[var(--silver)]/50'
                          }`}
                        >
                          <Plus className="h-3 w-3" />
                          {asset.symbol}
                        </button>
                      );
                    })}
                  </div>
                )}

                {houseComposites.length > 0 && (
                  <>
                    <p className="mt-4 mb-2 text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
                      Nest a House Composite (Composite-of-Composites)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {houseComposites.map((hc) => {
                        const added = draftLegs.some(
                          (l) => l.address.toLowerCase() === hc.address.toLowerCase(),
                        );
                        return (
                          <button
                            key={hc.address}
                            type="button"
                            disabled={added || draftLegs.length >= 16}
                            onClick={() => addHouseComposite(hc)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--badge-mid)]/35 bg-[var(--badge-mid)]/10 px-2.5 py-1 text-[11px] text-[var(--badge-hi)] transition hover:bg-[var(--badge-mid)]/20 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                            <span>{hc.symbol}</span>
                            <VerifiedBadge className="h-3.5 w-3.5" />
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Pre-Flight Safety Guard + Calldata */}
          <div className="space-y-4 lg:col-span-5">
            <div
              className="rounded-2xl border border-[var(--line-2)] p-5"
              style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-2xl text-[var(--fg)]">Pre-Flight Audit</h3>
                <span className="rounded border border-[var(--line-2)] bg-[var(--bg)] px-2 py-0.5 font-mono-tab text-[10px] text-[var(--gold-2)]">
                  claimMask = {maskToBinary(sortedAnalysis.claimMask, Math.max(1, sortedAnalysis.sorted.length))}
                </span>
              </div>

              <div className="mt-4 space-y-2.5 text-xs">
                {/* Reward / claimMask check */}
                {sortedAnalysis.missingRewardTokens.length > 0 ? (
                  <div className="rounded-xl border border-[var(--bad)]/40 bg-[var(--bad)]/10 p-3 text-[#f0958f]">
                    <div className="flex items-center gap-1.5 font-medium">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      <span>Factory would revert (RewardNotHeld)</span>
                    </div>
                    {sortedAnalysis.missingRewardTokens.map((m) => (
                      <div key={`${m.legSymbol}-${m.rewardAddr}`} className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px]">
                          <strong>{m.legSymbol}</strong> pays rewards in <strong>{m.rewardSymbol}</strong>, which must be included to claim.
                        </span>
                        <button
                          type="button"
                          onClick={() => addMissingRewardToken(m.rewardAddr)}
                          className="cursor-pointer rounded-full border border-[#f0958f]/50 bg-[#e06c65]/20 px-2.5 py-1 text-[10px] font-medium text-white hover:bg-[#e06c65]/35"
                        >
                          + Add {m.rewardSymbol}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--good)]/35 bg-[var(--good)]/10 px-3.5 py-2.5 text-[#86dbb0]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      {sortedAnalysis.claimMask > 0n
                        ? `claimMask auto-set (${sortedAnalysis.claimMask.toString()}) — no stranded rewards.`
                        : 'No missing reward-token dependencies.'}
                    </span>
                  </div>
                )}

                {/* Zap routability check */}
                {sortedAnalysis.zapRoutable ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--good)]/35 bg-[var(--good)]/10 px-3.5 py-2.5 text-[#86dbb0]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>All legs route via HYPE — eligible for single-tx Zap buys.</span>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-xl border border-[var(--warn)]/35 bg-[var(--warn)]/10 px-3.5 py-2.5 text-[var(--warn)]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      In-kind only: <strong>{sortedAnalysis.unroutableLegs.join(', ')}</strong> cannot be zapped from HYPE via CompositeZapV3.
                    </span>
                  </div>
                )}

                {/* MIN_UNITS floor */}
                {sortedAnalysis.belowMinFloor && (
                  <div className="rounded-xl border border-[var(--bad)]/35 bg-[var(--bad)]/10 p-3 text-[#f0958f]">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="font-medium">
                          Below <code className="font-mono-tab">MIN_UNITS (1,000,000)</code> floor
                        </p>
                        {sortedAnalysis.belowMinLegs.map((item) => (
                          <p key={item.symbol} className="text-[11px] leading-snug">
                            <strong>{item.symbol}</strong> needs at least{' '}
                            <span className="font-mono-tab">{formatUsd(item.minLegUsd)}</span>{' '}
                            in this leg (currently{' '}
                            <span className="font-mono-tab">{formatUsd(item.currentLegUsd)}</span>).
                          </p>
                        ))}
                        {sortedAnalysis.recommendedSeedUsd > 0 && (
                          <button
                            type="button"
                            onClick={() => setTargetUsd(sortedAnalysis.recommendedSeedUsd)}
                            className="mt-1 cursor-pointer rounded-full border border-[#f0958f]/50 bg-[#e06c65]/20 px-2.5 py-1 font-mono-tab text-[10px] font-medium text-white hover:bg-[#e06c65]/35"
                          >
                            Raise Seed to ${sortedAnalysis.recommendedSeedUsd.toLocaleString('en-US')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Recursive leaf preview when nested */}
              {sortedAnalysis.hasNested && (
                <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--bg)]/80 p-3.5">
                  <div className="mb-2 flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--silver)]">
                      <Layers className="h-3.5 w-3.5 text-[var(--gold)]" />
                      Effective Leaf Exposure ({sortedAnalysis.leafPreview.leaves.length} assets)
                    </span>
                    {sortedAnalysis.leafPreview.overlaps.length > 0 && (
                      <span className="text-[var(--gold-2)]">
                        {sortedAnalysis.leafPreview.overlaps.length} overlap{sortedAnalysis.leafPreview.overlaps.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-mono-tab text-[10px]">
                    {sortedAnalysis.leafPreview.leaves.slice(0, 8).map((leaf) => (
                      <span
                        key={leaf.address}
                        className="rounded border border-[var(--line-2)] bg-[var(--bg-1)] px-2 py-0.5 text-[var(--silver)]"
                      >
                        {leaf.symbol} {(leaf.weightBps / 100).toFixed(1)}%
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Calldata & Deploy */}
              <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--fg-2)]">
                    <Terminal className="h-3.5 w-3.5" />
                    CompositeFactory.create()
                  </span>
                  <div className="flex items-center gap-1.5">
                    {sortedAnalysis.calldata && (
                      <CopyButton value={sortedAnalysis.calldata} label="Calldata" />
                    )}
                    <CopyButton value={sortedAnalysis.castCmd} label="cast send" />
                  </div>
                </div>
                <pre className="max-h-24 overflow-auto font-mono-tab text-[10px] leading-relaxed text-[var(--fg-3)]">
                  {sortedAnalysis.castCmd}
                </pre>
              </div>

              {txHash && (
                <div className="mt-3 flex items-center justify-between rounded-lg border border-[var(--good)]/40 bg-[var(--good)]/10 px-3 py-2 text-xs text-[#86dbb0]">
                  <span>Deployed on Elysium!</span>
                  <a href={explorerTxUrl(txHash)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                    {shortAddress(txHash)} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
              {txError && (
                <div className="mt-3 rounded-lg border border-[var(--bad)]/40 bg-[var(--bad)]/10 px-3 py-2 text-xs text-[#f0958f]">
                  {txError}
                </div>
              )}

              <button
                type="button"
                disabled={
                  txBusy ||
                  sortedAnalysis.missingRewardTokens.length > 0 ||
                  sortedAnalysis.belowMinFloor ||
                  draftLegs.length === 0
                }
                onClick={handleDeploy}
                className="mt-4 w-full cursor-pointer rounded-full py-2.5 text-xs font-medium text-[#0a0a0a] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                style={{ background: 'var(--metal)' }}
              >
                {txBusy
                  ? 'Deploying…'
                  : walletAddress
                    ? 'Deploy Composite on Elysium'
                    : 'Connect Wallet to Deploy (or Copy Calldata)'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* TAB B: DeFi Collateral & Haircut Valuer */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--bg-1)] p-5 lg:col-span-5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--silver)]">
                Select Collateral Composite
              </label>
              <select
                value={colAddr}
                onChange={(e) => setColAddr(e.target.value)}
                className="w-full cursor-pointer rounded-lg border border-[var(--line-2)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--fg)] focus:outline-none"
              >
                {composites.map((c) => (
                  <option key={c.address} value={c.address}>
                    {c.symbol} — {c.name} ({formatUsd(c.value.usd)}/sh)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--silver)]">
                Posted Collateral Shares
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={colShares}
                onChange={(e) => setColShares(e.target.value)}
                className="w-full rounded-lg border border-[var(--line-2)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-xs text-[var(--fg)] focus:outline-none"
              />
            </div>

            {colSummary && collateral && (
              <div className="space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--fg-3)]">All-or-Nothing Oracle</span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono-tab font-medium ${
                      collateral.oraclePass ? 'text-[var(--good)]' : 'text-[var(--bad)]'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {collateral.oraclePass ? 'PASS' : 'REJECT'}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--fg-2)]">
                  {collateral.oracleReason}
                </p>

                <div className="border-t border-[var(--line)] pt-2.5">
                  <p className="text-[var(--fg-3)]">Weakest-Link Leg</p>
                  <p className="mt-0.5 font-mono-tab text-[var(--silver)]">
                    {collateral.weakestLeg?.symbol ?? '—'} (Base LTV {collateral.weakestLeg?.baseLtvPct ?? 0}%)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--fg-3)]">
                    {collateral.weakestLeg?.reason}
                  </p>
                </div>

                {collateral.penalties.length > 0 && (
                  <div className="space-y-1 border-t border-[var(--line)] pt-2.5 text-[11px] text-[var(--warn)]">
                    {collateral.penalties.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div
            className="rounded-2xl border border-[var(--line-2)] p-6 lg:col-span-7"
            style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
          >
            {colSummary && collateral ? (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/80 p-3.5">
                    <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">Max LTV</p>
                    <p className="mt-1 font-mono-tab text-2xl font-medium text-[var(--gold-2)]">
                      {collateral.maxLtvPct}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/80 p-3.5">
                    <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">Liq. Threshold</p>
                    <p className="mt-1 font-mono-tab text-2xl font-medium text-[var(--fg)]">
                      {collateral.liquidationThresholdPct}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/80 p-3.5">
                    <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">Haircut</p>
                    <p className="mt-1 font-mono-tab text-2xl font-medium text-[var(--silver)]">
                      {collateral.haircutPct}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/80 p-3.5">
                    <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">Borrow Limit</p>
                    <p className="mt-1 font-mono-tab text-xl font-medium text-[var(--good)]">
                      {formatUsd(maxBorrowUsd)}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-medium text-[var(--silver)]">
                    In-Kind Liquidation Exit Payout ({colSharesNum} {colSummary.symbol} shares ≈ {formatUsd(colTotalUsd)})
                  </p>
                  <p className="mb-3 text-[11px] text-[var(--fg-3)]">
                    Liquidators seize shares and call <code className="font-mono-tab text-[var(--silver)]">redeem()</code> directly — no secondary composite pool needed. Pool depth reference:{' '}
                    <span className="font-mono-tab text-[var(--silver)]">
                      {collateral.maxLiquidatableHype !== null ? formatHype(collateral.maxLiquidatableHype) : 'No pool'}
                    </span>
                    .
                  </p>

                  <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg)]">
                    <div className="divide-y divide-[var(--line)] text-xs">
                      {colSummary.legs.map((leg) => {
                        const legUsd = (colTotalUsd * leg.weightBps) / 10_000;
                        const detailLeg = colDetail?.recipe?.find(
                          (r) => r.address.toLowerCase() === leg.address.toLowerCase(),
                        );
                        return (
                          <div key={leg.address} className="flex items-center justify-between px-4 py-2.5">
                            <div>
                              <span className="font-medium text-[var(--fg)]">{leg.symbol}</span>
                              <span className="ml-2 text-[10px] uppercase text-[var(--fg-3)]">{leg.kind}</span>
                            </div>
                            <div className="text-right font-mono-tab">
                              <p className="text-[var(--silver)]">{formatUsd(legUsd)}</p>
                              <p className="text-[10px] text-[var(--fg-3)]">
                                {detailLeg
                                  ? `${formatTokenAmount(
                                      (BigInt(detailLeg.perShare) * BigInt(Math.round(colSharesNum * 1e6))) / 1_000_000n,
                                      detailLeg.decimals,
                                      4,
                                    )} ${leg.symbol}`
                                  : `${(leg.weightBps / 100).toFixed(1)}%`}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-[var(--fg-3)]">Select a composite to evaluate.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
