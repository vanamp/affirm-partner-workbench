# WORKSPACE STATE (Persistent Memory)
**Last Updated:** 2026-12-21T11:50:00-06:00

## 1. Active Objective
- **Epic:** Epic 3 — PCI-DSS 4.0 CSP Header Hardening, Live Sandbox Diagnostic Smoke Probe, 3-Way Shopify/Stripe Parity & CI Release Gate
- **Phase:** COMPLETE
- **Last Verified Exit Code:** 0

## 2. Authorized Blast Radius (Epic 3)
- `.agent/STATE.md`
- `.agent/ACTIVE_PLAN.md`
- `.github/workflows/ci.yml`
- `next.config.ts`
- `package.json`
- `scripts/verify-live-sandbox.mjs`
- `scripts/verify-guardrails.mjs`
- `src/app/api/system/smoke-probe/route.ts`
- `src/features/oms-ledger/services/sandboxSmokeProbe.service.ts`
- `src/features/oms-ledger/__tests__/sandboxSmokeProbe.test.ts`
- `src/features/oms-ledger/index.ts`
- `src/features/orchestrator-parity/adapters/shopifyParity.adapter.ts`
- `src/features/orchestrator-parity/components/OrchestratorParityTab.tsx`
- `src/features/orchestrator-parity/__tests__/stripeParity.test.ts`
- `src/features/orchestrator-parity/index.ts`
- `src/features/interactive-docs/components/ColdStartHealthBanner.tsx`
- `src/features/interactive-docs/content/referenceContent.ts`
- `tests/integration/oms-routes.test.ts`
- `e2e/workbench-golden-path.spec.ts`
- `API_CONTRACTS.md`
- `ENV_AUDIT.md`
- `LOCAL_SETUP.md`
- `README.md`
- `PROGRESS_TRACKER.md`
- `TECH_DEBT.md`

## 3. Verification Ledger
| Check | Command | Exit Code |
| :--- | :--- | :--- |
| Typecheck | `npm run typecheck` | 0 |
| Boundary & Docs Audit | `npm run lint:boundaries` | 0 |
| Vitest Matrix | `npm test` | 0 |
| Live Sandbox Smoke Probe | `npm run verify:sandbox` | 0 |
| Playwright Prod Build (CSP Active) | `npm run test:e2e` | 0 |
