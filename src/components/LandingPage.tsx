import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Eye,
  FlaskConical,
  Layers,
  Microscope,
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
  onEnterDesk: (tab?: DeskTab) => void;
  onTryDemoWallet: (wallet: Address) => void;
  onInspectComposite: (address: Address) => void;
}

const RAY_COLORS = ['#e4e6ea', '#a9c4ff', '#e9b64a', '#5ec28f', '#5f8ff0', '#cbd5e1'];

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
    kicker: 'Nested Composite',
    headline: '2-layer basket unpacked to leaf tokens',
    summary:
      'Holds WHYPE alongside all four Montra house composites (BEDROCK, MEGACAP, COMPUTE, ELON). Prism recursively expands every layer to reveal overlapping exposure like EQSPCX and wNVDAx.',
  },
  {
    id: 'ELON',
    symbol: 'ELON',
    kicker: 'Live Arb Spread',
    headline: 'Pool price vs. NAV & HyperCore reference',
    summary:
      'Deepest house pool on Elysium. Prism checks whether the secondary premium actually clears both the 0.30% pool fee, the underlying leg swap routes, and real depth-based price impact.',
  },
  {
    id: 'HYPRATOP',
    symbol: 'HYPRATOP',
    kicker: 'Stranded Rewards',
    headline: '10 reward-bearing legs permanently unclaimable',
    summary:
      'Because immutable recipes omit claimMask bits if misconfigured at launch, Prism audits every composite upfront so you spot permanently stranded launch-token rewards before buying.',
  },
  {
    id: 'BEDROCK',
    symbol: 'BEDROCK',
    kicker: 'Decoy Pool Audit',
    headline: 'Verified core basket with empty extreme-fee pools',
    summary:
      'BEDROCK is Montra-verified, yet 3 Uniswap v4 pools exist under its pair — one real 0.30% main pool and two empty 5% / 89% fee pools. Prism surfaces every pool before you trade.',
  },
];

