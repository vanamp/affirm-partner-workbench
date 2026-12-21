# Affirm Partner Workbench — Split-Shipment OMS & Diataxis Developer Portal

Reference **Solutions Engineering (SE) Split-Shipment Order Management System (OMS)**, **Break-Fix Diagnostic Lab**, and **4-Quadrant Diataxis Interactive Developer Portal** built with Next.js 15 App Router, React 19, TypeScript, and Zod.

Models the canonical **`$1,000.00` (`100,000`c) multi-tranche watersports order**:
- **Shipment 1 — Day-1 Warehouse Dispatch (`$180.00` / `18,000`c):** Pro Dyneema Wakesurf Rope & Comp Vest Bundle (`$200.00` less `$20.00` Rigging Bundle Promo).
- **Shipment 2 — Day-21 Custom Shaper Dispatch (`$820.00` / `82,000`c):** Custom 5'4" Carbon Matrix Wakesurf Board.

---

## 5-Minute Zero-Key Cold Start (3 Commands)

No Affirm Sandbox or Stripe API keys are required. When `.env.local` credentials are blank, `resolveAffirmAdapter()` automatically selects `LocalSimulatorAdapter` (`LOCAL_DETERMINISTIC_SIMULATOR`) with full `TC-01`..`TC-07` state-machine parity.

```bash
npm run setup
npm test
npm run dev
```

Open:
- **Dual-Persona Workbench (`Merchant Storefront` + `Partner SE Diagnostic Lab`):** `http://localhost:3000/` (or jump directly into any drill via [/?scenario=TC-01](/?scenario=TC-01) through [/?scenario=TC-07](/?scenario=TC-07))
- **Interactive Diataxis Developer Portal (Zero-Splash 5-Minute Cold Start):** `http://localhost:3000/docs` ([/docs](/docs))

---

## Primary Surfaces & Executive Review Artifacts

| Surface / Artifact | Route or Repository Path | Purpose |
| :--- | :--- | :--- |
| **Merchant Storefront & SE Diagnostic Lab** | [`/`](/) | Switch between customer-facing watersports checkout and the 5-switch SE Break-Fix Chaos Console. |
| **5-Minute Cold-Start & Diataxis Portal** | [`/docs`](/docs) | Live environment health checker, interactive payload validator, Web Crypto `v0` HMAC-SHA512 cURL builder, and 4-quadrant guides. |
| **SE DevTools Fault Drills (`TC-01`..`TC-07`)** | [`/docs/how-to/se-devtools-fault-drills`](/docs/how-to/se-devtools-fault-drills) | One-click launcher hydrating every financial invariant and break-fix scenario in the Workbench. |
| **Product Feedback RFC (`RFC-01`..`RFC-03`)** | [docs/PRODUCT_FEEDBACK_RFC.md](docs/PRODUCT_FEEDBACK_RFC.md) | Quantified DX findings and product recommendations for Affirm Sandbox & Direct API. |
| **6-Point AI Code Audit Rubric** | [docs/AI_CODE_AUDIT_RUBRIC.md](docs/AI_CODE_AUDIT_RUBRIC.md) | SE audit rubric for catching LLM and merchant financial integration bugs prior to go-live. |
| **HTTP & Webhook Contracts** | [API_CONTRACTS.md](API_CONTRACTS.md) | Schemas, headers, and error codes across all 7 `/api/**` controllers. |
| **OMS State Machine & Time Cliffs** | [OMS_STATE_MACHINE.md](OMS_STATE_MACHINE.md) | Lifecycle transitions, 30-day auth cliff (`T-7d` watchdog), and 120-day `refund_expires` cutoff. |

---

## Feature-First DDD Architecture

```text
affirm-partner-workbench/
├── src/
│   ├── app/                          # Thin Next.js 15 App Router pages & <= 45-line route.ts controllers
│   │   ├── api/                      # 7 Node.js runtime OMS, health, parity & webhook endpoints
│   │   └── docs/                     # Zero-splash Diataxis /docs & /docs/[...slug] routes
│   ├── features/
│   │   ├── checkout-spa/             # 6-rule validateAffirmPayload, useAffirmPromo, MerchantStorefrontView
│   │   ├── oms-ledger/               # PaymentProviderAdapter, AffirmDirectAdapter, LocalSimulatorAdapter, HMAC
│   │   ├── fault-injector/           # 5-switch Chaos Bar, TC-01..TC-07 presets, DevTools Telemetry Inspector
│   │   ├── orchestrator-parity/      # Stripe PaymentIntents manual capture vs. Affirm Direct split capture
│   │   └── interactive-docs/         # 4-Quadrant Diataxis registry & 3 interactive Cold-Start client widgets
│   └── lib/                          # Pure integer-cent money.ts & lazy function-scoped env.ts
├── docs/                             # Executive review RFC & 6-Point AI Code Audit Rubric
├── scripts/                          # Cross-platform Node .mjs AST, placeholder, lexicon & link linters
├── tests/integration/                # Layer 2 HTTP route & Diataxis portal integration tests
└── e2e/                              # Serial Playwright Golden Path against compiled next build && next start
```

---

## Deterministic Verification Gates

All four verification gates run cross-platform on Windows PowerShell and Linux CI with **zero mocking** of `validateAffirmPayload` or `omsGuardrails`:

```bash
npm run typecheck
npm run lint:boundaries
npm test
npm run test:e2e
```

For full workstation configuration and optional live sandbox keys, see [LOCAL_SETUP.md](LOCAL_SETUP.md), [APP_FLOW.md](APP_FLOW.md), and [BRAND_STYLING_UI_GUIDELINES.md](BRAND_STYLING_UI_GUIDELINES.md).
