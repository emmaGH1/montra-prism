import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  Eye,
  FlaskConical,
  Minus,
  Play,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { decomposeCompositeRecursive } from '../lib/analytics';
import { ADDRESSES, WATCH_PRESETS } from '../lib/elysium';
import {
  explorerAddressUrl,
  formatBps,
  formatHype,
  formatUsd,
  montraCompositeUrl,
  shortAddress,
  weiToNumber,
} from '../lib/format';
import type {
  Address,
  CompositeAudit,
  CompositeSummary,
  DeskTab,
  OnChainFactoryState,
} from '../lib/types';
import { CompositionBar, FlagPill, GradePill, VerifiedBadge } from './Icons';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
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

interface LandingPageProps {
  composites: CompositeSummary[];
  byAddress: Map<string, CompositeSummary>;
  audits: Map<string, CompositeAudit>;
  totals: {
    composites: number;
    priced: number;
    heldUsd: number;
    holders: number;
  };
  factoryState: OnChainFactoryState | null;
  loading?: boolean;
  onEnterDesk: (tab?: DeskTab) => void;
  onStartTour: () => void;
  onTryDemoWallet: (wallet: Address) => void;
  onInspectComposite: (address: Address) => void;
}

const RAY_COLORS = ['#fafafa', '#93c5fd', '#fbbf24', '#34d399', '#60a5fa', '#a1a1aa'];

interface ShowcaseSpec {
  id: string;
  symbol: string;
  kicker: string;
  headline: string;
  summary: string;
}

const SHOWCASES: ShowcaseSpec[] = [
  {
    id: 'DWSR7',
    symbol: 'DWSR7',
    kicker: 'Nested vault',
    headline: 'Dowser’s 2-layer basket unpacked to leaf tokens',
    summary:
      'Holds WHYPE alongside all four Montra house baskets (BEDROCK, MEGACAP, COMPUTE, ELON). Prism recursively expands every layer so hidden overlaps like EQSPCX and wNVDAx are immediately visible.',
  },
  {
    id: 'ELON',
    symbol: 'ELON',
    kicker: 'Arb spread',
    headline: 'Secondary premium vs. executable fee hurdle',
    summary:
      'Deepest composite pool on Elysium. Prism tests whether the live pool spread clears the 0.30% pool fee, underlying leg swap routes, and depth-anchored price impact at any trade size.',
  },
  {
    id: 'HYPRATOP',
    symbol: 'HYPRATOP',
    kicker: 'Stranded yield',
    headline: '10 reward-bearing legs permanently unclaimable',
    summary:
      'Recipes are immutable. When a creator omits claimMask bits at launch, accrued Montra launch-token rewards can never be harvested. Prism flags every affected basket upfront.',
  },
  {
    id: 'BEDROCK',
    symbol: 'BEDROCK',
    kicker: 'Decoy pools',
    headline: 'Verified basket with empty 5% & 89% fee pools',
    summary:
      'Even verified baskets can accumulate empty high-fee pools under the same pair. Prism surfaces every Uniswap v4 pool so traders and routers never hit the wrong pool.',
  },
];

const COMPARISON_ROWS = [
  {
    capability: 'Nested composite-of-composites',
    flat: 'Opaque ticker (e.g. DWSR7)',
    prism: 'Recursively flattened to leaf weights & overlap counts',
  },
  {
    capability: 'Arbitrage spread calculation',
    flat: 'Raw pool vs. NAV headline bps',
    prism: 'Net P&L after pool fee, leg routes (0x800000) & depth impact',
  },
  {
    capability: 'Unclaimable launch rewards',
    flat: 'Easy to miss until after purchase',
    prism: 'Stranded filter + pre-flight claimMask guard before deploy',
  },
  {
    capability: 'Secondary pool safety',
    flat: 'Shows main pool only',
    prism: 'Lists every pool, flagging empty 5% / 89% fee decoys',
  },
  {
    capability: 'Frozen ERC-20 emergency exit',
    flat: 'Manual calldata construction',
    prism: 'Live RPC previewRedeem + skipMask toggles + cast send',
  },
  {
    capability: 'Lending collateral valuation',
    flat: 'Not available',
    prism: 'All-or-nothing oracle check, leveraged LTV & haircut model',
  },
];

