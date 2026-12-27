import { safeNum, weiToNumber } from './format';
import type {
  Address,
  ArbSimulation,
  AuditFlag,
  CollateralAssessment,
  CompositeAudit,
  CompositeDetail,
  CompositeSummary,
  HealthGrade,
  LeafExposure,
  PortfolioDecomposition,
  SpectrumDecomposition,
  WalletHeldItem,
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
  const isNested = summary.legs.some((l) => l.kind === 'composite');

  let riskCount = 0;

  if (summary.byMontra) {
    flags.push({
      code: 'verified',
      label: 'Montra Verified',
      description: 'Created by Montra with a blue verification badge on the official site.',
      severity: 'verified',
    });
  }

  if (isNested) {
    flags.push({
      code: 'nested',
      label: 'Nested Basket',
      description: 'Holds one or more other Montra composites inside its recipe. Expand in X-Ray for flattened leaf exposure.',
      severity: 'info',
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
    isNested,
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
  // Per Montra /docs/pricing, depthHype is the HYPE depth within 5% (500 bps) of spot price
  // on the thinner side, so average execution impact is ~2.5% (250 bps) at size = depthHype.
  const effDepth = Math.max(depthHype, 0.0001);
  const priceImpactRatio = Math.min(0.45, (0.025 * sizeHype) / (effDepth + 0.05 * sizeHype));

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

// --- v2 Recursive Spectrum Decomposition & Lending Collateral Valuer ---

export function decomposeCompositeRecursive(
  composite: CompositeSummary,
  byAddress: Map<string, CompositeSummary>,
  maxAllowedDepth = 4,
): SpectrumDecomposition {
  const leafMap = new Map<string, LeafExposure>();
  let isNested = false;
  let maxDepth = 1;
  let nestedLegCount = 0;

  const visit = (
    node: CompositeSummary,
    parentWeightFraction: number,
    parentUsd: number | null,
    depth: number,
    topSourceSymbol: string,
    topSourceAddress: Address,
    visited: Set<string>,
  ) => {
    if (depth > maxDepth) maxDepth = depth;
    const nodeAddr = node.address.toLowerCase();
    const totalWeightBps = node.legs.reduce((acc, l) => acc + Math.max(0, l.weightBps), 0) || 10_000;

    for (const leg of node.legs) {
      const legFraction = (Math.max(0, leg.weightBps) / totalWeightBps) * parentWeightFraction;
      const legAddr = leg.address.toLowerCase();
      const childComposite =
        leg.kind === 'composite' ? byAddress.get(legAddr) ?? null : null;

      if (leg.kind === 'composite' && depth === 1) {
        isNested = true;
        nestedLegCount += 1;
      }

      if (childComposite && depth < maxAllowedDepth && !visited.has(legAddr)) {
        isNested = true;
        const nextVisited = new Set(visited);
        nextVisited.add(nodeAddr);
        nextVisited.add(legAddr);
        const childUsd = parentUsd !== null ? parentUsd * (Math.max(0, leg.weightBps) / totalWeightBps) : null;
        const srcSym = depth === 1 ? childComposite.symbol : topSourceSymbol;
        const srcAddr = depth === 1 ? childComposite.address : topSourceAddress;
        visit(childComposite, legFraction, childUsd, depth + 1, srcSym, srcAddr, nextVisited);
        continue;
      }

      const contribBps = legFraction * 10_000;
      const contribUsd = parentUsd !== null ? parentUsd * (Math.max(0, leg.weightBps) / totalWeightBps) : null;
      const existing = leafMap.get(legAddr);
      if (existing) {
        existing.weightBps += contribBps;
        if (contribUsd !== null) existing.usd = (existing.usd ?? 0) + contribUsd;
        const src = existing.sources.find((s) => s.address.toLowerCase() === topSourceAddress.toLowerCase());
        if (src) {
          src.contributionBps += contribBps;
          if (contribUsd !== null) src.contributionUsd = (src.contributionUsd ?? 0) + contribUsd;
        } else {
          existing.sources.push({
            symbol: topSourceSymbol,
            address: topSourceAddress,
            contributionBps: contribBps,
            contributionUsd: contribUsd,
          });
        }
      } else {
        leafMap.set(legAddr, {
          address: leg.address,
          symbol: leg.symbol,
          kind: leg.kind,
          weightBps: contribBps,
          usd: contribUsd,
          sources: [
            {
              symbol: topSourceSymbol,
              address: topSourceAddress,
              contributionBps: contribBps,
              contributionUsd: contribUsd,
            },
          ],
        });
      }
    }
  };

  const baseUsd = composite.value.usd;
  visit(
    composite,
    1,
    baseUsd,
    1,
    composite.symbol,
    composite.address,
    new Set([composite.address.toLowerCase()]),
  );

  const leaves = Array.from(leafMap.values()).sort((a, b) => b.weightBps - a.weightBps);
  const overlaps = leaves.filter((l) => l.sources.length >= 2);

  return {
    isNested,
    maxDepth,
    nestedLegCount,
    leaves,
    overlaps,
  };
}

export function decomposeWalletPortfolio(
  heldItems: WalletHeldItem[],
  byAddress: Map<string, CompositeSummary>,
): PortfolioDecomposition {
  let totalUsd = 0;
  let nestedHeldCount = 0;
  let maxDepth = 1;
  let strandedCount = 0;
  let harvestableCount = 0;

  const valued = heldItems.map((item) => {
    const shareCount = weiToNumber(item.balance, 18);
    const positionUsd =
      item.usd !== null && Number.isFinite(item.usd)
        ? item.usd
        : item.composite.value.usd !== null
          ? shareCount * item.composite.value.usd
          : 0;
    totalUsd += positionUsd;
    return { item, positionUsd };
  });

  // Ignore dust (< $0.01) when the wallet holds substantive positions so overlaps are real
  const substantive =
    totalUsd >= 1 ? valued.filter((v) => v.positionUsd >= 0.01) : valued;

  const leafMap = new Map<string, LeafExposure>();

  for (const { item, positionUsd } of substantive) {
    if (item.composite.stranded.length > 0) strandedCount += 1;
    if (item.composite.rewardsInside.length > 0) harvestableCount += 1;

    const positionWeight = totalUsd > 0 ? positionUsd / totalUsd : 0;

    // Enrich with global composite list if available for full recursive expansion
    const fullSummary = byAddress.get(item.composite.address.toLowerCase()) ?? item.composite;
    const decomp = decomposeCompositeRecursive(fullSummary, byAddress);
    if (decomp.isNested) nestedHeldCount += 1;
    if (decomp.maxDepth > maxDepth) maxDepth = decomp.maxDepth;

    for (const leaf of decomp.leaves) {
      const leafWeightInPortfolio = positionWeight * leaf.weightBps;
      const leafUsd = positionUsd * (leaf.weightBps / 10_000);
      const key = leaf.address.toLowerCase();

      // Preserve intra-basket nested paths (e.g. DWSR7 -> ELON, DWSR7 -> COMPUTE)
      // while linking each source chip to a valid clickable composite address.
      const expandedSources = decomp.isNested
        ? leaf.sources
            .map((src) => {
              const contribBps = positionWeight * src.contributionBps;
              const contribUsd = positionUsd * (src.contributionBps / 10_000);
              const isDirect = src.address.toLowerCase() === fullSummary.address.toLowerCase();
              return {
                symbol: isDirect
                  ? `${fullSummary.symbol} (direct)`
                  : `${fullSummary.symbol} → ${src.symbol}`,
                address: src.address,
                contributionBps: contribBps,
                contributionUsd: contribUsd,
              };
            })
            .filter((s) => s.contributionBps >= 1)
        : leafWeightInPortfolio >= 1
          ? [
              {
                symbol: fullSummary.symbol,
                address: fullSummary.address,
                contributionBps: leafWeightInPortfolio,
                contributionUsd: leafUsd,
              },
            ]
          : [];

      const existing = leafMap.get(key);
      if (existing) {
        existing.weightBps += leafWeightInPortfolio;
        existing.usd = (existing.usd ?? 0) + leafUsd;
        for (const s of expandedSources) {
          const match = existing.sources.find(
            (e) => e.symbol === s.symbol && e.address.toLowerCase() === s.address.toLowerCase(),
          );
          if (match) {
            match.contributionBps += s.contributionBps;
            match.contributionUsd = (match.contributionUsd ?? 0) + (s.contributionUsd ?? 0);
          } else {
            existing.sources.push(s);
          }
        }
      } else {
        leafMap.set(key, {
          address: leaf.address,
          symbol: leaf.symbol,
          kind: leaf.kind,
          weightBps: leafWeightInPortfolio,
          usd: leafUsd,
          sources: expandedSources,
        });
      }
    }
  }

  const leaves = Array.from(leafMap.values()).sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));
  const overlaps = leaves.filter((l) => l.sources.length >= 2);

  return {
    totalUsd,
    heldCount: substantive.length,
    nestedHeldCount,
    maxDepth,
    strandedCount,
    harvestableCount,
    leaves,
    overlaps,
  };
}

export function minUnitsUsdFloor(decimals: number, usdPrice: number | null): number {
  if (!usdPrice || !Number.isFinite(usdPrice) || usdPrice <= 0) return 0;
  return (1_000_000 / Math.pow(10, decimals)) * usdPrice;
}

function classifyLegLtv(symbol: string, kind: string): { baseLtvPct: number; reason: string; isEquity: boolean } {
  const sym = symbol.toUpperCase();
  // Detect leveraged ETP/synth tokens BEFORE generic quote/equity checks
  if (sym.startsWith('XYZ:') || /3[LS]$/.test(sym) || /5[LS]$/.test(sym)) {
    return {
      baseLtvPct: 25,
      reason: '3× leveraged asset — high volatility decay risk',
      isEquity: true,
    };
  }
  if (sym === 'UBTC' || sym === 'WBTC') {
    return { baseLtvPct: 75, reason: 'Wrapped BTC quote asset', isEquity: false };
  }
  if (kind === 'wrapped' || sym === 'WHYPE' || sym === 'KHYPE' || sym === 'USDC') {
    return { baseLtvPct: 80, reason: 'Deep native / stable quote asset', isEquity: false };
  }
  if (sym.startsWith('EQ') || sym === 'WSPYX' || sym === 'WQQQX' || sym === 'WNVDAX') {
    return { baseLtvPct: 65, reason: 'Tokenized equity (issuer & market-hours risk)', isEquity: true };
  }
  if (kind === 'quote' || sym === 'KNTQ' || sym === 'MONTRA') {
    return { baseLtvPct: 68, reason: 'Ecosystem quote / governance token', isEquity: false };
  }
  if (kind === 'composite') {
    return { baseLtvPct: 60, reason: 'Nested composite (adds liquidation hops)', isEquity: false };
  }
  if (kind === 'launch') {
    return { baseLtvPct: 30, reason: 'Montra launch token (volatile / thin depth)', isEquity: false };
  }
  return { baseLtvPct: 40, reason: 'Unclassified ERC-20 leg', isEquity: false };
}

export function assessCollateral(
  summary: CompositeSummary,
  detail: CompositeDetail | null,
): CollateralAssessment {
  const hasUnpriced = summary.value.unpriced.length > 0;
  const hasStale = (summary.value.stale?.length ?? 0) > 0;
  const oraclePass = summary.value.trusted && !hasUnpriced && !hasStale && (summary.value.usd ?? 0) > 0;

  let oracleReason = 'All underlying legs carry fresh, trusted reference prices (all-or-nothing pass).';
  if (!oraclePass) {
    if (hasUnpriced) {
      oracleReason = `Rejected: ${summary.value.unpriced.length} leg(s) lack a trusted price. Per Montra lending spec, never value a partial basket.`;
    } else if (hasStale) {
      oracleReason = `Rejected: ${summary.value.stale.length} leg(s) have stale prices.`;
    } else {
      oracleReason = 'Rejected: composite NAV is marked untrusted by indexer.';
    }
  }

  let weakestLeg: CollateralAssessment['weakestLeg'] = null;
  let hasEquityIssuerRisk = false;
  let hasNestedLeg = false;

  for (const leg of summary.legs) {
    const info = classifyLegLtv(leg.symbol, leg.kind);
    if (info.isEquity) hasEquityIssuerRisk = true;
    if (leg.kind === 'composite') hasNestedLeg = true;
    if (!weakestLeg || info.baseLtvPct < weakestLeg.baseLtvPct) {
      weakestLeg = {
        symbol: leg.symbol,
        kind: leg.kind,
        baseLtvPct: info.baseLtvPct,
        reason: info.reason,
      };
    }
  }

  let maxLtvPct = oraclePass ? (weakestLeg?.baseLtvPct ?? 50) : 0;
  const penalties: string[] = [];

  if (oraclePass && hasNestedLeg) {
    maxLtvPct -= 10;
    penalties.push('−10% nested composite complexity haircut');
  }
  if (oraclePass && summary.inKindOnly) {
    maxLtvPct -= 10;
    penalties.push('−10% in-kind-only exit (no HYPE zap route)');
  }
  if (oraclePass && summary.stranded.length > 0) {
    maxLtvPct -= 10;
    penalties.push(`−10% stranded rewards (${summary.stranded.length} legs)`);
  }
  if (oraclePass && !summary.byMontra) {
    maxLtvPct -= 5;
    penalties.push('−5% permissionless (non-house) composite discount');
  }
  if (oraclePass && (summary.nameShared || summary.linkName)) {
    maxLtvPct -= 5;
    penalties.push('−5% shared/look-alike name verification risk');
  }

  maxLtvPct = oraclePass ? Math.max(10, Math.min(80, maxLtvPct)) : 0;
  const liquidationThresholdPct = oraclePass ? Math.min(90, maxLtvPct + 8) : 0;
  const haircutPct = 100 - maxLtvPct;

  const mainPool = detail?.pools?.find((p) => p.main) ?? null;
  const maxLiquidatableHype = mainPool
    ? weiToNumber(mainPool.depthHype, 18)
    : summary.pool
      ? weiToNumber(summary.pool.depthHype, 18)
      : null;

  return {
    oraclePass,
    oracleReason,
    maxLtvPct,
    liquidationThresholdPct,
    haircutPct,
    weakestLeg,
    penalties,
    hasEquityIssuerRisk,
    maxLiquidatableHype,
  };
}
