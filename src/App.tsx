import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityTape } from './components/ActivityTape';
import { ArbDesk } from './components/ArbDesk';
import { BasketLab } from './components/BasketLab';
import { CommandPalette } from './components/CommandPalette';
import { CompositeDrawer } from './components/CompositeDrawer';
import { DeskShell } from './components/DeskShell';
import { DriftChart } from './components/DriftChart';
import { HeroStats } from './components/HeroStats';
import { JudgeTour } from './components/JudgeTour';
import { LandingPage } from './components/LandingPage';
import { PortfolioXRay } from './components/PortfolioXRay';
import { SafetyAuditTable } from './components/SafetyAuditTable';
import { WalletModal } from './components/WalletModal';
import { Card } from './components/ui/card';
import { Skeleton } from './components/ui/skeleton';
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
  if (clean.startsWith('/desk/activity')) return { view: 'desk', tab: 'activity' };
  if (clean.startsWith('/desk/collateral')) return { view: 'desk', tab: 'collateral' };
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
  const [watchedAddress, setWatchedAddress] = useState<Address | null>(null);

  useEffect(() => {
    try {
      localStorage.removeItem('prism_watched_wallet');
    } catch {
      // Ignore storage errors
    }
  }, []);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletToast, setWalletToast] = useState<string | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Global Cmd+K / Ctrl+K listener
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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

  const { strandedCount, nestedCount } = useMemo(() => {
    let stranded = 0;
    let nested = 0;
    for (const c of composites) {
      if (c.stranded.length > 0) stranded += 1;
      if (audits.get(c.address)?.isNested) nested += 1;
    }
    return { strandedCount: stranded, nestedCount: nested };
  }, [composites, audits]);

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
        fetchActivity(25, force),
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

  const handleWatchAddress = useCallback((addr: Address) => {
    setWatchedAddress(addr);
  }, []);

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

  const openXRay = useCallback((address: string, tab: 'recipe' | 'exit' | 'holders' = 'recipe') => {
    setDrawerInitialTab(tab);
    setDrawerAddress(address);
    setSelectedAddress(address);
  }, []);

  // Interactive 5-step Judge Tour orchestrator (100% live mainnet data)
  const applyTourStep = useCallback(
    (idx: number) => {
      setTourStep(idx);
      const findBySym = (sym: string) =>
        composites.find((c) => c.symbol.toUpperCase() === sym.toUpperCase());

      if (idx === 0) {
        setDrawerAddress(null);
        handleWatchAddress(WATCH_PRESETS[0].address); // Nested DWSR7 vault
        navigate({ view: 'desk', tab: 'portfolio' });
      } else if (idx === 1) {
        setDrawerAddress(null);
        const elon = findBySym('ELON');
        if (elon) setSelectedAddress(elon.address);
        navigate({ view: 'desk', tab: 'arb' });
      } else if (idx === 2) {
        navigate({ view: 'desk', tab: 'audit' });
        const hypra = findBySym('HYPRATOP');
        if (hypra) openXRay(hypra.address, 'recipe');
      } else if (idx === 3) {
        handleWatchAddress(WATCH_PRESETS[2].address); // Top House Holder (~67 BEDROCK)
        const bedrock = findBySym('BEDROCK');
        if (bedrock) openXRay(bedrock.address, 'exit');
      } else if (idx === 4) {
        setDrawerAddress(null);
        navigate({ view: 'desk', tab: 'lab' });
      }
    },
    [composites, handleWatchAddress, navigate, openXRay],
  );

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
          loading={loading}
          onEnterDesk={(tab = 'arb') => navigate({ view: 'desk', tab })}
          onStartTour={() => applyTourStep(0)}
          onTryDemoWallet={handleTryDemoWallet}
          onInspectComposite={handleInspectFromLanding}
        />
      ) : (
        <DeskShell
          activeTab={deskTab}
          onSelectTab={(tab) => navigate({ view: 'desk', tab })}
          onGoHome={() => navigate({ view: 'landing' })}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenWalletModal={() => setWalletModalOpen(true)}
          onStartTour={() => applyTourStep(0)}
          blockNumber={factoryState?.blockNumber ?? config?.head ?? null}
          refreshing={refreshing}
          onRefresh={() => void loadAll(true)}
          connectedAddress={connectedAddress}
          connectedChainId={connectedChainId}
          watchedAddress={watchedAddress}
          onClearWatch={handleClearWatch}
          strandedCount={strandedCount}
          nestedCount={nestedCount}
        >
          {error && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-400">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadAll(true)}
                className="cursor-pointer rounded-md border border-red-500/30 px-3 py-1 text-xs font-medium hover:bg-red-500/15"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-6 pt-6 pb-12">
              <div className="space-y-2">
                <Skeleton className="h-7 w-48" />
                <Skeleton className="h-4 w-96 max-w-full" />
              </div>

              <Card className="overflow-hidden">
                <div className="grid grid-cols-2 divide-y divide-border sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="space-y-2 p-4">
                      <Skeleton className="h-3.5 w-24" />
                      <Skeleton className="h-7 w-28" />
                      <Skeleton className="h-3 w-32" />
                    </div>
                  ))}
                </div>
              </Card>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-2.5 lg:col-span-5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Card key={i} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-2">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-3.5 w-44" />
                        </div>
                        <div className="space-y-1.5">
                          <Skeleton className="ml-auto h-5 w-16" />
                          <Skeleton className="h-5 w-20" />
                        </div>
                      </div>
                      <Skeleton className="h-3 w-48" />
                    </Card>
                  ))}
                </div>
                <Card className="space-y-5 p-5 lg:col-span-7">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2">
                      <Skeleton className="h-5 w-44" />
                      <Skeleton className="h-3.5 w-72 max-w-full" />
                    </div>
                    <Skeleton className="h-6 w-24" />
                  </div>
                  <div className="grid grid-cols-3 gap-3 rounded-lg border border-border bg-background p-3.5">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="space-y-1.5">
                        <Skeleton className="h-3 w-16" />
                        <Skeleton className="h-4 w-20" />
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-2 w-full rounded-full" />
                  </div>
                  <div className="space-y-2.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="flex items-center justify-between gap-4">
                        <Skeleton className="h-3.5 w-40" />
                        <Skeleton className="h-3.5 w-20" />
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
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
          ) : deskTab === 'activity' ? (
            <div className="pt-8">
              <ActivityTape
                items={activity}
                loading={loading}
                onOpenXRay={(addr) => openXRay(addr, 'recipe')}
              />
            </div>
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
            </div>
          ) : (
            <BasketLab
              composites={composites}
              byAddress={byAddress}
              factoryAddress={factoryState?.factoryAddress ?? ADDRESSES.compositeFactory}
              walletAddress={connectedAddress}
              initialMode={deskTab === 'collateral' ? 'collateral' : 'designer'}
              onModeChange={(mode) =>
                navigate({ view: 'desk', tab: mode === 'collateral' ? 'collateral' : 'lab' })
              }
              onConnectWallet={() => setWalletModalOpen(true)}
            />
          )}
        </DeskShell>
      )}

      {walletToast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm rounded-xl border border-[var(--warn)]/40 bg-[var(--bg-2)] px-4 py-3 text-xs text-[var(--warn)] shadow-xl">
          {walletToast}
        </div>
      )}

      {paletteOpen && (
        <CommandPalette
          composites={composites}
          audits={audits}
          onNavigateDesk={(tab) => navigate({ view: 'desk', tab })}
          onGoHome={() => navigate({ view: 'landing' })}
          onOpenComposite={(addr) => {
            if (route.view === 'landing') navigate({ view: 'desk', tab: 'audit' });
            openXRay(addr, 'recipe');
          }}
          onWatchWallet={handleWatchAddress}
          onStartTour={() => applyTourStep(0)}
          onClose={() => setPaletteOpen(false)}
        />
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

      {tourStep !== null && (
        <JudgeTour
          stepIndex={tourStep}
          onStepChange={applyTourStep}
          onClose={() => setTourStep(null)}
        />
      )}
    </div>
  );
}
