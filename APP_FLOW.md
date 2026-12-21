# APPLICATION FLOW — Dual-Persona Workbench & Interactive Diataxis Portal

`affirm-partner-workbench` links three tightly bounded surfaces—**Merchant Storefront**, **Partner SE Diagnostic Lab**, and **Interactive Diataxis `/docs` Developer Portal**—via deterministic URL query hydration (`/?scenario=TC-0X`).

---

## 1. End-to-End Navigation & Hydration Flow

```mermaid
sequenceDiagram
    participant Reviewer as SE / Engineering Reviewer
    participant Docs as Interactive Portal (/docs)
    participant Health as GET /api/system/health
    participant Store as Merchant Storefront (/)
    participant Lab as Partner SE Lab (/?scenario=TC-0X)
    participant OMS as OMS Route Handlers & Adapter

    Reviewer->>Docs: 1. Open /docs (Zero-Splash 5-Min Cold Start)
    Docs->>Health: Poll active AdapterMode & capability flags
    Health-->>Docs: 200 OK (LOCAL_DETERMINISTIC_SIMULATOR)
    Reviewer->>Docs: 2. Test PayloadDiffPlayground & WebhookCurlGenerator
    Reviewer->>Lab: 3. Click "Launch TC-04 in Workbench ->" (/?scenario=TC-04)
    Lab->>Lab: useScenarioQuerySync hydrates TC-04 switches & Partner SE Lab
    Reviewer->>OMS: 4. Execute Authorize -> Split Capture -> Void/Refund
    OMS-->>Lab: Typed AdapterResult + Redacted Wire Headers + Watchdog
    Reviewer->>Store: 5. Toggle Persona Switcher -> Merchant Storefront
    Store->>Store: Commercial UX check (validateAffirmPayload + P.O. Box guard)
```

---

## 2. Surface Responsibilities

### 2.1 Surface A: `Merchant Storefront` (`/` — Storefront Persona)
- **Target Persona:** Online watersports shopper checking out a `$1,000.00` split-shipment bag (`$180.00` Day-1 Rope & Vest Bundle + `$820.00` Day-21 Custom Carbon Wakesurf Board).
- **Capabilities:**
  - Dynamic SPA addon toggle (`+$60.00` EVA Carbon Tow Handle) triggering `useAffirmPromo` (`affirm.ui.ready` / `affirm.ui.refresh`) without page reload.
  - Pre-flight 6-rule `validateAffirmPayload` validation translating cent mismatches or P.O. Box shipping addresses into friendly commercial guidance.
  - **Strict Lexicon Boundary:** Zero stack traces, zero secret variable names (`AFFIRM_PRIVATE_KEY`, `STRIPE_SECRET_KEY`), and zero raw ledger DTO dumps (enforced by [scripts/scan-lexicon.mjs](scripts/scan-lexicon.mjs)).

### 2.2 Surface B: `Partner SE Diagnostic Lab` (`/` — Partner SE Lab Persona & `/?scenario=TC-01..TC-07`)
- **Target Persona:** Affirm Partner Solutions Engineer, Merchant Architect, or QA Engineer.
- **Capabilities:**
  - **5-Switch SE Break-Fix Chaos Bar:** Arm/disarm discount drift, post-auth total tamper (`422` auto-void), nullish capture amount (`400` fail-closed), 120-day expired refund (`422`), and chargeback dispute freeze (`403`).
  - **OMS Split-Capture & Bifurcated Adjustment Console:** Execute real HTTP calls against `/api/oms/authorize`, `/api/oms/shipments/[shipmentId]/capture`, `/api/oms/adjustments`, and `/api/oms/reconcile/[loanId]`.
  - **DevTools Telemetry & Security Probes:** Inspect redacted `Authorization: Basic` headers, `Idempotency-Key` drift (`403`), and `v0` HMAC-SHA512 webhook verification (`200` vs. `401`).
  - **Orchestrator Parity Lab:** Contrast Stripe `PaymentIntents` (`capture_method: "manual"` single-capture lock) against Affirm Direct multi-tranche capture.

### 2.3 Surface C: `Interactive Diataxis /docs Portal` (`/docs` & `/docs/[...slug]`)
- **Target Persona:** Engineering Managers, Merchant Developers, and Sales Engineers onboarding in under 5 minutes.
- **Capabilities:**
  - Lands directly on the **5-Minute Cold-Start Guide** at [`/docs`](/docs) with zero splash-screen friction.
  - Organizes all technical knowledge across the 4 Diataxis quadrants:
    1. **Tutorials:** [`/docs`](/docs)
    2. **How-To Guides:** [`/docs/how-to/se-devtools-fault-drills`](/docs/how-to/se-devtools-fault-drills), [`/docs/how-to/adding-a-gateway-adapter`](/docs/how-to/adding-a-gateway-adapter)
    3. **Reference:** [`/docs/reference/api-contracts`](/docs/reference/api-contracts), [`/docs/reference/oms-state-machine`](/docs/reference/oms-state-machine), [`/docs/reference/secrets-and-env-matrix`](/docs/reference/secrets-and-env-matrix)
    4. **Explanation:** [`/docs/explanation/headless-spa-affirm-js-lifecycle`](/docs/explanation/headless-spa-affirm-js-lifecycle), [`/docs/explanation/direct-api-vs-orchestrators`](/docs/explanation/direct-api-vs-orchestrators), [`/docs/explanation/product-feedback-rfc-and-ai-rubric`](/docs/explanation/product-feedback-rfc-and-ai-rubric)
