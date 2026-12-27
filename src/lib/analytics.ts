import { safeNum, weiToNumber } from './format';
import type {
  ArbSimulation,
  AuditFlag,
  CompositeAudit,
  CompositeDetail,
  CompositeSummary,
  HealthGrade,
} from './types';

export const DYNAMIC_FEE_FLAG = 8388608; // 0x800000 Uniswap v4 dynamic fee sentinel
const DYNAMIC_LAUNCH_FEE_BPS_ESTIMATE = 100; // ~1.00% estimate for Montra launch hook pools
export const DEEP_POOL_MIN_HYPE = 1.0;

export function getPoolSpreadBps(summary: CompositeSummary): number | null {
  if (!summary.pool) return null;
  if (typeof summary.pool.premiumBps === 'number' && Number.isFinite(summary.pool.premiumBps)) {
    return summary.pool.premiumBps;
  }
  const nav = safeNum(summary.value.hype, 0);
  const price = safeNum(summary.pool.price, 0);
  if (nav <= 0 || price <= 0) return null;
  return ((price - nav) / nav) * 10_000;
}

export function getHypercoreSpreadBps(summary: CompositeSummary): number | null {
  if (!summary.pool || !summary.value.hypercore) return null;
  const hc = safeNum(summary.value.hypercore.hype, 0);
  const price = safeNum(summary.pool.price, 0);
  if (hc <= 0 || price <= 0) return null;
  return ((price - hc) / hc) * 10_000;
}

export function auditComposite(summary: CompositeSummary): CompositeAudit {
  const flags: AuditFlag[] = [];
  const depthHypeNum = summary.pool ? weiToNumber(summary.pool.depthHype, 18) : 0;
  const hasDeepPool = Boolean(summary.pool && depthHypeNum >= DEEP_POOL_MIN_HYPE);
  const spreadBps = getPoolSpreadBps(summary);
  const hcSpreadBps = getHypercoreSpreadBps(summary);

  let riskCount = 0;

  if (summary.byMontra) {
    flags.push({
      code: 'verified',
      label: 'Montra Verified',
      description: 'Created by Montra with a blue verification badge on the official site.',
      severity: 'verified',
    });
  }

  if (summary.stranded.length > 0) {
    riskCount += 2;
    flags.push({
      code: 'stranded',
      label: `${summary.stranded.length} Stranded`,
      description: `Creator omitted claimMask bits for ${summary.stranded.length} reward-bearing token${summary.stranded.length > 1 ? 's' : ''}. Accrued holder rewards are permanently unclaimable.`,
      severity: 'high',
    });
  }

  if (summary.nameShared || summary.linkName) {
    riskCount += 1;
    flags.push({
      code: 'name_flagged',
      label: summary.linkName ? 'Look-alike Name' : 'Shared Name',
      description: summary.linkName
        ? 'Name resembles an official or external token/link. Always verify by contract address.'
        : 'Another composite shares this name or symbol. Identify by contract address.',
      severity: 'warn',
    });
  }

  if (summary.inKindOnly) {
    riskCount += 1;
    flags.push({
      code: 'in_kind_only',
      label: 'In-Kind Only',
      description: 'At least one leg lacks a HYPE pool route through CompositeZapV3. Must mint/redeem with raw tokens.',
      severity: 'warn',
    });
  }

  if (!summary.pool) {
    riskCount += 1;
    flags.push({
      code: 'no_pool',
      label: 'No Pool',
      description: 'No secondary Uniswap v4 pool exists. Accessible only via primary mint/redeem or zap.',
      severity: 'warn',
    });
  } else if (depthHypeNum < DEEP_POOL_MIN_HYPE) {
    riskCount += 1;
    flags.push({
      code: 'thin_pool',
      label: 'Thin Pool',
      description: `Pool depth is ${depthHypeNum.toFixed(3)} HYPE (below the 1 HYPE liquidity threshold). High slippage risk.`,
      severity: 'warn',
    });
  }

  if (
    !summary.value.trusted ||
    summary.value.unpriced.length > 0 ||
    (summary.value.stale && summary.value.stale.length > 0)
  ) {
    riskCount += 1;
    flags.push({
      code: 'untrusted_nav',
      label: 'Stale / Unpriced',
      description: 'One or more underlying legs lack a fresh or trusted reference price.',
      severity: 'warn',
    });
  }

  if (summary.rewardsInside.length > 0) {
    flags.push({
      code: 'harvestable',
      label: 'Rewards Inside',
      description: `Collects holder rewards from underlying Montra launch tokens (${summary.rewardsInside.map((r) => r.symbol).join(', ')}).`,
      severity: 'info',
    });
  }

  let grade: HealthGrade = 'B';
  if (summary.stranded.length > 0 || (!summary.value.trusted && summary.heldUsd !== null && summary.heldUsd > 0)) {
    grade = 'Caution';
  } else if (hasDeepPool && summary.value.trusted && !summary.inKindOnly && !summary.nameShared && !summary.linkName) {
    grade = 'A';
  } else if (riskCount >= 2 || summary.linkName) {
    grade = 'C';
  }

  return {
    grade,
    flags,
    hasDeepPool,
    depthHypeNum,
    spreadBps,
    hcSpreadBps,
    riskCount,
  };
}