export function LandingPage({
  composites,
  byAddress,
  audits,
  totals,
  factoryState,
  loading = false,
  onEnterDesk,
  onStartTour,
  onTryDemoWallet,
  onInspectComposite,
}: LandingPageProps) {
  const [activeShowcaseId, setActiveShowcaseId] = useState<string>('DWSR7');

  const stats = useMemo(() => {
    let stranded = 0;
    let nested = 0;
    let bestSpread: { sym: string; bps: number } | null = null;

    for (const c of composites) {
      const a = audits.get(c.address);
      if (c.stranded.length > 0) stranded += 1;
      if (a?.isNested) nested += 1;
      if (a?.hasDeepPool && a.spreadBps !== null) {
        if (!bestSpread || Math.abs(a.spreadBps) > Math.abs(bestSpread.bps)) {
          bestSpread = { sym: c.symbol, bps: a.spreadBps };
        }
      }
    }
    return { stranded, nested, bestSpread };
  }, [composites, audits]);

  const showcaseItems = useMemo(
    () =>
      SHOWCASES.map((spec) => ({
        spec,
        composite:
          composites.find((c) => c.symbol.toUpperCase() === spec.symbol.toUpperCase()) ?? null,
      })),
    [composites],
  );

  const activeShowcase =
    showcaseItems.find((s) => s.spec.id === activeShowcaseId) ?? showcaseItems[0];

  const activeDecomp = useMemo(
    () =>
      activeShowcase?.composite
        ? decomposeCompositeRecursive(activeShowcase.composite, byAddress)
        : null,
    [activeShowcase?.composite, byAddress],
  );

  const heroComposite = useMemo(
    () =>
      composites.find((c) => c.symbol === 'DWSR7') ??
      composites.find((c) => c.symbol === 'BEDROCK') ??
      composites[0] ??
      null,
    [composites],
  );

  const heroInfo = useMemo(() => {
    if (!heroComposite) return { rays: [], totalLeaves: 0 };
    const leaves = decomposeCompositeRecursive(heroComposite, byAddress).leaves;
    return { rays: leaves.slice(0, 5), totalLeaves: leaves.length };
  }, [heroComposite, byAddress]);
  const heroRays = heroInfo.rays;

  const demoWallet = WATCH_PRESETS[0].address;
  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top navigation */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path
                d="M16 4L27.5 25H4.5L16 4Z"
                stroke="#FAFAFA"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path d="M16 4L21 25" stroke="#F59E0B" strokeWidth="1.35" opacity="0.9" />
              <path d="M11 19H24.2" stroke="#60A5FA" strokeWidth="1.35" opacity="0.9" />
            </svg>
            <span className="text-[15px] font-semibold tracking-tight">prism</span>
          </div>

          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <button
              type="button"
              onClick={() => scrollTo('proof')}
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              Proof
            </button>
            <button
              type="button"
              onClick={() => scrollTo('compare')}
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              Comparison
            </button>
            <button
              type="button"
              onClick={() => scrollTo('workspaces')}
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              Workspaces
            </button>
            <button
              type="button"
              onClick={() => scrollTo('trust')}
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              Trust model
            </button>
            <a
              href="https://github.com/emmaGH1/montra-prism"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            >
              GitHub <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </nav>

          <Button size="sm" onClick={() => onEnterDesk('arb')}>
            Open Desk
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Hero */}
        <section className="pt-14 pb-16 sm:pt-20 sm:pb-20">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <h1 className="text-4xl leading-[1.06] font-semibold tracking-[-0.035em] text-foreground sm:text-5xl lg:text-[56px]">
                Every composite, decomposed.
              </h1>

              <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-muted-foreground sm:text-base">
                A Montra Composite is one token holding a fixed basket of other tokens on Elysium.
                Prism opens every basket up so you can verify whether pool trades beat minting
                after fees, flatten nested baskets into true leaf exposure, audit contract risks,
                and redeem directly from chain.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button size="lg" onClick={() => onEnterDesk('arb')}>
                  Launch Desk
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="lg" onClick={onStartTour}>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Guided Walkthrough
                </Button>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => onTryDemoWallet(demoWallet)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
                >
                  <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                  Try live demo wallet (DWSR7)
                </button>
                <a
                  href="https://composites.montramarkets.xyz"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
                >
                  Montra Composites <ArrowUpRight className="h-3 w-3" />
                </a>
              </div>
            </div>

            {/* Optical prism decomposition card */}
            <div className="lg:col-span-6">
              <Card className="overflow-hidden p-5">
                <div className="mb-3 flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {heroComposite?.symbol ?? 'DWSR7'} decomposition
                  </span>
                  <span className="text-muted-foreground">
                    {heroInfo.totalLeaves > 5
                      ? `Top 5 of ${heroInfo.totalLeaves} leaf tokens`
                      : `${heroInfo.totalLeaves || 5} leaf tokens`}
                  </span>
                </div>

                <svg
                  viewBox="0 0 520 260"
                  className="h-auto w-full rounded-lg bg-background p-2"
                  aria-label="Composite decomposition diagram"
                >
                  {[48, 96, 144, 192, 240].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      x2="520"
                      y1={y}
                      y2={y}
                      stroke="#18181b"
                      strokeDasharray="2 4"
                    />
                  ))}

                  <line
                    x1="12"
                    y1="142"
                    x2="178"
                    y2="132"
                    stroke="#fafafa"
                    strokeOpacity="0.88"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <rect
                    x="14"
                    y="102"
                    width="110"
                    height="24"
                    rx="6"
                    fill="#111114"
                    stroke="#27272a"
                  />
                  <text
                    x="69"
                    y="118"
                    textAnchor="middle"
                    fill="#fafafa"
                    fontSize="11"
                    fontFamily="Geist Mono, monospace"
                    fontWeight="500"
                  >
                    {heroComposite?.symbol ?? 'DWSR7'}
                  </text>
                  <text
                    x="69"
                    y="162"
                    textAnchor="middle"
                    fill="#71717a"
                    fontSize="10"
                    fontFamily="Geist, sans-serif"
                  >
                    1 share · 2 layers
                  </text>

                  {(heroRays.length > 0
                    ? heroRays
                    : [
                        { symbol: 'WHYPE', weightBps: 6070 },
                        { symbol: 'EQSPCX', weightBps: 800 },
                        { symbol: 'wNVDAx', weightBps: 620 },
                        { symbol: 'KNTQ', weightBps: 280 },
                        { symbol: 'MONTRA', weightBps: 160 },
                      ]
                  ).map((ray, i) => {
                    const yOut = 48 + i * 42;
                    const yPrism = 112 + i * 10;
                    const color = RAY_COLORS[i % RAY_COLORS.length];
                    return (
                      <g key={ray.symbol}>
                        <line
                          x1="234"
                          y1={yPrism}
                          x2="378"
                          y2={yOut}
                          stroke={color}
                          strokeWidth="1.75"
                          strokeOpacity="0.85"
                        />
                        <circle cx="378" cy={yOut} r="2.75" fill={color} />
                        <rect
                          x="388"
                          y={yOut - 13}
                          width="120"
                          height="26"
                          rx="6"
                          fill="#111114"
                          stroke="#27272a"
                        />
                        <text
                          x="398"
                          y={yOut + 4}
                          fill="#fafafa"
                          fontSize="10.5"
                          fontFamily="Geist Mono, monospace"
                          fontWeight="500"
                        >
                          {ray.symbol.slice(0, 7)}
                        </text>
                        <text
                          x="498"
                          y={yOut + 4}
                          textAnchor="end"
                          fill={color}
                          fontSize="10.5"
                          fontFamily="Geist Mono, monospace"
                        >
                          {(ray.weightBps / 100).toFixed(1)}%
                        </text>
                      </g>
                    );
                  })}

                  <polygon
                    points="210,48 278,196 142,196"
                    fill="#111114"
                    fillOpacity="0.7"
                    stroke="#a1a1aa"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <line x1="178" y1="132" x2="234" y2="112" stroke="#fafafa" strokeOpacity="0.4" strokeWidth="1" />
                  <line x1="178" y1="132" x2="234" y2="132" stroke="#93c5fd" strokeOpacity="0.45" strokeWidth="1" />
                  <line x1="178" y1="132" x2="234" y2="152" stroke="#fbbf24" strokeOpacity="0.5" strokeWidth="1" />
                  <text
                    x="210"
                    y="182"
                    textAnchor="middle"
                    fill="#a1a1aa"
                    fontSize="9.5"
                    fontFamily="Geist Mono, monospace"
                  >
                    Prism
                  </text>
                </svg>

                <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                  <span>Flattens nested baskets from live contract state</span>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => heroComposite && onInspectComposite(heroComposite.address)}
                  >
                    Inspect {heroComposite?.symbol ?? 'DWSR7'}
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* Live metrics strip */}
        <Card className="overflow-hidden">
          <div className="grid grid-cols-2 divide-y divide-border sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            <div className="p-5">
              <p className="text-xs text-muted-foreground">Active composites</p>
              {loading && composites.length === 0 ? (
                <Skeleton className="mt-2 h-7 w-16" />
              ) : (
                <p className="mt-1.5 font-mono-tab text-2xl font-semibold tracking-tight text-foreground">
                  {factoryState?.count ?? (totals.composites || '—')}
                </p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">Verified on factory</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-muted-foreground">Total held</p>
              {loading && composites.length === 0 ? (
                <Skeleton className="mt-2 h-7 w-24" />
              ) : (
                <p className="mt-1.5 font-mono-tab text-2xl font-semibold tracking-tight text-foreground">
                  {totals.heldUsd ? formatUsd(totals.heldUsd, { compact: true }) : '—'}
                </p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                Across {totals.holders || '—'} wallets
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-muted-foreground">Widest deep spread</p>
              {loading && composites.length === 0 ? (
                <Skeleton className="mt-2 h-7 w-20" />
              ) : (
                <p className="mt-1.5 font-mono-tab text-2xl font-semibold tracking-tight text-amber-400">
                  {stats.bestSpread ? formatBps(stats.bestSpread.bps) : '—'}
                </p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                {stats.bestSpread ? `${stats.bestSpread.sym} vs NAV` : 'Deep pool spread'}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-muted-foreground">Nested / Stranded</p>
              {loading && composites.length === 0 ? (
                <Skeleton className="mt-2 h-7 w-20" />
              ) : (
                <p className="mt-1.5 font-mono-tab text-2xl font-semibold tracking-tight text-foreground">
                  {stats.nested} / {stats.stranded}
                </p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">Flagged across catalog</p>
            </div>
          </div>
        </Card>

        {/* Live on-chain proof */}
        <section id="proof" className="scroll-mt-20 py-20">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Live on-chain proof
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Every anomaly surfaced by Prism comes directly from live Elysium contracts.
              </p>
            </div>

            <Tabs value={activeShowcaseId} onValueChange={setActiveShowcaseId}>
              <TabsList>
                {showcaseItems.map(({ spec }) => (
                  <TabsTrigger key={spec.id} value={spec.id}>
                    {spec.symbol}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          <Card className="mt-6">
            <CardContent className="p-6 sm:p-8">
              {activeShowcase && (
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                  <div className="flex flex-col justify-between lg:col-span-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{activeShowcase.spec.kicker}</Badge>
                        {activeShowcase.composite && audits.get(activeShowcase.composite.address) && (
                          <GradePill grade={audits.get(activeShowcase.composite.address)!.grade} />
                        )}
                      </div>
                      <h3 className="mt-3 flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
                        {activeShowcase.composite?.name ?? activeShowcase.spec.symbol}
                        {activeShowcase.composite?.byMontra && <VerifiedBadge />}
                      </h3>
                      <p className="mt-1 font-mono-tab text-xs text-muted-foreground">
                        {activeShowcase.spec.symbol} · {activeShowcase.spec.headline}
                      </p>
                      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                        {activeShowcase.spec.summary}
                      </p>
                      {activeShowcase.composite && audits.get(activeShowcase.composite.address) && (
                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {audits
                            .get(activeShowcase.composite.address)!
                            .flags.slice(0, 4)
                            .map((f) => (
                              <FlagPill key={f.code} flag={f} />
                            ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <Button
                        size="sm"
                        onClick={() =>
                          activeShowcase.composite
                            ? onInspectComposite(activeShowcase.composite.address)
                            : onEnterDesk('audit')
                        }
                      >
                        Open X-Ray
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                      {activeShowcase.composite && (
                        <Button variant="outline" size="sm" asChild>
                          <a
                            href={montraCompositeUrl(activeShowcase.composite.address)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {shortAddress(activeShowcase.composite.address, 6, 4)}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-5 lg:col-span-7">
                    {activeShowcase.composite ? (
                      <>
                        <div>
                          <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                            <span>
                              {activeDecomp?.isNested
                                ? `Flattened exposure (${activeDecomp.leaves.length} assets across ${activeDecomp.maxDepth} layers)`
                                : `Fixed recipe (${activeShowcase.composite.legs.length} legs)`}
                            </span>
                            {activeDecomp && activeDecomp.overlaps.length > 0 && (
                              <span className="font-medium text-amber-400">
                                {activeDecomp.overlaps.length} overlap
                                {activeDecomp.overlaps.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          <CompositionBar
                            legs={(activeDecomp?.leaves ?? activeShowcase.composite.legs).slice(0, 8)}
                            height={7}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                          {(activeDecomp?.leaves ?? activeShowcase.composite.legs)
                            .slice(0, 6)
                            .map((leaf) => (
                              <div
                                key={leaf.address}
                                className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono-tab"
                              >
                                <span className="text-foreground">{leaf.symbol}</span>
                                <span className="text-muted-foreground">
                                  {(leaf.weightBps / 100).toFixed(1)}%
                                </span>
                              </div>
                            ))}
                        </div>

                        {activeShowcase.composite.stranded.length > 0 && (
                          <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>
                              {activeShowcase.composite.stranded.length} launch tokens have
                              permanently stranded holder rewards.
                            </span>
                          </div>
                        )}

                        {activeShowcase.composite.pool && (
                          <>
                            <Separator />
                            <div className="grid grid-cols-3 gap-4 text-xs">
                              <div>
                                <p className="text-muted-foreground">Pool depth</p>
                                <p className="mt-1 font-mono-tab text-sm font-medium text-foreground">
                                  {formatHype(weiToNumber(activeShowcase.composite.pool.depthHype, 18))}
                                </p>
                              </div>
                              <div>
                                <p className="text-muted-foreground">Spread vs NAV</p>
                                <p className="mt-1 font-mono-tab text-sm font-medium text-amber-400">
                                  {formatBps(audits.get(activeShowcase.composite.address)?.spreadBps)}
                                </p>
                              </div>
                              <div>
                                <p className="text-muted-foreground">Holders</p>
                                <p className="mt-1 font-mono-tab text-sm font-medium text-foreground">
                                  {activeShowcase.composite.holders}
                                </p>
                              </div>
                            </div>
                          </>
                        )}
                      </>
                    ) : (
                      <div className="space-y-5">
                        <div className="space-y-2">
                          <Skeleton className="h-3.5 w-48" />
                          <Skeleton className="h-2 w-full rounded-full" />
                        </div>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                          {Array.from({ length: 6 }).map((_, i) => (
                            <Skeleton key={i} className="h-9 w-full rounded-lg" />
                          ))}
                        </div>
                        <Separator />
                        <div className="grid grid-cols-3 gap-4">
                          {Array.from({ length: 3 }).map((_, i) => (
                            <div key={i} className="space-y-1.5">
                              <Skeleton className="h-3 w-16" />
                              <Skeleton className="h-5 w-20" />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <Separator />

        {/* Comparison */}
        <section id="compare" className="scroll-mt-20 py-20">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Why Prism
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Built around composite contract mechanics rather than flat token tickers.
          </p>

          <Card className="mt-6 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="w-[30%] px-5">Capability</TableHead>
                  <TableHead className="w-[32%] px-5">Standard view</TableHead>
                  <TableHead className="px-5 text-foreground">Prism</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {COMPARISON_ROWS.map((row) => (
                  <TableRow key={row.capability}>
                    <TableCell className="px-5 py-3.5 text-sm font-medium text-foreground">
                      {row.capability}
                    </TableCell>
                    <TableCell className="px-5 py-3.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-2">
                        <Minus className="h-3.5 w-3.5 shrink-0 opacity-60" />
                        <span>{row.flat}</span>
                      </span>
                    </TableCell>
                    <TableCell className="px-5 py-3.5 text-xs text-foreground">
                      <span className="inline-flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{row.prism}</span>
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </section>

        <Separator />

        {/* Workspaces */}
        <section id="workspaces" className="scroll-mt-20 py-20">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Workspaces
          </h2>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
            Six focused tools sharing live contract state, a sidebar layout, and global{' '}
            <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono-tab text-[11px] text-foreground">
              ⌘K
            </kbd>{' '}
            search.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                {
                  tab: 'arb' as DeskTab,
                  icon: TrendingUp,
                  title: 'Arb & Drift',
                  desc: 'Fee-adjusted spreads, HyperCore reference, optimal size solver, spread alerts, and drift charts.',
                },
                {
                  tab: 'activity' as DeskTab,
                  icon: ArrowRight,
                  title: 'Activity Tape',
                  desc: 'Live feed of primary mints, redeems, single-tx zaps, and secondary swaps across pools.',
                },
                {
                  tab: 'portfolio' as DeskTab,
                  icon: Eye,
                  title: 'Portfolio X-Ray',
                  desc: 'Read-only Watch Mode with mainnet presets. Flattens nested baskets into leaf-token exposure.',
                },
                {
                  tab: 'audit' as DeskTab,
                  icon: ShieldCheck,
                  title: 'Safety Auditor',
                  desc: 'Screen every basket for nested layers, stranded rewards, name flags, and decoy fee pools.',
                },
                {
                  tab: 'lab' as DeskTab,
                  icon: FlaskConical,
                  title: 'Basket Lab',
                  desc: 'Pre-flight claimMask guard, MIN_UNITS floor calculator, and factory calldata export.',
                },
                {
                  tab: 'collateral' as DeskTab,
                  icon: Check,
                  title: 'Collateral Valuer',
                  desc: 'All-or-nothing oracle check, leveraged asset caps, and weakest-link lending LTV haircuts.',
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <Card
                  key={item.tab}
                  className="group cursor-pointer p-5 transition-colors hover:border-zinc-700 hover:bg-secondary/40"
                  onClick={() => onEnterDesk(item.tab)}
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-foreground">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {item.desc}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-foreground">
                    Open view
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Card>
              );
            })}
          </div>
        </section>

        <Separator />

        {/* Trust model */}
        <section id="trust" className="scroll-mt-20 py-20">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Trust model
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Zero backend and zero API keys. Factory membership (
                <code className="font-mono-tab text-foreground">isComposite</code>),{' '}
                <code className="font-mono-tab text-foreground">claimMask</code>, balances, and{' '}
                <code className="font-mono-tab text-foreground">previewRedeem</code> are read live
                from Elysium RPC via <code className="font-mono-tab text-foreground">viem</code>.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:col-span-7">
              {[
                {
                  label: 'Registry',
                  addr: ADDRESSES.registry,
                  note: 'Resolves compositeFactory via padded bytes32 key',
                },
                {
                  label: 'CompositeFactory',
                  addr: factoryState?.factoryAddress ?? ADDRESSES.compositeFactory,
                  note: factoryState
                    ? `${factoryState.count} composites deployed`
                    : 'Elysium chain 99901',
                },
                {
                  label: 'CompositeZapV3',
                  addr: ADDRESSES.compositeZap,
                  note: 'Single-tx HYPE to basket zap router',
                },
              ].map((c) => (
                <a
                  key={c.label}
                  href={explorerAddressUrl(c.addr)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-4 text-xs transition-colors hover:border-zinc-700 hover:bg-secondary/40"
                >
                  <div>
                    <p className="text-sm font-medium text-foreground">{c.label}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{c.note}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono-tab text-foreground">
                    {shortAddress(c.addr, 8, 6)}
                    <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </span>
                </a>
              ))}
            </div>
          </div>

          <Card className="mt-14 p-8 sm:p-10">
            <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                  Explore live Elysium data
                </h3>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  Walk through real Dowser, ELON, HYPRATOP, BEDROCK, and Basket Lab data with no
                  wallet required.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Button onClick={onStartTour}>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Guided Walkthrough
                </Button>
                <Button variant="outline" onClick={() => onEnterDesk('arb')}>
                  Open Desk
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </Card>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-foreground">prism</span>
            <span>Elysium mainnet (99901)</span>
            {factoryState && <span>· Block #{factoryState.blockNumber.toLocaleString('en-US')}</span>}
          </div>
          <div className="flex items-center gap-5">
            <a
              href="https://github.com/emmaGH1/montra-prism"
              target="_blank"
              rel="noreferrer"
              className="hover:text-foreground"
            >
              GitHub
            </a>
            <a
              href="https://composites.montramarkets.xyz/docs"
              target="_blank"
              rel="noreferrer"
              className="hover:text-foreground"
            >
              Docs
            </a>
            <a
              href="https://montramarkets.xyz/holidays"
              target="_blank"
              rel="noreferrer"
              className="hover:text-foreground"
            >
              Montra Holidays
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
