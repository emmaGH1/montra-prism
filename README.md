# Prism · Montra Composites Desk

**Live App:** [emmagh1.github.io/montra-prism](https://emmagh1.github.io/montra-prism/)  
**Built for:** [Montra Holidays · Composites Competition](https://composites.montramarkets.xyz/competition) (Elysium chain `99901`)

Prism is a zero-backend companion desk for **Montra Composites** — fixed-recipe, immutable ERC-20 baskets minted and redeemed in kind on Elysium. It combines a live secondary-vs-primary arbitrage simulator, a full-ecosystem safety auditor across all deployed composites, and a trustless on-chain `harvest()` and `skipMask` emergency exit console backed directly by Elysium RPC via `viem`.

---

## Why Prism Exists

Montra's official Composites explorer makes it easy to browse and create baskets, but arbitrageurs, power users, and safety-minded holders run into four sharp edges:

1. **Spread vs. real fee hurdle:** Seeing `+62 bps` on a pool does not tell you whether `Mint → Sell` actually clears both the secondary Uniswap v4 pool fee, each underlying leg's swap route fee, and pool depth impact at your trade size.
2. **Hidden ecosystem risks:** Anyone can deploy a composite and name it anything. Without auditing the underlying flags, it is easy to miss **permanently stranded rewards** (omitted `claimMask` bits), **in-kind-only baskets**, **shared/look-alike names**, **decoy empty/high-fee pools**, or **thin liquidity**.
3. **Passive weight drift & unclaimed yield:** Recipes fix token *amounts*, not percentages. Prism compares each leg's current weight and per-share balance against birth so you can spot passive drift and accrued Montra launch-token rewards.
4. **Site-independent exitability:** Redeeming a composite never pauses. Prism computes `previewRedeem()` live from chain, lets you simulate skipping any frozen ERC-20 with `skipMask`, and generates executable wallet transactions plus copyable calldata and `cast send` commands.

---

## Features

- **Executable Arbitrage & Drift Desk**
  - Tracks live **Secondary Pool Price**, **On-Chain Basket NAV**, and **HyperCore Reference Price** across deep pooled baskets (`depthHype ≥ 1 HYPE`), with a toggle to inspect all thin pools.
  - Interactive HYPE trade-size slider, quick presets, and **Optimal Size** solver.
  - Itemized P&L ledger accounting for gross spread, main pool fee, weight-averaged underlying leg route fees (correctly recognizing Uniswap v4's `0x800000` / `8388608` dynamic-fee sentinel on Montra launch pools), and depth-anchored price impact.
- **Interactive Historical Drift Chart**
  - Pulls `/series` for `24h`, `7d`, and `30d` windows with a crisp zero-dependency SVG chart.
  - Toggle between **NAV vs. Pool (HYPE)**, **Spread (bps)**, and **USD Value**, with pointer crosshair inspection and clean breaks where secondary pool data began.
- **Ecosystem Safety Auditor (All Deployed Composites)**
  - Search by symbol, name, contract address, or **underlying leg symbol** (e.g., search `wNVDAx` or `MONTRA` to find every basket holding it).
  - Filter chips with live counts: *Montra Verified*, *Deep Pools*, *Rewards Inside*, *Stranded Rewards*, *In-Kind Only*, and *Name Flagged*.
  - Deterministic health grades (`A` / `B` / `C` / `Caution`) and sortable columns (TVL, absolute spread, holders, 24h change, risk count).
- **Live Primary & Pool Activity Tape**
  - Streams recent `pool_buy`, `pool_sell`, `mint`, `redeem`, `zap_in`, `zap_out`, and `harvest` events with direct Elysium Explorer transaction links.
- **On-Chain X-Ray & Unstoppable Exit Drawer**
  - Independently verifies `factory.isComposite(addr)`, `totalSupply()`, `claimMask()`, and `previewRedeem(shares)` directly against `https://rpc.montramarkets.xyz`.
  - **Recipe & Pools:** Current vs. birth weight drift, accrued per-share balances, multi-hop zap routes, stranded-leg alerts, and all Uniswap v4 pools (flagging decoy/empty/high-fee pools).
  - **Permissionless `harvest()` & `skipMask` Exit Console:** Toggle any leg off to simulate a frozen asset, watch `skipMask`, `minOut[]`, recovered USD, and forfeited USD recalculate live, send transactions via an injected EIP-1193 wallet on Elysium, or copy raw calldata / Foundry `cast send` commands.
  - **Holders & Nesting:** Largest holder concentration and parent composites (`usedIn`) holding the selected basket.

---

## Live Ecosystem Snapshot (Dec 27, 2026)

Data queried directly from Montra's public API and verified against `CompositeFactory.count()` on Elysium mainnet:

| Metric | Live Value |
| :--- | :--- |
| Deployed composites (`CompositeFactory.count()`) | `60` (`59` priced, `~$35.9K` held, `63` holders) |
| Pooled composites | `30` (`4` deep pools ≥ 1 HYPE: `BEDROCK`, `ELON`, `MEGACAP`, `COMPUTE`) |
| Composites collecting rewards (`rewardsInside`) | `19` |
| Composites with permanently stranded rewards | `6` (e.g., `HYPRATOP` stranded 10 reward-bearing legs) |
| In-kind only (not zappable from HYPE) | `10` |
| Shared or look-alike names flagged | `12` |

---

## Architecture

Zero backend, zero API keys, statically deployed via GitHub Pages. Both Montra's public API and Elysium RPC serve browser-friendly CORS headers (`Access-Control-Allow-Origin: *`).

```mermaid
flowchart LR
    U["Browser (Prism UI)<br/>React 19 + TypeScript + viem"]
    API["Montra Public API<br/>api.montramarkets.xyz<br/>(display, series, routes, flags)"]
    RPC["Elysium Mainnet RPC (99901)<br/>rpc.montramarkets.xyz<br/>(authoritative on-chain reads)"]
    W["Injected EIP-1193 Wallet<br/>(harvest & skipMask redeem)"]

    U -- "GET /api/composites/*" --> API
    U -- "Registry.get / isComposite<br/>previewRedeem / claimMask" --> RPC
    U -- "Signed txs on chain 99901" --> W
    W --> RPC
```

### Verified Elysium Contracts (Chain ID `99901`)

| Contract | Address | Role |
| :--- | :--- | :--- |
| **Registry** | [`0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7`](https://elysium.kinetiq.xyz/address/0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7) | Resolves `compositeFactory` (`bytes32` padded string) |
| **CompositeFactory** | [`0x8263E6DA770ee872c48A57E934Fc633f519205ab`](https://elysium.kinetiq.xyz/address/0x8263E6DA770ee872c48A57E934Fc633f519205ab) | `count()`, `isComposite()`, `implementation()` |
| **CompositeZapV3** | [`0x8D92c4691A737840C7555Fc00FbbB84df5190490`](https://elysium.kinetiq.xyz/address/0x8D92c4691A737840C7555Fc00FbbB84df5190490) | Single-tx HYPE ↔ basket zap router |
| **Uniswap v4 PoolManager** | [`0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1`](https://elysium.kinetiq.xyz/address/0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1) | Secondary composite & leg liquidity pools |
| **WHYPE** | [`0xbA876237B0F021A6c6D852d6c26E107997cC5E81`](https://elysium.kinetiq.xyz/address/0xbA876237B0F021A6c6D852d6c26E107997cC5E81) | Wrapped native HYPE |

### Trust & Safety Model

- **Display vs. proof:** Following Montra's integration guidelines, the public JSON API is used strictly for discovery, historical charts, and display metadata. Factory membership (`isComposite`), `totalSupply`, `claimMask`, and `previewRedeem` are verified directly against Elysium RPC via `viem`.
- **No custody, no approvals needed to exit:** `redeem()` burns `msg.sender`'s own shares and sends underlying tokens directly to the recipient. `harvest()` is permissionless and accrues rewards to all shareholders equally.
- **Registry key resolution:** Prism resolves `compositeFactory` via `Registry.get(stringToHex("compositeFactory", { size: 32 }))` with a fallback check for hashed keys and the pinned factory address.
- **Arbitrage estimates:** Dynamic launch-hook pools (`fee === 8388608` / `0x800000`) are explicitly labeled and modeled as an estimated `~1.00%` fee hurdle rather than divided by `1e6`. Gas is excluded from displayed P&L.

---

## Local Development

```bash
git clone https://github.com/emmaGH1/montra-prism.git
cd montra-prism
npm install
npm run dev
```

Build for production:

```bash
npm run typecheck
npm run build
npm run preview
```

---

## Project Structure

```text
src/
├── components/
│   ├── ActivityTape.tsx      # Live primary & secondary event stream
│   ├── ArbDesk.tsx           # Pool selector & executable arbitrage calculator
│   ├── CompositeDrawer.tsx   # On-chain X-Ray, harvest(), and skipMask exit console
│   ├── DriftChart.tsx        # Zero-dependency SVG NAV-vs-Pool & spread chart
│   ├── HeroStats.tsx         # Headline KPIs & live RPC factory verification
│   ├── Icons.tsx             # Verified badge, sparkline, grade/flag pills, composition bar
│   ├── Navbar.tsx            # Sticky header, live block badge, refresh & wallet connect
│   └── SafetyAuditTable.tsx  # Searchable, filterable, sortable directory of all composites
├── lib/
│   ├── analytics.ts          # Arb P&L simulator & deterministic safety audit rules
│   ├── api.ts                # Typed Montra public API client with TTL cache & pagination
│   ├── elysium.ts            # Chain 99901 config, viem RPC reads, calldata & EIP-1193 wallet helpers
│   ├── format.ts             # Safe BigInt/wei, USD, HYPE, bps, address, and fee formatters
│   └── types.ts              # Strict TypeScript interfaces for API & on-chain state
├── App.tsx                   # App shell, background refresh, wallet & drawer orchestration
├── index.css                 # Montra-inspired obsidian/silver editorial design tokens
└── main.tsx
```

---

## License

MIT