function estimateRouteFeeBps(detail: CompositeDetail | null): {
  routeFeeBps: number;
  hasDynamicFeeEstimate: boolean;
  routeFeeReady: boolean;
} {
  if (!detail || !detail.recipe || detail.recipe.length === 0) {
    return { routeFeeBps: 0, hasDynamicFeeEstimate: false, routeFeeReady: false };
  }

  let weightedFeeBps = 0;
  let totalWeight = 0;
  let hasDynamic = false;

  for (const leg of detail.recipe) {
    const w = leg.weightBps > 0 ? leg.weightBps : 0;
    if (w === 0) continue;
    totalWeight += w;

    // Wrapped HYPE needs no swap fee (just wrap/unwrap)
    if (leg.kind === 'wrapped') continue;

    const hops = leg.route?.hops ?? [];
    if (hops.length === 0) {
      continue;
    }

    let legFeeBps = 0;
    for (const hop of hops) {
      if (hop.fee === DYNAMIC_FEE_FLAG || hop.kind === 'launch') {
        hasDynamic = true;
        legFeeBps += DYNAMIC_LAUNCH_FEE_BPS_ESTIMATE;
      } else if (hop.fee >= 0 && hop.fee < 1_000_000) {
        legFeeBps += hop.fee / 100; // Uniswap fee pips -> bps (3000 -> 30 bps)
      }
    }
    weightedFeeBps += (legFeeBps * w);
  }

  return {
    routeFeeBps: totalWeight > 0 ? weightedFeeBps / totalWeight : 0,
    hasDynamicFeeEstimate: hasDynamic,
    routeFeeReady: true,
  };
}

function computeNetProfitHype(
  sizeHype: number,
  grossSpreadRatio: number,
  poolFeeRatio: number,
  routeFeeRatio: number,
  depthHype: number,
): {
  grossProfitHype: number;
  poolFeeHype: number;
  routeFeeHype: number;
  impactCostHype: number;
  netProfitHype: number;
  priceImpactRatio: number;
} {
  // Smooth constant-product-like price impact estimate anchored on API's depthHype
  const effDepth = Math.max(depthHype, 0.0001);
  const priceImpactRatio = sizeHype / (sizeHype + effDepth * 2);

  const grossProfitHype = sizeHype * grossSpreadRatio;
  const poolFeeHype = sizeHype * poolFeeRatio;
  const routeFeeHype = sizeHype * routeFeeRatio;
  const impactCostHype = sizeHype * priceImpactRatio;
  const netProfitHype = grossProfitHype - poolFeeHype - routeFeeHype - impactCostHype;

  return {
    grossProfitHype,
    poolFeeHype,
    routeFeeHype,
    impactCostHype,
    netProfitHype,
    priceImpactRatio,
  };
}

