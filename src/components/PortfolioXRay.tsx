import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Eye, Layers, Microscope, Wallet } from 'lucide-react';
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
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Skeleton } from './ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';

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
    <section className="space-y-6 pt-6 pb-16">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Portfolio X-Ray</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Flatten held and nested composites into unified leaf-token exposure, overlap counts, and
          real share-exit values without connecting a wallet.
        </p>
      </div>

      {/* Wallet lookup form card */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label htmlFor="xray-wallet-input">Elysium wallet address</Label>
              <Input
                id="xray-wallet-input"
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="0x…"
                className="font-mono-tab text-xs"
              />
            </div>
            <Button type="submit" className="sm:w-auto">
              Inspect
            </Button>
          </form>
          {inputError && <p className="text-xs text-red-400">{inputError}</p>}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Badge
              variant={isWatchMode || !activeAddress ? 'warning' : 'success'}
              className="font-mono-tab"
            >
              {isWatchMode || !activeAddress ? (
                <Eye className="h-3 w-3" />
              ) : (
                <Wallet className="h-3 w-3" />
              )}
              {isWatchMode || !activeAddress ? 'Watching' : 'Connected'}{' '}
              {shortAddress(effectiveAddress, 6, 4)}
            </Badge>

            {WATCH_PRESETS.map((preset) => {
              const active = preset.address.toLowerCase() === effectiveAddress.toLowerCase();
              return (
                <Button
                  key={preset.address}
                  variant={active ? 'secondary' : 'outline'}
                  size="xs"
                  onClick={() => onSelectWallet(preset.address)}
                >
                  {preset.label}
                </Button>
              );
            })}

            <a
              href={explorerAddressUrl(effectiveAddress)}
              target="_blank"
              rel="noreferrer"
              className="ml-auto text-xs text-muted-foreground hover:text-foreground"
            >
              Explorer ↗
            </a>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="grid grid-cols-2 divide-y divide-border sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-2 p-4">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-7 w-20" />
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="space-y-2">
                <Skeleton className="h-4 w-52" />
                <Skeleton className="h-3.5 w-80 max-w-full" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <div className="space-y-2.5 pt-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-center justify-between gap-4 border-b border-border/60 pb-2.5 last:border-0">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="hidden h-5 w-36 sm:block" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <Card key={i} className="space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-4 w-16" />
                </div>
                <Skeleton className="h-3.5 w-44" />
                <div className="flex justify-end gap-2 border-t border-border pt-3">
                  <Skeleton className="h-7 w-16" />
                  <Skeleton className="h-7 w-24" />
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-400">
          {error}
        </div>
      ) : portfolio ? (
        <>
          {/* KPI strip */}
          <Card className="overflow-hidden">
            <div className="grid grid-cols-2 divide-y divide-border sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
              <div className="p-4">
                <p className="text-xs text-muted-foreground">Composite value</p>
                <p className="mt-1.5 font-mono-tab text-2xl font-semibold text-foreground">
                  {formatUsd(portfolio.totalUsd)}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-muted-foreground">Active baskets</p>
                <p className="mt-1.5 font-mono-tab text-2xl font-semibold text-foreground">
                  {portfolio.heldCount}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-muted-foreground">Unique leaf tokens</p>
                <p className="mt-1.5 font-mono-tab text-2xl font-semibold text-foreground">
                  {portfolio.leaves.length}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-muted-foreground">Max nesting depth</p>
                <p className="mt-1.5 font-mono-tab text-2xl font-semibold text-amber-400">
                  {portfolio.maxDepth}L
                </p>
                <p className="text-xs text-muted-foreground">
                  {portfolio.overlaps.length} overlap{portfolio.overlaps.length === 1 ? '' : 's'}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-muted-foreground">Baskets created</p>
                <p className="mt-1.5 font-mono-tab text-2xl font-semibold text-foreground">
                  {data?.created.length ?? 0}
                </p>
              </div>
            </div>
          </Card>

          {/* Flattened leaf exposure */}
          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Layers className="h-4 w-4 text-muted-foreground" />
                    <span>Unified leaf-token exposure</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Combined exposure across {portfolio.heldCount} active basket
                    {portfolio.heldCount === 1 ? '' : 's'} after recursively unpacking nested
                    composites.
                  </p>
                </div>
                {portfolio.overlaps.length > 0 && (
                  <Badge variant="warning">
                    {portfolio.overlaps.length} overlapping token
                    {portfolio.overlaps.length === 1 ? '' : 's'}
                  </Badge>
                )}
              </div>

              {portfolio.leaves.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  This address currently holds no Montra Composites.
                </p>
              ) : (
                <>
                  <CompositionBar legs={portfolio.leaves} height={8} />

                  <div className="overflow-hidden rounded-lg border border-border bg-background">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/40 hover:bg-muted/40">
                          <TableHead>Leaf token</TableHead>
                          <TableHead className="text-right">Portfolio share</TableHead>
                          <TableHead className="text-right">Est. USD exposure</TableHead>
                          <TableHead>Held via</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {portfolio.leaves.map((leaf) => {
                          const isOverlap = leaf.sources.length >= 2;
                          return (
                            <TableRow key={leaf.address}>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-foreground">
                                    {leaf.symbol}
                                  </span>
                                  <Badge
                                    variant="secondary"
                                    className="px-1.5 py-0 text-[10px] capitalize"
                                  >
                                    {leaf.kind}
                                  </Badge>
                                  {isOverlap && (
                                    <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                                      Overlap ×{leaf.sources.length}
                                    </Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-right font-mono-tab text-xs text-foreground">
                                {(leaf.weightBps / 100).toFixed(2)}%
                              </TableCell>
                              <TableCell className="text-right font-mono-tab text-xs text-foreground">
                                {formatUsd(leaf.usd)}
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-wrap gap-1.5">
                                  {leaf.sources.map((src) => (
                                    <Button
                                      key={src.address}
                                      variant="outline"
                                      size="xs"
                                      onClick={() => onOpenXRay(src.address)}
                                      className="h-6 px-2 font-mono-tab text-[11px]"
                                    >
                                      {src.symbol} ({(src.contributionBps / 100).toFixed(1)}%)
                                    </Button>
                                  ))}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {portfolio.strandedCount > 0 && (
            <div className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {portfolio.strandedCount} held basket{portfolio.strandedCount > 1 ? 's' : ''}{' '}
                contain permanently stranded reward legs.
              </span>
            </div>
          )}

          {/* Held positions */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">
              Held positions ({meaningfulHeld.length})
            </h2>
            {!meaningfulHeld.length ? (
              <Card className="p-6 text-center text-xs text-muted-foreground">
                No composite balances held by this address.
              </Card>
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
                    <Card key={full.address} className="justify-between p-4">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-foreground">
                              {full.symbol}
                            </span>
                            {full.byMontra && <VerifiedBadge />}
                            {audit && <GradePill grade={audit.grade} />}
                          </div>
                          <span className="font-mono-tab text-sm font-medium text-foreground">
                            {formatUsd(valUsd)}
                          </span>
                        </div>
                        <p className="mt-1 font-mono-tab text-xs text-muted-foreground">
                          {formatTokenAmount(item.balance, 18, 4)} shares · {full.legs.length} legs
                        </p>
                        {audit && audit.flags.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {audit.flags
                              .filter((f) => f.code !== 'verified')
                              .slice(0, 3)
                              .map((f) => (
                                <FlagPill key={f.code} flag={f} />
                              ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-end gap-2 border-t border-border pt-3">
                        <Button variant="outline" size="xs" onClick={() => onOpenXRay(full.address)}>
                          <Microscope className="h-3 w-3" />
                          X-Ray
                        </Button>
                        <Button size="xs" onClick={() => onSimulateExit(full.address)}>
                          Simulate exit
                          <ArrowRight className="h-3 w-3" />
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
            {dustHeld.length > 0 && (
              <p className="text-xs text-muted-foreground">
                + {dustHeld.length} dust position{dustHeld.length === 1 ? '' : 's'} (&lt;$0.01)
                excluded from overlap analysis:{' '}
                <span className="font-mono-tab text-foreground">
                  {dustHeld.map((d) => d.composite.symbol).join(', ')}
                </span>
              </p>
            )}
          </div>

          {/* Created composites */}
          {data && data.created.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                Created by this address ({data.created.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {data.created.map((c) => {
                  const full = byAddress.get(c.address.toLowerCase()) ?? c;
                  const audit = audits.get(full.address);
                  return (
                    <Card
                      key={full.address}
                      className="cursor-pointer p-3.5 transition-colors hover:border-zinc-700 hover:bg-secondary/40"
                      onClick={() => onOpenXRay(full.address)}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tab text-xs font-semibold text-foreground">
                          {full.symbol}
                        </span>
                        {audit && <GradePill grade={audit.grade} />}
                      </div>
                      <p className="mt-1 truncate text-xs text-muted-foreground">{full.name}</p>
                      <p className="mt-2 font-mono-tab text-xs text-foreground">
                        {formatUsd(full.heldUsd, { compact: true })} · {full.holders} holders
                      </p>
                    </Card>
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
