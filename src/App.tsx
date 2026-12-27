import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityTape } from './components/ActivityTape';
import { ArbDesk } from './components/ArbDesk';
import { CompositeDrawer } from './components/CompositeDrawer';
import { DriftChart } from './components/DriftChart';
import { HeroStats } from './components/HeroStats';
import { Navbar, type DeskSection } from './components/Navbar';
import { SafetyAuditTable } from './components/SafetyAuditTable';
import { auditComposite } from './lib/analytics';
import {
  clearApiCache,
  fetchActivity,
  fetchAllComposites,
  fetchCompositeDetail,
  fetchConfig,
} from './lib/api';
import {
  ADDRESSES,
  connectWallet,
  ensureElysiumNetwork,
  verifyFactoryOnChain,
} from './lib/elysium';
import type {
  ActivityItem,
  Address,
  CompositeAudit,
  CompositeDetail,
  CompositesConfig,
  CompositeSummary,
  OnChainFactoryState,
} from './lib/types';

export default function App() {
  const [activeSection, setActiveSection] = useState<DeskSection>('arb');
  const [config, setConfig] = useState<CompositesConfig | null>(null);
  const [composites, setComposites] = useState<CompositeSummary[]>([]);
  const [totals, setTotals] = useState({ composites: 0, priced: 0, heldUsd: 0, holders: 0 });
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);

  const [factoryState, setFactoryState] = useState<OnChainFactoryState | null>(null);
  const [factoryError, setFactoryError] = useState<string | null>(null);

  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<CompositeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [drawerAddress, setDrawerAddress] = useState<string | null>(null);

  const [walletAddress, setWalletAddress] = useState<Address | null>(null);
  const [walletChainId, setWalletChainId] = useState<number | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletToast, setWalletToast] = useState<string | null>(null);

  const audits = useMemo(() => {
    const map = new Map<string, CompositeAudit>();
    for (const c of composites) {
      map.set(c.address, auditComposite(c));
    }
    return map;
  }, [composites]);

  const loadAll = useCallback(async (force = false) => {
    if (force) {
      clearApiCache();
      setRefreshing(true);
    }
    setError(null);

    try {
      const [cfg, list, act] = await Promise.all([
        fetchConfig(force),
        fetchAllComposites(force),
        fetchActivity(20, force),
      ]);
      setConfig(cfg);
      setComposites(list.composites);
      setTotals(list.totals);
      setActivity(act.activity ?? []);
      setLastUpdatedAt(Date.now());

      // Auto-select widest deep-pooled spread on first load (usually ELON)
      setSelectedAddress((prev) => {
        if (prev) return prev;
        const deep = list.composites.filter((c) => auditComposite(c).hasDeepPool);
        deep.sort((a, b) => {
          const sa = Math.abs(auditComposite(a).spreadBps ?? 0);
          const sb = Math.abs(auditComposite(b).spreadBps ?? 0);
          return sb - sa;
        });
        return deep[0]?.address ?? list.composites[0]?.address ?? null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach Montra API');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }

    // Independent Elysium RPC check (non-blocking for main UI)
    verifyFactoryOnChain()
      .then((res) => {
        setFactoryState(res);
        setFactoryError(null);
      })
      .catch((err: unknown) => {
        setFactoryError(err instanceof Error ? err.message : 'Elysium RPC unavailable');
      });
  }, []);

  useEffect(() => {
    void loadAll(false);
    const id = window.setInterval(() => {
      void loadAll(true);
    }, 60_000);
    return () => window.clearInterval(id);
  }, [loadAll]);

  // Load selected composite detail for exact route fee calculations
  useEffect(() => {
    if (!selectedAddress) return;
    let active = true;
    setDetailLoading(true);
    fetchCompositeDetail(selectedAddress)
      .then((d) => {
        if (active) setSelectedDetail(d);
      })
      .catch(() => {
        // ArbDesk falls back cleanly to summary estimates if detail fails
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedAddress]);

  const handleNavigate = (section: DeskSection) => {
    setActiveSection(section);
    const el = document.getElementById(section);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleConnectWallet = async () => {
    setWalletBusy(true);
    setWalletToast(null);
    try {
      const { address, chainId } = await connectWallet();
      setWalletAddress(address);
      setWalletChainId(chainId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Wallet connection failed';
      setWalletToast(msg);
      setTimeout(() => setWalletToast(null), 4500);
    } finally {
      setWalletBusy(false);
    }
  };

  const handleSwitchChain = async () => {
    try {
      await ensureElysiumNetwork();
      setWalletChainId(99901);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not switch to Elysium';
      setWalletToast(msg);
      setTimeout(() => setWalletToast(null), 4500);
    }
  };

  const activeComposite = useMemo(() => {
    if (!selectedAddress) return null;
    return (
      composites.find((c) => c.address.toLowerCase() === selectedAddress.toLowerCase()) ?? null
    );
  }, [selectedAddress, composites]);

  const drawerComposite = useMemo(() => {
    if (!drawerAddress) return null;
    return (
      composites.find((c) => c.address.toLowerCase() === drawerAddress.toLowerCase()) ?? null
    );
  }, [drawerAddress, composites]);

  const openXRay = (address: string) => {
    setDrawerAddress(address);
    setSelectedAddress(address);
  };

  return (
    <div className="min-h-screen text-[var(--fg)]">
      <Navbar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        blockNumber={factoryState?.blockNumber ?? config?.head ?? null}
        lastUpdatedAt={lastUpdatedAt}
        refreshing={refreshing}
        onRefresh={() => void loadAll(true)}
        walletAddress={walletAddress}
        walletChainId={walletChainId}
        walletBusy={walletBusy}
        onConnectWallet={() => void handleConnectWallet()}
        onSwitchChain={() => void handleSwitchChain()}
      />

      {walletToast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm rounded-xl border border-[var(--warn)]/40 bg-[var(--bg-2)] px-4 py-3 text-xs text-[var(--warn)] shadow-xl">
          {walletToast}
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <HeroStats
          totals={totals}
          composites={composites}
          audits={audits}
          factoryState={factoryState}
          factoryError={factoryError}
          onSelectComposite={openXRay}
        />

        {error && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--bad)]/40 bg-[var(--bad)]/10 px-4 py-3 text-xs text-[#f0958f]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadAll(true)}
              className="cursor-pointer rounded-full border border-[var(--bad)]/40 px-3 py-1 text-[11px] hover:bg-[var(--bad)]/15"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-4 pb-16">
            <div className="h-72 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--bg-1)]" />
            <div className="h-64 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--bg-1)]" />
          </div>
        ) : (
          <>
            <ArbDesk
              composites={composites}
              audits={audits}
              selectedAddress={selectedAddress}
              selectedDetail={selectedDetail}
              detailLoading={detailLoading}
              onSelectComposite={setSelectedAddress}
              onOpenXRay={openXRay}
            />

            <DriftChart composite={activeComposite} />

            <SafetyAuditTable
              composites={composites}
              audits={audits}
              onOpenXRay={openXRay}
            />

            <ActivityTape items={activity} onOpenXRay={openXRay} />
          </>
        )}
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--bg-1)]/60">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 py-8 text-xs text-[var(--fg-3)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-display text-base text-[var(--silver)]">prism</span>
            <span>Open-source companion for Montra Composites on Elysium (99901)</span>
            <span>·</span>
            <span>API is for display; critical checks read directly from RPC</span>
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
              Composites Docs
            </a>
            <a
              href="https://montramarkets.xyz/holidays"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--silver)]"
            >
              Montra Holidays
            </a>
          </div>
        </div>
      </footer>

      {drawerComposite && audits.get(drawerComposite.address) && (
        <CompositeDrawer
          summary={drawerComposite}
          audit={audits.get(drawerComposite.address)!}
          factoryAddress={factoryState?.factoryAddress ?? ADDRESSES.compositeFactory}
          walletAddress={walletAddress}
          onConnectWallet={() => void handleConnectWallet()}
          onClose={() => setDrawerAddress(null)}
          onSelectComposite={openXRay}
        />
      )}
    </div>
  );
}