export function simulateArbitrage(
  summary: CompositeSummary,
  detail: CompositeDetail | null,
  sizeHype: number,
): ArbSimulation | null {
  const navHype = safeNum(summary.value.hype, 0);
  const poolPriceHype = safeNum(summary.pool?.price, 0);
  if (navHype <= 0 || poolPriceHype <= 0 || !summary.pool) return null;

  const mainPool = detail?.pools?.find((p) => p.main) ?? null;
  const poolFeeRaw = mainPool?.fee ?? 3000;
  const poolFeeBps = poolFeeRaw === DYNAMIC_FEE_FLAG ? DYNAMIC_LAUNCH_FEE_BPS_ESTIMATE : poolFeeRaw / 100;

  const depthHype = mainPool
    ? weiToNumber(mainPool.depthHype, 18)
    : weiToNumber(summary.pool.depthHype, 18);

  const { routeFeeBps, hasDynamicFeeEstimate, routeFeeReady } = estimateRouteFeeBps(detail);

  const rawDiffRatio = (poolPriceHype - navHype) / navHype;
  const absSpreadRatio = Math.abs(rawDiffRatio);
  const grossSpreadBps = absSpreadRatio * 10_000;
  const direction: ArbSimulation['direction'] =
    rawDiffRatio > 0.0001
      ? 'mint-and-sell'
      : rawDiffRatio < -0.0001
        ? 'buy-and-redeem'
        : 'flat';

  const poolFeeRatio = poolFeeBps / 10_000;
  const routeFeeRatio = routeFeeBps / 10_000;

  const calc = computeNetProfitHype(sizeHype, absSpreadRatio, poolFeeRatio, routeFeeRatio, depthHype);

  // Numerical scan for optimal HYPE trade size in [0.05, max(25, depthHype)]
  const maxScan = Math.min(50, Math.max(2, depthHype));
  let optimalSizeHype = 0;
  let optimalProfitHype = -Infinity;
  const steps = 120;
  for (let i = 1; i <= steps; i += 1) {
    const s = (maxScan * i) / steps;
    const c = computeNetProfitHype(s, absSpreadRatio, poolFeeRatio, routeFeeRatio, depthHype);
    if (c.netProfitHype > optimalProfitHype) {
      optimalProfitHype = c.netProfitHype;
      optimalSizeHype = s;
    }
  }
  if (optimalProfitHype < 0) {
    optimalSizeHype = 0;
    optimalProfitHype = 0;
  }

  const navUsd = summary.value.usd;
  const hypeUsd =
    detail?.hypeUsd ?? (navUsd !== null && navHype > 0 ? navUsd / navHype : null);

  const hcHype = summary.value.hypercore ? safeNum(summary.value.hypercore.hype, 0) : null;
  const hcSpreadBps = hcHype && hcHype > 0 ? ((poolPriceHype - hcHype) / hcHype) * 10_000 : null;

  const netSpreadBps = sizeHype > 0 ? (calc.netProfitHype / sizeHype) * 10_000 : 0;
  const breakevenSpreadBps = poolFeeBps + routeFeeBps + calc.priceImpactRatio * 10_000;

  let verdict: ArbSimulation['verdict'] = 'negative';
  if (calc.netProfitHype > 0.0005 && netSpreadBps >= 5) verdict = 'executable';
  else if (calc.netProfitHype >= -0.002 && grossSpreadBps >= poolFeeBps) verdict = 'thin-edge';

  const sharesEstimate =
    direction === 'buy-and-redeem' ? sizeHype / poolPriceHype : sizeHype / navHype;

  return {
    direction,
    poolPriceHype,
    navHype,
    hypercoreHype: hcHype && hcHype > 0 ? hcHype : null,
    hypeUsd,
    grossSpreadBps,
    hcSpreadBps,
    poolFeeBps,
    routeFeeBps,
    hasDynamicFeeEstimate: hasDynamicFeeEstimate || poolFeeRaw === DYNAMIC_FEE_FLAG,
    routeFeeReady,
    priceImpactBps: calc.priceImpactRatio * 10_000,
    depthHype,
    sizeHype,
    grossProfitHype: calc.grossProfitHype,
    poolFeeHype: calc.poolFeeHype,
    routeFeeHype: calc.routeFeeHype,
    impactCostHype: calc.impactCostHype,
    netProfitHype: calc.netProfitHype,
    netProfitUsd: hypeUsd !== null ? calc.netProfitHype * hypeUsd : null,
    netSpreadBps,
    breakevenSpreadBps,
    optimalSizeHype,
    optimalProfitHype,
    verdict,
    sharesEstimate,
  };
}
