# Prism · Montra Composites Desk

**Live App:** [emmagh1.github.io/montra-prism](https://emmagh1.github.io/montra-prism/)  
**Ecosystem:** [Montra Composites](https://composites.montramarkets.xyz) · Elysium Mainnet (Chain ID `99901`)

A **Montra Composite** is a single immutable ERC-20 token backed by a fixed basket of other tokens — minted and redeemed in kind with zero contract fee and no pause switch. **Prism** opens every composite up: check whether secondary pool spreads clear real execution costs, flatten nested baskets into true leaf-token exposure, audit contract risks before buying, pre-flight new recipes, and exit directly from chain.

| At a Glance | Details |
| :--- | :--- |
| **Live Web App** | [https://emmagh1.github.io/montra-prism/](https://emmagh1.github.io/montra-prism/) |
| **Interactive Walkthrough** | Click **`Guided Walkthrough`** on the homepage (5 live mainnet scenarios, no setup) |
| **Wallet Required?** | **No.** Full Watch-Any-Wallet mode with 4 live Elysium mainnet presets |
| **Infrastructure** | Static React 19 + TypeScript + `viem` + shadcn/ui (Radix UI + Tailwind v4) — zero backend, zero API keys |
| **On-Chain Verification** | Reads `Registry.get`, `isComposite`, `claimMask`, `totalSupply`, `balanceOf`, and `previewRedeem` live via Elysium RPC |
| **Transactions** | `harvest()`, unpausable `skipMask` `redeem()`, `CompositeFactory.create()`, plus copyable calldata & Foundry `cast send` |

---

## Contents

- [Getting Started & Walkthrough](#getting-started--walkthrough)
- [Why Prism](#why-prism)
- [Protocol Details Handled on Mainnet](#protocol-details-handled-on-mainnet)
- [Workspaces](#workspaces)
- [Live Ecosystem Snapshot](#live-ecosystem-snapshot)
- [Architecture & Verified Contracts](#architecture--verified-contracts)
- [Local Development & Project Structure](#local-development--project-structure)
- [Summary](#summary)

---

## Getting Started & Walkthrough

### 1. Guided Walkthrough (60 seconds, no wallet needed)
Open **[emmagh1.github.io/montra-prism](https://emmagh1.github.io/montra-prism/)** and click **`Guided Walkthrough`** in the hero (or at the bottom of the desk sidebar). Every step navigates to real Elysium mainnet contracts and gives you one interactive thing to try:

1. **Nested Look-Through (`DWSR7`)** — Loads Dowser's live `DWSR7` holder (`0xd0a2…da90`), filters out sub-cent dust positions, and unpacks 2 layers of baskets into 10 leaf tokens and 3 real intra-basket overlaps (`WHYPE`, `EQSPCX`, `wNVDAx`).
2. **Pool vs. Mint Arbitrage (`ELON`)** — Shows pool price vs. on-chain NAV vs. HyperCore reference price, deducting pool fee, leg swap route fees, and Uniswap v4 5% `depthHype` price impact.
3. **Contract Risk Audit (`HYPRATOP`)** — Opens the X-Ray Drawer showing `claimMask = 0` and 10 permanently unclaimable launch-token reward legs.
4. **Direct On-Chain Exit (`BEDROCK`)** — Loads the Top House Holder's real `~67 BEDROCK` balance from Elysium RPC into `previewRedeem()`. Uncheck any leg to simulate a frozen token and watch `skipMask`, recovered USD, and `cast send` recalculate live.
5. **Pre-Flight Lab & Lending LTV** — Opens Basket Lab showing the automatic `claimMask` guard, 8-decimal `MIN_UNITS` floor checker, and the all-or-nothing Collateral Valuer.

### 2. Hands-On Exploration Reference

| Scenario | Where to go | Live behavior to verify |
| :--- | :--- | :--- |
| **Independent RPC reads** | DevTools → Network, open any composite | Direct `POST https://rpc.montramarkets.xyz` calls verifying `isComposite`, `claimMask`, and `previewRedeem` |
| **Global Spotlight Search** | Press `⌘K` (or `Ctrl+K`) in the desk | Search by underlying leg (`wNVDAx`), composite (`DWSR7`), wallet, or workspace |
| **Decoy pool detection** | Safety Auditor → **`BEDROCK`** | Displays all 3 pools: the real `0.30%` main pool plus two empty `5%` & `89%` fee pools |
| **Multi-hop routes & accrual** | Safety Auditor → **`COMPUTE`** or **`SACK`** | `COMPUTE` shows `wrap → v3/outside → dyn ~1%` hops; `SACK` shows `claimMask = 95` and `↑ accrued` balances |
| **`RewardNotHeld` prevention** | Basket Lab → **`Test claimMask Guard`** | Catches missing `KNTQ` reward dependency required by `MONTRA` with a 1-click **`+ Add KNTQ`** fix |
| **High-decimal `MIN_UNITS` floor** | Basket Lab → add **`UBTC`** at `$100` seed | Identifies exact floor needed (`~$500+` for 8-decimal `0.01 UBTC`) with a 1-click **Raise Seed** action |
| **Leveraged token LTV** | Collateral Valuer → select any basket | Detects `3L`/`3S`/`xyz:` leveraged tokens (`25%` base LTV) and `UBTC` (`75%` base LTV) |

---

## Why Prism

Flat token screeners treat baskets as opaque tickers with manual calculators. Prism models Montra's actual composite contracts across both the primary (mint/redeem) and secondary (Uniswap v4 pool) markets:

| Capability | Generic / Flat View | Prism Desk |
| :--- | :--- | :--- |
| Nested composite-of-composites | Single opaque ticker (`DWSR7`) | Recursively flattened to leaf weights & real intra-basket overlaps |
| Arbitrage spread math | Raw pool vs. NAV headline bps | Net P&L after pool fee, leg routes (`0x800000`) & 5% `depthHype` impact |
| Unclaimable launch rewards | Easy to miss until post-buy | Stranded filter + pre-flight `claimMask` guard before deployment |
| Secondary pool safety | Shows main pool only | Lists every pool, flagging empty `5%` / `89%` fee decoys |
| Frozen ERC-20 emergency exit | Manual calldata encoding | Live RPC `previewRedeem` + `skipMask` toggles + `cast send` |
| Lending collateral valuation | Not available | All-or-nothing oracle check, weakest-link LTV & haircut model |

---

## Protocol Details Handled on Mainnet

Each of the behaviors below was verified directly against live Elysium (`99901`) API and RPC responses:

1. **`Registry.get(bytes32)` key encoding:** Montra's registry stores `compositeFactory` as a padded string (`stringToHex("compositeFactory", { size: 32 })`), not `keccak256("compositeFactory")`.
2. **Uniswap v4 dynamic fee flag (`8388608` / `0x800000`):** Launch-hook pools return `fee: 8388608`. Prism detects the sentinel and models a labeled `~1.00%` estimate rather than dividing by `1e6`.
3. **5% `depthHype` impact calibration:** Per Montra's `/docs/pricing` spec, `depthHype` measures thinner-side HYPE depth within a **5% (500 bps)** price move. Prism models execution impact as `(0.025 * size) / (depth + 0.05 * size)`, closely matching live Uniswap v4 active-tick math (`~8 bps` on `ELON` and `~22 bps` on `BEDROCK` for `1 HYPE`, rather than naive constant-product overestimation).
4. **Dust-free recursive attribution:** Sub-cent wallet dust (`<$0.01`) is separated from substantive holdings so portfolio overlap badges reflect only real multi-path exposure (e.g., `DWSR7` unpacking cleanly into `DWSR7 → ELON`, `DWSR7 → COMPUTE`, `DWSR7 → MEGACAP`, `DWSR7 → BEDROCK`, and `DWSR7 (direct)`).
5. **Multi-hop route labeling:** Hops on `COMPUTE` (`EQANT`) render accurately as `wrap → v3/outside → dyn ~1%` rather than `0% → 0%`.
6. **`birthWeightBps` semantics:** Montra computes `birthWeightBps` using birth token amounts valued at *current* prices, so `weightBps − birthWeightBps` captures **reward/balance accrual shift** — labeled explicitly alongside `launchUsd → value.usd (30d %)`.
7. **Leveraged & BTC collateral risk:** Tokens like `xyz:NVDA3L`, `xyz:ANT3L`, and `UBTC` carry `kind: "quote"` in the API. Prism classifies `3L`/`3S`/`xyz:` at `25%` base LTV and `UBTC` at `75%` base LTV before generic quote defaults.
8. **`MIN_UNITS` (`1_000_000`) floor:** High-price 8-decimal tokens like `UBTC` require `~$500+` minimum in the opening share. Basket Lab flags the exact failing leg and provides a 1-click **Raise Seed** button.

---

## Workspaces

Hash-routed (`#/...`) for zero-404 static hosting on GitHub Pages, wrapped in a persistent left sidebar rail (with mobile slide-over drawer), shadcn/ui (Radix UI + CVA) primitives, Geist / Geist Mono typography, and global `⌘K` spotlight search:

| Route | Workspace | Purpose |
| :--- | :--- | :--- |
| `#/` | **Landing Page** | Plain-English composite primer, optical prism refracting live `DWSR7` leaf rays, real mainnet diagnostic switcher, comparison table, and `Guided Walkthrough`. |
| `#/desk/arb` | **Arb & Drift** | Deep/thin pool selector, trade-size slider, Optimal Size solver, `localStorage` Spread Alerts, and `24h`/`7d`/`30d` SVG `NAV vs Pool` / `Spread (bps)` / `USD` charts. |
| `#/desk/activity` | **Activity Tape** | Live stream of `pool_buy`, `pool_sell`, `mint`, `redeem`, `zap_in`, `zap_out`, and `harvest` events with Elysium Explorer links. |
| `#/desk/portfolio` | **Portfolio X-Ray** | Watch any `0x` wallet or switch between 4 mainnet presets. Flattens nested baskets into one dust-free leaf-token spectrum with 1-click real-balance exit simulation. |
| `#/desk/audit` | **Safety Auditor** | Search across symbols, addresses, or **underlying legs**; filter *Verified*, *Nested*, *Deep Pools*, *Rewards Inside*, *Stranded*, *In-Kind Only*, *Name Flagged*. |
| `#/desk/lab` | **Basket Lab** | Pre-flight recipe studio with automatic `claimMask` guard, `MIN_UNITS` floor checker, recursive leaf preview, and `CompositeFactory.create()` calldata. |
| `#/desk/collateral` | **Collateral Valuer** | Montra `/docs/lending` all-or-nothing oracle check, weakest-link LTV haircut, borrow limit, and in-kind liquidation exit payouts. |

Clicking any composite opens the **On-Chain X-Ray Drawer** with live RPC verification, recipe reward-shift breakdown, secondary pool audit, holder concentration, nested `usedIn` links, permissionless `harvest()`, and the interactive `skipMask` emergency exit console.

---

## Live Ecosystem Snapshot

Measured from Montra's public API and verified against `CompositeFactory.count()` on Elysium (`99901`):

| Metric | Value |
| :--- | :--- |
| Deployed composites (`CompositeFactory.count()`) | `60` (`59` listed/priced, `~$35.9K` held, `63–65` holders) |
| Pooled composites | `30` (`4` deep ≥ 1 HYPE: `BEDROCK`, `ELON`, `MEGACAP`, `COMPUTE`) |
| Nested (composite-of-composites) | `8` (`DWSR7`, `AQFR`, `DWSR4–6`, `TUCK`, `TESTx3 × 2`) |
| Collecting rewards (`rewardsInside`) | `19` |
| Permanently stranded rewards | `6` (e.g., `HYPRATOP` stranded 10 launch-token legs) |
| In-kind only (not zappable from HYPE) | `10` |
| Shared or look-alike names flagged | `12` |

---

## Architecture & Verified Contracts

```mermaid
flowchart LR
    U["Browser (Prism UI)<br/>React 19 + TS + viem"]
    API["Montra Public API<br/>api.montramarkets.xyz<br/>(display, catalogs, series, wallets)"]
    RPC["Elysium Mainnet RPC (99901)<br/>rpc.montramarkets.xyz<br/>(authoritative on-chain reads)"]
    W["Watch Mode (Read-Only)<br/>or EIP-1193 Wallet (Sign)"]

    U -- "GET /api/composites/* & /api/wallets/*" --> API
    U -- "Registry.get / isComposite<br/>previewRedeem / claimMask / balanceOf" --> RPC
    U -- "Calldata / cast send / live txs" --> W
    W --> RPC
```

| Contract | Address (Elysium `99901`) | Role |
| :--- | :--- | :--- |
| **Registry** | [`0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7`](https://elysium.kinetiq.xyz/address/0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7) | Resolves `compositeFactory` via padded `bytes32` key |
| **CompositeFactory** | [`0x8263E6DA770ee872c48A57E934Fc633f519205ab`](https://elysium.kinetiq.xyz/address/0x8263E6DA770ee872c48A57E934Fc633f519205ab) | `count()`, `isComposite()`, `implementation()`, `create()` |
| **CompositeZapV3** | [`0x8D92c4691A737840C7555Fc00FbbB84df5190490`](https://elysium.kinetiq.xyz/address/0x8D92c4691A737840C7555Fc00FbbB84df5190490) | Single-tx HYPE ↔ basket zap router |
| **Uniswap v4 PoolManager** | [`0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1`](https://elysium.kinetiq.xyz/address/0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1) | Secondary composite & leg liquidity pools |
| **WHYPE** | [`0xbA876237B0F021A6c6D852d6c26E107997cC5E81`](https://elysium.kinetiq.xyz/address/0xbA876237B0F021A6c6D852d6c26E107997cC5E81) | Wrapped native HYPE |

---

## Local Development & Project Structure

```bash
git clone https://github.com/emmaGH1/montra-prism.git
cd montra-prism
npm install
npm run dev       # local dev server
npm run typecheck
npm run build     # production build (GitHub Actions sets base='/montra-prism/')
```

```text
src/
├── components/
│   ├── ui/                   # shadcn/ui primitives (Radix UI + CVA + Tailwind v4)
│   │   ├── badge.tsx
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── checkbox.tsx
│   │   ├── dialog.tsx        # Dialog & right-aligned SheetContent drawer
│   │   ├── input.tsx
│   │   ├── label.tsx
│   │   ├── select.tsx
│   │   ├── separator.tsx
│   │   ├── slider.tsx
│   │   ├── switch.tsx
│   │   ├── table.tsx
│   │   ├── tabs.tsx
│   │   └── tooltip.tsx
│   ├── ActivityTape.tsx      # Dedicated live on-chain event stream
│   ├── ArbDesk.tsx           # Pool selector, executable arb calculator & spread alerts
│   ├── BasketLab.tsx         # Recipe studio (claimMask & MIN_UNITS guard) & Collateral Valuer
│   ├── CommandPalette.tsx    # Global ⌘K spotlight search across views, legs, baskets & wallets
│   ├── CompositeDrawer.tsx   # On-chain X-Ray, nested expansion, harvest() & skipMask exit
│   ├── DeskShell.tsx         # Persistent sidebar rail, mobile drawer & breadcrumb header
│   ├── DriftChart.tsx        # Zero-dependency SVG NAV-vs-Pool, Spread & USD chart
│   ├── HeroStats.tsx         # Hairline KPI grid with live factory RPC verification
│   ├── Icons.tsx             # Verified badge, sparkline, grade/flag badges, composition bar
│   ├── JudgeTour.tsx         # Floating 5-step interactive Guided Walkthrough dock
│   ├── LandingPage.tsx       # Product overview page & live optical prism refraction panel
│   ├── PortfolioXRay.tsx     # Walletless dust-free recursive portfolio look-through X-Ray
│   ├── SafetyAuditTable.tsx  # Searchable, filterable (incl. Nested) composite auditor
│   └── WalletModal.tsx       # Watch-Any-Wallet presets + EIP-1193 browser wallet connect
├── lib/
│   ├── analytics.ts          # 5% depthHype arb math, safety audit, recursion & collateral LTV
│   ├── api.ts                # Typed Montra API client with TTL caching & pagination
│   ├── elysium.ts            # Chain 99901, latency-measured viem RPC reads & calldata helpers
│   ├── format.ts             # Safe BigInt/wei, USD, HYPE, bps, route-hop & fee formatters
│   ├── types.ts              # Strict TypeScript interfaces for API, analytics & routing
│   └── utils.ts              # shadcn/ui cn() class-merging helper
├── App.tsx                   # 7-route hash router, ⌘K listener, walkthrough & modal state
├── index.css                 # shadcn/ui zinc dark tokens & Geist / Geist Mono setup
└── main.tsx                  # Root entrypoint with TooltipProvider
```

---

## Summary

- **Non-custodial, zero-backend static web app** deployed live on GitHub Pages with full TypeScript strictness and clean commit history.
- **Works immediately with zero wallet setup** via Watch-Any-Wallet mode, 4 live mainnet presets, and a 5-step interactive **Guided Walkthrough**.
- **Directly verified on Elysium RPC (`99901`)** — `Registry.get`, `isComposite`, `claimMask`, `totalSupply`, `balanceOf`, and `previewRedeem`.
- **Grounded in real mainnet mechanics** — 5%-calibrated `depthHype` impact math, `0x800000` dynamic fee detection, dust-free recursive nested unpacking, stranded reward alerts, decoy pool exposure, pre-flight `claimMask` & `MIN_UNITS` guards, leveraged collateral LTVs, and unstoppable `skipMask` exits.

## License

MIT
