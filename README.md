# Prism · Montra Composites Desk

**Live App:** [emmagh1.github.io/montra-prism](https://emmagh1.github.io/montra-prism/) · **Built for:** [Montra Holidays · Composites Competition](https://composites.montramarkets.xyz/competition) (Elysium chain `99901`)

> **30-Second Skimmer's TL;DR**
>
> Prism is a zero-backend, institutional-style workspace built natively for **Montra Composites** — immutable ERC-20 baskets minted and redeemed in kind on Elysium. **No wallet extension is needed to evaluate anything.** Click **`Start 60s Judge Tour`** on the homepage to step through 5 real mainnet scenarios live from Elysium RPC (`99901`).

| Quick Fact | Value |
| :--- | :--- |
| **Live URL** | [https://emmagh1.github.io/montra-prism/](https://emmagh1.github.io/montra-prism/) |
| **In-App Demo** | Click **`Start 60s Judge Tour`** on `#/` (or press `⌘K` inside the desk) |
| **Wallet Required?** | **No.** Full Watch-Any-Wallet mode + 4 verified live mainnet presets |
| **Backend / API Keys** | **None.** Static React + TypeScript + `viem` reading API + Elysium RPC directly |
| **On-Chain Proof** | `Registry.get` · `CompositeFactory.isComposite` · `claimMask` · `previewRedeem` · `balanceOf` |
| **Write Support** | `harvest()`, unstoppable `skipMask` `redeem()`, `CompositeFactory.create()` + copyable calldata / `cast send` |

---

## What You'll Read in This README

- [Judge's Guide (2-Minute Evaluation)](#judges-guide-2-minute-evaluation) — fastest way to review every claim on live mainnet data
- [What Prism Solves & Why It Stands Apart](#what-prism-solves--why-it-stands-apart) — concrete comparison vs. flat token screeners
- [Mainnet Edge Cases We Handled](#mainnet-edge-cases-we-handled) — protocol details we caught directly against live Elysium state
- [Workspaces & Navigation](#workspaces--navigation) — sidebar rail, `⌘K` spotlight, and hash routes
- [Live Ecosystem Snapshot](#live-ecosystem-snapshot) — real counts from chain `99901`
- [Architecture & Verified Contracts](#architecture--verified-contracts) — Mermaid diagram, addresses, trust model
- [Local Development & Project Structure](#local-development--project-structure)
- [Skimmer's Verification Checklist](#skimmers-verification-checklist) — bottom-line summary

---

## Judge's Guide (2-Minute Evaluation)

### Option A — Guided 60-Second Tour (Recommended)
1. Open **[emmagh1.github.io/montra-prism](https://emmagh1.github.io/montra-prism/)**.
2. Click **`Start 60s Judge Tour`** in the hero (or in the desk sidebar footer).
3. Step **`1/5 → 5/5`** via the floating bottom dock. Every step drives live views and real Elysium mainnet contracts — zero mocked data:
   - **`1/5` Nested Look-Through:** Auto-watches Dowser's live **`DWSR7`** holder (`0xd0a2…da90`) and recursively flattens 2 layers of baskets into leaf tokens and hidden overlaps (`EQSPCX`, `wNVDAx`).
   - **`2/5` Executable Arbitrage:** Opens **`ELON`** on the Arb Desk showing pool fee, leg swap routes, depth impact, optimal trade size, and live Spread Alerts.
   - **`3/5` Safety Audit:** Opens **`HYPRATOP`** X-Ray showing `claimMask = 0` and 10 permanently stranded reward-bearing launch tokens.
   - **`4/5` Unstoppable Exit:** Loads the Top House Holder's **real on-chain `~67 BEDROCK` balance** from Elysium RPC into the `skipMask` exit simulator. Uncheck any leg to see `skipMask`, recovered USD, forfeited USD, and Foundry `cast send` update live.
   - **`5/5` Pre-Flight Lab:** Opens **`Basket Lab`** showing the automatic `claimMask` guard, `MIN_UNITS` floor checker, and `Collateral Valuer` LTV model.

### Option B — Manual Checklist (No Wallet Needed)
| What to verify | Where to click | What to look for |
| :--- | :--- | :--- |
| **Live RPC independence** | Open DevTools → Network, click any basket | Direct `POST https://rpc.montramarkets.xyz` calls returning `isComposite`, `claimMask`, `totalSupply`, `previewRedeem` |
| **Global Spotlight Search** | Press `⌘K` (or `Ctrl+K`) inside the desk | Type `wNVDAx`, `DWSR7`, or `collateral` to jump across underlying legs, baskets, wallets, and views |
| **Decoy pool detection** | Audit → **`BEDROCK`** → *Recipe & Pools* | Lists all 3 Uniswap v4 pools: 1 real `0.30%` main pool + 2 empty `5%` & `89%` fee decoy pools |
| **Reward accrual & route hops** | Audit → **`SACK`** or **`COMPUTE`** → *Recipe & Pools* | `SACK` shows `claimMask = 95`, `↑ accrued` per-share balances; `COMPUTE` shows `wrap → v3/outside → dyn ~1%` hops |
| **Pre-flight `RewardNotHeld` guard** | Sidebar → **Basket Lab** → **`Test claimMask Guard`** | Flags missing `KNTQ` reward token required by `MONTRA` with a 1-click **`+ Add KNTQ`** fix |
| **High-decimal `MIN_UNITS` floor** | Sidebar → **Basket Lab** → add **`UBTC`** at `$100` seed | Pinpoints exact dollar minimum needed (`~$500+` for 8-decimal `0.01 UBTC`) with a 1-click **Raise Seed** button |
| **Leveraged token collateral haircut** | Sidebar → **Collateral Valuer** | Classifies `3×` leveraged assets (`xyz:NVDA3L`, `xyz:ANT3L`) at `25%` base LTV rather than generic `68%` quote LTV |

---

## What Prism Solves & Why It Stands Apart

Generic ecosystem token screeners treat baskets as flat tickers with manual text-input calculators. Meanwhile, builders like **Dowser** (`DWSR1 → DWSR7`) are already shipping auto-rebuilding nested *composite-of-composites*. Prism sits beneath the whole ecosystem as its native analytical, safety, and exit layer:

| Capability | Generic / Flat View | Prism Desk |
| :--- | :--- | :--- |
| Nested composite-of-composites | Opaque single ticker (`DWSR7`) | Recursively flattened to leaf weights & overlap counts |
| Arbitrage spread math | Raw pool vs. NAV headline bps | Net P&L after pool fee, leg routes (`0x800000`) & depth impact |
| Unclaimable launch rewards | Easy to miss until post-buy | Stranded filter + pre-flight `claimMask` guard before deploy |
| Secondary pool safety | Shows main pool only | Lists every pool, flagging empty `5%` / `89%` fee decoys |
| Frozen ERC-20 emergency exit | Manual calldata construction | Live RPC `previewRedeem` + `skipMask` toggles + `cast send` |
| Lending collateral valuation | Not available | All-or-nothing oracle check, weakest-link LTV & haircut model |

---

## Mainnet Edge Cases We Handled

These were discovered and fixed directly against live Elysium mainnet (`99901`) responses — not assumptions:

1. **Registry key encoding:** `Registry.get(bytes32)` expects `stringToHex("compositeFactory", { size: 32 })`, **not** `keccak256("compositeFactory")` (which returns `0x000…000`). Prism resolves the live factory address correctly on load.
2. **Uniswap v4 dynamic fee sentinel (`8388608` / `0x800000`):** Montra launch-hook pools report `fee: 8388608`. Dividing by `1e6` would yield a bogus `838%` fee; Prism detects the sentinel and models a labeled `~1.00%` estimate.
3. **Multi-hop route labeling:** On `COMPUTE`, `EQANT` routes through `wrap → v3/outside → dyn ~1%`. Prism labels each hop kind accurately instead of printing `0% → 0%`.
4. **`birthWeightBps` semantics:** Montra computes `birthWeightBps` using birth token amounts valued at *current* prices, so `weightBps − birthWeightBps` reflects **reward/balance accrual shift**, not passive price drift. Prism labels the column and delta accordingly and surfaces `launchUsd → value.usd (30d %)`.
5. **Leveraged & wrapped-BTC collateral risk:** `/api/composites/assets` classifies `xyz:NVDA3L`, `xyz:ANT3L`, and `UBTC` with `kind: "quote"`. Prism's Collateral Valuer detects `3L`/`3S`/`xyz:` leveraged tokens (`25%` base LTV) and `UBTC` (`75%` base LTV) before applying generic quote rules.
6. **8-decimal `MIN_UNITS` floor (`1_000_000`):** `UBTC` at `~$50K` with 8 decimals requires `0.01 UBTC (~$500)` minimum in the first share. Basket Lab flags the exact failing leg and offers a 1-click **Raise Seed** fix.

---

## Workspaces & Navigation

Inside `#/desk/*`, Prism uses a structured institutional shell: a persistent left sidebar (`w-60`, responsive mobile drawer), sticky breadcrumb/telemetry header (block height + live RPC latency in `ms`), and global **`⌘K` / `Ctrl+K` Command Palette**.

| Route | Workspace | Purpose |
| :--- | :--- | :--- |
| `#/` | **Editorial Landing Page** | Optical prism refracting live `DWSR7` leaf rays, 4-basket proof switcher, Flat-vs-Prism table, and `Start 60s Judge Tour` entry. |
| `#/desk/arb` | **Arb & Drift** | Deep/thin pool selector, trade-size slider, Optimal Size solver, `localStorage` Spread Alerts, and 24h/7d/30d SVG drift charts. |
| `#/desk/activity` | **Activity Tape** | Dedicated live stream of `pool_buy`, `pool_sell`, `mint`, `redeem`, `zap_in`, `zap_out`, and `harvest` txs with explorer links. |
| `#/desk/portfolio` | **Portfolio X-Ray** | Walletless Watch Mode (`0x…` or 4 presets), recursive unified leaf-token spectrum, overlap badges, and 1-click real-balance exit sim. |
| `#/desk/audit` | **Safety Auditor** | Search by symbol, address, or **underlying leg**; filter *Verified*, *Nested*, *Deep Pools*, *Rewards Inside*, *Stranded*, *In-Kind Only*, *Name Flagged*. |
| `#/desk/lab` | **Basket Lab** | Pre-flight recipe studio with automatic `claimMask` guard, `MIN_UNITS` floor checker, recursive leaf preview, and `create()` calldata. |
| `#/desk/collateral` | **Collateral Valuer** | Montra `/docs/lending` all-or-nothing oracle check, weakest-link LTV haircut, borrow limit, and in-kind liquidation exit payouts. |

---

## Live Ecosystem Snapshot

Measured from Montra's public API and verified against `CompositeFactory.count()` on Elysium (`99901`):

| Metric | Live Value |
| :--- | :--- |
| Deployed composites (`CompositeFactory.count()`) | `60` (`59` listed/priced, `~$35.9K` held, `63` holders) |
| Pooled composites | `30` (`4` deep ≥ 1 HYPE: `BEDROCK`, `ELON`, `MEGACAP`, `COMPUTE`) |
| Nested (composite-of-composites) | `8` (`DWSR7`, `AQFR`, `DWSR4–6`, `TUCK`, `TESTx3 × 2`) |
| Collecting rewards (`rewardsInside`) | `19` |
| Permanently stranded rewards | `6` (e.g., `HYPRATOP` stranded 10 legs) |
| In-kind only (not zappable from HYPE) | `10` |
| Shared or look-alike names flagged | `12` |

---

## Architecture & Verified Contracts

```mermaid
flowchart LR
    U["Browser (Prism v3)<br/>React 19 + TS + viem"]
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
npm run dev      # local dev server
npm run typecheck
npm run build    # production build (GitHub Actions sets base='/montra-prism/')
```

```text
src/
├── components/
│   ├── ActivityTape.tsx      # Dedicated live on-chain event stream
│   ├── ArbDesk.tsx           # Pool selector, executable arb calculator & spread alerts
│   ├── BasketLab.tsx         # Recipe studio (claimMask & MIN_UNITS guard) & Collateral Valuer
│   ├── CommandPalette.tsx    # Global ⌘K spotlight search across views, legs, baskets & wallets
│   ├── CompositeDrawer.tsx   # On-chain X-Ray, nested expansion, harvest() & skipMask exit
│   ├── DeskShell.tsx         # Institutional sidebar rail, mobile drawer & RPC latency header
│   ├── DriftChart.tsx        # Zero-dependency SVG NAV-vs-Pool, Spread & USD chart
│   ├── HeroStats.tsx         # Flush hairline KPI grid with live factory RPC verification
│   ├── Icons.tsx             # Verified badge, sparkline, grade/flag pills, composition bar
│   ├── JudgeTour.tsx         # Floating 5-step interactive live-data demo tour
│   ├── LandingPage.tsx       # Calm editorial landing page & optical prism visual
│   ├── PortfolioXRay.tsx     # Walletless recursive portfolio look-through X-Ray
│   ├── SafetyAuditTable.tsx  # Searchable, filterable (incl. Nested) composite auditor
│   └── WalletModal.tsx       # Watch-Any-Wallet presets + EIP-1193 browser wallet connect
├── lib/
│   ├── analytics.ts          # Arb math, safety audit, recursive flattening & collateral LTV
│   ├── api.ts                # Typed Montra API client with TTL caching & pagination
│   ├── elysium.ts            # Chain 99901, latency-measured viem RPC reads & calldata helpers
│   ├── format.ts             # Safe BigInt/wei, USD, HYPE, bps, route-hop & fee formatters
│   └── types.ts              # Strict TypeScript interfaces for API, analytics & routing
├── App.tsx                   # 6-route hash router, ⌘K listener, tour & modal orchestration
├── index.css                 # Montra-inspired obsidian/silver design tokens
└── main.tsx
```

---

## Skimmer's Verification Checklist

For judges reviewing quickly — every point below runs live today at **[emmagh1.github.io/montra-prism](https://emmagh1.github.io/montra-prism/)**:

- **Real, non-custodial, zero-backend build** deployed statically on GitHub Pages with clean commit history.
- **No wallet required** — Watch Mode + 4 verified mainnet presets + interactive **60s Judge Tour**.
- **Independent Elysium RPC verification** (`Registry.get`, `isComposite`, `claimMask`, `totalSupply`, `previewRedeem`, `balanceOf`).
- **Solves real ecosystem problems** — executable arb math (`0x800000`-aware), recursive nested unpacking (`DWSR7`, `AQFR`), stranded reward detection (`HYPRATOP`), decoy pool alerts (`BEDROCK`), `claimMask` & `MIN_UNITS` pre-flight guards, leveraged collateral haircuts, and unstoppable `skipMask` exits.
- **Institutional UI structure** — calm editorial landing page, persistent sidebar rail, 6 focused routes, global `⌘K` spotlight search.
- **MIT licensed** and cleanly typed (`tsc --noEmit` + Vite production build passing).

---

## License

MIT
