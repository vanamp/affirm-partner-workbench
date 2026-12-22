# PROGRESS TRACKER — Affirm Partner Workbench

## Epic 1: Feature-First DDD Refactor, `PaymentProviderAdapter` Boundary & Antigravity Governance Bootstrap

| Milestone | Scope | Status | Verification Evidence |
| :--- | :--- | :--- | :--- |
| Phase 1 & 2 | Pre-Flight Ecosystem Audit & Antigravity Governance Scaffolding (`.agents/AGENTS.md`, `principal-architect-mandates.md`, `.agent/STATE.md`, `.agent/ACTIVE_PLAN.md`) | COMPLETE | Node `v24.18.0`, Blast Radius locked & honored |
| Milestone 3.1 & 3.2 | Pure Cent Math (`src/lib/money.ts`), Lazy Env Reader (`src/lib/env.ts`), `checkout-spa` (6-rule `validateAffirmPayload`, `useAffirmPromo`, `MerchantStorefrontView`) | COMPLETE | `7/7` unit tests + `scan-lexicon.mjs` (`Exit Code 0`) |
| Milestone 3.3 & 3.4 | `oms-ledger` (`PaymentProviderAdapter`, `AffirmDirectAdapter`, `LocalSimulatorAdapter`, 24h Idempotency, `v0` HMAC-SHA512), `fault-injector`, `orchestrator-parity` | COMPLETE | `11/11` domain, HMAC & parity unit tests (`Exit Code 0`) |
| Milestone 3.5 | Thin Next.js 15 Route Controllers (`<= 45` lines), Cross-Platform `.mjs` AST Linters, Layer 2 & Layer 3 Playwright Prod Suite | COMPLETE | `5/5` HTTP route integration tests + `3/3` serial Playwright E2E specs (`Exit Code 0`) |

---

## Epic 2: Interactive Diataxis `/docs` Developer Portal, 5-Minute Cold-Start Widgets & Executive Review Artifacts

| Milestone | Scope | Status | Verification Evidence |
| :--- | :--- | :--- | :--- |
| Milestone 3.1 | Executive Review Artifacts ([docs/PRODUCT_FEEDBACK_RFC.md](docs/PRODUCT_FEEDBACK_RFC.md), [docs/AI_CODE_AUDIT_RUBRIC.md](docs/AI_CODE_AUDIT_RUBRIC.md)) & Root Guides ([README.md](README.md), [LOCAL_SETUP.md](LOCAL_SETUP.md), [APP_FLOW.md](APP_FLOW.md), [BRAND_STYLING_UI_GUIDELINES.md](BRAND_STYLING_UI_GUIDELINES.md)) | COMPLETE | `16` Markdown documents audited with zero broken links or placeholders |
| Milestone 3.2 & 3.3 | 4-Quadrant Diataxis Content Registry (`9` routes) & Interactive Widgets (`ColdStartHealthBanner`, `InteractiveScenarioLauncher`, `PayloadDiffPlayground`, `WebhookCurlGenerator`, `DocsSidebarLayout`) | COMPLETE | `9/9` Diataxis routes & `7/7` `TC-0X` deep-links verified |
| Milestone 3.4 | Thin App Router `/docs` Pages (`<= 45` lines), Upgraded `audit-docs-links.mjs`, [tests/integration/docs-portal.test.ts](tests/integration/docs-portal.test.ts), and Extended Serial Playwright Journey | COMPLETE | `26/26` Vitest assertions (`6` suites) + `4/4` serial Playwright E2E specs (`Exit Code 0`) |

---

## Epic 3: PCI-DSS 4.0 CSP Header Hardening, Live Sandbox Diagnostic Smoke Probe, 3-Way Shopify/Stripe Parity & CI Release Gate

