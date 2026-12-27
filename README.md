# Prism · Montra Composites Desk

**Live App:** [emmagh1.github.io/montra-prism](https://emmagh1.github.io/montra-prism/)  
**Built for:** [Montra Holidays · Composites Competition](https://composites.montramarkets.xyz/competition) (Elysium chain `99901`)

Prism is a zero-backend companion desk built natively for **Montra Composites** — immutable, ownerless ERC-20 fixed-recipe baskets minted and redeemed in kind on Elysium. No wallet extension is required to explore: every view supports live read-only **Watch-Any-Wallet Mode** backed by real Elysium mainnet addresses and direct RPC verification via `viem`.

---

## What Makes Prism Different

Generic ecosystem token screeners treat baskets as flat tickers with manual calculators. Prism understands Montra's exact composite mechanics on chain:

1. **Real fee-hurdle arbitrage:** Compares Uniswap v4 pool prices against basket NAV and HyperCore reference prices while accounting for pool fees, weight-averaged underlying leg swap routes (correctly interpreting Uniswap v4's `0x800000` / `8388608` dynamic-fee sentinel), and depth-anchored price impact.
2. **Recursive composite-of-composites look-through:** Unpacks multi-layer nested baskets (`DWSR7`, `AQFR`, `DWSR4–6`, `TUCK`, `TESTx3`) and whole wallet portfolios into one unified leaf-token spectrum, surfacing hidden overlap (e.g., `EQSPCX` held via both `ELON` and `COMPUTE`).
3. **Ecosystem-wide safety auditing & pre-flight checks:** Flags permanently stranded rewards (omitted `claimMask` bits), decoy empty/high-fee pools, shared/look-alike names, in-kind-only recipes, and thin liquidity — AND lets builders pre-flight new baskets with an automatic `claimMask` guard before deploying.
4. **Site-independent exitability & DeFi lending readiness:** Evaluates baskets as lending collateral per Montra's `/docs/lending` spec, calls `previewRedeem()` live on chain, lets holders simulate skipping frozen ERC-20s via `skipMask`, and generates executable wallet transactions plus copyable calldata and Foundry `cast send` commands.

---

## Workspaces (Hash-Routed — Zero 404s)

| Route | Workspace | What It Does |
| :--- | :--- | :--- |
| `#/` | **Editorial Landing Page** | Interactive optical prism diagram refracting real live leaf rays, 4-basket mainnet diagnostic switcher (`DWSR7`, `ELON`, `HYPRATOP`, `BEDROCK`), and 1-click entry into the desk or demo wallet. |
| `#/desk/arb` | **Arb & Drift Desk** | Pooled composite selector (deep ≥1 HYPE or all 30 pooled), trade-size slider, Optimal Size solver, itemized P&L ledger, **Live Spread Alerts** watchbar (`localStorage`), and 24h/7d/30d SVG `NAV vs Pool` / `Spread (bps)` charts. |
| `#/desk/portfolio` | **Portfolio Look-Through X-Ray** | Paste any `0x` Elysium address or switch between **4 verified mainnet presets** (Nested `DWSR7` Vault, Montra Treasury, Top House Holder, `SACK` Rewards Maker). Flattens all held composites into a unified leaf-token spectrum with 1-click **Simulate Exit →** into the drawer pre-filled with real on-chain share balances. |
| `#/desk/audit` | **Safety Auditor & Tape** | Search all listed composites by symbol, address, or underlying leg (`wNVDAx`, `MONTRA`, etc.). Filter chips: *Montra Verified*, *Nested*, *Deep Pools*, *Rewards Inside*, *Stranded Rewards*, *In-Kind Only*, *Name Flagged*. Health grades (`A`/`B`/`C`/`Caution`) + live primary/pool event tape. |
| `#/desk/lab` | **Basket Lab & Collateral Valuer** | **Recipe Studio:** Design baskets from `/api/composites/assets` + house composites, catch missing reward dependencies (`RewardNotHeld`) with 1-click fix buttons, auto-sort ascending addresses, compute exact `claimMask` & `MIN_UNITS`, and export `CompositeFactory.create()` calldata / `cast send`. **Collateral Valuer:** All-or-nothing oracle check, weakest-link LTV haircut, borrow capacity, and in-kind liquidation exit breakdown. |

Clicking any composite anywhere opens the **On-Chain X-Ray Drawer** verifying `factory.isComposite()`, `totalSupply()`, `claimMask()`, and `previewRedeem()` directly against `https://rpc.montramarkets.xyz`, with recursive leaf expansion for nested baskets, decoy pool flags, holders & parent `usedIn` links, permissionless `harvest()`, and an interactive `skipMask` emergency `redeem()` console.

---

## Live Ecosystem Snapshot (Dec 27, 2026)

| Metric | Live Value |
| :--- | :--- |
| Deployed composites (`CompositeFactory.count()`) | `60` (`59` listed/priced, `~$35.9K` held, `63` holders) |
| Pooled composites | `30` (`4` deep ≥ 1 HYPE: `BEDROCK`, `ELON`, `MEGACAP`, `COMPUTE`) |
| Nested (composite-of-composites) | `8` (`DWSR7`, `AQFR`, `DWSR4–6`, `TUCK`, `TESTx3 × 2`) |
| Collecting rewards (`rewardsInside`) | `19` |
| Permanently stranded rewards | `6` (e.g., `HYPRATOP` stranded 10 reward-bearing legs) |
| In-kind only (not zappable from HYPE) | `10` |
| Shared or look-alike names flagged | `12` |

---

## Architecture

Zero backend, zero API keys, statically deployed via GitHub Pages.

```mermaid
flowchart LR
    U["Browser (Prism v2 UI)<br/>React 19 + TypeScript + viem"]
    API["Montra Public API<br/>api.montramarkets.xyz<br/>(composites, assets, wallets, series)"]
    RPC["Elysium Mainnet RPC (99901)<br/>rpc.montramarkets.xyz<br/>(authoritative on-chain reads)"]
    W["Watch Mode (Read-Only)<br/>or EIP-1193 Wallet (Sign)"]

    U -- "GET /api/composites/* & /api/wallets/*" --> API
    U -- "Registry.get / isComposite<br/>previewRedeem / claimMask" --> RPC
    U -- "Calldata / cast send / live txs" --> W
    W --> RPC
```

### Verified Elysium Contracts (Chain ID `99901`)

| Contract | Address | Role |
| :--- | :--- | :--- |
| **Registry** | [`0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7`](https://elysium.kinetiq.xyz/address/0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7) | Resolves `compositeFactory` via `stringToHex("compositeFactory", { size: 32 })` |
| **CompositeFactory** | [`0x8263E6DA770ee872c48A57E934Fc633f519205ab`](https://elysium.kinetiq.xyz/address/0x8263E6DA770ee872c48A57E934Fc633f519205ab) | `count()`, `isComposite()`, `implementation()`, `create()` |
| **CompositeZapV3** | [`0x8D92c4691A737840C7555Fc00FbbB84df5190490`](https://elysium.kinetiq.xyz/address/0x8D92c4691A737840C7555Fc00FbbB84df5190490) | Single-tx HYPE ↔ basket zap router |
| **Uniswap v4 PoolManager** | [`0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1`](https://elysium.kinetiq.xyz/address/0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1) | Secondary composite & leg liquidity pools |
| **WHYPE** | [`0xbA876237B0F021A6c6D852d6c26E107997cC5E81`](https://elysium.kinetiq.xyz/address/0xbA876237B0F021A6c6D852d6c26E107997cC5E81) | Wrapped native HYPE |

### Trust & Safety Model

- **Display vs. proof:** The public JSON API is used for discovery, charts, asset catalogs, and wallet indexing. Factory membership (`isComposite`), `totalSupply`, `claimMask`, `balanceOf`, and `previewRedeem` are verified directly against Elysium RPC via `viem`.
- **No custody, walletless exploration:** Watch Mode never requests keys or permissions. Signing (`harvest()`, `redeem()`, `create()`) runs strictly client-side via an injected EIP-1193 wallet when present, with copyable calldata and Foundry `cast send` alternatives always available.
- **Dynamic fee handling:** Montra launch-hook pools use Uniswap v4's `0x800000` (`8388608`) dynamic fee flag; Prism detects it and models an explicitly labeled `~1.00%` estimate rather than dividing by `1e6`.

---

## Local Development

```bash
git clone https://github.com/emmaGH1/montra-prism.git
cd montra-prism
npm install
npm run dev
```

Verify & build:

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
│   ├── ArbDesk.tsx           # Pool selector, executable arb calculator & spread alerts
│   ├── BasketLab.tsx         # Recipe pre-flight studio (claimMask guard) & Collateral Valuer
│   ├── CompositeDrawer.tsx   # On-chain X-Ray, nested look-through, harvest() & skipMask exit
│   ├── DriftChart.tsx        # Zero-dependency SVG NAV-vs-Pool & spread chart
│   ├── HeroStats.tsx         # Desk KPIs & live RPC factory verification
│   ├── Icons.tsx             # Verified badge, sparkline, grade/flag pills, composition bar
│   ├── LandingPage.tsx       # Editorial landing page with interactive optical prism & switcher
│   ├── Navbar.tsx            # Hash-routed desk tabs, live block badge & Watch / Wallet trigger
│   ├── PortfolioXRay.tsx     # Walletless recursive portfolio look-through X-Ray
│   ├── SafetyAuditTable.tsx  # Searchable, filterable (incl. Nested) composite auditor
│   └── WalletModal.tsx       # Watch-Any-Wallet presets + EIP-1193 browser wallet connect
├── lib/
│   ├── analytics.ts          # Arb math, safety audit, recursive decomposition & collateral valuer
│   ├── api.ts                # Typed Montra API client (composites, assets, wallets, series)
│   ├── elysium.ts            # Chain 99901, viem RPC reads, calldata encoders & watch presets
│   ├── format.ts             # Safe BigInt/wei, USD, HYPE, bps, address & fee formatters
│   └── types.ts              # Strict TypeScript interfaces for API, analytics & routing
├── App.tsx                   # Hash router, polling, watch/wallet & drawer orchestration
├── index.css                 # Montra-inspired obsidian/silver design tokens & beam animation
└── main.tsx
```

---

## License

MIT
