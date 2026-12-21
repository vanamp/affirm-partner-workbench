# ANTIGRAVITY & GEMINI CLI WORKSPACE LAWS (`affirm-partner-workbench`)

## 1. Repository, Encoding & Path Discipline
- `main` is the protected deployment branch. Use Conventional Commit feature branches (`feat/ddd-...`, `fix/oms-...`, `docs/diataxis-...`, `test/e2e-...`).
- Never emit machine-specific absolute paths (`C:\Users\...`, `C:\affirm-partner-workbench\...`, or `/Users/...`). Always use relative paths rooted at `affirm-partner-workbench/`.
- Enforce UTF-8 (without BOM) encoding across all `.ts`, `.tsx`, `.mjs`, `.json`, and `.md` files.

## 2. Feature-First DDD & Thin Controller Law
- `src/app/` is reserved strictly for thin Next.js 15 App Router layouts, pages, and HTTP route handlers (max ~45 lines per `route.ts`).
- Isolate all business schemas, pure financial guardrails, state machines, gateway adapters, hooks, and domain UI inside `src/features/{checkout-spa,oms-ledger,fault-injector,orchestrator-parity,interactive-docs}/`.
- Cross-feature imports must pass through each feature's public `index.ts` barrel; deep relative cross-feature imports are prohibited.

## 3. Contract Supremacy & Financial Invariants
- `API_CONTRACTS.md`, `OMS_STATE_MACHINE.md`, and `src/features/*/schemas/*.schema.ts` are authoritative. Never weaken a financial invariant or mock away `validateAffirmPayload` / `omsGuardrails` to turn a failing test green.
- All currency values are non-negative safe integer cents (`Math.round(dollars * 100)`).
- Explicitly subtract `sum(discounts)` during `total` validation (`total = sum(items) + shipping + tax - sum(discounts)`).
- Multi-shipment Capture and Partial Refund mutations require explicit positive integer `amountCents`; fail closed with `400 EXPLICIT_AMOUNT_REQUIRED` if omitted or nullish.
- Route unshipped cancellations via `remaining_capturable_amount` to `voidLoan` and captured returns to `refundLoan` (enforcing 120-day `refund_expires` and `403` dispute freezes).

## 4. Zero-Key Cold-Start & Lazy Client Instantiation
- External clients (`AffirmDirectAdapter`, `StripeAffirmAdapter`) must NEVER be instantiated at module top-level scope. Resolve adapters lazily inside request handlers and fall back automatically to `LocalSimulatorAdapter` when `.env.local` keys are absent.
- `NEXT_PUBLIC_` variables are strictly restricted to non-secret public keys and base URLs.

## 5. Dual-Persona Presentation Boundary
- `Merchant Storefront` components must never render raw stack traces, secret variable names (`AFFIRM_PRIVATE_KEY`, `STRIPE_SECRET_KEY`), or raw internal ledger structs (enforced by `scripts/scan-lexicon.mjs`).
- Diagnostic payloads, redacted auth headers, and fault switches belong exclusively inside `src/features/fault-injector/` and `src/features/interactive-docs/`.

## 6. Anti-Drift Verification & Raw Telemetry Echo
- Full Playwright E2E runs strictly against a compiled production build (`npm run build && npm run start`) with `workers: 1`—never against `next dev`.
- Every Phase 4 verification report must echo verbatim integer Exit Code `0` and raw terminal stdout/stderr summaries across `typecheck`, `lint:boundaries`, `test`, and `test:e2e`.
