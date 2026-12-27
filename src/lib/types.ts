export type Address = `0x${string}`;

export interface CompositesConfig {
  state: string;
  refusal: string | null;
  factory: Address;
  factories: Address[];
  open: boolean;
  current: boolean;
  zap: Address;
  wrapped: Address;
  poolManager: Address;
  maxAssets: number;
  minUnits: string;
  deadShares: string;
  vault: boolean;
  minPoolDepthHype: string;
  maxImageBytes: number;
  images: string;
  made: Array<{ factory: Address; count: number }>;
  scannedTo: number;
  head: number;
}

export interface CompositeLegSummary {
  address: Address;
  symbol: string;
  kind: string;
  weightBps: number;
  imageUrl: string | null;
}

export interface CompositeRewardInside {
  address: Address;
  symbol: string;
  kind: string;
  decimals: number;
  perShare: string;
  birthPerShare: string;
  usd: number | null;
}

export interface CompositeValue {
  usd: number | null;
  hype: string | null;
  trusted: boolean;
  at: number;
  inputsAt: number;
  asOfBlock: number;
  unpriced: Address[];
  stale: Address[];
  change24hPct: number | null;
  hypercore: {
    usd: number | null;
    hype: string | null;
  } | null;
}

export interface CompositePoolSummary {
  poolId: `0x${string}`;
  price: string | null;
  reserveHype: string | null;
  depthHype: string | null;
  volume24hHype: string | null;
  premiumBps: number | null;
}

export interface CompositeSummary {
  address: Address;
  name: string;
  symbol: string;
  nameShared: boolean;
  house: boolean;
  linkName: boolean;
  byMontra: boolean;
  creator: Address;
  createdAt: number;
  legs: CompositeLegSummary[];
  rewardsInside: CompositeRewardInside[];
  supply: string;
  holders: number;
  value: CompositeValue;
  heldUsd: number | null;
  launchUsd: number | null;
  stranded: Address[];
  pool: CompositePoolSummary | null;
  inKindOnly: boolean;
  spark: Array<number | null>;
  change30dPct: number | null;
  barred: boolean;
  imageUrl: string | null;
}

export interface CompositesListResponse {
  composites: CompositeSummary[];
  next: string | null;
  totals: {
    composites: number;
    priced: number;
    heldUsd: number;
    untrustedHeldUsd?: number;
    holders: number;
  };
}

export interface RouteHop {
  kind: string;
  venue: string | null;
  poolId: `0x${string}`;
  currency0: Address;
  currency1: Address;
  fee: number;
  tickSpacing: number;
  hooks: Address;
}

export interface RecipeLeg {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  kind: string;
  usd: number | null;
  usdBasis: string | null;
  usdAt: number | null;
  trusted: boolean;
  rewardAsset: Address | null;
  launch: boolean;
  route: { hops: RouteHop[] } | null;
  imageUrl: string | null;
  blocked: string | null;
  position: number;
  claims: boolean;
  rewards: string | null;
  role: string | null;
  balance: string;
  perShare: string;
  birthPerShare: string;
  weightBps: number;
  birthWeightBps: number;
}

export interface PoolInfo {
  poolId: `0x${string}`;
  fee: number;
  tickSpacing: number;
  price: string | null;
  sqrtPriceX96: string;
  tick: number;
  liquidity: string;
  reserveHype: string;
  reserveShares: string;
  depthHype: string;
  swaps: number;
  volumeHype: string;
  volume24hHype: string;
  lastSwapAt: number | null;
  createdAt: number;
  main: boolean;
}

export interface CompositeUsedIn {
  address: Address;
  name: string;
  symbol: string;
  weightBps?: number;
}

export interface CompositeDetail extends CompositeSummary {
  factory: Address;
  index: number;
  claimMask: string;
  createdTx: `0x${string}`;
  recipe: RecipeLeg[];
  pools: PoolInfo[];
  totals: {
    mints?: number;
    redeems?: number;
    zapBuys?: number;
    zapSells?: number;
    zapHypeIn?: string;
    zapHypeOut?: string;
  };
  usedIn: CompositeUsedIn[];
  asOfBlock: number;
  hypeUsd: number | null;
}

export type SeriesRange = '24h' | '7d' | '30d';

export interface SeriesPoint {
  t: number;
  usd: number | null;
  hype: string | null;
  trusted: boolean;
  pool: string | null;
  premiumBps: number | null;
  supply: string;
  holders: number;
  minted: string;
  redeemed: string;
  volumeHype: string;
}

export interface SeriesResponse {
  range: SeriesRange;
  bucketSeconds: number;
  points: SeriesPoint[];
}

export interface HolderEntry {
  address: Address;
  balance: string;
  pct: number;
  label: string | null;
}

export interface HoldersResponse {
  holders: HolderEntry[];
}

export interface ActivityItem {
  id: string;
  composite: Address;
  symbol: string;
  shares: string;
  txHash: `0x${string}`;
  block: number;
  t: number;
  kind: string;
  account: Address | null;
  to: Address | null;
  hype: string | null;
  amounts: string[];
  skipped: string[];
}

