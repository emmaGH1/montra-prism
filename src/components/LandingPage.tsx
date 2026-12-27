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
  onStartTour: () => void;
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
    kicker: 'Nested Vault',
    headline: 'Dowser’s 2-layer basket unpacked to leaf tokens',
    summary:
      'Holds WHYPE alongside all four Montra house baskets (BEDROCK, MEGACAP, COMPUTE, ELON). Prism recursively expands every layer so hidden overlaps like EQSPCX and wNVDAx are immediately visible.',
  },
  {
    id: 'ELON',
    symbol: 'ELON',
    kicker: 'Arb Spread',
    headline: 'Secondary premium vs. executable fee hurdle',
    summary:
      'Deepest composite pool on Elysium. Prism tests whether the live pool spread clears the 0.30% pool fee, underlying leg swap routes, and depth-anchored price impact at any trade size.',
  },
  {
    id: 'HYPRATOP',
    symbol: 'HYPRATOP',
    kicker: 'Stranded Yield',
    headline: '10 reward-bearing legs permanently unclaimable',
    summary:
      'Recipes are immutable. When a creator omits claimMask bits at launch, accrued Montra launch-token rewards can never be harvested. Prism flags every affected basket upfront.',
  },
  {
    id: 'BEDROCK',
    symbol: 'BEDROCK',
    kicker: 'Decoy Pools',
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
        composite: composites.find((c) => c.symbol.toUpperCase() === spec.symbol.toUpperCase()) ?? null,
      })),
    [composites],
  );

  const activeShowcase =
    showcaseItems.find((s) => s.spec.id === activeShowcaseId) ?? showcaseItems[0];

  const activeDecomp = useMemo(
    () => (activeShowcase?.composite ? decomposeCompositeRecursive(activeShowcase.composite, byAddress) : null),
    [activeShowcase?.composite, byAddress],
  );

  const heroComposite = useMemo(
    () => composites.find((c) => c.symbol === 'DWSR7') ?? composites.find((c) => c.symbol === 'BEDROCK') ?? composites[0] ?? null,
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
    <div className="min-h-screen text-[var(--fg)]">
      {/* Calm editorial header */}
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--bg)]/84 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <svg width="21" height="21" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path d="M16 4L27.5 25H4.5L16 4Z" stroke="#E4E6EA" strokeWidth="1.7" strokeLinejoin="round" />
              <path d="M16 4L21 25" stroke="#E9B64A" strokeWidth="1.3" opacity="0.9" />
              <path d="M11 19H24.2" stroke="#5F8FF0" strokeWidth="1.3" opacity="0.9" />
            </svg>
            <span className="font-display text-xl font-medium tracking-tight">prism</span>
          </div>

          <nav className="hidden items-center gap-7 text-xs text-[var(--fg-2)] md:flex">
            <button type="button" onClick={() => scrollTo('proof')} className="cursor-pointer transition hover:text-[var(--fg)]">
              Mainnet proof
            </button>
            <button type="button" onClick={() => scrollTo('compare')} className="cursor-pointer transition hover:text-[var(--fg)]">
              Comparison
            </button>
            <button type="button" onClick={() => scrollTo('workspaces')} className="cursor-pointer transition hover:text-[var(--fg)]">
              Workspaces
            </button>
            <button type="button" onClick={() => scrollTo('trust')} className="cursor-pointer transition hover:text-[var(--fg)]">
              Trust model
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
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* HERO */}
        <section className="pt-16 pb-16 sm:pt-24 sm:pb-20">
          <div className="grid grid-cols-1 items-center gap-14 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="mb-5 inline-flex items-center gap-2 font-mono-tab text-[11px] uppercase tracking-[0.14em] text-[var(--fg-3)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--good)] shadow-[0_0_6px_rgba(94,194,143,0.75)]" />
                <span>Elysium Mainnet · 99901</span>
                {factoryState && <span>· #{factoryState.blockNumber.toLocaleString('en-US')}</span>}
              </p>

              <h1 className="font-display text-5xl leading-[1.03] tracking-tight text-[var(--fg)] sm:text-6xl lg:text-[64px]">
                Every composite, <em className="italic text-[var(--silver)]">decomposed.</em>
              </h1>

              <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-[var(--fg-2)] sm:text-base">
                A Montra Composite is one token holding a fixed basket of other tokens on Elysium.
                Prism opens every basket up — verify whether pool trades beat minting after fees,
                unpack nested baskets into true leaf exposure, audit contract risks, and exit
                directly from chain.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onEnterDesk('arb')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium text-[#0a0a0a] transition hover:brightness-105"
                  style={{ background: 'var(--metal)' }}
                >
                  <span>Launch Desk</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onStartTour}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--gold)]/40 bg-[var(--gold)]/10 px-5 py-2.5 text-sm font-medium text-[var(--gold-2)] transition hover:bg-[var(--gold)]/18"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Guided Walkthrough</span>
                </button>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--fg-3)]">
                <button
                  type="button"
                  onClick={() => onTryDemoWallet(demoWallet)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--silver)] underline decoration-[var(--line-2)] underline-offset-4 transition hover:decoration-[var(--silver)]"
                >
                  <Eye className="h-3.5 w-3.5 text-[var(--gold)]" />
                  Try live demo wallet (DWSR7)
                </button>
                <a
                  href="https://composites.montramarkets.xyz"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 transition hover:text-[var(--silver)]"
                >
                  Montra Composites <ArrowUpRight className="h-3 w-3" />
                </a>
              </div>
            </div>

            {/* Clean optical prism refraction panel */}
            <div className="lg:col-span-6">
              <div
                className="overflow-hidden rounded-2xl border border-[var(--line-2)] p-6"
                style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
              >
                <div className="mb-3 flex items-center justify-between font-mono-tab text-[10px] uppercase tracking-[0.14em] text-[var(--fg-3)]">
                  <span>Live refraction</span>
                  <span className="text-[var(--gold-2)]">
                    {heroComposite?.symbol ?? 'DWSR7'} →{' '}
                    {heroInfo.totalLeaves > 5
                      ? `TOP 5 OF ${heroInfo.totalLeaves} LEAVES`
                      : `${heroInfo.totalLeaves || 5} LEAF TOKENS`}
                  </span>
                </div>

                <svg viewBox="0 0 520 260" className="h-auto w-full" aria-label="Composite light refraction diagram">
                  <defs>
                    <linearGradient id="prismGlassV3" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="rgba(255,255,255,0.16)" />
                      <stop offset="50%" stopColor="rgba(95,143,240,0.06)" />
                      <stop offset="100%" stopColor="rgba(233,182,74,0.10)" />
                    </linearGradient>
                    <linearGradient id="incomingBeamV3" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="rgba(228,230,234,0.08)" />
                      <stop offset="100%" stopColor="rgba(255,255,255,0.92)" />
                    </linearGradient>
                  </defs>

                  {[48, 96, 144, 192, 240].map((y) => (
                    <line key={y} x1="0" x2="520" y1={y} y2={y} stroke="#161616" strokeDasharray="2 4" />
                  ))}

                  <line x1="12" y1="142" x2="178" y2="132" stroke="url(#incomingBeamV3)" strokeWidth="4" strokeLinecap="round" className="prism-beam" />
                  <rect x="14" y="102" width="110" height="24" rx="12" fill="#0d0d0d" stroke="#2c2c2c" />
                  <text x="69" y="118" textAnchor="middle" fill="#e4e6ea" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                    {heroComposite?.symbol ?? 'DWSR7'}
                  </text>
                  <text x="69" y="162" textAnchor="middle" fill="#6b7280" fontSize="9.5" fontFamily="Inter, sans-serif">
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
                        <line x1="234" y1={yPrism} x2="378" y2={yOut} stroke={color} strokeWidth="2.1" strokeOpacity="0.82" className="prism-beam" style={{ animationDelay: `${i * 0.35}s` }} />
                        <circle cx="378" cy={yOut} r="3" fill={color} />
                        <rect x="388" y={yOut - 13} width="120" height="26" rx="6" fill="#0c0c0c" stroke="#262626" />
                        <text x="398" y={yOut + 4} fill="#f3f4f6" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="500">
                          {ray.symbol.slice(0, 7)}
                        </text>
                        <text x="498" y={yOut + 4} textAnchor="end" fill={color} fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                          {(ray.weightBps / 100).toFixed(1)}%
                        </text>
                      </g>
                    );
                  })}

                  <polygon points="210,48 278,196 142,196" fill="url(#prismGlassV3)" stroke="#e4e6ea" strokeOpacity="0.65" strokeWidth="1.5" strokeLinejoin="round" />
                  <line x1="178" y1="132" x2="234" y2="112" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1" />
                  <line x1="178" y1="132" x2="234" y2="132" stroke="#a9c4ff" strokeOpacity="0.4" strokeWidth="1" />
                  <line x1="178" y1="132" x2="234" y2="152" stroke="#e9b64a" strokeOpacity="0.45" strokeWidth="1" />
                  <text x="210" y="182" textAnchor="middle" fill="#a1a6b0" fontSize="9" fontFamily="JetBrains Mono, monospace" letterSpacing="0.14em">
                    PRISM · RPC
                  </text>
                </svg>

                <div className="mt-3 flex items-center justify-between border-t border-[var(--line)] pt-3 text-[11px] text-[var(--fg-3)]">
                  <span>Flattens nested baskets · live from chain</span>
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
        </section>

        {/* Flush hairline telemetry bar (Dowser / Montra inspired) */}
        <section aria-label="Live ecosystem telemetry" className="border-y border-[var(--line)]">
          <div className="grid grid-cols-2 divide-y divide-[var(--line)] sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            <div className="py-7 pr-6 lg:px-6 lg:first:pl-0">
              <p className="font-mono-tab text-3xl font-medium tracking-tight text-[var(--fg)]">
                {factoryState?.count ?? (totals.composites || '—')}
              </p>
              <p className="mt-1.5 text-xs text-[var(--fg-3)]">Composites verified on factory</p>
            </div>
            <div className="py-7 pl-6 lg:px-6">
              <p className="font-mono-tab text-3xl font-medium tracking-tight text-[var(--fg)]">
                {totals.heldUsd ? formatUsd(totals.heldUsd, { compact: true }) : '—'}
              </p>
              <p className="mt-1.5 text-xs text-[var(--fg-3)]">Held across {totals.holders || '—'} wallets</p>
            </div>
            <div className="py-7 pr-6 lg:px-6">
              <p className="font-mono-tab text-3xl font-medium tracking-tight text-[var(--gold-2)]">
                {stats.bestSpread ? formatBps(stats.bestSpread.bps) : '—'}
              </p>
              <p className="mt-1.5 text-xs text-[var(--fg-3)]">
                {stats.bestSpread ? `Widest deep spread (${stats.bestSpread.sym})` : 'Deep pool spread live'}
              </p>
            </div>
            <div className="py-7 pl-6 lg:pl-6">
              <p className="font-mono-tab text-3xl font-medium tracking-tight text-[var(--silver)]">
                {stats.stranded} · {stats.nested}
              </p>
              <p className="mt-1.5 text-xs text-[var(--fg-3)]">Stranded rewards · nested baskets</p>
            </div>
          </div>
        </section>

        {/* CHAPTER 01: REAL MAINNET PROOF */}
        <section id="proof" className="scroll-mt-20 py-20 sm:py-24">
          <p className="font-mono-tab text-[11px] uppercase tracking-[0.14em] text-[var(--fg-3)]">
            01 · Real Mainnet Proof
          </p>
          <h2 className="font-display mt-2 max-w-2xl text-3xl tracking-tight text-[var(--fg)] sm:text-4xl">
            Every anomaly Prism finds is <em className="italic text-[var(--silver)]">live on Elysium today.</em>
          </h2>

          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="divide-y divide-[var(--line)] border-y border-[var(--line)] lg:col-span-5">
              {showcaseItems.map(({ spec, composite }) => {
                const selected = activeShowcase?.spec.id === spec.id;
                const audit = composite ? audits.get(composite.address) : null;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => setActiveShowcaseId(spec.id)}
                    className={`w-full cursor-pointer py-5 text-left transition ${
                      selected ? 'opacity-100' : 'opacity-60 hover:opacity-90'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-[var(--gold)]' : 'bg-[var(--line-2)]'}`} />
                        <span className="font-mono-tab text-sm font-semibold text-[var(--fg)]">
                          {spec.symbol}
                        </span>
                        {composite?.byMontra && <VerifiedBadge />}
                      </div>
                      <span className="font-mono-tab text-[10px] uppercase tracking-wider text-[var(--gold-2)]">
                        {spec.kicker}
                      </span>
                    </div>
                    <p className="mt-2 pl-3.5 text-sm text-[var(--silver)]">{spec.headline}</p>
                    <div className="mt-2 flex items-center gap-3 pl-3.5 font-mono-tab text-[11px] text-[var(--fg-3)]">
                      <span>{composite ? formatUsd(composite.heldUsd, { compact: true }) : '—'}</span>
                      {audit?.spreadBps !== null && audit?.spreadBps !== undefined && (
                        <span>{formatBps(audit.spreadBps)}</span>
                      )}
                      {audit && <GradePill grade={audit.grade} />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-[var(--line-2)] bg-[var(--bg-1)] p-6 sm:p-8 lg:col-span-7">
              {activeShowcase && (
                <>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tab text-[11px] uppercase tracking-[0.14em] text-[var(--gold-2)]">
                        {activeShowcase.spec.kicker}
                      </span>
                      {activeShowcase.composite && audits.get(activeShowcase.composite.address) && (
                        <div className="flex flex-wrap gap-1.5">
                          {audits.get(activeShowcase.composite.address)!.flags.slice(0, 3).map((f) => (
                            <FlagPill key={f.code} flag={f} />
                          ))}
                        </div>
                      )}
                    </div>

                    <h3 className="font-display mt-3 text-3xl text-[var(--fg)]">
                      {activeShowcase.composite?.name ?? activeShowcase.spec.symbol}{' '}
                      <span className="font-mono-tab text-sm text-[var(--fg-3)]">
                        {activeShowcase.spec.symbol}
                      </span>
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--fg-2)]">
                      {activeShowcase.spec.summary}
                    </p>

                    {activeShowcase.composite && (
                      <div className="mt-7 space-y-5">
                        <div>
                          <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--fg-3)]">
                            <span>
                              {activeDecomp?.isNested
                                ? `Flattened leaf spectrum (${activeDecomp.leaves.length} assets across ${activeDecomp.maxDepth} layers)`
                                : `Fixed recipe (${activeShowcase.composite.legs.length} legs)`}
                            </span>
                            {activeDecomp && activeDecomp.overlaps.length > 0 && (
                              <span className="text-[var(--gold-2)]">
                                {activeDecomp.overlaps.length} overlap{activeDecomp.overlaps.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          <CompositionBar
                            legs={(activeDecomp?.leaves ?? activeShowcase.composite.legs).slice(0, 8)}
                            height={7}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-x-6 gap-y-2 border-t border-[var(--line)] pt-4 font-mono-tab text-xs sm:grid-cols-3">
                          {(activeDecomp?.leaves ?? activeShowcase.composite.legs).slice(0, 6).map((leaf) => (
                            <div key={leaf.address} className="flex items-center justify-between py-1">
                              <span className="text-[var(--silver)]">{leaf.symbol}</span>
                              <span className="text-[var(--fg-3)]">{(leaf.weightBps / 100).toFixed(1)}%</span>
                            </div>
                          ))}
                        </div>

                        {activeShowcase.composite.stranded.length > 0 && (
                          <div className="flex items-center gap-2 rounded-lg border border-[var(--bad)]/35 bg-[var(--bad)]/10 px-3.5 py-2.5 text-xs text-[#f0958f]">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>
                              {activeShowcase.composite.stranded.length} launch tokens have permanently stranded holder rewards.
                            </span>
                          </div>
                        )}

                        {activeShowcase.composite.pool && (
                          <div className="grid grid-cols-3 border-t border-[var(--line)] pt-4 font-mono-tab text-xs">
                            <div>
                              <p className="text-[10px] text-[var(--fg-3)]">Depth</p>
                              <p className="mt-1 text-[var(--fg)]">
                                {formatHype(weiToNumber(activeShowcase.composite.pool.depthHype, 18))}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[var(--fg-3)]">Spread</p>
                              <p className="mt-1 text-[var(--gold-2)]">
                                {formatBps(audits.get(activeShowcase.composite.address)?.spreadBps)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[var(--fg-3)]">Holders</p>
                              <p className="mt-1 text-[var(--silver)]">{activeShowcase.composite.holders}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5 text-xs">
                    {activeShowcase.composite ? (
                      <a
                        href={montraCompositeUrl(activeShowcase.composite.address)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono-tab text-[var(--fg-3)] hover:text-[var(--silver)]"
                      >
                        {shortAddress(activeShowcase.composite.address, 8, 6)} on Montra <ArrowUpRight className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-[var(--fg-3)]">Loading…</span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        activeShowcase.composite
                          ? onInspectComposite(activeShowcase.composite.address)
                          : onEnterDesk('audit')
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-4 py-2 font-medium text-[var(--silver)] transition hover:border-[var(--silver)]/45 hover:text-[var(--fg)]"
                    >
                      <span>Open X-Ray</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* CHAPTER 02: FLAT VIEW VS PRISM */}
        <section id="compare" className="scroll-mt-20 border-t border-[var(--line)] py-20 sm:py-24">
          <p className="font-mono-tab text-[11px] uppercase tracking-[0.14em] text-[var(--fg-3)]">
            02 · Why Not a Generic Screener
          </p>
          <h2 className="font-display mt-2 max-w-2xl text-3xl tracking-tight text-[var(--fg)] sm:text-4xl">
            Built around composite <em className="italic text-[var(--silver)]">mechanics,</em> not tickers.
          </h2>

          <div className="mt-10 overflow-hidden rounded-2xl border border-[var(--line)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--bg-1)] text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
                    <th className="px-5 py-3.5">Capability</th>
                    <th className="px-5 py-3.5">Generic / Flat View</th>
                    <th className="px-5 py-3.5 text-[var(--silver)]">Prism Desk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.capability} className="bg-[var(--bg)]">
                      <td className="px-5 py-4 font-medium text-[var(--fg)]">{row.capability}</td>
                      <td className="px-5 py-4 text-[var(--fg-3)]">
                        <span className="inline-flex items-center gap-2">
                          <Minus className="h-3.5 w-3.5 shrink-0 opacity-60" />
                          <span>{row.flat}</span>
                        </span>
                      </td>
                      <td className="px-5 py-4 text-[var(--silver)]">
                        <span className="inline-flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--good)]" />
                          <span>{row.prism}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* CHAPTER 03: WORKSPACES */}
        <section id="workspaces" className="scroll-mt-20 border-t border-[var(--line)] py-20 sm:py-24">
          <p className="font-mono-tab text-[11px] uppercase tracking-[0.14em] text-[var(--fg-3)]">
            03 · Inside the Desk
          </p>
          <h2 className="font-display mt-2 text-3xl tracking-tight text-[var(--fg)] sm:text-4xl">
            Structured like a real <em className="italic text-[var(--silver)]">trading workspace.</em>
          </h2>
          <p className="mt-3 max-w-xl text-sm text-[var(--fg-2)]">
            Sidebar navigation, global <kbd className="rounded border border-[var(--line-2)] bg-[var(--bg-2)] px-1.5 py-0.5 font-mono-tab text-[11px] text-[var(--silver)]">⌘K</kbd> command search, and six single-purpose views — every screen focused on one job.
          </p>

          <div className="mt-10 grid grid-cols-1 divide-y divide-[var(--line)] border-y border-[var(--line)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            {(
              [
                {
                  tab: 'arb' as DeskTab,
                  icon: TrendingUp,
                  title: 'Arb & Drift Desk',
                  desc: 'Fee-adjusted spreads, HyperCore reference, optimal size solver, spread alerts, and 24h/7d/30d SVG drift charts.',
                },
                {
                  tab: 'portfolio' as DeskTab,
                  icon: Eye,
                  title: 'Portfolio X-Ray',
                  desc: 'Walletless Watch Mode with 4 mainnet presets. Flattens nested baskets into one unified leaf-token spectrum.',
                },
                {
                  tab: 'audit' as DeskTab,
                  icon: ShieldCheck,
                  title: 'Safety Auditor & Tape',
                  desc: 'Search across legs, filter Nested / Stranded / Name-Flagged baskets, inspect decoy pools, and stream live events.',
                },
                {
                  tab: 'lab' as DeskTab,
                  icon: FlaskConical,
                  title: 'Basket Lab & Collateral',
                  desc: 'Pre-flight claimMask safety guard, MIN_UNITS floor calculator, factory calldata export, and /docs/lending LTV valuer.',
                },
              ] as const
            ).map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => onEnterDesk(item.tab)}
                  className={`group flex cursor-pointer flex-col justify-between py-8 text-left transition hover:bg-[var(--bg-1)]/60 sm:px-8 ${
                    idx >= 2 ? 'sm:border-t sm:border-[var(--line)]' : ''
                  } ${idx % 2 === 0 ? 'sm:pl-0' : 'sm:pr-0'}`}
                >
                  <div>
                    <Icon className="h-4 w-4 text-[var(--fg-3)] transition group-hover:text-[var(--gold-2)]" />
                    <h3 className="font-display mt-4 text-2xl text-[var(--fg)]">{item.title}</h3>
                    <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--fg-2)]">
                      {item.desc}
                    </p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-[var(--silver)]">
                    Open {item.title} <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* CHAPTER 04: TRUST MODEL */}
        <section id="trust" className="scroll-mt-20 border-t border-[var(--line)] py-20 sm:py-24">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <p className="font-mono-tab text-[11px] uppercase tracking-[0.14em] text-[var(--fg-3)]">
                04 · Trust Model
              </p>
              <h2 className="font-display mt-2 text-3xl tracking-tight text-[var(--fg)]">
                API for speed. <em className="italic text-[var(--silver)]">RPC for proof.</em>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--fg-2)]">
                Zero backend, zero API keys. Factory membership (<code className="font-mono-tab text-[var(--silver)]">isComposite</code>),{' '}
                <code className="font-mono-tab text-[var(--silver)]">claimMask</code>, balances, and{' '}
                <code className="font-mono-tab text-[var(--silver)]">previewRedeem</code> are read live
                from Elysium RPC via <code className="font-mono-tab text-[var(--silver)]">viem</code>.
              </p>
            </div>

            <div className="divide-y divide-[var(--line)] border-y border-[var(--line)] lg:col-span-7">
              {[
                { label: 'Registry', addr: ADDRESSES.registry, note: 'Resolves compositeFactory via padded bytes32 key' },
                { label: 'CompositeFactory', addr: factoryState?.factoryAddress ?? ADDRESSES.compositeFactory, note: factoryState ? `${factoryState.count} composites deployed` : 'Elysium 99901' },
                { label: 'CompositeZapV3', addr: ADDRESSES.compositeZap, note: 'Single-tx HYPE ↔ basket zap router' },
              ].map((c) => (
                <a
                  key={c.label}
                  href={explorerAddressUrl(c.addr)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-wrap items-center justify-between gap-2 py-4 text-xs transition hover:bg-[var(--bg-1)]/50"
                >
                  <div>
                    <p className="font-medium text-[var(--fg)]">{c.label}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--fg-3)]">{c.note}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono-tab text-[var(--gold-2)]">
                    {shortAddress(c.addr, 8, 6)} <ArrowUpRight className="h-3 w-3" />
                  </span>
                </a>
              ))}
            </div>
          </div>

          <div
            className="mt-20 flex flex-col items-start justify-between gap-6 rounded-2xl border border-[var(--line-2)] p-8 sm:flex-row sm:items-center sm:p-10"
            style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
          >
            <div>
              <h3 className="font-display text-3xl text-[var(--fg)]">See it work on live data.</h3>
              <p className="mt-1.5 text-sm text-[var(--fg-2)]">
                Step through real Dowser, ELON, HYPRATOP, BEDROCK, and Basket Lab data with no wallet required.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onStartTour}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium text-[#0a0a0a] transition hover:brightness-105"
                style={{ background: 'var(--metal)' }}
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Guided Walkthrough</span>
              </button>
              <button
                type="button"
                onClick={() => onEnterDesk('arb')}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-5 py-2.5 text-sm font-medium text-[var(--silver)] hover:border-[var(--silver)]/45"
              >
                <span>Open Desk</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--bg-1)]/40">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 py-8 text-xs text-[var(--fg-3)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-display text-base text-[var(--silver)]">prism</span>
            <span>Open-source companion for Montra Composites · Elysium (99901)</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="https://github.com/emmaGH1/montra-prism" target="_blank" rel="noreferrer" className="hover:text-[var(--silver)]">
              GitHub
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
