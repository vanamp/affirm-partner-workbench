# PROJECT CONTEXT — Affirm Partner Workbench (`affirm-partner-workbench`)

## 1. Architectural Purpose
`affirm-partner-workbench` is a reference Solutions Engineering (SE) diagnostic workbench and split-shipment Order Management System (OMS) built on Next.js 15 App Router, React 19, TypeScript, and Zod. It models the canonical **$1,000.00 (`100,000`c) multi-tranche watersports order**:
- **Shipment 1 (Day-1 In-Stock Dispatch)**: Pro Dyneema Wakesurf Rope & Comp Vest Bundle (`$200.00` less `$20.00` Rigging Promo = **`$180.00` / `18,000`c**).
- **Shipment 2 (Day-21 Custom Shaper Dispatch)**: Custom 5'4" Carbon Matrix Wakesurf Board (**`$820.00` / `82,000`c**).

It contrasts **Affirm Direct Transactions API** (`/api/v1/transactions`) multi-shipment split capture against single-capture payment orchestrator manual holds (`Stripe PaymentIntents` with `capture_method: "manual"`).

---

## 2. Feature-First Domain-Driven Design Topology
All domain logic is strictly encapsulated inside `src/features/*` and exposed exclusively through each feature's public `index.ts` barrel:

| Module | Responsibility | Canonical Barrel |
| :--- | :--- | :--- |
| `checkout-spa` | Layer 1 pre-flight 6-rule checkout payload validator (`validateAffirmPayload`), headless SPA `useAffirmPromo` refresh lifecycle, and commercial `MerchantStorefrontView`. | [index.ts](src/features/checkout-spa/index.ts) |
| `oms-ledger` | `PaymentProviderAdapter` contract, `AffirmDirectAdapter`, zero-key `LocalSimulatorAdapter`, fail-closed partial capture/refund guardrails, 24h idempotency ledger, and `v0` HMAC-SHA512 webhook verification. | [index.ts](src/features/oms-ledger/index.ts) |
| `fault-injector` | 5-switch SE Break-Fix Chaos Bar, `TC-01`..`TC-07` presets, `?scenario=TC-0X` URL query hydration, and DevTools Telemetry & Redacted Header Inspector. | [index.ts](src/features/fault-injector/index.ts) |
| `orchestrator-parity` | Lazy handler-scoped `Stripe PaymentIntents` manual capture vs. Affirm Direct split-capture parity evaluator and interactive comparison UI. | [index.ts](src/features/orchestrator-parity/index.ts) |
| `interactive-docs` | Typed Diataxis documentation registry indexing Tutorials, How-To Guides, Reference Contracts, and Architecture Explanations. | [index.ts](src/features/interactive-docs/index.ts) |

---

## 3. Core Architectural Laws
1. **Thin App Router Controllers**: Every `src/app/api/**/route.ts` file is `<= 45` lines, declares `export const runtime = 'nodejs'`, and delegates directly to feature services.
2. **Zero-Key Cold-Start & Lazy Client Resolution**: `resolveAffirmAdapter()` runs inside request handlers and selects `AffirmDirectAdapter` only when `NEXT_PUBLIC_AFFIRM_PUBLIC_KEY` and `AFFIRM_PRIVATE_KEY` are present, falling back automatically to `LocalSimulatorAdapter`.
3. **Dual-Persona Presentation Boundary**: `src/features/checkout-spa/components/` renders commercial shopper UX with zero stack traces, zero secret variable names, and zero internal ledger structs (enforced by [scan-lexicon.mjs](scripts/scan-lexicon.mjs)).
4. **Authoritative Companion Contracts**:
   - HTTP & Webhook Schemas: [API_CONTRACTS.md](API_CONTRACTS.md)
   - Loan Lifecycle & Financial Guardrails: [OMS_STATE_MACHINE.md](OMS_STATE_MACHINE.md)
   - Environment & Cold-Start Capability Matrix: [ENV_AUDIT.md](ENV_AUDIT.md)
   - Governance Laws: [AGENTS.md](.agents/AGENTS.md) and [principal-architect-mandates.md](.agents/rules/principal-architect-mandates.md)
