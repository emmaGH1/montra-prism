import { useState } from 'react';
import { Eye, Wallet } from 'lucide-react';
import { hasInjectedWallet, isValidAddress, WATCH_PRESETS } from '../lib/elysium';
import { shortAddress } from '../lib/format';
import type { Address } from '../lib/types';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Separator } from './ui/separator';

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
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Watch or connect</DialogTitle>
          <DialogDescription>
            Inspect any live Elysium wallet without an extension, or connect a browser wallet to
            sign transactions.
          </DialogDescription>
        </DialogHeader>

        {/* Watch address form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="watch-address-input">
              <Eye className="h-3.5 w-3.5 text-muted-foreground" />
              Watch any address
            </Label>
            {watchedAddress && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  onClearWatch();
                  setInput('');
                }}
              >
                Clear watch
              </Button>
            )}
          </div>

          <div className="flex gap-2">
            <Input
              id="watch-address-input"
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="0x…"
              className="font-mono-tab text-xs"
            />
            <Button type="submit">Watch</Button>
          </div>
          {validationError && <p className="text-xs text-red-400">{validationError}</p>}
        </form>

        <div className="space-y-2.5">
          <p className="text-xs font-medium text-muted-foreground">Live mainnet presets</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {WATCH_PRESETS.map((preset) => {
              const active = watchedAddress?.toLowerCase() === preset.address.toLowerCase();
              return (
                <button
                  key={preset.address}
                  type="button"
                  onClick={() => {
                    onWatchAddress(preset.address);
                    onClose();
                  }}
                  className={`cursor-pointer rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-foreground/45 bg-secondary'
                      : 'border-border bg-background hover:bg-secondary/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-foreground">
                      {preset.label}
                    </span>
                    <Badge variant="secondary" className="px-1.5 py-0 text-[11px]">
                      {preset.tag}
                    </Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-snug text-muted-foreground">
                    {preset.shortDesc}
                  </p>
                  <p className="mt-1.5 font-mono-tab text-[11px] text-foreground">
                    {shortAddress(preset.address, 6, 4)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <Separator />

        {/* Browser wallet section */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Wallet className="h-3.5 w-3.5 text-muted-foreground" />
              Browser wallet (for signing)
            </p>
            {connectedAddress ? (
              <p className="mt-1 font-mono-tab text-xs text-emerald-400">
                Connected: {shortAddress(connectedAddress, 8, 6)} · Chain {connectedChainId ?? '?'}
              </p>
            ) : injected ? (
              <p className="mt-1 text-xs text-muted-foreground">
                EIP-1193 wallet detected. Connect to send harvest(), redeem(), or create().
              </p>
            ) : (
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                No wallet extension detected — Watch Mode lets you inspect live RPC balances,
                simulate exits, and copy <code className="font-mono-tab text-foreground">cast send</code>{' '}
                or hex calldata.
              </p>
            )}
          </div>

          {connectedAddress && connectedChainId !== 99901 ? (
            <Button variant="secondary" size="sm" onClick={onSwitchChain}>
              Switch to Elysium
            </Button>
          ) : injected ? (
            <Button
              size="sm"
              disabled={walletBusy}
              onClick={() => {
                onConnectWallet();
                onClose();
              }}
            >
              {walletBusy ? 'Connecting…' : connectedAddress ? 'Reconnect' : 'Connect Wallet'}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
