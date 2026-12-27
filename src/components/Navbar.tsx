import { RefreshCw, Wallet } from 'lucide-react';
import { shortAddress } from '../lib/format';
import type { Address } from '../lib/types';

export type DeskSection = 'arb' | 'audit' | 'activity';

interface NavbarProps {
  activeSection: DeskSection;
  onNavigate: (section: DeskSection) => void;
  blockNumber: number | null;
  lastUpdatedAt: number | null;
  refreshing: boolean;
  onRefresh: () => void;
  walletAddress: Address | null;
  walletChainId: number | null;
  walletBusy: boolean;
  onConnectWallet: () => void;
  onSwitchChain: () => void;
}

const NAV_ITEMS: Array<{ id: DeskSection; label: string }> = [
  { id: 'arb', label: 'Arb Desk' },
  { id: 'audit', label: 'Safety Audit' },
  { id: 'activity', label: 'Activity' },
];

export function Navbar({
  activeSection,
  onNavigate,
  blockNumber,
  refreshing,
  onRefresh,
  walletAddress,
  walletChainId,
  walletBusy,
  onConnectWallet,
  onSwitchChain,
}: NavbarProps) {
  const wrongChain = walletAddress !== null && walletChainId !== null && walletChainId !== 99901;

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--bg)]/82 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <a
            href="#arb"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('arb');
            }}
            className="flex items-center gap-2.5 text-[var(--fg)] transition hover:opacity-90"
          >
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
            <div className="flex items-baseline gap-2">
              <span className="font-display text-xl font-medium tracking-tight">prism</span>
              <span className="hidden text-[11px] uppercase tracking-[0.14em] text-[var(--fg-3)] sm:inline">
                for montra composites
              </span>
            </div>
          </a>

          <nav className="hidden items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--bg-1)] p-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-[var(--bg-3)] text-[var(--fg)] shadow-[inset_0_0_0_1px_var(--line-2)]'
                      : 'text-[var(--fg-2)] hover:text-[var(--fg)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {blockNumber !== null && (
            <div
              title="Live Elysium mainnet block (chain 99901)"
              className="hidden items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-1)] px-2.5 py-1 font-mono-tab text-[11px] text-[var(--fg-2)] sm:flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--good)] shadow-[0_0_6px_rgba(94,194,143,0.75)]" />
              <span>#{blockNumber.toLocaleString('en-US')}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh live API and Elysium RPC data"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg-1)] text-[var(--fg-2)] transition hover:border-[var(--line-2)] hover:text-[var(--fg)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          {wrongChain ? (
            <button
              type="button"
              onClick={onSwitchChain}
              className="cursor-pointer rounded-full border border-[var(--warn)]/40 bg-[var(--warn)]/12 px-3 py-1.5 text-xs font-medium text-[var(--warn)] transition hover:bg-[var(--warn)]/20"
            >
              Switch to Elysium
            </button>
          ) : walletAddress ? (
            <button
              type="button"
              onClick={onConnectWallet}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-3 py-1.5 font-mono-tab text-xs text-[var(--fg)] transition hover:border-[var(--silver)]/40"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--good)]" />
              {shortAddress(walletAddress)}
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectWallet}
              disabled={walletBusy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-[#0a0a0a] transition hover:brightness-105 disabled:opacity-60"
              style={{ background: 'var(--metal)' }}
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>{walletBusy ? 'Connecting…' : 'Connect'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile section strip */}
      <div className="flex items-center gap-1 border-t border-[var(--line)] px-4 py-2 md:hidden">
        {NAV_ITEMS.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex-1 cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                active
                  ? 'bg-[var(--bg-3)] text-[var(--fg)] shadow-[inset_0_0_0_1px_var(--line-2)]'
                  : 'text-[var(--fg-2)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