| Milestone | Scope | Status | Verification Evidence |
| :--- | :--- | :--- | :--- |
| Phase 1 & 2 | Pre-Flight Audit & Epic 3 Blast Radius Lock (`.agent/STATE.md`, `.agent/ACTIVE_PLAN.md`) | COMPLETE | Zero third-party runtime dependencies added; zero out-of-scope file edits |
| Milestone 3.1 | PCI-DSS 4.0 HTTP Security & CSP Header Hardening ([next.config.ts](next.config.ts) + static directive check in [verify-guardrails.mjs](scripts/verify-guardrails.mjs)) | COMPLETE | `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Permissions-Policy` verified on `/` & `/docs` |
| Milestone 3.2 | Non-Mutating Live Sandbox Smoke Probe ([sandboxSmokeProbe.service.ts](src/features/oms-ledger/services/sandboxSmokeProbe.service.ts), `POST /api/system/smoke-probe`, [verify-live-sandbox.mjs](scripts/verify-live-sandbox.mjs), inline `ColdStartHealthBanner` trigger) | COMPLETE | `3/3` smoke-probe unit tests + route integration test + `npm run verify:sandbox` (`Exit Code 0`, zero secret leakage) |
| Milestone 3.3 | 3-Way Orchestrator Parity ([shopifyParity.adapter.ts](src/features/orchestrator-parity/adapters/shopifyParity.adapter.ts) + 3-column `OrchestratorParityTab`) | COMPLETE | `3/3` parity unit tests + Playwright 3-way UI verification (`Exit Code 0`) |
| Milestone 3.4 | Deterministic Ubuntu Node 22 GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) & Extended CSP/Probe/Parity Playwright Suite | COMPLETE | `30/30` Vitest assertions (`7` suites) + `4/4` serial Playwright E2E specs (`Exit Code 0`) |
| Phase 4 & 5 | Sequential 5-Gate Production Verification & 8-Endpoint Contract Synchronization | COMPLETE | All 5 gates (`typecheck`, `lint:boundaries`, `test`, `verify:sandbox`, `test:e2e`) verified at `Exit Code 0` |

---

## Hotfix Epic: `next dev` CSP Client Hydration Unblock & `ColdStartHealthBanner` Smoke-Probe UX Upgrade

| Milestone | Scope | Status | Verification Evidence |
| :--- | :--- | :--- | :--- |
| Phase 1 & 2 | Root-Cause Audit (`next dev` webpack `EvalError` under production CSP + subtle repeat-click feedback) & Blast Radius Lock ([.agent/STATE.md](.agent/STATE.md)) | COMPLETE | Exact dev hydration block diagnosed; 11-file blast radius locked & honored |
| Milestone 3.1 | Environment-Aware PCI-DSS 4.0 CSP ([next.config.ts](next.config.ts) + dev-only `'unsafe-eval'` ternary enforcement in [verify-guardrails.mjs](scripts/verify-guardrails.mjs)) | COMPLETE | Production CSP excludes `'unsafe-eval'`; `next dev -p 3099` emits `'unsafe-eval'` & `ws: wss: http://localhost:*` |
| Milestone 3.2 | Typed Smoke-Probe Contract (`checkedAtIso`, `adapterMode`, redacted Stripe `keyFingerprint`) & High-Contrast Diagnostic Panel ([sandboxSmokeProbe.service.ts](src/features/oms-ledger/services/sandboxSmokeProbe.service.ts), [route.ts](src/app/api/system/smoke-probe/route.ts), [ColdStartHealthBanner.tsx](src/features/interactive-docs/components/ColdStartHealthBanner.tsx), [docs-portal.css](src/features/interactive-docs/components/docs-portal.css)) | COMPLETE | `isProbing` disabled state, `Probe Run #N` counter, `checkedAtIso` timestamp, `.env.local` guidance, and `role="alert"` error guard |
| Milestone 3.3 & Phase 4 | Production CSP Exclusion & Multi-Run Probe E2E Assertions ([workbench-golden-path.spec.ts](e2e/workbench-golden-path.spec.ts)) + 5-Gate Verification | COMPLETE | `typecheck`, `lint:boundaries`, `30/30` Vitest, `4/4` Playwright E2E, and live `:3099` dev probe all at `Exit Code 0` |
