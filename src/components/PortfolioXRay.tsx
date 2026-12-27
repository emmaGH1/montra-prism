import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Eye,
  Layers,
  Microscope,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { decomposeWalletPortfolio } from '../lib/analytics';
import { fetchWalletComposites } from '../lib/api';
import { isValidAddress, WATCH_PRESETS } from '../lib/elysium';
import {
  explorerAddressUrl,
  formatTokenAmount,
  formatUsd,
  shortAddress,
  weiToNumber,
} from '../lib/format';
import type {
  Address,
  CompositeAudit,
  CompositeSummary,
  WalletCompositesResponse,
} from '../lib/types';
import { CompositionBar, FlagPill, GradePill, VerifiedBadge } from './Icons';

interface PortfolioXRayProps {
  activeAddress: Address | null;
  isWatchMode: boolean;
  byAddress: Map<string, CompositeSummary>;
  audits: Map<string, CompositeAudit>;
  onSelectWallet: (address: Address) => void;
  onSimulateExit: (compositeAddress: Address) => void;
  onOpenXRay: (compositeAddress: Address) => void;
}

export function PortfolioXRay({
  activeAddress,
  isWatchMode,
  byAddress,
  audits,
  onSelectWallet,
  onSimulateExit,
  onOpenXRay,
}: PortfolioXRayProps) {
  const [data, setData] = useState<WalletCompositesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState(activeAddress ?? '');
  const [inputError, setInputError] = useState<string | null>(null);

  const effectiveAddress: Address = activeAddress ?? WATCH_PRESETS[0].address;

  useEffect(() => {
    setInput(effectiveAddress);
  }, [effectiveAddress]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchWalletComposites(effectiveAddress)
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load wallet composites');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [effectiveAddress]);

  const portfolio = useMemo(() => {
    if (!data?.held) return null;
    return decomposeWalletPortfolio(data.held, byAddress);
  }, [data?.held, byAddress]);

  const { meaningfulHeld, dustHeld } = useMemo(() => {
    const held = data?.held ?? [];
    if (!portfolio || portfolio.totalUsd < 1) {
      return { meaningfulHeld: held, dustHeld: [] };
    }
    const meaningful = [];
    const dust = [];
    for (const item of held) {
      const full = byAddress.get(item.composite.address.toLowerCase()) ?? item.composite;
      const valUsd =
        item.usd !== null
          ? item.usd
          : full.value.usd !== null
            ? weiToNumber(item.balance, 18) * full.value.usd
            : 0;
      if (valUsd >= 0.01) meaningful.push(item);
      else dust.push(item);
    }
    return { meaningfulHeld: meaningful, dustHeld: dust };
  }, [data?.held, portfolio, byAddress]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const t = input.trim();
    if (!isValidAddress(t)) {
      setInputError('Enter a valid 0x address.');
      return;
    }
    setInputError(null);
    onSelectWallet(t as Address);
  };

  return (
    <section className="space-y-6 pb-16 pt-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--fg-3)]">
            Portfolio Look-Through · Recursive X-Ray
          </p>
          <h1 className="font-display mt-1 text-3xl tracking-tight text-[var(--fg)] sm:text-4xl">
            Every basket held, <em className="italic text-[var(--silver)]">flattened.</em>
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--fg-2)]">
            Unpacks held and nested composite-of-composites into one unified leaf-token spectrum so
            you can spot hidden overlap, stranded yield, and real share-exit payouts without a wallet.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex w-full gap-2 lg:w-auto">
          <input
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (inputError) setInputError(null);
            }}
            placeholder="Inspect any 0x Elysium wallet…"
            className="min-w-0 flex-1 rounded-full border border-[var(--line-2)] bg-[var(--bg-1)] px-4 py-2 font-mono-tab text-xs text-[var(--fg)] placeholder:text-[var(--fg-3)] focus:border-[var(--silver)]/50 focus:outline-none lg:w-80"
          />
          <button
            type="submit"
            className="shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-medium text-[#0a0a0a] transition hover:brightness-105"
            style={{ background: 'var(--metal)' }}
          >
            Inspect
          </button>
        </form>
      </div>
      {inputError && <p className="-mt-4 text-xs text-[var(--bad)]">{inputError}</p>}

      {/* Preset switcher strip */}
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono-tab text-[11px] font-medium ${
            isWatchMode || !activeAddress
              ? 'border-[var(--gold)]/40 bg-[var(--gold)]/10 text-[var(--gold-2)]'
              : 'border-[var(--good)]/40 bg-[var(--good)]/10 text-[#86dbb0]'
          }`}
        >
          {isWatchMode || !activeAddress ? (
            <Eye className="h-3 w-3" />
          ) : (
            <Wallet className="h-3 w-3" />
          )}
          {isWatchMode || !activeAddress ? 'Watching' : 'Connected'} {shortAddress(effectiveAddress, 6, 4)}
        </span>

        {WATCH_PRESETS.map((preset) => {
          const active = preset.address.toLowerCase() === effectiveAddress.toLowerCase();
          return (
            <button
              key={preset.address}
              type="button"
              onClick={() => onSelectWallet(preset.address)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs transition ${
                active
                  ? 'border-[var(--silver)]/50 bg-[var(--bg-3)] text-[var(--fg)]'
                  : 'border-[var(--line)] bg-[var(--bg-1)] text-[var(--fg-2)] hover:border-[var(--line-2)] hover:text-[var(--fg)]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}

        <a
          href={explorerAddressUrl(effectiveAddress)}
          target="_blank"
          rel="noreferrer"
          className="ml-auto font-mono-tab text-[11px] text-[var(--fg-3)] hover:text-[var(--silver)]"
        >
          Explorer ↗
        </a>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-32 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--bg-1)]" />
          <div className="h-64 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--bg-1)]" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-[var(--bad)]/40 bg-[var(--bad)]/10 p-5 text-sm text-[#f0958f]">
          {error}
        </div>
      ) : portfolio ? (
        <>
          {/* Flush hairline KPI grid */}
          <div className="grid grid-cols-2 divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg-1)] sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
            <div className="p-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
                Composite Value
              </p>
              <p className="mt-1.5 font-mono-tab text-2xl font-medium text-[var(--fg)]">
                {formatUsd(portfolio.totalUsd)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
                Active Baskets
              </p>
              <p className="mt-1.5 font-mono-tab text-2xl font-medium text-[var(--silver)]">
                {portfolio.heldCount}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
                Unique Leaf Tokens
              </p>
              <p className="mt-1.5 font-mono-tab text-2xl font-medium text-[var(--silver)]">
                {portfolio.leaves.length}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
                Max Nesting Depth
              </p>
              <p className="mt-1.5 font-mono-tab text-2xl font-medium text-[var(--gold-2)]">
                {portfolio.maxDepth}L
              </p>
              <p className="text-[10px] text-[var(--fg-3)]">
                {portfolio.overlaps.length} overlap{portfolio.overlaps.length === 1 ? '' : 's'} found
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
                Baskets Created
              </p>
              <p className="mt-1.5 font-mono-tab text-2xl font-medium text-[var(--silver)]">
                {data?.created.length ?? 0}
              </p>
            </div>
          </div>

          {/* Unified Leaf-Token Spectrum */}
          <div
            className="rounded-2xl border border-[var(--line-2)] p-5 sm:p-6"
            style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--fg)]">
                  <Layers className="h-4 w-4 text-[var(--gold)]" />
                  <span>Unified Leaf-Token Spectrum</span>
                </div>
                <p className="mt-1 text-xs text-[var(--fg-2)]">
                  Combined effective exposure across all {portfolio.heldCount} held composites after recursively unpacking nested baskets.
                </p>
              </div>
              {portfolio.overlaps.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--gold)]/40 bg-[var(--gold)]/10 px-2.5 py-1 text-[11px] font-medium text-[var(--gold-2)]">
                  <Sparkles className="h-3 w-3" />
                  {portfolio.overlaps.length} overlapping token{portfolio.overlaps.length === 1 ? '' : 's'}
                </span>
              )}
            </div>

            {portfolio.leaves.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--fg-3)]">
                This address currently holds no Montra Composites.
              </p>
            ) : (
              <>
                <div className="mt-4">
                  <CompositionBar legs={portfolio.leaves} height={10} />
                </div>

                <div className="mt-5 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg)]/70">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--line)] bg-[var(--bg-2)]/60 text-[10px] font-medium uppercase tracking-wider text-[var(--fg-3)]">
                          <th className="px-4 py-2.5">Leaf Token</th>
                          <th className="px-4 py-2.5 text-right">Portfolio Share</th>
                          <th className="px-4 py-2.5 text-right">Est. USD Exposure</th>
                          <th className="px-4 py-2.5">Held Via (Sources)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--line)]">
                        {portfolio.leaves.map((leaf) => {
                          const isOverlap = leaf.sources.length >= 2;
                          return (
                            <tr key={leaf.address} className="hover:bg-[var(--bg-2)]/50">
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-[var(--fg)]">
                                    {leaf.symbol}
                                  </span>
                                  <span className="rounded bg-[var(--bg-3)] px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[var(--fg-3)]">
                                    {leaf.kind}
                                  </span>
                                  {isOverlap && (
                                    <span className="rounded-full border border-[var(--gold)]/35 bg-[var(--gold)]/10 px-1.5 py-0.5 text-[9px] font-medium text-[var(--gold-2)]">
                                      Overlap ×{leaf.sources.length}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono-tab text-[var(--silver)]">
                                {(leaf.weightBps / 100).toFixed(2)}%
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono-tab text-[var(--fg)]">
                                {formatUsd(leaf.usd)}
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="flex flex-wrap gap-1.5">
                                  {leaf.sources.map((src) => (
                                    <button
                                      key={src.address}
                                      type="button"
                                      onClick={() => onOpenXRay(src.address)}
                                      className="cursor-pointer rounded border border-[var(--line-2)] bg-[var(--bg-2)] px-2 py-0.5 font-mono-tab text-[10px] text-[var(--fg-2)] transition hover:border-[var(--silver)]/45 hover:text-[var(--fg)]"
                                    >
                                      {src.symbol} ({(src.contributionBps / 100).toFixed(1)}%)
                                    </button>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Alerts if holding stranded baskets */}
          {portfolio.strandedCount > 0 && (
            <div className="flex items-center gap-2.5 rounded-xl border border-[var(--bad)]/40 bg-[var(--bad)]/10 px-4 py-3 text-xs text-[#f0958f]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {portfolio.strandedCount} held basket{portfolio.strandedCount > 1 ? 's' : ''} contain
                permanently stranded reward legs. Inspect before adding more capital.
              </span>
            </div>
          )}

          {/* Held positions */}
          <div>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--fg-2)]">
              Held Positions ({meaningfulHeld.length})
            </h2>
            {!meaningfulHeld.length ? (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-1)] p-6 text-center text-xs text-[var(--fg-3)]">
                No composite balances held by this address.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {meaningfulHeld.map((item) => {
                  const full = byAddress.get(item.composite.address.toLowerCase()) ?? item.composite;
                  const audit = audits.get(full.address);
                  const shares = weiToNumber(item.balance, 18);
                  const valUsd =
                    item.usd !== null
                      ? item.usd
                      : full.value.usd !== null
                        ? shares * full.value.usd
                        : null;
                  return (
                    <div
                      key={full.address}
                      className="flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--bg-1)] p-4 transition hover:border-[var(--line-2)]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[var(--fg)]">{full.symbol}</span>
                            {full.byMontra && <VerifiedBadge />}
                            {audit && <GradePill grade={audit.grade} />}
                          </div>
                          <span className="font-mono-tab text-sm font-medium text-[var(--fg)]">
                            {formatUsd(valUsd)}
                          </span>
                        </div>
                        <p className="mt-1 font-mono-tab text-[11px] text-[var(--fg-3)]">
                          {formatTokenAmount(item.balance, 18, 4)} shares · {full.legs.length} legs
                        </p>
                        {audit && audit.flags.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1">
                            {audit.flags
                              .filter((f) => f.code !== 'verified')
                              .slice(0, 3)
                              .map((f) => (
                                <FlagPill key={f.code} flag={f} />
                              ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-end gap-2 border-t border-[var(--line)] pt-3">
                        <button
                          type="button"
                          onClick={() => onOpenXRay(full.address)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-3 py-1 text-[11px] text-[var(--silver)] hover:border-[var(--silver)]/45"
                        >
                          <Microscope className="h-3 w-3" />
                          X-Ray
                        </button>
                        <button
                          type="button"
                          onClick={() => onSimulateExit(full.address)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-[#0a0a0a] transition hover:brightness-105"
                          style={{ background: 'var(--metal)' }}
                        >
                          <span>Simulate Exit</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {dustHeld.length > 0 && (
              <p className="mt-3 text-[11px] text-[var(--fg-3)]">
                + {dustHeld.length} dust position{dustHeld.length === 1 ? '' : 's'} (&lt;$0.01) excluded from overlap analysis:{' '}
                <span className="font-mono-tab text-[var(--fg-2)]">
                  {dustHeld.map((d) => d.composite.symbol).join(', ')}
                </span>
              </p>
            )}
          </div>

          {/* Created Composites */}
          {data && data.created.length > 0 && (
            <div>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--fg-2)]">
                Created by This Address ({data.created.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {data.created.map((c) => {
                  const full = byAddress.get(c.address.toLowerCase()) ?? c;
                  const audit = audits.get(full.address);
                  return (
                    <button
                      key={full.address}
                      type="button"
                      onClick={() => onOpenXRay(full.address)}
                      className="cursor-pointer rounded-xl border border-[var(--line)] bg-[var(--bg-1)] p-3.5 text-left transition hover:border-[var(--silver)]/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tab text-xs font-semibold text-[var(--fg)]">
                          {full.symbol}
                        </span>
                        {audit && <GradePill grade={audit.grade} />}
                      </div>
                      <p className="mt-1 truncate text-[11px] text-[var(--fg-3)]">{full.name}</p>
                      <p className="mt-2 font-mono-tab text-xs text-[var(--silver)]">
                        {formatUsd(full.heldUsd, { compact: true })} · {full.holders} holders
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