export function LandingPage({
  composites,
  byAddress,
  audits,
  totals,
  factoryState,
  onEnterDesk,
  onTryDemoWallet,
  onInspectComposite,
}: LandingPageProps) {
  const [activeShowcaseId, setActiveShowcaseId] = useState<string>('DWSR7');

  const stats = useMemo(() => {
    let stranded = 0;
    let nested = 0;
    let rewards = 0;
    let bestSpread: { sym: string; bps: number } | null = null;

    for (const c of composites) {
      const a = audits.get(c.address);
      if (c.stranded.length > 0) stranded += 1;
      if (a?.isNested) nested += 1;
      if (c.rewardsInside.length > 0) rewards += 1;
      if (a?.hasDeepPool && a.spreadBps !== null) {
        if (!bestSpread || Math.abs(a.spreadBps) > Math.abs(bestSpread.bps)) {
          bestSpread = { sym: c.symbol, bps: a.spreadBps };
        }
      }
    }
    return { stranded, nested, rewards, bestSpread };
  }, [composites, audits]);

  const showcaseItems = useMemo(() => {
    return SHOWCASES.map((spec) => {
      const found = composites.find((c) => c.symbol.toUpperCase() === spec.symbol.toUpperCase()) ?? null;
      return { spec, composite: found };
    });
  }, [composites]);

  const activeShowcase =
    showcaseItems.find((s) => s.spec.id === activeShowcaseId) ?? showcaseItems[0];

  const activeDecomp = useMemo(() => {
    if (!activeShowcase?.composite) return null;
    return decomposeCompositeRecursive(activeShowcase.composite, byAddress);
  }, [activeShowcase?.composite, byAddress]);

  const heroComposite = useMemo(() => {
    return (
      composites.find((c) => c.symbol === 'DWSR7') ??
      composites.find((c) => c.symbol === 'BEDROCK') ??
      composites[0] ??
      null
    );
  }, [composites]);

  const heroRays = useMemo(() => {
    if (!heroComposite) return [];
    const d = decomposeCompositeRecursive(heroComposite, byAddress);
    return d.leaves.slice(0, 5);
  }, [heroComposite, byAddress]);

  const demoWallet = WATCH_PRESETS[0].address; // Nested Vault (DWSR7)

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen text-[var(--fg)]">
      {/* Minimal Editorial Landing Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--bg)]/82 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path
                d="M16 4L27.5 25H4.5L16 4Z"
                stroke="#E4E6EA"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
              <path d="M16 4L21 25" stroke="#E9B64A" strokeWidth="1.3" opacity="0.9" />
              <path d="M11 19H24.2" stroke="#5F8FF0" strokeWidth="1.3" opacity="0.9" />
            </svg>
            <span className="font-display text-xl font-medium tracking-tight">prism</span>
            <span className="hidden text-[11px] uppercase tracking-[0.14em] text-[var(--fg-3)] sm:inline">
              montra composites
            </span>
          </div>

          <nav className="hidden items-center gap-6 text-xs text-[var(--fg-2)] md:flex">
            <button type="button" onClick={() => scrollTo('spectrum')} className="cursor-pointer transition hover:text-[var(--fg)]">
              Spectrum
            </button>
            <button type="button" onClick={() => scrollTo('capabilities')} className="cursor-pointer transition hover:text-[var(--fg)]">
              Capabilities
            </button>
            <button type="button" onClick={() => scrollTo('architecture')} className="cursor-pointer transition hover:text-[var(--fg)]">
              Trust Model
            </button>
            <a
              href="https://github.com/emmaGH1/montra-prism"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition hover:text-[var(--fg)]"
            >
              GitHub <ArrowUpRight className="h-3 w-3" />
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {factoryState && (
              <span className="hidden items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-1)] px-2.5 py-1 font-mono-tab text-[11px] text-[var(--fg-2)] sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--good)] shadow-[0_0_6px_rgba(94,194,143,0.75)]" />
                #{factoryState.blockNumber.toLocaleString('en-US')}
              </span>
            )}
            <button
              type="button"
              onClick={() => onEnterDesk('arb')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium text-[#0a0a0a] transition hover:brightness-105"
              style={{ background: 'var(--metal)' }}
            >
              <span>Launch Desk</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* HERO */}
        <section className="py-14 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-6">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--line-2)] bg-[var(--bg-1)] px-3 py-1 text-[11px] text-[var(--fg-2)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--gold)]" />
                <span>Live on Elysium · Chain 99901</span>
                <span className="text-[var(--fg-3)]">·</span>
                <a
                  href="https://composites.montramarkets.xyz/competition"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--silver)] hover:underline"
                >
                  Composites Competition
                </a>
              </div>

              <h1 className="font-display text-5xl leading-[1.03] tracking-tight text-[var(--fg)] sm:text-6xl lg:text-[66px]">
                Every composite,{' '}
                <em className="italic text-[var(--silver)]">decomposed.</em>
              </h1>

              <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-[var(--fg-2)] sm:text-base">
                The analytical desk for Montra Composites — executable pool-vs-NAV arbitrage,
                recursive basket look-through, full ecosystem risk auditing, and trustless{' '}
                <code className="rounded border border-[var(--line-2)] bg-[var(--bg-2)] px-1.5 py-0.5 font-mono-tab text-[13px] text-[var(--silver)]">
                  skipMask
                </code>{' '}
                exits. No wallet required to explore.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onEnterDesk('arb')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium text-[#0a0a0a] transition hover:brightness-105"
                  style={{ background: 'var(--metal)' }}
                >
                  <span>Enter the Desk</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onTryDemoWallet(demoWallet)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-5 py-2.5 text-sm font-medium text-[var(--silver)] transition hover:border-[var(--silver)]/45 hover:text-[var(--fg)]"
                >
                  <Eye className="h-4 w-4 text-[var(--gold)]" />
                  <span>Try Live Demo Wallet</span>
                </button>
              </div>
            </div>

            {/* Interactive Optical Prism Graphic */}
            <div className="lg:col-span-6">
              <div
                className="relative overflow-hidden rounded-2xl border border-[var(--line-2)] p-6"
                style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
              >
                <div className="mb-3 flex items-center justify-between text-[11px]">
                  <span className="font-mono-tab uppercase tracking-[0.14em] text-[var(--fg-3)]">
                    Live Optical Decomposition
                  </span>
                  {heroComposite && (
                    <span className="inline-flex items-center gap-1.5 font-mono-tab text-[var(--gold-2)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--gold)]" />
                      {heroComposite.symbol} → {heroRays.length || '…'} leaf rays
                    </span>
                  )}
                </div>

                <svg viewBox="0 0 520 260" className="h-auto w-full" aria-label="Composite light refraction diagram">
                  <defs>
                    <linearGradient id="prismGlass" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="rgba(255,255,255,0.16)" />
                      <stop offset="50%" stopColor="rgba(95,143,240,0.06)" />
                      <stop offset="100%" stopColor="rgba(233,182,74,0.10)" />
                    </linearGradient>
                    <linearGradient id="incomingBeam" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="rgba(228,230,234,0.08)" />
                      <stop offset="100%" stopColor="rgba(255,255,255,0.92)" />
                    </linearGradient>
                  </defs>

                  {/* Subtle horizontal grid rules */}
                  {[48, 96, 144, 192, 240].map((y) => (
                    <line key={y} x1="0" x2="520" y1={y} y2={y} stroke="#171717" strokeDasharray="2 4" />
                  ))}

                  {/* Incoming composite beam */}
                  <line
                    x1="12"
                    y1="142"
                    x2="178"
                    y2="132"
                    stroke="url(#incomingBeam)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className="prism-beam"
                  />
                  <rect x="14" y="102" width="110" height="24" rx="12" fill="#0d0d0d" stroke="#2c2c2c" />
                  <text
                    x="69"
                    y="118"
                    textAnchor="middle"
                    fill="#e4e6ea"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {heroComposite?.symbol ?? 'COMPOSITE'}
                  </text>
                  <text
                    x="69"
                    y="162"
                    textAnchor="middle"
                    fill="#6b7280"
                    fontSize="9.5"
                    fontFamily="Inter, sans-serif"
                  >
                    1 share · fixed recipe
                  </text>

                  {/* Refracted spectrum rays */}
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
                          strokeWidth="2.2"
                          strokeOpacity="0.82"
                          className="prism-beam"
                          style={{ animationDelay: `${i * 0.35}s` }}
                        />
                        <circle cx="378" cy={yOut} r="3" fill={color} />
                        <rect
                          x="388"
                          y={yOut - 13}
                          width="120"
                          height="26"
                          rx="6"
                          fill="#0c0c0c"
                          stroke="#262626"
                        />
                        <text
                          x="398"
                          y={yOut + 4}
                          fill="#f3f4f6"
                          fontSize="10.5"
                          fontFamily="JetBrains Mono, monospace"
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
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {(ray.weightBps / 100).toFixed(1)}%
                        </text>
                      </g>
                    );
                  })}

                  {/* Equilateral glass prism */}
                  <polygon
                    points="210,48 278,196 142,196"
                    fill="url(#prismGlass)"
                    stroke="#e4e6ea"
                    strokeOpacity="0.65"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  {/* Inner refraction edges */}
                  <line x1="178" y1="132" x2="234" y2="112" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1" />
                  <line x1="178" y1="132" x2="234" y2="132" stroke="#a9c4ff" strokeOpacity="0.4" strokeWidth="1" />
                  <line x1="178" y1="132" x2="234" y2="152" stroke="#e9b64a" strokeOpacity="0.45" strokeWidth="1" />
                  <text
                    x="210"
                    y="182"
                    textAnchor="middle"
                    fill="#a1a6b0"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                    letterSpacing="0.14em"
                  >
                    PRISM · RPC
                  </text>
                </svg>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-[11px] text-[var(--fg-3)]">
                  <span>Flattens composite-of-composites &amp; verifies live on-chain</span>
                  <button
                    type="button"
                    onClick={() => heroComposite && onInspectComposite(heroComposite.address)}
                    className="cursor-pointer font-mono-tab text-[var(--silver)] hover:underline"
                  >
                    Inspect {heroComposite?.symbol ?? 'DWSR7'} →
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom live telemetry strip */}
          <div className="mt-14 grid grid-cols-2 gap-3 border-t border-[var(--line)] pt-8 lg:grid-cols-4">
            <div>
              <p className="font-mono-tab text-2xl font-medium text-[var(--fg)]">
                {factoryState?.count ?? (totals.composites || '—')}
              </p>
              <p className="mt-1 text-xs text-[var(--fg-3)]">Factory-verified composites</p>
            </div>
            <div>
              <p className="font-mono-tab text-2xl font-medium text-[var(--fg)]">
                {totals.heldUsd ? formatUsd(totals.heldUsd, { compact: true }) : '—'}
              </p>
              <p className="mt-1 text-xs text-[var(--fg-3)]">Total value held across {totals.holders || '—'} wallets</p>
            </div>
            <div>
              <p className="font-mono-tab text-2xl font-medium text-[var(--gold-2)]">
                {stats.bestSpread ? `${stats.bestSpread.sym} ${formatBps(stats.bestSpread.bps)}` : '—'}
              </p>
              <p className="mt-1 text-xs text-[var(--fg-3)]">Widest deep-pool spread live</p>
            </div>
            <div>
              <p className="font-mono-tab text-2xl font-medium text-[var(--silver)]">
                {stats.stranded} stranded · {stats.nested} nested
              </p>
              <p className="mt-1 text-xs text-[var(--fg-3)]">Live ecosystem anomalies detected</p>
            </div>
          </div>
        </section>

        {/* INTERACTIVE SPECTRUM TEASER */}
        <section id="spectrum" className="scroll-mt-20 border-t border-[var(--line)] py-16 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--fg-3)]">
              Real Mainnet Diagnostics
            </p>
            <h2 className="font-display mt-2 text-3xl tracking-tight text-[var(--fg)] sm:text-4xl">
              What Prism catches on <em className="italic text-[var(--silver)]">live baskets.</em>
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-2.5 lg:col-span-5">
              {showcaseItems.map(({ spec, composite }) => {
                const selected = activeShowcase?.spec.id === spec.id;
                const audit = composite ? audits.get(composite.address) : null;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => setActiveShowcaseId(spec.id)}
                    className={`w-full cursor-pointer rounded-xl border p-4 text-left transition ${
                      selected
                        ? 'border-[var(--silver)]/45 bg-[var(--bg-2)]'
                        : 'border-[var(--line)] bg-[var(--bg-1)] hover:border-[var(--line-2)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tab text-sm font-semibold text-[var(--fg)]">
                          {spec.symbol}
                        </span>
                        {composite?.byMontra && <VerifiedBadge />}
                      </div>
                      <span className="rounded-full border border-[var(--line-2)] bg-[var(--bg)] px-2 py-0.5 text-[10px] text-[var(--gold-2)]">
                        {spec.kicker}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[var(--silver)]">{spec.headline}</p>
                    <div className="mt-2 flex items-center gap-3 font-mono-tab text-[11px] text-[var(--fg-3)]">
                      <span>{composite ? formatUsd(composite.heldUsd, { compact: true }) : '—'}</span>
                      {audit?.spreadBps !== null && audit?.spreadBps !== undefined && (
                        <span className="text-[var(--gold)]">{formatBps(audit.spreadBps)}</span>
                      )}
                      {audit && <GradePill grade={audit.grade} />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div
              className="flex flex-col justify-between rounded-2xl border border-[var(--line-2)] p-6 lg:col-span-7"
              style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
            >
              {activeShowcase && (
                <>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tab text-[11px] uppercase tracking-[0.12em] text-[var(--gold-2)]">
                        {activeShowcase.spec.kicker}
                      </span>
                      {activeShowcase.composite && audits.get(activeShowcase.composite.address) && (
                        <div className="flex flex-wrap gap-1.5">
                          {audits
                            .get(activeShowcase.composite.address)!
                            .flags.slice(0, 3)
                            .map((f) => (
                              <FlagPill key={f.code} flag={f} />
                            ))}
                        </div>
                      )}
                    </div>

                    <h3 className="font-display mt-3 text-3xl text-[var(--fg)]">
                      {activeShowcase.composite?.name ?? activeShowcase.spec.symbol}
                      <span className="ml-2 font-mono-tab text-sm text-[var(--fg-3)]">
                        {activeShowcase.spec.symbol}
                      </span>
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--fg-2)]">
                      {activeShowcase.spec.summary}
                    </p>

                    {activeShowcase.composite && (
                      <div className="mt-6 space-y-4">
                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--fg-3)]">
                            <span>
                              {activeDecomp?.isNested
                                ? `Flattened Leaf Spectrum (${activeDecomp.leaves.length} assets across ${activeDecomp.maxDepth} layers)`
                                : `Recipe Breakdown (${activeShowcase.composite.legs.length} fixed legs)`}
                            </span>
                            {activeDecomp && activeDecomp.overlaps.length > 0 && (
                              <span className="text-[var(--gold)]">
                                {activeDecomp.overlaps.length} overlapping legs
                              </span>
                            )}
                          </div>
                          <CompositionBar
                            legs={(activeDecomp?.leaves ?? activeShowcase.composite.legs).slice(0, 8)}
                            height={8}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {(activeDecomp?.leaves ?? activeShowcase.composite.legs)
                            .slice(0, 6)
                            .map((leaf) => (
                              <div
                                key={leaf.address}
                                className="rounded-lg border border-[var(--line)] bg-[var(--bg)]/80 px-3 py-2 font-mono-tab text-xs"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-medium text-[var(--fg)]">{leaf.symbol}</span>
                                  <span className="text-[var(--silver)]">
                                    {(leaf.weightBps / 100).toFixed(1)}%
                                  </span>
                                </div>
                              </div>
                            ))}
                        </div>

                        {activeShowcase.composite.stranded.length > 0 && (
                          <div className="flex items-center gap-2 rounded-lg border border-[var(--bad)]/35 bg-[var(--bad)]/10 px-3.5 py-2.5 text-xs text-[#f0958f]">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>
                              {activeShowcase.composite.stranded.length} underlying launch tokens have
                              permanently stranded holder rewards (`claimMask = 0`).
                            </span>
                          </div>
                        )}

                        {activeShowcase.composite.pool && (
                          <div className="grid grid-cols-3 gap-2.5 rounded-lg border border-[var(--line)] bg-[var(--bg)]/70 p-3 font-mono-tab text-xs">
                            <div>
                              <p className="text-[10px] text-[var(--fg-3)]">Pool Depth</p>
                              <p className="mt-0.5 text-[var(--fg)]">
                                {formatHype(weiToNumber(activeShowcase.composite.pool.depthHype, 18))}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[var(--fg-3)]">Pool vs NAV</p>
                              <p className="mt-0.5 text-[var(--gold-2)]">
                                {formatBps(audits.get(activeShowcase.composite.address)?.spreadBps)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[var(--fg-3)]">Holders</p>
                              <p className="mt-0.5 text-[var(--silver)]">{activeShowcase.composite.holders}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
                    <span className="font-mono-tab text-[11px] text-[var(--fg-3)]">
                      {activeShowcase.composite ? shortAddress(activeShowcase.composite.address, 8, 6) : 'Loading…'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        activeShowcase.composite
                          ? onInspectComposite(activeShowcase.composite.address)
                          : onEnterDesk('audit')
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-4 py-2 text-xs font-medium text-[var(--silver)] transition hover:border-[var(--silver)]/45 hover:text-[var(--fg)]"
                    >
                      <Microscope className="h-3.5 w-3.5" />
                      <span>Inspect Full X-Ray in Desk</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* CAPABILITIES */}
        <section id="capabilities" className="scroll-mt-20 border-t border-[var(--line)] py-16 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--fg-3)]">
              Four Integrated Workspaces
            </p>
            <h2 className="font-display mt-2 text-3xl tracking-tight text-[var(--fg)] sm:text-4xl">
              Built for arbitrageurs, builders, and holders.
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(
              [
                {
                  tab: 'arb' as DeskTab,
                  num: '01',
                  icon: TrendingUp,
                  title: 'Executable Arb & Drift Desk',
                  desc: 'Compare secondary pool prices against NAV and HyperCore reference prices. Models pool fees, leg route fees (handling 0x800000 dynamic flags), depth impact, optimal trade size, and live spread alerts.',
                },
                {
                  tab: 'portfolio' as DeskTab,
                  num: '02',
                  icon: Eye,
                  title: 'Walletless Portfolio Look-Through',
                  desc: 'Watch any Elysium address or pick a live mainnet preset without a browser wallet. Flattens every held and nested composite into one unified leaf-token spectrum with 1-click exit simulation.',
                },
                {
                  tab: 'audit' as DeskTab,
                  num: '03',
                  icon: ShieldCheck,
                  title: '60-Composite Safety Auditor',
                  desc: 'Search across legs, filter Nested / Stranded / Rewards / Name-Flagged baskets, inspect decoy empty high-fee pools, and follow the live primary and secondary on-chain event tape.',
                },
                {
                  tab: 'lab' as DeskTab,
                  num: '04',
                  icon: FlaskConical,
                  title: 'Basket Lab & Collateral Valuer',
                  desc: 'Design recipes with an automatic claimMask safety guard that catches missing reward tokens before deployment, export factory calldata, and assess lending LTV haircuts per Montra’s spec.',
                },
              ] as const
            ).map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.tab}
                  type="button"
                  onClick={() => onEnterDesk(card.tab)}
                  className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--bg-1)] p-6 text-left transition hover:border-[var(--silver)]/40 hover:bg-[var(--bg-2)]/70"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tab text-[11px] text-[var(--fg-3)]">
                        {card.num}
                      </span>
                      <Icon className="h-4 w-4 text-[var(--silver)] opacity-80 transition group-hover:text-[var(--gold-2)]" />
                    </div>
                    <h3 className="font-display mt-4 text-2xl text-[var(--fg)]">{card.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--fg-2)]">{card.desc}</p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-[var(--silver)] transition group-hover:translate-x-0.5">
                    Open workspace <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* TRUST & ARCHITECTURE */}
        <section id="architecture" className="scroll-mt-20 border-t border-[var(--line)] py-16 sm:py-20">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--fg-3)]">
                Trust &amp; Architecture
              </p>
              <h2 className="font-display mt-2 text-3xl tracking-tight text-[var(--fg)]">
                API for speed. <em className="italic text-[var(--silver)]">RPC for proof.</em>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--fg-2)]">
                Zero backend, zero API keys. Prism resolves{' '}
                <code className="font-mono-tab text-[var(--silver)]">compositeFactory</code> from
                Montra’s on-chain Registry and verifies{' '}
                <code className="font-mono-tab text-[var(--silver)]">isComposite()</code>,{' '}
                <code className="font-mono-tab text-[var(--silver)]">claimMask()</code>, and{' '}
                <code className="font-mono-tab text-[var(--silver)]">previewRedeem()</code> directly
                on Elysium RPC via <code className="font-mono-tab text-[var(--silver)]">viem</code>.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-7">
              {[
                {
                  icon: Layers,
                  label: 'Registry',
                  addr: ADDRESSES.registry,
                  note: 'Resolves factory key',
                },
                {
                  icon: ShieldCheck,
                  label: 'CompositeFactory',
                  addr: factoryState?.factoryAddress ?? ADDRESSES.compositeFactory,
                  note: factoryState ? `${factoryState.count} deployed` : 'Elysium 99901',
                },
                {
                  icon: ArrowUpRight,
                  label: 'CompositeZapV3',
                  addr: ADDRESSES.compositeZap,
                  note: 'Single-tx HYPE zap',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.label}
                    href={explorerAddressUrl(item.addr)}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl border border-[var(--line)] bg-[var(--bg-1)] p-4 transition hover:border-[var(--line-2)]"
                  >
                    <Icon className="h-4 w-4 text-[var(--silver)]" />
                    <p className="mt-3 text-xs font-medium text-[var(--fg)]">{item.label}</p>
                    <p className="mt-1 font-mono-tab text-[11px] text-[var(--gold-2)]">
                      {shortAddress(item.addr, 6, 4)}
                    </p>
                    <p className="mt-1 text-[10px] text-[var(--fg-3)]">{item.note}</p>
                  </a>
                );
              })}
            </div>
          </div>

          {/* Closing CTA Banner */}
          <div
            className="mt-16 flex flex-col items-start justify-between gap-6 rounded-2xl border border-[var(--line-2)] p-8 sm:flex-row sm:items-center sm:p-10"
            style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
          >
            <div>
              <h3 className="font-display text-3xl text-[var(--fg)] sm:text-4xl">
                Ready to inspect the spectrum?
              </h3>
              <p className="mt-2 text-sm text-[var(--fg-2)]">
                Open the live desk directly — or load a real mainnet wallet in one click.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onEnterDesk('arb')}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium text-[#0a0a0a] transition hover:brightness-105"
                style={{ background: 'var(--metal)' }}
              >
                <span>Launch Prism Desk</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="https://github.com/emmaGH1/montra-prism"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-5 py-2.5 text-sm font-medium text-[var(--silver)] transition hover:border-[var(--silver)]/45"
              >
                <span>View Source</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--bg-1)]/60">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 py-8 text-xs text-[var(--fg-3)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-display text-base text-[var(--silver)]">prism</span>
            <span>Open-source companion for Montra Composites on Elysium (99901)</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="https://composites.montramarkets.xyz" target="_blank" rel="noreferrer" className="hover:text-[var(--silver)]">
              Composites
            </a>
            <a href="https://composites.montramarkets.xyz/docs" target="_blank" rel="noreferrer" className="hover:text-[var(--silver)]">
              Docs
            </a>
            <a href="https://montramarkets.xyz/holidays" target="_blank" rel="noreferrer" className="hover:text-[var(--silver)]">
              Montra Holidays
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
