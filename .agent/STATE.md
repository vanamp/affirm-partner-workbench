# WORKSPACE STATE (Persistent Memory)
**Last Updated:** 2026-12-21T15:00:00-06:00

## 1. Active Objective
- **Epic:** Hotfix — Fix `next dev` CSP Client Hydration Block (`unsafe-eval` in Dev Only) & Upgrade `ColdStartHealthBanner` Smoke-Probe UX Feedback
- **Phase:** COMPLETE
- **Last Verified Exit Code:** 0

## 2. Root-Cause Summary
- **Primary (`next dev` CSP Hydration Block):** [next.config.ts](../next.config.ts) previously emitted the production `script-src` directive without `'unsafe-eval'` during `next dev`, causing Chromium/Edge to throw `EvalError` on Next.js 15 webpack dev chunks and halting React client hydration (`onClick` handlers unattached on `'use client'` components). Fixed via `const isDev = process.env.NODE_ENV !== 'production'`, keeping production builds strictly free of `'unsafe-eval'`.
- **Secondary (`ColdStartHealthBanner` Repeat-Click UX & Contract Validation):** Upgraded [ColdStartHealthBanner.tsx](../src/features/interactive-docs/components/ColdStartHealthBanner.tsx) and [sandboxSmokeProbe.service.ts](../src/features/oms-ledger/services/sandboxSmokeProbe.service.ts) with `checkedAtIso`, `Probe Run #N` counter, high-contrast `data-testid="smoke-probe-result-panel"`, runtime contract validation, `.env.local` live-key guidance, and explicit `role="alert"` error rendering (zero silent `catch` blocks).

## 3. Authorized Blast Radius (Hotfix Epic)
- `.agent/STATE.md`
- `.agent/ACTIVE_PLAN.md`
- `next.config.ts`
- `scripts/verify-guardrails.mjs`
- `src/features/oms-ledger/services/sandboxSmokeProbe.service.ts`
- `src/app/api/system/smoke-probe/route.ts`
- `src/features/interactive-docs/components/ColdStartHealthBanner.tsx`
- `src/features/interactive-docs/components/docs-portal.css`
- `e2e/workbench-golden-path.spec.ts`
- `TECH_DEBT.md`
- `PROGRESS_TRACKER.md`

## 4. Verification Ledger
| Check | Command | Exit Code |
| :--- | :--- | :--- |
| Typecheck | `npm run typecheck` | 0 |
| Boundary & Docs Audit | `npm run lint:boundaries` | 0 |
| Vitest Matrix (`30/30` tests) | `npm test` | 0 |
| Playwright Prod Build (`4/4` serial specs, no `'unsafe-eval'`) | `npm run test:e2e` | 0 |
| Dev Server Hydration & Probe (`GET /docs` + `POST /api/system/smoke-probe` on `:3099`) | `npx next dev -p 3099` | 0 |
