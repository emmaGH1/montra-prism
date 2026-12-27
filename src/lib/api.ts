import type {
  ActivityResponse,
  AssetsResponse,
  CompositeDetail,
  CompositesConfig,
  CompositesListResponse,
  CompositeSummary,
  HoldersResponse,
  SeriesRange,
  SeriesResponse,
  WalletCompositesResponse,
} from './types';

export const MONTRA_API_BASE = 'https://api.montramarkets.xyz';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

async function getJson<T>(path: string, ttlMs = 20_000, force = false): Promise<T> {
  const now = Date.now();
  if (!force) {
    const hit = cache.get(path) as CacheEntry<T> | undefined;
    if (hit && hit.expiresAt > now) return hit.data;

    const pending = inflight.get(path) as Promise<T> | undefined;
    if (pending) return pending;
  }

  const req = (async () => {
    const res = await fetch(`${MONTRA_API_BASE}${path}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Montra API ${res.status} on ${path}`);
    }
    const data = (await res.json()) as T;
    cache.set(path, { data, expiresAt: Date.now() + ttlMs });
    return data;
  })().finally(() => {
    inflight.delete(path);
  });

  inflight.set(path, req);
  return req;
}

export function fetchConfig(force = false): Promise<CompositesConfig> {
  return getJson<CompositesConfig>('/api/composites/config', 30_000, force);
}

export async function fetchAllComposites(force = false): Promise<{
  composites: CompositeSummary[];
  totals: CompositesListResponse['totals'];
}> {
  const all: CompositeSummary[] = [];
  let cursor: string | null = null;
  let totals: CompositesListResponse['totals'] = {
    composites: 0,
    priced: 0,
    heldUsd: 0,
    holders: 0,
  };

  for (let page = 0; page < 5; page += 1) {
    const qs: string = cursor
      ? `/api/composites?limit=60&cursor=${encodeURIComponent(cursor)}`
      : '/api/composites?limit=60';
    const data: CompositesListResponse = await getJson<CompositesListResponse>(qs, 15_000, force);
    totals = data.totals;
    all.push(...data.composites);
    if (!data.next || data.composites.length === 0) break;
    cursor = data.next;
  }

  // Deduplicate by address in case cursor overlaps during pagination
  const deduped = new Map<string, CompositeSummary>();
  for (const item of all) {
    deduped.set(item.address.toLowerCase(), item);
  }

  return {
    composites: Array.from(deduped.values()),
    totals,
  };
}

export function fetchCompositeDetail(address: string, force = false): Promise<CompositeDetail> {
  return getJson<CompositeDetail>(`/api/composites/${address.toLowerCase()}`, 25_000, force);
}

export function fetchCompositeSeries(
  address: string,
  range: SeriesRange,
  force = false,
): Promise<SeriesResponse> {
  return getJson<SeriesResponse>(
    `/api/composites/${address.toLowerCase()}/series?range=${range}`,
    45_000,
    force,
  );
}

export function fetchCompositeHolders(address: string, force = false): Promise<HoldersResponse> {
  return getJson<HoldersResponse>(
    `/api/composites/${address.toLowerCase()}/holders`,
    30_000,
    force,
  );
}

export function fetchActivity(limit = 25, force = false): Promise<ActivityResponse> {
  return getJson<ActivityResponse>(`/api/composites/activity?limit=${limit}`, 10_000, force);
}

export function clearApiCache(): void {
  cache.clear();
}

export function fetchAssets(force = false): Promise<AssetsResponse> {
  return getJson<AssetsResponse>('/api/composites/assets', 30_000, force);
}

export function fetchWalletComposites(
  wallet: string,
  force = false,
): Promise<WalletCompositesResponse> {
  return getJson<WalletCompositesResponse>(
    `/api/wallets/${wallet.toLowerCase()}/composites`,
    10_000,
    force,
  );
}
