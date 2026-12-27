import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityTape } from './components/ActivityTape';
import { ArbDesk } from './components/ArbDesk';
import { BasketLab } from './components/BasketLab';
import { CompositeDrawer } from './components/CompositeDrawer';
import { DriftChart } from './components/DriftChart';
import { HeroStats } from './components/HeroStats';
import { LandingPage } from './components/LandingPage';
import { Navbar } from './components/Navbar';
import { PortfolioXRay } from './components/PortfolioXRay';
import { SafetyAuditTable } from './components/SafetyAuditTable';
import { WalletModal } from './components/WalletModal';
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
  WATCH_PRESETS,
} from './lib/elysium';
import type {
  ActivityItem,
  Address,
  AppRoute,
  CompositeAudit,
  CompositeDetail,
  CompositesConfig,
  CompositeSummary,
  DeskTab,
  OnChainFactoryState,
} from './lib/types';

function parseHashRoute(hash: string): AppRoute {
  const clean = hash.replace(/^#/, '') || '/';
  if (clean.startsWith('/desk/portfolio')) return { view: 'desk', tab: 'portfolio' };
  if (clean.startsWith('/desk/audit')) return { view: 'desk', tab: 'audit' };
  if (clean.startsWith('/desk/lab')) return { view: 'desk', tab: 'lab' };
  if (clean.startsWith('/desk')) return { view: 'desk', tab: 'arb' };
  return { view: 'landing' };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute(window.location.hash));
  const [config, setConfig] = useState<CompositesConfig | null>(null);
  const [composites, setComposites] = useState<CompositeSummary[]>([]);
  const [totals, setTotals] = useState({ composites: 0, priced: 0, heldUsd: 0, holders: 0 });
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [factoryState, setFactoryState] = useState<OnChainFactoryState | null>(null);
  const [factoryError, setFactoryError] = useState<string | null>(null);

  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<CompositeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [drawerAddress, setDrawerAddress] = useState<string | null>(null);
  const [drawerInitialTab, setDrawerInitialTab] = useState<'recipe' | 'exit' | 'holders'>('recipe');

  const [connectedAddress, setConnectedAddress] = useState<Address | null>(null);
  const [connectedChainId, setConnectedChainId] = useState<number | null>(null);
  const [watchedAddress, setWatchedAddress] = useState<Address | null>(() => {
    try {
      const saved = localStorage.getItem('prism_watched_wallet');
      return saved ? (saved as Address) : null;
    } catch {
      return null;
    }
  });
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletToast, setWalletToast] = useState<string | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const hash = next.view === 'landing' ? '#/' : `#/desk/${next.tab}`;
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const byAddress = useMemo(() => {
    const map = new Map<string, CompositeSummary>();
    for (const c of composites) {
      map.set(c.address.toLowerCase(), c);
    }
    return map;
  }, [composites]);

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

  useEffect(() => {
    if (!selectedAddress) return;
    let active = true;
    setDetailLoading(true);
    fetchCompositeDetail(selectedAddress)
      .then((d) => {
        if (active) setSelectedDetail(d);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedAddress]);

  const handleWatchAddress = (addr: Address) => {
    setWatchedAddress(addr);
    try {
      localStorage.setItem('prism_watched_wallet', addr);
    } catch {
      // Ignore storage errors
    }
  };

  const handleClearWatch = () => {
    setWatchedAddress(null);
    try {
      localStorage.removeItem('prism_watched_wallet');
    } catch {
      // Ignore storage errors
    }
  };

  const handleConnectWallet = async () => {
    setWalletBusy(true);
    setWalletToast(null);
    try {
      const { address, chainId } = await connectWallet();
      setConnectedAddress(address);
      setConnectedChainId(chainId);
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
      setConnectedChainId(99901);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not switch to Elysium';
      setWalletToast(msg);
      setTimeout(() => setWalletToast(null), 4500);
    }
  };

  const activeWalletAddress = connectedAddress ?? watchedAddress;
  const isWatchMode = !connectedAddress && watchedAddress !== null;

  const activeComposite = useMemo(() => {
    if (!selectedAddress) return null;
    return byAddress.get(selectedAddress.toLowerCase()) ?? null;
  }, [selectedAddress, byAddress]);

  const drawerComposite = useMemo(() => {
    if (!drawerAddress) return null;
    return byAddress.get(drawerAddress.toLowerCase()) ?? null;
  }, [drawerAddress, byAddress]);

  const openXRay = (address: string, tab: 'recipe' | 'exit' | 'holders' = 'recipe') => {
    setDrawerInitialTab(tab);
    setDrawerAddress(address);
    setSelectedAddress(address);
  };

  const handleTryDemoWallet = (wallet: Address) => {
    handleWatchAddress(wallet);
    navigate({ view: 'desk', tab: 'portfolio' });
  };

  const handleInspectFromLanding = (address: Address) => {
    navigate({ view: 'desk', tab: 'audit' });
    openXRay(address, 'recipe');
  };

  const deskTab: DeskTab = route.view === 'desk' ? route.tab : 'arb';

  return (
    <div className="min-h-screen text-[var(--fg)]">
      {route.view === 'landing' ? (
        <LandingPage
          composites={composites}
          byAddress={byAddress}
          audits={audits}
          totals={totals}
          factoryState={factoryState}
          onEnterDesk={(tab = 'arb') => navigate({ view: 'desk', tab })}
          onTryDemoWallet={handleTryDemoWallet}
          onInspectComposite={handleInspectFromLanding}
        />
      ) : (
        <>
          <Navbar
            activeTab={deskTab}
            onSelectTab={(tab) => navigate({ view: 'desk', tab })}
            onGoHome={() => navigate({ view: 'landing' })}
            blockNumber={factoryState?.blockNumber ?? config?.head ?? null}
            refreshing={refreshing}
            onRefresh={() => void loadAll(true)}
            connectedAddress={connectedAddress}
            connectedChainId={connectedChainId}
            watchedAddress={watchedAddress}
            onOpenWalletModal={() => setWalletModalOpen(true)}
          />

          <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            {error && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--bad)]/40 bg-[var(--bad)]/10 px-4 py-3 text-xs text-[#f0958f]">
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
              <div className="space-y-4 py-12">
                <div className="h-44 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--bg-1)]" />
                <div className="h-80 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--bg-1)]" />
              </div>
            ) : deskTab === 'arb' ? (
              <>
                <HeroStats
                  totals={totals}
                  composites={composites}
                  audits={audits}
                  factoryState={factoryState}
                  factoryError={factoryError}
                  onSelectComposite={(addr) => openXRay(addr, 'recipe')}
                />
                <ArbDesk
                  composites={composites}
                  audits={audits}
                  selectedAddress={selectedAddress}
                  selectedDetail={selectedDetail}
                  detailLoading={detailLoading}
                  onSelectComposite={setSelectedAddress}
                  onOpenXRay={(addr) => openXRay(addr, 'recipe')}
                />
                <DriftChart composite={activeComposite} />
              </>
            ) : deskTab === 'portfolio' ? (
              <PortfolioXRay
                activeAddress={activeWalletAddress ?? WATCH_PRESETS[0].address}
                isWatchMode={isWatchMode || !connectedAddress}
                byAddress={byAddress}
                audits={audits}
                onSelectWallet={handleWatchAddress}
                onSimulateExit={(addr) => openXRay(addr, 'exit')}
                onOpenXRay={(addr) => openXRay(addr, 'recipe')}
              />
            ) : deskTab === 'audit' ? (
              <div className="pt-8">
                <SafetyAuditTable
                  composites={composites}
                  audits={audits}
                  onOpenXRay={(addr) => openXRay(addr, 'recipe')}
                />
                <ActivityTape
                  items={activity}
                  onOpenXRay={(addr) => openXRay(addr, 'recipe')}
                />
              </div>
            ) : (
              <BasketLab
                composites={composites}
                byAddress={byAddress}
                factoryAddress={factoryState?.factoryAddress ?? ADDRESSES.compositeFactory}
                walletAddress={connectedAddress}
                onConnectWallet={() => setWalletModalOpen(true)}
              />
            )}
          </main>

          <footer className="border-t border-[var(--line)] bg-[var(--bg-1)]/60">
            <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 py-8 text-xs text-[var(--fg-3)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <button
                  type="button"
                  onClick={() => navigate({ view: 'landing' })}
                  className="cursor-pointer font-display text-base text-[var(--silver)] hover:text-white"
                >
                  prism
                </button>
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
        </>
      )}

      {walletToast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm rounded-xl border border-[var(--warn)]/40 bg-[var(--bg-2)] px-4 py-3 text-xs text-[var(--warn)] shadow-xl">
          {walletToast}
        </div>
      )}

      {walletModalOpen && (
        <WalletModal
          connectedAddress={connectedAddress}
          connectedChainId={connectedChainId}
          watchedAddress={watchedAddress}
          walletBusy={walletBusy}
          onWatchAddress={(addr) => {
            handleWatchAddress(addr);
            if (route.view === 'landing') {
              navigate({ view: 'desk', tab: 'portfolio' });
            }
          }}
          onClearWatch={handleClearWatch}
          onConnectWallet={() => void handleConnectWallet()}
          onSwitchChain={() => void handleSwitchChain()}
          onClose={() => setWalletModalOpen(false)}
        />
      )}

      {drawerComposite && audits.get(drawerComposite.address) && (
        <CompositeDrawer
          summary={drawerComposite}
          audit={audits.get(drawerComposite.address)!}
          byAddress={byAddress}
          factoryAddress={factoryState?.factoryAddress ?? ADDRESSES.compositeFactory}
          walletAddress={connectedAddress}
          activeWalletAddress={activeWalletAddress}
          isWatchMode={isWatchMode}
          initialTab={drawerInitialTab}
          onConnectWallet={() => setWalletModalOpen(true)}
          onClose={() => setDrawerAddress(null)}
          onSelectComposite={(addr) => openXRay(addr, 'recipe')}
        />
      )}
    </div>
  );
}
