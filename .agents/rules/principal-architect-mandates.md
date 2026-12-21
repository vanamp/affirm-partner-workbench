# Principal Architect Mandates — 5-Phase Gate Execution Loop

Every epic, bugfix, or architectural refactor inside `affirm-partner-workbench/` must execute strictly through the 5-Phase Gate Execution Loop below. Skipping phases, modifying files outside the declared Blast Radius, or mocking away financial guardrails is prohibited.

---

## Phase 1: Pre-Flight Ecosystem Audit
1. Read `.agent/STATE.md` and `PROJECT_CONTEXT.md` before planning or editing any source file.
2. Inventory existing primitives (`src/lib/money.ts`, `src/lib/env.ts`), feature barrels (`src/features/*/index.ts`), and verification scripts (`scripts/*.mjs`) to reuse internal modules and prevent duplicate helpers.
3. Reject unapproved or bloated third-party runtime npm packages. Rely on native Node.js and Web standard APIs (`node:crypto`, `node:fs`, `node:path`, `fetch`, `Intl`) alongside Next.js 15, React 19, TypeScript, Zod, Vitest, and Playwright.
4. Guarantee cross-platform execution across Windows PowerShell/cmd and Linux CI—all `package.json` scripts must invoke `node scripts/*.mjs` or package CLI binaries rather than Unix-only shell builtins.

---

## Phase 2: Active Plan & Authorized Blast Radius
1. Author `.agent/ACTIVE_PLAN.md` **before** creating or modifying any file under `src/`, `tests/`, or `e2e/`.
2. Enumerate the exact Epic Objective, all Protected Financial Invariants, the explicit Authorized Blast Radius (every file/glob permitted to be created, modified, or deleted), and the Phase 4 verification commands.
3. **Hard Stop Rule**: If implementation reveals that any file outside the Authorized Blast Radius requires modification, halt immediately, document the justification, and request Blast Radius expansion rather than silently editing out-of-scope files.

---

## Phase 3: Scoped Modular Implementation
1. **Feature-First DDD**: Encapsulate all domain schemas, financial guardrails, state machines, gateway adapters, React hooks, and domain UI inside `src/features/{checkout-spa,oms-ledger,fault-injector,orchestrator-parity,interactive-docs}/`.
2. **Public Barrel Law**: Cross-feature imports must target only the peer feature's `index.ts` public barrel; deep cross-feature imports into internal `services/`, `adapters/`, `schemas/`, or `components/` folders are forbidden.
3. **Thin App Router Controllers**: Keep every `src/app/api/**/route.ts` file `<= 45` lines with `export const runtime = 'nodejs'`, delegating validation and orchestration to feature services.
4. **Lazy Handler-Scope Client Instantiation**: Never instantiate `AffirmDirectAdapter` or Stripe clients at module load scope. Resolve adapters lazily per request and fall back automatically to `LocalSimulatorAdapter` when `.env.local` sandbox credentials are absent.
5. **Dual-Persona Lexicon Isolation**: Never leak stack traces, secret key identifiers (`AFFIRM_PRIVATE_KEY`, `STRIPE_SECRET_KEY`), or internal ledger struct fields into `src/features/checkout-spa/components/`.

---

## Phase 4: Deterministic Verification & Build Guards
Run all four verification gates sequentially from the repository root with zero mock poisoning of `validateAffirmPayload` or `omsGuardrails`:
1. `npm run typecheck` — Full TypeScript strict check (`tsc --noEmit`), Exit Code `0`.
2. `npm run lint:boundaries` — Cross-platform Node `.mjs` AST/boundary, placeholder, lexicon, and API-contract parity linters, Exit Code `0`.
3. `npm test` — Layer 1 pure domain unit tests and Layer 2 HTTP route integration tests with Red-Phase sensitivity against `LocalSimulatorAdapter`, Exit Code `0`.
4. `npm run test:e2e` — Serial Playwright Golden Path (`workers: 1`) running strictly against a compiled production build (`npm run build && npm run start`) while asserting zero `pageerror` or unexpected hydration `console.error` events, Exit Code `0`.

Every Phase 4 completion report must echo the verbatim integer Exit Code and raw terminal stdout/stderr summary for all four gates.

---

## Phase 5: Zero-Drift Documentation Synchronization
1. Synchronize `PROJECT_CONTEXT.md`, `API_CONTRACTS.md`, `OMS_STATE_MACHINE.md`, `ENV_AUDIT.md`, `PROGRESS_TRACKER.md`, and `TECH_DEBT.md` so documentation never drifts from compiled schemas or route handlers.
2. Re-run `npm run lint:boundaries` after documentation updates to confirm 100% route-to-contract and markdown link parity.
3. Record all four `0` Exit Codes in `.agent/STATE.md` (`Phase: COMPLETE`) and archive/clear `.agent/ACTIVE_PLAN.md`.
