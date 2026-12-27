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

  // Reset per composite
  useEffect(() => {
    setSkippedIndices(new Set());
    setTxHash(null);
    setTxError(null);
    setSharesInput('1');
    setAutoFilledBalanceFor(null);
    setTab(initialTab);
  }, [summary.address, initialTab]);

  // Escape key closes drawer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Fetch API detail & holders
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

  // Fetch independent Elysium RPC verification & previewRedeem
  useEffect(() => {
    let active = true;
    setChainLoading(true);
    setChainError(null);

    verifyCompositeOnChain(summary.address, parsedSharesWei, activeWalletAddress, factoryAddress)
      .then((res) => {
        if (!active) return;
        setChainState(res);
        // Auto-fill real balance once per composite+wallet if > 0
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

  // Compute minOut[] matching contract's rising-address order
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
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/72 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Drawer panel */}
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[var(--line-2)] bg-[var(--bg)] shadow-2xl">
        {/* Header */}
        <div className="border-b border-[var(--line)] bg-[var(--bg-1)] px-5 pt-5 pb-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl text-[var(--fg)]">{summary.name}</h2>
                {summary.byMontra && <VerifiedBadge />}
                <span className="font-mono-tab text-xs text-[var(--fg-3)]">{summary.symbol}</span>
                <GradePill grade={audit.grade} />
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--fg-2)]">
                <span className="font-mono-tab text-[var(--silver)]">
                  {shortAddress(summary.address, 8, 6)}
                </span>
                <CopyButton value={summary.address} label="Address" />
                <a
                  href={explorerAddressUrl(summary.address)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--line-2)] bg-[var(--bg-2)] px-2 py-1 text-[var(--fg-2)] transition hover:text-[var(--fg)]"
                >
                  Explorer <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={montraCompositeUrl(summary.address)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--line-2)] bg-[var(--bg-2)] px-2 py-1 text-[var(--fg-2)] transition hover:text-[var(--fg)]"
                >
                  Montra <ArrowUpRight className="h-3 w-3" />
                </a>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] text-[var(--fg-2)] transition hover:text-[var(--fg)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Independent Elysium RPC Verification Strip */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck
                className={`h-3.5 w-3.5 ${
                  chainState?.isComposite ? 'text-[var(--good)]' : 'text-[var(--warn)]'
                }`}
              />
              {chainLoading && !chainState
                ? 'Verifying on Elysium RPC…'
                : chainError
                  ? 'RPC verify error'
                  : chainState?.isComposite
                    ? 'factory.isComposite = true'
                    : 'Not verified on factory'}
            </span>
            {chainState && (
              <>
                <span className="text-[var(--fg-3)]">
                  Supply{' '}
                  <span className="text-[var(--silver)]">
                    {formatTokenAmount(chainState.totalSupply, 18, 2)}
                  </span>
                </span>
                <span className="text-[var(--fg-3)]">
                  claimMask{' '}
                  <span className="text-[var(--gold-2)]">
                    {maskToBinary(chainState.claimMask, Math.max(1, chainState.assets.length))}
                  </span>
                </span>
                <span className="text-[var(--fg-3)]">
                  #{chainState.blockNumber.toLocaleString('en-US')}
                </span>
              </>
            )}
          </div>

          {/* Tabs */}
          <div className="mt-4 flex items-center gap-1">
            {(
              [
                { id: 'recipe', label: 'Recipe & Pools' },
                { id: 'exit', label: 'Unstoppable Exit & Harvest' },
                { id: 'holders', label: 'Holders & Nesting' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  tab === t.id
                    ? 'bg-[var(--bg-3)] text-[var(--fg)] shadow-[inset_0_0_0_1px_var(--line-2)]'
                    : 'text-[var(--fg-2)] hover:text-[var(--fg)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Flag summary strip */}
          {audit.flags.length > 0 && (
            <div className="mb-5 flex flex-wrap gap-1.5">
              {audit.flags.map((f) => (
                <FlagPill key={f.code} flag={f} />
              ))}
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-[var(--fg-3)]">
              Loading live recipe, pools, and holders…
            </div>
          ) : loadError ? (
            <div className="rounded-lg border border-[var(--bad)]/35 bg-[var(--bad)]/10 p-4 text-xs text-[#f0958f]">
              {loadError}
            </div>
          ) : tab === 'recipe' && detail ? (
            <div className="space-y-6">
              {/* Passive weight drift chart bar */}
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--silver)]">
                    Current Composition ({recipeSorted.length} fixed legs)
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono-tab text-[11px] text-[var(--fg-3)]">
                    {summary.launchUsd !== null && summary.launchUsd > 0 && (
                      <span>
                        Launch {formatUsd(summary.launchUsd)} →{' '}
                        <span className="text-[var(--silver)]">{formatUsd(summary.value.usd)}</span>
                        {summary.change30dPct !== null && (
                          <span
                            className={`ml-1 ${
                              summary.change30dPct >= 0 ? 'text-[var(--good)]' : 'text-[var(--bad)]'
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

              {/* Recursive Spectrum Look-Through (only for nested composites) */}
              {decomposition.isNested && (
                <div className="rounded-xl border border-[var(--gold)]/35 bg-[var(--gold)]/8 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--gold-2)]">
                      <Layers className="h-3.5 w-3.5" />
                      Nested Basket · Expanded across {decomposition.maxDepth} layers ({decomposition.leaves.length} leaf tokens)
                    </span>
                    {decomposition.overlaps.length > 0 && (
                      <span className="font-mono-tab text-[10px] text-[var(--gold)]">
                        {decomposition.overlaps.length} overlap{decomposition.overlaps.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono-tab text-[10px]">
                    {decomposition.leaves.map((leaf) => (
                      <span
                        key={leaf.address}
                        title={leaf.sources.map((s) => `${s.symbol}: ${(s.contributionBps / 100).toFixed(1)}%`).join(' + ')}
                        className={`rounded border px-2 py-0.5 ${
                          leaf.sources.length >= 2
                            ? 'border-[var(--gold)]/45 bg-[var(--bg)] text-[var(--gold-2)]'
                            : 'border-[var(--line-2)] bg-[var(--bg)]/80 text-[var(--silver)]'
                        }`}
                      >
                        {leaf.symbol} {(leaf.weightBps / 100).toFixed(1)}%
                        {leaf.sources.length >= 2 ? ` (×${leaf.sources.length})` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Compact Lending Collateral Summary */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg-1)] px-4 py-3 text-xs">
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--fg-3)]">
                    Lending Collateral Assessment
                  </p>
                  <p className="mt-0.5 text-[var(--fg-2)]">
                    Oracle{' '}
                    <span className={collateral.oraclePass ? 'font-mono-tab text-[var(--good)]' : 'font-mono-tab text-[var(--bad)]'}>
                      {collateral.oraclePass ? 'PASS' : 'REJECT'}
                    </span>
                    {collateral.weakestLeg && (
                      <span className="text-[var(--fg-3)]">
                        {' '}· Weakest: {collateral.weakestLeg.symbol}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-4 font-mono-tab">
                  <div className="text-right">
                    <p className="text-[10px] text-[var(--fg-3)]">Max LTV</p>
                    <p className="text-[var(--gold-2)]">{collateral.maxLtvPct}%</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-[var(--fg-3)]">Haircut</p>
                    <p className="text-[var(--silver)]">{collateral.haircutPct}%</p>
                  </div>
                </div>
              </div>

              {/* Recipe table */}
              <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg-1)]">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--line)] bg-[var(--bg-2)]/60 text-[10px] font-medium uppercase tracking-wider text-[var(--fg-3)]">
                        <th className="px-3.5 py-2.5"># · Asset</th>
                        <th className="px-3.5 py-2.5 text-right" title="Compares current weights against birth token amounts valued at current prices (shows reward/balance accrual shift)">
                          Weight (Reward Shift)
                        </th>
                        <th className="px-3.5 py-2.5 text-right">Per Share</th>
                        <th className="px-3.5 py-2.5">Zap Route</th>
                        <th className="px-3.5 py-2.5">Rewards</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {recipeSorted.map((leg) => {
                        const driftBps = leg.weightBps - leg.birthWeightBps;
                        const isStranded =
                          leg.rewards === 'stranded' ||
                          strandedSet.has(leg.address.toLowerCase());
                        const perShareGrew =
                          safeBigInt(leg.perShare) > safeBigInt(leg.birthPerShare);
                        const hops = leg.route?.hops ?? [];

                        return (
                          <tr key={leg.address}>
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-2">
                                <span className="font-mono-tab text-[10px] text-[var(--fg-3)]">
                                  {leg.position}
                                </span>
                                <div>
                                  <p className="font-medium text-[var(--fg)]">{leg.symbol}</p>
                                  <p className="font-mono-tab text-[10px] text-[var(--fg-3)]">
                                    {shortAddress(leg.address)}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono-tab">
                              <p className="text-[var(--fg)]">
                                {(leg.weightBps / 100).toFixed(2)}%
                              </p>
                              <p
                                className={`text-[10px] ${
                                  driftBps === 0
                                    ? 'text-[var(--fg-3)]'
                                    : driftBps > 0
                                      ? 'text-[var(--good)]'
                                      : 'text-[var(--bad)]'
                                }`}
                              >
                                {driftBps === 0
                                  ? 'base recipe'
                                  : `${driftBps > 0 ? '+' : ''}${(driftBps / 100).toFixed(2)}% bal`}
                              </p>
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono-tab">
                              <p className="text-[var(--silver)]">
                                {formatTokenAmount(leg.perShare, leg.decimals, 4)}
                              </p>
                              {perShareGrew && (
                                <p className="text-[10px] text-[var(--gold)]">↑ accrued</p>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 text-[11px] text-[var(--fg-2)]">
                              {leg.kind === 'wrapped' ? (
                                <span className="text-[var(--silver)]">Wrap HYPE</span>
                              ) : hops.length === 0 ? (
                                <span className="text-[var(--warn)]">In-kind only</span>
                              ) : (
                                <span className="font-mono-tab text-[10px]">
                                  {hops.map((h) => formatRouteHop(h)).join(' → ')}
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5">
                              {isStranded ? (
                                <span className="inline-flex items-center gap-1 rounded border border-[var(--bad)]/40 bg-[var(--bad)]/12 px-1.5 py-0.5 text-[10px] text-[#f0958f]">
                                  <AlertTriangle className="h-3 w-3" />
                                  Stranded
                                </span>
                              ) : leg.claims ? (
                                <span className="inline-flex items-center gap-1 rounded border border-[var(--good)]/35 bg-[var(--good)]/10 px-1.5 py-0.5 text-[10px] text-[#86dbb0]">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Collected
                                </span>
                              ) : (
                                <span className="text-[10px] text-[var(--fg-3)]">None</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Multi-pool audit */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--fg-2)]">
                    Secondary Uniswap v4 Pools ({detail.pools.length})
                  </h3>
                  {detail.pools.length > 1 && (
                    <span className="text-[11px] text-[var(--warn)]">
                      Inspect fee tiers before swapping
                    </span>
                  )}
                </div>

                {detail.pools.length === 0 ? (
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-1)] p-4 text-xs text-[var(--fg-3)]">
                    No secondary pool exists yet. Use primary mint/redeem or Zap (if supported).
                  </div>
                ) : (
                  <div className="space-y-2">
                    {detail.pools.map((pool) => {
                      const depth = weiToNumber(pool.depthHype, 18);
                      const highFee = pool.fee !== 8388608 && pool.fee >= 30_000;
                      const isEmpty = depth === 0;
                      return (
                        <div
                          key={pool.poolId}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                            pool.main
                              ? 'border-[var(--silver)]/35 bg-[var(--bg-2)]'
                              : highFee || isEmpty
                                ? 'border-[var(--bad)]/30 bg-[var(--bad)]/5'
                                : 'border-[var(--line)] bg-[var(--bg-1)]'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-tab font-medium text-[var(--fg)]">
                                Fee {formatFeeTier(pool.fee)}
                              </span>
                              {pool.main && (
                                <span className="rounded-full border border-[var(--good)]/40 bg-[var(--good)]/10 px-2 py-0.5 text-[10px] font-medium text-[#86dbb0]">
                                  Main Pool
                                </span>
                              )}
                              {!pool.main && (highFee || isEmpty) && (
                                <span className="rounded-full border border-[var(--bad)]/40 bg-[var(--bad)]/10 px-2 py-0.5 text-[10px] font-medium text-[#f0958f]">
                                  {isEmpty ? 'Empty / Decoy' : 'High Fee'}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 font-mono-tab text-[10px] text-[var(--fg-3)]">
                              ID {shortAddress(pool.poolId, 10, 6)} · {pool.swaps} swaps
                            </p>
                          </div>

                          <div className="text-right font-mono-tab">
                            <p className="text-[var(--fg)]">
                              {pool.price ? formatHype(Number(pool.price)) : '—'}
                            </p>
                            <p className="text-[10px] text-[var(--fg-3)]">
                              Depth {formatHype(depth)} · Vol {formatHype(weiToNumber(pool.volumeHype, 18), { suffix: false })}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Lifetime primary/zap stats */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: 'Mints', val: String(detail.totals.mints ?? 0) },
                  { label: 'Redeems', val: String(detail.totals.redeems ?? 0) },
                  { label: 'Zap Buys', val: String(detail.totals.zapBuys ?? 0) },
                  {
                    label: 'Zap HYPE In',
                    val: formatHype(weiToNumber(detail.totals.zapHypeIn, 18), { suffix: false }),
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg-1)] p-3"
                  >
                    <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">
                      {stat.label}
                    </p>
                    <p className="mt-1 font-mono-tab text-sm font-medium text-[var(--silver)]">
                      {stat.val}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'exit' ? (
            <div className="space-y-6">
              {/* Transaction feedback banner */}
              {txHash && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--good)]/40 bg-[var(--good)]/10 p-3.5 text-xs text-[#86dbb0]">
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
                <div className="rounded-xl border border-[var(--bad)]/40 bg-[var(--bad)]/10 p-3.5 text-xs text-[#f0958f]">
                  {txError}
                </div>
              )}

              {/* Permissionless harvest() */}
              <div
                className="rounded-xl border border-[var(--line-2)] p-4"
                style={{ backgroundImage: 'var(--sheen-soft)', backgroundColor: 'var(--bg-1)' }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-medium text-[var(--fg)]">
                      <Sparkles className="h-4 w-4 text-[var(--gold)]" />
                      Permissionless Reward Harvest
                    </div>
                    <p className="mt-1 max-w-md text-xs text-[var(--fg-2)]">
                      Anyone can call{' '}
                      <code className="font-mono-tab text-[var(--silver)]">
                        harvest({claimMaskBigInt.toString()})
                      </code>{' '}
                      to pull pending Montra launch-token holder rewards into this composite, raising
                      every share&apos;s balance.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleHarvest}
                    disabled={txBusy !== null || claimMaskBigInt === 0n}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--gold)]/45 bg-[var(--gold)]/15 px-3.5 py-1.5 text-xs font-medium text-[var(--gold-2)] transition hover:bg-[var(--gold)]/25 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {txBusy === 'harvest'
                      ? 'Sending…'
                      : claimMaskBigInt === 0n
                        ? 'No Claim Legs'
                        : walletAddress
                          ? 'Call harvest()'
                          : 'Connect to Harvest'}
                  </button>
                </div>

                {summary.rewardsInside.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {summary.rewardsInside.map((r) => (
                      <span
                        key={r.address}
                        className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-mono-tab text-[11px] text-[var(--silver)]"
                      >
                        {r.symbol}: {formatTokenAmount(r.perShare, r.decimals, 5)} / sh ({formatUsd(r.usd)})
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <CopyButton value={harvestCalldata} label="Copy harvest calldata" />
                  <CopyButton value={castHarvestCmd} label="Copy cast command" />
                </div>
              </div>

              {/* Unstoppable skipMask Emergency Exit */}
              <div
                className="rounded-xl border border-[var(--line-2)] p-4"
                style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium text-[var(--fg)]">
                      Unstoppable In-Kind Exit (<code>skipMask</code>)
                    </h3>
                    <p className="mt-1 text-xs text-[var(--fg-2)]">
                      Redeeming cannot be paused. If an underlying ERC-20 ever freezes, toggle{' '}
                      <strong>Skip</strong> on that leg to leave it behind and withdraw every other
                      asset directly from chain.
                    </p>
                  </div>
                  <span className="rounded border border-[var(--line-2)] bg-[var(--bg)] px-2 py-1 font-mono-tab text-[10px] text-[var(--gold-2)]">
                    skipMask = {maskToBinary(skipMaskBigInt, Math.max(1, recipeSorted.length))} ({skipMaskBigInt.toString()})
                  </span>
                </div>

                {/* Amount + slippage */}
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--fg-2)]">
                      <span>Shares to redeem</span>
                      <span className="font-mono-tab text-[var(--fg-3)]">
                        {activeWalletAddress
                          ? `${isWatchMode ? 'Watching' : 'Bal'}: ${userBalanceNum.toFixed(4)}`
                          : 'Simulation mode'}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={sharesInput}
                      onChange={(e) => setSharesInput(e.target.value)}
                      className="w-full rounded-lg border border-[var(--line-2)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-xs text-[var(--fg)] focus:border-[var(--silver)]/50 focus:outline-none"
                    />
                    {activeWalletAddress && userBalanceWei > 0n && (
                      <div className="mt-1.5 flex gap-1.5">
                        {[25, 50, 100].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => {
                              const part = (userBalanceWei * BigInt(pct)) / 100n;
                              setSharesInput(formatUnits(part, 18));
                            }}
                            className="cursor-pointer rounded border border-[var(--line)] bg-[var(--bg-2)] px-2 py-0.5 font-mono-tab text-[10px] text-[var(--fg-2)] hover:text-[var(--fg)]"
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="mb-1 text-[11px] text-[var(--fg-2)]">minOut slippage buffer</p>
                    <div className="flex gap-1.5">
                      {[0.5, 1, 2].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSlippagePct(s)}
                          className={`flex-1 cursor-pointer rounded-lg border py-2 font-mono-tab text-xs transition ${
                            slippagePct === s
                              ? 'border-[var(--silver)]/50 bg-[var(--bg-3)] text-[var(--fg)]'
                              : 'border-[var(--line)] bg-[var(--bg)] text-[var(--fg-2)] hover:text-[var(--fg)]'
                          }`}
                        >
                          {s}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Leg toggle list from live previewRedeem() */}
                <div className="mt-4 overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--bg)]">
                  <div className="divide-y divide-[var(--line)] text-xs">
                    {exitBreakdown.rows.map((row) => (
                      <label
                        key={row.leg.address}
                        className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 transition ${
                          row.skipped ? 'bg-[var(--bad)]/6 opacity-75' : 'hover:bg-[var(--bg-2)]/70'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={!row.skipped}
                            onChange={() => toggleSkip(row.idx)}
                            className="h-3.5 w-3.5 accent-[#e4e6ea]"
                          />
                          <div>
                            <p className="font-medium text-[var(--fg)]">
                              <span className="mr-1.5 font-mono-tab text-[10px] text-[var(--fg-3)]">
                                bit {row.idx}
                              </span>
                              <span className={row.skipped ? 'line-through text-[var(--bad)]' : ''}>
                                {row.leg.symbol}
                              </span>
                            </p>
                            <p className="font-mono-tab text-[10px] text-[var(--fg-3)]">
                              {row.skipped
                                ? 'Skipped (forfeited to remaining holders)'
                                : `minOut: ${formatTokenAmount(row.minOut, row.leg.decimals, 5)}`}
                            </p>
                          </div>
                        </div>
                        <div className="text-right font-mono-tab">
                          <p className={row.skipped ? 'line-through text-[var(--fg-3)]' : 'text-[var(--silver)]'}>
                            {formatTokenAmount(row.rawOut, row.leg.decimals, 5)}
                          </p>
                          <p className="text-[10px] text-[var(--fg-3)]">
                            {formatUsd(row.usdVal)}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Recovered vs Forfeited summary */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg)]/80 px-3.5 py-3 text-xs">
                  <div className="flex items-center gap-5 font-mono-tab">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">
                        Recovered
                      </p>
                      <p className="text-sm font-semibold text-[var(--good)]">
                        {formatUsd(exitBreakdown.recoveredUsd)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">
                        Forfeited
                      </p>
                      <p
                        className={`text-sm font-semibold ${
                          exitBreakdown.forfeitedUsd > 0
                            ? 'text-[var(--bad)]'
                            : 'text-[var(--fg-3)]'
                        }`}
                      >
                        {formatUsd(exitBreakdown.forfeitedUsd)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleRedeem}
                    disabled={txBusy !== null || (walletAddress !== null && !canExecuteRedeem)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium text-[#0a0a0a] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                    style={{ background: 'var(--metal)' }}
                  >
                    {txBusy === 'redeem'
                      ? 'Sending…'
                      : !walletAddress
                        ? 'Connect to Redeem'
                        : canExecuteRedeem
                          ? 'Execute Unstoppable redeem()'
                          : 'Insufficient Balance'}
                  </button>
                </div>

                {/* Raw calldata & Foundry cast snippet */}
                <div className="mt-4 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--fg-2)]">
                      <Terminal className="h-3.5 w-3.5" />
                      Site-independent recovery payload
                    </span>
                    <div className="flex items-center gap-1.5">
                      {redeemCalldata && (
                        <CopyButton value={redeemCalldata} label="Calldata" />
                      )}
                      <CopyButton value={castRedeemCmd} label="cast send" />
                    </div>
                  </div>
                  <pre className="overflow-x-auto font-mono-tab text-[10px] leading-relaxed text-[var(--fg-3)]">
                    {castRedeemCmd}
                  </pre>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Top holders */}
              <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg-1)]">
                <div className="border-b border-[var(--line)] bg-[var(--bg-2)]/60 px-4 py-2.5 text-[10px] font-medium uppercase tracking-wider text-[var(--fg-3)]">
                  Largest Holders ({holders.length} shown)
                </div>
                <div className="divide-y divide-[var(--line)] text-xs">
                  {holders.length === 0 ? (
                    <div className="p-6 text-center text-[var(--fg-3)]">No holder rows available.</div>
                  ) : (
                    holders.slice(0, 15).map((h) => (
                      <div key={h.address} className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <a
                              href={explorerAddressUrl(h.address)}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono-tab text-[var(--silver)] hover:underline"
                            >
                              {shortAddress(h.address, 8, 6)}
                            </a>
                            {h.label && (
                              <span className="rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-2 py-0.5 text-[10px] capitalize text-[var(--fg-2)]">
                                {h.label}
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 h-1 w-36 overflow-hidden rounded-full bg-[var(--bg-3)]">
                            <div
                              className="h-full bg-[var(--silver)]/80"
                              style={{ width: `${Math.min(100, Math.max(1, h.pct))}%` }}
                            />
                          </div>
                        </div>
                        <div className="text-right font-mono-tab">
                          <p className="text-[var(--fg)]">{h.pct.toFixed(2)}%</p>
                          <p className="text-[10px] text-[var(--fg-3)]">
                            {formatTokenAmount(h.balance, 18, 3)} sh
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Nested composites */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[var(--fg-2)]">
                  <Layers className="h-3.5 w-3.5" />
                  Composites Holding {summary.symbol} ({detail?.usedIn?.length ?? 0})
                </div>
                {!detail?.usedIn || detail.usedIn.length === 0 ? (
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-1)] p-4 text-xs text-[var(--fg-3)]">
                    No other composite currently holds {summary.symbol} inside its recipe.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {detail.usedIn.map((parent) => (
                      <button
                        key={parent.address}
                        type="button"
                        onClick={() => onSelectComposite(parent.address)}
                        className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg-1)] p-3 text-left text-xs transition hover:border-[var(--silver)]/40"
                      >
                        <div>
                          <p className="font-semibold text-[var(--fg)]">{parent.symbol}</p>
                          <p className="font-mono-tab text-[10px] text-[var(--fg-3)]">
                            {shortAddress(parent.address)}
                          </p>
                        </div>
                        <span className="text-[var(--silver)]">Open →</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
