import { useState, type ReactNode } from 'react';
import {
  Activity,
  Eye,
  FlaskConical,
  Menu,
  Play,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { shortAddress } from '../lib/format';
import type { Address, DeskTab } from '../lib/types';

interface DeskShellProps {
  activeTab: DeskTab;
  onSelectTab: (tab: DeskTab) => void;
  onGoHome: () => void;
  onOpenPalette: () => void;
  onOpenWalletModal: () => void;
  onStartTour: () => void;
  blockNumber: number | null;
  rpcLatencyMs: number | null;
  refreshing: boolean;
  onRefresh: () => void;
  connectedAddress: Address | null;
  connectedChainId: number | null;
  watchedAddress: Address | null;
  strandedCount: number;
  nestedCount: number;
  children: ReactNode;
}

interface NavMeta {
  id: DeskTab;
  label: string;
  tagline: string;
  icon: typeof TrendingUp;
}

const NAV_GROUPS: Array<{ title: string; items: NavMeta[] }> = [
  {
    title: 'Markets',
    items: [
      {
        id: 'arb',
        label: 'Arb & Drift',
        tagline: 'Pool vs. NAV & HyperCore spread simulator',
        icon: TrendingUp,
      },
      {
        id: 'activity',
        label: 'Activity Tape',
        tagline: 'Live primary mints, redeems, zaps & swaps',
        icon: Activity,
      },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      {
        id: 'portfolio',
        label: 'Portfolio X-Ray',
        tagline: 'Recursive look-through for any Elysium wallet',
        icon: Eye,
      },
      {
        id: 'audit',
        label: 'Safety Auditor',
        tagline: 'Full ecosystem screening & decoy pool checks',
        icon: ShieldCheck,
      },
    ],
  },
  {
    title: 'Build & DeFi',
    items: [
      {
        id: 'lab',
        label: 'Basket Lab',
        tagline: 'Pre-flight recipe studio & claimMask guard',
        icon: FlaskConical,
      },
      {
        id: 'collateral',
        label: 'Collateral Valuer',
        tagline: 'All-or-nothing oracle & lending LTV haircuts',
        icon: Scale,
      },
    ],
  },
];

const TAB_META = new Map<DeskTab, NavMeta>(
  NAV_GROUPS.flatMap((g) => g.items.map((item) => [item.id, item])),
);

export function DeskShell({
  activeTab,
  onSelectTab,
  onGoHome,
  onOpenPalette,
  onOpenWalletModal,
  onStartTour,
  blockNumber,
  rpcLatencyMs,
  refreshing,
  onRefresh,
  connectedAddress,
  connectedChainId,
  watchedAddress,
  strandedCount,
  children,
}: DeskShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const wrongChain =
    connectedAddress !== null && connectedChainId !== null && connectedChainId !== 99901;
  const activeDisplay = connectedAddress ?? watchedAddress;
  const isWatchingOnly = !connectedAddress && watchedAddress !== null;
  const currentMeta = TAB_META.get(activeTab) ?? NAV_GROUPS[0].items[0];

  const handleNav = (tab: DeskTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between border-b border-[var(--line)] px-4">
        <button
          type="button"
          onClick={() => {
            onGoHome();
            setMobileOpen(false);
          }}
          title="Return to landing page"
          className="flex cursor-pointer items-center gap-2.5 text-[var(--fg)] transition hover:opacity-90"
        >
          <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <path
              d="M16 4L27.5 25H4.5L16 4Z"
              stroke="#E4E6EA"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <path d="M16 4L21 25" stroke="#E9B64A" strokeWidth="1.3" opacity="0.9" />
            <path d="M11 19H24.2" stroke="#5F8FF0" strokeWidth="1.3" opacity="0.9" />
          </svg>
          <span className="font-display text-lg font-medium tracking-tight">prism</span>
          <span className="rounded border border-[var(--line-2)] bg-[var(--bg-2)] px-1.5 py-0.5 font-mono-tab text-[9px] uppercase tracking-wider text-[var(--fg-3)]">
            desk
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close sidebar"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--fg-3)] hover:text-[var(--fg)] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Cmd+K Search Trigger */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={() => {
            onOpenPalette();
            setMobileOpen(false);
          }}
          className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--fg-3)] transition hover:border-[var(--line-2)] hover:text-[var(--fg-2)]"
        >
          <span className="inline-flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            <span>Search…</span>
          </span>
          <kbd className="rounded border border-[var(--line-2)] bg-[var(--bg-2)] px-1.5 py-0.5 font-mono-tab text-[9px] text-[var(--fg-3)]">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-2.5 text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--fg-3)]">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const badge =
                  item.id === 'audit' && strandedCount > 0
                    ? {
                        text: String(strandedCount),
                        title: `${strandedCount} baskets with stranded rewards`,
                        tone: 'text-[#f0958f] bg-[#e06c65]/12 border-[#e06c65]/30',
                      }
                    : null;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition ${
                      active
                        ? 'bg-[var(--bg-3)] font-medium text-[var(--fg)] shadow-[inset_0_0_0_1px_var(--line-2)]'
                        : 'text-[var(--fg-2)] hover:bg-[var(--bg-2)]/80 hover:text-[var(--fg)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 ${
                          active ? 'text-[var(--silver)]' : 'text-[var(--fg-3)]'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {badge && (
                      <span
                        title={badge.title}
                        className={`rounded border px-1.5 py-0.5 font-mono-tab text-[9px] leading-none ${badge.tone}`}
                      >
                        {badge.text}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Sidebar Footer: Tour + Wallet Status */}
      <div className="space-y-2.5 border-t border-[var(--line)] p-3">
        <button
          type="button"
          onClick={() => {
            onStartTour();
            setMobileOpen(false);
          }}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/10 px-3 py-2 text-xs font-medium text-[var(--gold-2)] transition hover:bg-[var(--gold)]/18"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Guided Walkthrough</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenWalletModal();
            setMobileOpen(false);
          }}
          className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-left transition hover:border-[var(--line-2)]"
        >
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-[var(--fg-3)]">
              {isWatchingOnly
                ? 'Watching'
                : connectedAddress
                  ? 'Connected'
                  : 'Read-Only Mode'}
            </p>
            <p className="truncate font-mono-tab text-[11px] text-[var(--silver)]">
              {activeDisplay ? shortAddress(activeDisplay, 6, 4) : 'Watch / Connect'}
            </p>
          </div>
          {isWatchingOnly ? (
            <Eye className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />
          ) : connectedAddress ? (
            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--good)]" />
          ) : (
            <Wallet className="h-3.5 w-3.5 shrink-0 text-[var(--fg-3)]" />
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      {/* Desktop Sticky Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-[var(--line)] bg-[#080808] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-[var(--line-2)] bg-[#080808] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Context Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[var(--line)] bg-[var(--bg)]/86 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg-1)] text-[var(--fg-2)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={onGoHome}
                  className="hidden cursor-pointer text-[var(--fg-3)] hover:text-[var(--silver)] sm:inline"
                >
                  Prism
                </button>
                <span className="hidden text-[var(--fg-3)] sm:inline">/</span>
                <span className="truncate font-medium text-[var(--fg)]">
                  {currentMeta.label}
                </span>
              </div>
              <p className="hidden truncate text-[11px] text-[var(--fg-3)] xl:block">
                {currentMeta.tagline}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {blockNumber !== null && (
              <div
                title="Live Elysium RPC block & round-trip latency"
                className="hidden items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-1)] px-2.5 py-1 font-mono-tab text-[11px] text-[var(--fg-2)] md:flex"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--good)] shadow-[0_0_6px_rgba(94,194,143,0.75)]" />
                <span>#{blockNumber.toLocaleString('en-US')}</span>
                {rpcLatencyMs !== null && rpcLatencyMs < 1500 && (
                  <span className="text-[var(--fg-3)]">· {rpcLatencyMs}ms</span>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onOpenPalette}
              title="Open command palette (⌘K)"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-1)] px-2.5 text-xs text-[var(--fg-2)] transition hover:border-[var(--line-2)] hover:text-[var(--fg)] lg:hidden"
            >
              <Search className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh API and Elysium RPC data"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg-1)] text-[var(--fg-2)] transition hover:border-[var(--line-2)] hover:text-[var(--fg)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onOpenWalletModal}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                wrongChain
                  ? 'border border-[var(--warn)]/45 bg-[var(--warn)]/15 text-[var(--warn)]'
                  : isWatchingOnly
                    ? 'border border-[var(--gold)]/40 bg-[var(--gold)]/12 font-mono-tab text-[var(--gold-2)] hover:bg-[var(--gold)]/20'
                    : connectedAddress
                      ? 'border border-[var(--line-2)] bg-[var(--bg-2)] font-mono-tab text-[var(--fg)] hover:border-[var(--silver)]/40'
                      : 'text-[#0a0a0a] hover:brightness-105'
              }`}
              style={
                !activeDisplay && !wrongChain ? { background: 'var(--metal)' } : undefined
              }
            >
              {wrongChain ? (
                <span>Switch Elysium</span>
              ) : isWatchingOnly ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{shortAddress(watchedAddress)}</span>
                </>
              ) : connectedAddress ? (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--good)]" />
                  <span className="hidden sm:inline">{shortAddress(connectedAddress)}</span>
                </>
              ) : (
                <>
                  <Wallet className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Watch / Wallet</span>
                </>
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1220px] flex-1 px-4 sm:px-6 lg:px-8">
          {children}
        </main>

        <footer className="border-t border-[var(--line)] bg-[var(--bg-1)]/40">
          <div className="mx-auto flex max-w-[1220px] flex-col justify-between gap-3 px-4 py-6 text-xs text-[var(--fg-3)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-display text-sm text-[var(--silver)]">prism</span>
              <span>Montra Composites companion · Elysium (99901)</span>
              <span>·</span>
              <span>API for display, RPC for proof</span>
            </div>
            <div className="flex items-center gap-4">
              <a
                href="https://github.com/emmaGH1/montra-prism"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[var(--silver)]"
              >
                GitHub
              </a>
              <a
                href="https://composites.montramarkets.xyz/docs"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[var(--silver)]"
              >
                Docs
              </a>
              <a
                href="https://montramarkets.xyz/holidays"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[var(--silver)]"
              >
                Holidays
              </a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
