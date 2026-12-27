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
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Separator } from './ui/separator';

interface DeskShellProps {
  activeTab: DeskTab;
  onSelectTab: (tab: DeskTab) => void;
  onGoHome: () => void;
  onOpenPalette: () => void;
  onOpenWalletModal: () => void;
  onStartTour: () => void;
  blockNumber: number | null;
  refreshing: boolean;
  onRefresh: () => void;
  connectedAddress: Address | null;
  connectedChainId: number | null;
  watchedAddress: Address | null;
  onClearWatch: () => void;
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
  refreshing,
  onRefresh,
  connectedAddress,
  connectedChainId,
  watchedAddress,
  onClearWatch,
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
      <div className="flex h-14 items-center justify-between border-b border-border px-4">
        <button
          type="button"
          onClick={() => {
            onGoHome();
            setMobileOpen(false);
          }}
          title="Return to overview"
          className="flex cursor-pointer items-center gap-2 text-foreground transition-opacity hover:opacity-85"
        >
          <svg width="19" height="19" viewBox="0 0 32 32" fill="none" aria-hidden="true">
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
        </button>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Command search trigger */}
      <div className="px-3 pt-3 pb-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onOpenPalette();
            setMobileOpen(false);
          }}
          className="w-full justify-between px-2.5 text-muted-foreground"
        >
          <span className="inline-flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            <span>Search…</span>
          </span>
          <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono-tab text-[10px] text-muted-foreground">
            ⌘K
          </kbd>
        </Button>
      </div>

      {/* Grouped navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-2.5 text-xs font-medium text-muted-foreground">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const showBadge = item.id === 'audit' && strandedCount > 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                      active
                        ? 'bg-secondary font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 ${
                          active ? 'text-foreground' : 'text-muted-foreground'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {showBadge && (
                      <Badge
                        variant="destructive"
                        title={`${strandedCount} baskets with stranded rewards`}
                        className="px-1.5 py-0 font-mono-tab text-[11px]"
                      >
                        {strandedCount}
                      </Badge>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Sidebar footer */}
      <div className="space-y-2 border-t border-border p-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onStartTour();
            setMobileOpen(false);
          }}
          className="w-full justify-center"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Guided Walkthrough
        </Button>

        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            onOpenWalletModal();
            setMobileOpen(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenWalletModal();
              setMobileOpen(false);
            }
          }}
          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary"
        >
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              {isWatchingOnly
                ? 'Watching (read-only)'
                : connectedAddress
                  ? 'Connected'
                  : 'No wallet connected'}
            </p>
            <p className="truncate font-mono-tab text-xs font-medium text-foreground">
              {activeDisplay ? shortAddress(activeDisplay, 6, 4) : 'Watch or connect'}
            </p>
          </div>
          {isWatchingOnly ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClearWatch();
              }}
              aria-label="Clear watched wallet"
              title="Clear watched wallet"
              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <Wallet className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop sticky sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-border bg-background lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-border bg-background shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-border bg-background/90 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <button
                type="button"
                onClick={onGoHome}
                className="hidden cursor-pointer text-muted-foreground transition-colors hover:text-foreground sm:inline"
              >
                Prism
              </button>
              <span className="hidden text-muted-foreground sm:inline">/</span>
              <span className="truncate font-medium text-foreground">{currentMeta.label}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={onOpenPalette}
              title="Open command palette (⌘K)"
              className="lg:hidden"
            >
              <Search className="h-4 w-4" />
            </Button>

            <Button
              variant="outline"
              size="icon"
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh data"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>

            {wrongChain ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenWalletModal}
                className="border-amber-500/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
              >
                Switch Elysium
              </Button>
            ) : isWatchingOnly ? (
              <div className="inline-flex h-8 items-center overflow-hidden rounded-md border border-amber-500/35 bg-amber-500/10 text-xs font-medium text-amber-300">
                <button
                  type="button"
                  onClick={onOpenWalletModal}
                  className="inline-flex h-full cursor-pointer items-center gap-1.5 px-2.5 transition-colors hover:bg-amber-500/15"
                >
                  <Eye className="h-3.5 w-3.5 shrink-0" />
                  <span>Watching</span>
                  <span className="hidden font-mono-tab sm:inline">
                    · {shortAddress(watchedAddress)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onClearWatch}
                  aria-label="Stop watching wallet"
                  title="Stop watching"
                  className="inline-flex h-full cursor-pointer items-center justify-center border-l border-amber-500/25 px-2 transition-colors hover:bg-amber-500/20 hover:text-amber-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : connectedAddress ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onOpenWalletModal}
                className="font-mono-tab"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{shortAddress(connectedAddress)}</span>
              </Button>
            ) : (
              <Button size="sm" onClick={onOpenWalletModal}>
                <Wallet className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Watch / Connect</span>
              </Button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1220px] flex-1 px-4 sm:px-6 lg:px-8">
          {children}
        </main>

        <Separator />
        <footer className="bg-background">
          <div className="mx-auto flex max-w-[1220px] flex-col justify-between gap-3 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-semibold text-foreground">prism</span>
              <span>· Elysium (99901)</span>
              {blockNumber !== null && (
                <span>· Block #{blockNumber.toLocaleString('en-US')}</span>
              )}
            </div>
            <div className="flex items-center gap-4">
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
                Holidays
              </a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
