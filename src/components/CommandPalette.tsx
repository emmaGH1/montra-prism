import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CornerDownLeft,
  Eye,
  FlaskConical,
  Home,
  Microscope,
  Play,
  Scale,
  Search,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { WATCH_PRESETS } from '../lib/elysium';
import { formatUsd, shortAddress } from '../lib/format';
import type { Address, CompositeAudit, CompositeSummary, DeskTab } from '../lib/types';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';

interface PaletteItem {
  id: string;
  group: 'Quick actions' | 'Workspaces' | 'Demo wallets' | 'Composites';
  label: string;
  subtitle: string;
  icon: typeof Search;
  onSelect: () => void;
}

interface CommandPaletteProps {
  composites: CompositeSummary[];
  audits: Map<string, CompositeAudit>;
  onNavigateDesk: (tab: DeskTab) => void;
  onGoHome: () => void;
  onOpenComposite: (address: Address) => void;
  onWatchWallet: (address: Address) => void;
  onStartTour: () => void;
  onClose: () => void;
}

export function CommandPalette({
  composites,
  audits,
  onNavigateDesk,
  onGoHome,
  onOpenComposite,
  onWatchWallet,
  onStartTour,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const allItems = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const quick: PaletteItem[] = [
      {
        id: 'qa-tour',
        group: 'Quick actions',
        label: 'Start Guided Walkthrough',
        subtitle: '5-step interactive tour across live Elysium baskets',
        icon: Play,
        onSelect: onStartTour,
      },
      {
        id: 'qa-dwsr7',
        group: 'Quick actions',
        label: 'Inspect nested DWSR7 (Dowser)',
        subtitle: '2-layer composite-of-composites holding all 4 house baskets',
        icon: Microscope,
        onSelect: () => {
          const found = composites.find((c) => c.symbol === 'DWSR7');
          if (found) onOpenComposite(found.address);
          else onNavigateDesk('audit');
        },
      },
      {
        id: 'qa-hypratop',
        group: 'Quick actions',
        label: 'Inspect stranded HYPRATOP',
        subtitle: '10 launch-token legs with permanently unclaimable rewards',
        icon: ShieldCheck,
        onSelect: () => {
          const found = composites.find((c) => c.symbol === 'HYPRATOP');
          if (found) onOpenComposite(found.address);
          else onNavigateDesk('audit');
        },
      },
    ];

    const workspaces: PaletteItem[] = [
      { id: 'ws-home', group: 'Workspaces', label: 'Overview', subtitle: 'Landing page & optical prism', icon: Home, onSelect: onGoHome },
      { id: 'ws-arb', group: 'Workspaces', label: 'Arb & Drift', subtitle: 'Pool vs NAV, alerts & drift chart', icon: TrendingUp, onSelect: () => onNavigateDesk('arb') },
      { id: 'ws-port', group: 'Workspaces', label: 'Portfolio X-Ray', subtitle: 'Walletless recursive look-through', icon: Eye, onSelect: () => onNavigateDesk('portfolio') },
      { id: 'ws-audit', group: 'Workspaces', label: 'Safety Auditor', subtitle: 'Filter nested, stranded & flagged baskets', icon: ShieldCheck, onSelect: () => onNavigateDesk('audit') },
      { id: 'ws-act', group: 'Workspaces', label: 'Activity Tape', subtitle: 'Live Elysium mints, redeems & swaps', icon: Activity, onSelect: () => onNavigateDesk('activity') },
      { id: 'ws-lab', group: 'Workspaces', label: 'Basket Lab', subtitle: 'Pre-flight claimMask guard & create() calldata', icon: FlaskConical, onSelect: () => onNavigateDesk('lab') },
      { id: 'ws-col', group: 'Workspaces', label: 'Collateral Valuer', subtitle: 'All-or-nothing oracle & lending LTV haircuts', icon: Scale, onSelect: () => onNavigateDesk('collateral') },
    ];

    const wallets: PaletteItem[] = WATCH_PRESETS.map((p) => ({
      id: `w-${p.address}`,
      group: 'Demo wallets',
      label: `Watch ${p.label}`,
      subtitle: `${shortAddress(p.address, 6, 4)} · ${p.shortDesc}`,
      icon: Eye,
      onSelect: () => {
        onWatchWallet(p.address);
        onNavigateDesk('portfolio');
      },
    }));

    const comps: PaletteItem[] = composites
      .filter((c) => {
        if (!q) return c.byMontra || (c.heldUsd ?? 0) >= 10 || c.symbol === 'HYPRATOP';
        return (
          c.symbol.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q) ||
          c.legs.some((l) => l.symbol.toLowerCase().includes(q))
        );
      })
      .slice(0, q ? 12 : 6)
      .map((c) => {
        const audit = audits.get(c.address);
        return {
          id: `c-${c.address}`,
          group: 'Composites',
          label: `${c.symbol} — ${c.name}`,
          subtitle: `${formatUsd(c.heldUsd, { compact: true })} · ${audit?.grade === 'Caution' ? 'Caution' : `Grade ${audit?.grade ?? '—'}`} · ${c.legs.map((l) => l.symbol).slice(0, 4).join(', ')}`,
          icon: Microscope,
          onSelect: () => onOpenComposite(c.address),
        };
      });

    const combined = [...quick, ...workspaces, ...wallets];
    const filteredBase = q
      ? combined.filter(
          (i) =>
            i.label.toLowerCase().includes(q) ||
            i.subtitle.toLowerCase().includes(q) ||
            i.group.toLowerCase().includes(q),
        )
      : combined;

    return [...filteredBase, ...comps];
  }, [query, composites, audits, onGoHome, onNavigateDesk, onOpenComposite, onWatchWallet, onStartTour]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(allItems.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && allItems[activeIdx]) {
        e.preventDefault();
        allItems[activeIdx].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [allItems, activeIdx, onClose]);

  let lastGroup = '';

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        showCloseButton={false}
        className="top-[14%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0"
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search composites, legs (e.g. wNVDAx), workspaces, or actions…"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="shrink-0 rounded border border-border bg-secondary px-1.5 py-0.5 font-mono-tab text-[10px] text-muted-foreground">
            Esc
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto py-2">
          {allItems.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">
              No matching composites, workspaces, or wallets.
            </div>
          ) : (
            allItems.map((item, idx) => {
              const Icon = item.icon;
              const showHeader = item.group !== lastGroup;
              lastGroup = item.group;
              const active = idx === activeIdx;

              return (
                <div key={item.id}>
                  {showHeader && (
                    <p className="px-4 pt-2.5 pb-1 text-xs font-medium text-muted-foreground">
                      {item.group}
                    </p>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      item.onSelect();
                      onClose();
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left text-xs transition-colors ${
                      active ? 'bg-secondary text-foreground' : 'text-muted-foreground'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{item.label}</p>
                        <p className="truncate text-xs text-muted-foreground">{item.subtitle}</p>
                      </div>
                    </div>
                    {active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
