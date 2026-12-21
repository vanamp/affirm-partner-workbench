# Affirm Partner Workbench — Split-Shipment OMS, 3-Way Parity & Diataxis Developer Portal

Reference **Solutions Engineering (SE) Split-Shipment Order Management System (OMS)**, **Break-Fix Diagnostic Lab**, **3-Way Orchestrator Parity Matrix** (`Affirm Direct API` vs. `Stripe PaymentIntents` vs. `Shopify Plus OMS`), and **4-Quadrant Diataxis Interactive Developer Portal** built with Next.js 15 App Router, React 19, TypeScript, and Zod.

Models the canonical **`$1,000.00` (`100,000`c) multi-tranche watersports order**:
- **Shipment 1 — Day-1 Warehouse Dispatch (`$180.00` / `18,000`c):** Pro Dyneema Wakesurf Rope & Comp Vest Bundle (`$200.00` less `$20.00` Rigging Bundle Promo).
- **Shipment 2 — Day-21 Custom Shaper Dispatch (`$820.00` / `82,000`c):** Custom 5'4" Carbon Matrix Wakesurf Board.

---

## 5-Minute Zero-Key Cold Start (3 Commands)

No Affirm Sandbox or Stripe API keys are required. When `.env.local` credentials are blank, `resolveAffirmAdapter()` automatically selects `LocalSimulatorAdapter` (`LOCAL_DETERMINISTIC_SIMULATOR`) with full `TC-01`..`TC-07` state-machine parity, and PCI-DSS 4.0 Content Security Policy headers ([next.config.ts](next.config.ts)) protect all routes out of the box.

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
| **Merchant Storefront & SE Diagnostic Lab** | [`/`](/) | Switch between customer-facing watersports checkout, 5-switch SE Chaos Console, and 3-Way Orchestrator Parity Lab. |
| **5-Minute Cold-Start & Diataxis Portal** | [`/docs`](/docs) | Live environment health & non-mutating credential probe, payload diff playground, Web Crypto `v0` HMAC-SHA512 cURL builder, and 4-quadrant guides. |
| **SE DevTools Fault Drills (`TC-01`..`TC-07`)** | [`/docs/how-to/se-devtools-fault-drills`](/docs/how-to/se-devtools-fault-drills) | One-click launcher hydrating every financial invariant and break-fix scenario in the Workbench. |
| **Product Feedback RFC (`RFC-01`..`RFC-03`)** | [docs/PRODUCT_FEEDBACK_RFC.md](docs/PRODUCT_FEEDBACK_RFC.md) | Quantified DX findings and product recommendations for Affirm Sandbox & Direct API. |
| **6-Point AI Code Audit Rubric** | [docs/AI_CODE_AUDIT_RUBRIC.md](docs/AI_CODE_AUDIT_RUBRIC.md) | SE audit rubric for catching LLM and merchant financial integration bugs prior to go-live. |
| **HTTP & Webhook Contracts (8 Endpoints)** | [API_CONTRACTS.md](API_CONTRACTS.md) | Schemas, headers, smoke-probe telemetry, and error codes across all 8 `/api/**` controllers. |
| **OMS State Machine & Time Cliffs** | [OMS_STATE_MACHINE.md](OMS_STATE_MACHINE.md) | Lifecycle transitions, 30-day auth cliff (`T-7d` watchdog), and 120-day `refund_expires` cutoff. |

---

## Feature-First DDD Architecture

```text
affirm-partner-workbench/
├── .github/workflows/ci.yml          # Ubuntu Node 22 deterministic 5-gate CI pipeline
├── next.config.ts                    # PCI-DSS 4.0 aligned CSP & HTTP security headers
├── src/
│   ├── app/                          # Thin Next.js 15 App Router pages & <= 45-line route.ts controllers
│   │   ├── api/                      # 8 Node.js runtime OMS, health, smoke-probe, parity & webhook endpoints
│   │   └── docs/                     # Zero-splash Diataxis /docs & /docs/[...slug] routes
│   ├── features/
│   │   ├── checkout-spa/             # 6-rule validateAffirmPayload, useAffirmPromo, MerchantStorefrontView
│   │   ├── oms-ledger/               # PaymentProviderAdapter, AffirmDirectAdapter, LocalSimulatorAdapter, SmokeProbe
│   │   ├── fault-injector/           # 5-switch Chaos Bar, TC-01..TC-07 presets, DevTools Telemetry Inspector
│   │   ├── orchestrator-parity/      # 3-Way Parity: Affirm Direct API vs. Stripe manual capture vs. Shopify Plus OMS
│   │   └── interactive-docs/         # 4-Quadrant Diataxis registry & interactive Cold-Start client widgets
│   └── lib/                          # Pure integer-cent money.ts & lazy function-scoped env.ts
├── docs/                             # Executive review RFC & 6-Point AI Code Audit Rubric
├── scripts/                          # Cross-platform Node .mjs AST, placeholder, lexicon, link & sandbox probes
├── tests/integration/                # Layer 2 HTTP route & Diataxis portal integration tests
└── e2e/                              # Serial Playwright Golden Path against compiled next build && next start
```

---

## Five Deterministic Verification Gates

All five verification gates run cross-platform on Windows PowerShell, Linux CI (`.github/workflows/ci.yml`), and Vercel preview pipelines with **zero mocking** of `validateAffirmPayload` or `omsGuardrails`:

```bash
npm run typecheck
npm run lint:boundaries
npm test
npm run verify:sandbox
npm run test:e2e
```

For full workstation configuration and optional live sandbox keys, see [LOCAL_SETUP.md](LOCAL_SETUP.md), [ENV_AUDIT.md](ENV_AUDIT.md), [APP_FLOW.md](APP_FLOW.md), and [BRAND_STYLING_UI_GUIDELINES.md](BRAND_STYLING_UI_GUIDELINES.md).
