import { formatUnits } from 'viem';
import type { RouteHop } from './types';

export function safeNum(value: string | number | null | undefined, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function safeBigInt(value: string | bigint | null | undefined): bigint {
  if (value === null || value === undefined || value === '') return 0n;
  if (typeof value === 'bigint') return value;
  try {
    return BigInt(value);
  } catch {
    return 0n;
  }
}

export function weiToNumber(value: string | bigint | null | undefined, decimals = 18): number {
  const b = safeBigInt(value);
  if (b === 0n) return 0;
  return safeNum(formatUnits(b, decimals));
}

export function formatUsd(value: number | null | undefined, opts?: { compact?: boolean; signed?: boolean }): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = opts?.signed && value > 0 ? '+' : value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (opts?.compact && abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (opts?.compact && abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(abs >= 100_000 ? 1 : 2)}K`;
  if (abs === 0) return '$0.00';
  if (abs < 0.01) return `${sign}<$0.01`;
  if (abs < 1) return `${sign}$${abs.toFixed(3)}`;
  if (abs < 100) return `${sign}$${abs.toFixed(2)}`;
  return `${sign}$${abs.toLocaleString('en-US', { maximumFractionDigits: abs >= 10_000 ? 0 : 2 })}`;
}

export function formatHype(value: number | null | undefined, opts?: { signed?: boolean; suffix?: boolean }): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = opts?.signed && value > 0 ? '+' : value < 0 ? '-' : '';
  const abs = Math.abs(value);
  let numStr: string;
  if (abs === 0) numStr = '0';
  else if (abs < 0.0001) numStr = '<0.0001';
  else if (abs < 0.01) numStr = abs.toFixed(5);
  else if (abs < 1) numStr = abs.toFixed(4);
  else if (abs < 100) numStr = abs.toFixed(3);
  else numStr = abs.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return `${sign}${numStr}${opts?.suffix === false ? '' : ' HYPE'}`;
}

export function formatBps(value: number | null | undefined, opts?: { signed?: boolean }): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const rounded = Math.round(value);
  const sign = opts?.signed !== false && rounded > 0 ? '+' : '';
  return `${sign}${rounded} bps`;
}

export function formatPct(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatTokenAmount(
  raw: string | bigint | null | undefined,
  decimals = 18,
  maxFraction = 4,
): string {
  const b = safeBigInt(raw);
  if (b === 0n) return '0';
  const full = formatUnits(b, decimals);
  const num = Number(full);
  if (!Number.isFinite(num)) return full;
  if (num > 0 && num < Math.pow(10, -maxFraction)) {
    return `<${Math.pow(10, -maxFraction).toFixed(maxFraction)}`;
  }
  if (num >= 1000) {
    return num.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  return num.toLocaleString('en-US', { maximumFractionDigits: maxFraction });
}

export function shortAddress(address: string | null | undefined, left = 6, right = 4): string {
  if (!address) return '—';
  if (address.length <= left + right + 1) return address;
  return `${address.slice(0, left)}…${address.slice(-right)}`;
}

export function relativeTime(tsMs: number | null | undefined): string {
  if (!tsMs) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 48) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}

export function maskToBinary(mask: bigint | string, length: number): string {
  const b = safeBigInt(mask);
  return `0b${b.toString(2).padStart(Math.max(1, length), '0')}`;
}

export function formatFeeTier(fee: number): string {
  if (fee === 8388608) return 'Dynamic (~1.00% est.)';
  const pct = fee / 10_000;
  return `${pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(pct < 0.1 ? 3 : 2)}%`;
}

export function formatRouteHop(hop: RouteHop): string {
  if (hop.kind === 'wrap') return 'wrap';
  if (hop.kind === 'outside') return hop.venue ? hop.venue : 'v3/outside';
  if (hop.fee === 8388608) {
    return hop.kind === 'launch' ? 'launch dyn' : 'dyn ~1%';
  }
  const pct = hop.fee / 10_000;
  const pctStr = `${pct % 1 === 0 ? pct.toFixed(2) : pct.toFixed(pct < 0.1 ? 3 : 2)}%`;
  if (hop.kind === 'hookless') return `v4 ${pctStr}`;
  return `${hop.kind} ${pctStr}`;
}

export function explorerAddressUrl(address: string): string {
  return `https://elysium.kinetiq.xyz/address/${address}`;
}

export function explorerTxUrl(txHash: string): string {
  return `https://elysium.kinetiq.xyz/tx/${txHash}`;
}

export function montraCompositeUrl(address: string): string {
  return `https://composites.montramarkets.xyz/c/${address}`;
}