export interface ActivityResponse {
  activity: ActivityItem[];
  next: string | null;
}

export type AuditSeverity = 'verified' | 'info' | 'warn' | 'high';

export interface AuditFlag {
  code:
    | 'verified'
    | 'nested'
    | 'harvestable'
    | 'stranded'
    | 'name_flagged'
    | 'in_kind_only'
    | 'thin_pool'
    | 'no_pool'
    | 'untrusted_nav';
  label: string;
  description: string;
  severity: AuditSeverity;
}

export type HealthGrade = 'A' | 'B' | 'C' | 'Caution';

export interface CompositeAudit {
  grade: HealthGrade;
  flags: AuditFlag[];
  hasDeepPool: boolean;
  isNested: boolean;
  depthHypeNum: number;
  spreadBps: number | null;
  hcSpreadBps: number | null;
  riskCount: number;
}

export interface ArbSimulation {
  direction: 'mint-and-sell' | 'buy-and-redeem' | 'flat';
  poolPriceHype: number;
  navHype: number;
  hypercoreHype: number | null;
  hypeUsd: number | null;
  grossSpreadBps: number;
  hcSpreadBps: number | null;
  poolFeeBps: number;
  routeFeeBps: number;
  hasDynamicFeeEstimate: boolean;
  routeFeeReady: boolean;
  priceImpactBps: number;
  depthHype: number;
  sizeHype: number;
  grossProfitHype: number;
  poolFeeHype: number;
  routeFeeHype: number;
  impactCostHype: number;
  netProfitHype: number;
  netProfitUsd: number | null;
  netSpreadBps: number;
  breakevenSpreadBps: number;
  optimalSizeHype: number;
  optimalProfitHype: number;
  verdict: 'executable' | 'thin-edge' | 'negative';
  sharesEstimate: number;
}

export interface OnChainFactoryState {
  factoryAddress: Address;
  registryResolved: boolean;
  count: number;
  implementation: Address;
  blockNumber: number;
  latencyMs?: number;
}

export interface OnChainCompositeState {
  isComposite: boolean;
  assets: Address[];
  claimMask: bigint;
  totalSupply: bigint;
  previewRedeem: bigint[];
  userBalance: bigint | null;
  blockNumber: number;
}

// --- v2 Types: Catalog Assets, Wallet Look-Through, Recursion, Collateral, Alerts, Routing ---

export interface CatalogAsset {
  address: Address;
  symbol: string;
  name: string | null;
  decimals: number;
  kind: string;
  usd: number | null;
  usdBasis: string | null;
  usdAt: number | null;
  trusted: boolean;
  rewardAsset: Address | null;
  launch: boolean;
  route: { hops: RouteHop[] } | null;
  imageUrl: string | null;
  blocked: string | null;
}

export interface AssetsResponse {
  assets: CatalogAsset[];
}

export interface WalletHeldItem {
  composite: CompositeSummary;
  balance: string;
  usd: number | null;
}

export interface WalletCompositesResponse {
  held: WalletHeldItem[];
  created: CompositeSummary[];
}

export interface LeafExposure {
  address: Address;
  symbol: string;
  kind: string;
  weightBps: number;
  usd: number | null;
  sources: Array<{
    symbol: string;
    address: Address;
    contributionBps: number;
    contributionUsd: number | null;
  }>;
}

export interface SpectrumDecomposition {
  isNested: boolean;
  maxDepth: number;
  nestedLegCount: number;
  leaves: LeafExposure[];
  overlaps: LeafExposure[];
}

export interface PortfolioDecomposition {
  totalUsd: number;
  heldCount: number;
  nestedHeldCount: number;
  maxDepth: number;
  strandedCount: number;
  harvestableCount: number;
  leaves: LeafExposure[];
  overlaps: LeafExposure[];
}

export interface CollateralAssessment {
  oraclePass: boolean;
  oracleReason: string;
  maxLtvPct: number;
  liquidationThresholdPct: number;
  haircutPct: number;
  weakestLeg: {
    symbol: string;
    kind: string;
    baseLtvPct: number;
    reason: string;
  } | null;
  penalties: string[];
  hasEquityIssuerRisk: boolean;
  maxLiquidatableHype: number | null;
}

export interface SpreadAlertRule {
  id: string;
  target: 'any-deep' | Address;
  symbolLabel: string;
  thresholdBps: number;
  createdAt: number;
}

export interface SpreadAlertEvent {
  ruleId: string;
  compositeAddress: Address;
  symbol: string;
  spreadBps: number;
  thresholdBps: number;
  direction: 'above' | 'below';
}

export interface WatchPreset {
  address: Address;
  label: string;
  shortDesc: string;
  tag: string;
}

export type DeskTab = 'arb' | 'portfolio' | 'audit' | 'activity' | 'lab' | 'collateral';
export type AppRoute = { view: 'landing' } | { view: 'desk'; tab: DeskTab };
