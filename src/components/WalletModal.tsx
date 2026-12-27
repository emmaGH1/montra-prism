import { useEffect, useState } from 'react';
import { Eye, Wallet, X } from 'lucide-react';
import { hasInjectedWallet, isValidAddress, WATCH_PRESETS } from '../lib/elysium';
import { shortAddress } from '../lib/format';
import type { Address } from '../lib/types';

interface WalletModalProps {
  connectedAddress: Address | null;
  connectedChainId: number | null;
  watchedAddress: Address | null;
  walletBusy: boolean;
  onWatchAddress: (address: Address) => void;
  onClearWatch: () => void;
  onConnectWallet: () => void;
  onSwitchChain: () => void;
  onClose: () => void;
}

export function WalletModal({
  connectedAddress,
  connectedChainId,
  watchedAddress,
  walletBusy,
  onWatchAddress,
  onClearWatch,
  onConnectWallet,
  onSwitchChain,
  onClose,
}: WalletModalProps) {
  const [input, setInput] = useState(watchedAddress ?? '');
  const [validationError, setValidationError] = useState<string | null>(null);
  const injected = hasInjectedWallet();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!isValidAddress(trimmed)) {
      setValidationError('Enter a valid 0x Elysium wallet address.');
      return;
    }
    setValidationError(null);
    onWatchAddress(trimmed as Address);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full max-w-lg rounded-2xl border border-[var(--line-2)] p-6 shadow-2xl"
        style={{ backgroundImage: 'var(--sheen)', backgroundColor: 'var(--bg-1)' }}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl text-[var(--fg)]">Watch or Connect</h2>
            <p className="mt-1 text-xs text-[var(--fg-2)]">
              Explore any live Elysium wallet without an extension, or connect a browser wallet to sign transactions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] text-[var(--fg-2)] hover:text-[var(--fg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section A: Watch Any Wallet */}
        <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--bg)]/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--silver)]">
              <Eye className="h-3.5 w-3.5 text-[var(--gold)]" />
              Watch Any Address (No Wallet Needed)
            </span>
            {watchedAddress && (
              <button
                type="button"
                onClick={() => {
                  onClearWatch();
                  setInput('');
                }}
                className="cursor-pointer text-[11px] text-[var(--fg-3)] hover:text-[var(--fg)]"
              >
                Clear watch
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="0x…"
              className="min-w-0 flex-1 rounded-lg border border-[var(--line-2)] bg-[var(--bg-1)] px-3 py-2 font-mono-tab text-xs text-[var(--fg)] placeholder:text-[var(--fg-3)] focus:border-[var(--silver)]/50 focus:outline-none"
            />
            <button
              type="submit"
              className="shrink-0 cursor-pointer rounded-lg border border-[var(--gold)]/45 bg-[var(--gold)]/15 px-3.5 py-2 text-xs font-medium text-[var(--gold-2)] transition hover:bg-[var(--gold)]/25"
            >
              Watch
            </button>
          </form>
          {validationError && (
            <p className="mt-1.5 text-[11px] text-[var(--bad)]">{validationError}</p>
          )}

          <p className="mt-4 mb-2 text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--fg-3)]">
            Live Mainnet Presets
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {WATCH_PRESETS.map((preset) => {
              const active =
                watchedAddress?.toLowerCase() === preset.address.toLowerCase();
              return (
                <button
                  key={preset.address}
                  type="button"
                  onClick={() => {
                    onWatchAddress(preset.address);
                    onClose();
                  }}
                  className={`cursor-pointer rounded-lg border p-2.5 text-left transition ${
                    active
                      ? 'border-[var(--gold)]/55 bg-[var(--gold)]/10'
                      : 'border-[var(--line)] bg-[var(--bg-1)] hover:border-[var(--line-2)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-[var(--fg)]">
                      {preset.label}
                    </span>
                    <span className="rounded bg-[var(--bg-3)] px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[var(--fg-2)]">
                      {preset.tag}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[var(--fg-3)]">
                    {preset.shortDesc}
                  </p>
                  <p className="mt-1 font-mono-tab text-[10px] text-[var(--silver)]">
                    {shortAddress(preset.address, 6, 4)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section B: Browser Wallet */}
        <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--bg)]/80 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--silver)]">
                <Wallet className="h-3.5 w-3.5" />
                Browser Wallet (For Signing)
              </p>
              {connectedAddress ? (
                <p className="mt-1 font-mono-tab text-[11px] text-[var(--good)]">
                  Connected: {shortAddress(connectedAddress, 8, 6)} · Chain {connectedChainId ?? '?'}
                </p>
              ) : injected ? (
                <p className="mt-1 text-[11px] text-[var(--fg-3)]">
                  EIP-1193 wallet detected. Connect to send harvest(), redeem(), or create().
                </p>
              ) : (
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--fg-3)]">
                  No browser extension detected on this device — Watch Mode still lets you inspect
                  live RPC balances, simulate exits, and copy <code className="font-mono-tab text-[var(--silver)]">cast send</code> or hex calldata.
                </p>
              )}
            </div>

            {connectedAddress && connectedChainId !== 99901 ? (
              <button
                type="button"
                onClick={onSwitchChain}
                className="shrink-0 cursor-pointer rounded-full border border-[var(--warn)]/45 bg-[var(--warn)]/15 px-3.5 py-1.5 text-xs font-medium text-[var(--warn)]"
              >
                Switch to Elysium
              </button>
            ) : injected ? (
              <button
                type="button"
                onClick={() => {
                  onConnectWallet();
                  onClose();
                }}
                disabled={walletBusy}
                className="shrink-0 cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium text-[#0a0a0a] transition hover:brightness-105 disabled:opacity-50"
                style={{ background: 'var(--metal)' }}
              >
                {walletBusy
                  ? 'Connecting…'
                  : connectedAddress
                    ? 'Reconnect'
                    : 'Connect Wallet'}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
