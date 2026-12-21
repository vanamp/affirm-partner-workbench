# ARCHITECTURAL & TECHNICAL DEBT LEDGER (`TECH_DEBT.md`)

This ledger documents intentional architectural trade-offs in `affirm-partner-workbench` so future epics preserve deterministic cold-start behavior and financial invariants.

---

## 1. Process-Local In-Memory Ledger in `LocalSimulatorAdapter`
- **Current Design**: `LocalSimulatorAdapter` ([localSimulator.adapter.ts](src/features/oms-ledger/adapters/localSimulator.adapter.ts)) stores simulated loans and 24-hour `Idempotency-Key` records in a `globalThis` singleton Map within the single Node.js runtime process.
- **Rationale**: Enables instant zero-key cold starts (`npm run setup && npm test && npm run test:e2e`) without requiring Docker, Redis, or SQLite binaries on Windows or Linux CI runners.
- **Constraint**: State resets across server restarts and is intentionally scoped to single-node `workers: 1` deterministic verification rather than horizontal multi-instance deployments.

## 2. Live Sandbox Multiple Partial Capture MID Prerequisite
- **Current Design**: `AffirmDirectAdapter` ([affirmDirect.adapter.ts](src/features/oms-ledger/adapters/affirmDirect.adapter.ts)) detects HTTP `409 capture_not_equal_to_auth` and maps it to `SPLIT_CAPTURE_DISABLED_ON_MERCHANT` with an explicit Merchant Ops remediation hint.
- **Rationale**: Self-serve Affirm sandbox merchant accounts disable partial captures by default until enabled by Affirm Partner Engineering / Merchant Ops. Surfacing a typed `409` diagnostic prevents SEs from misdiagnosing MID configuration as an integration bug.

## 3. Epic 2 `/docs` Route Expansion
- **Current Design**: `src/features/interactive-docs` exposes a strongly typed `INTERACTIVE_DOCS_REGISTRY` ([docsRegistry.ts](src/features/interactive-docs/registry/docsRegistry.ts)) rendered as an overview panel in the Partner SE Diagnostic Lab.
- **Next Evolution**: Epic 2 will add dedicated App Router `/docs` routes consuming `INTERACTIVE_DOCS_REGISTRY` without modifying `PaymentProviderAdapter` or `omsGuardrails.service`.
