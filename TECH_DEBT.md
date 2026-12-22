# ARCHITECTURAL & TECHNICAL DEBT LEDGER (`TECH_DEBT.md`)

This ledger documents intentional architectural trade-offs and completed hardening milestones in `affirm-partner-workbench` so future contributors preserve deterministic cold-start behavior and financial invariants.

---

## 1. Process-Local In-Memory Ledger in `LocalSimulatorAdapter`
- **Current Design**: `LocalSimulatorAdapter` ([localSimulator.adapter.ts](src/features/oms-ledger/adapters/localSimulator.adapter.ts)) stores simulated loans and 24-hour `Idempotency-Key` records in a `globalThis` singleton Map within the single Node.js runtime process.
- **Rationale**: Enables instant zero-key cold starts (`npm run setup && npm test && npm run test:e2e`) without requiring Docker, Redis, or SQLite binaries on Windows workstations, GitHub Actions Ubuntu runners, or zero-config Vercel deployments.
- **Constraint**: In-memory simulator state resets across cold serverless container recycling and is intentionally scoped to single-worker (`workers: 1`) deterministic evaluation rather than horizontal multi-region production persistence.

## 2. Live Sandbox Multiple Partial Capture MID Prerequisite
- **Current Design**: `AffirmDirectAdapter` ([affirmDirect.adapter.ts](src/features/oms-ledger/adapters/affirmDirect.adapter.ts)) detects HTTP `409 capture_not_equal_to_auth` and maps it to `SPLIT_CAPTURE_DISABLED_ON_MERCHANT` with an explicit Merchant Ops remediation hint, while `runSandboxSmokeProbe` ([sandboxSmokeProbe.service.ts](src/features/oms-ledger/services/sandboxSmokeProbe.service.ts)) verifies Basic Auth connectivity via a non-mutating synthetic transaction `GET` lookup.
- **Rationale**: Self-serve Affirm sandbox merchant accounts disable partial captures by default until enabled by Affirm Partner Engineering / Merchant Ops (`RFC-01` in [docs/PRODUCT_FEEDBACK_RFC.md](docs/PRODUCT_FEEDBACK_RFC.md)). Separating non-mutating auth verification (`LIVE_AUTH_VERIFIED`) from split-capture MID policy (`409 SPLIT_CAPTURE_DISABLED_ON_MERCHANT`) prevents SEs from misdiagnosing MID capability flags as credential errors.

## 3. PCI-DSS 4.0 CSP Inline Script Trade-Off & Environment-Aware Dev Hydration Guard
- **Current Design**: [next.config.ts](next.config.ts) enforces strict origin allowlists across `default-src`, `script-src`, `connect-src`, `frame-src`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, and `Permissions-Policy`, while permitting `'unsafe-inline'` in `script-src` and `style-src` so static Next.js 15 App Router RSC hydration payloads execute cleanly without custom dynamic nonce middleware. When `process.env.NODE_ENV !== 'production'`, `next.config.ts` conditionally appends `'unsafe-eval'` to `script-src` and `ws: wss: http://localhost:* http://127.0.0.1:*` to `connect-src` exclusively for `next dev` webpack React hydration and HMR WebSockets. Production builds (`NODE_ENV === 'production'`) strictly exclude `'unsafe-eval'`, enforced statically by [verify-guardrails.mjs](scripts/verify-guardrails.mjs) and at runtime by [workbench-golden-path.spec.ts](e2e/workbench-golden-path.spec.ts).
- **Next Evolution**: For Tier-1 PCI-DSS 4.0 production checkout deployments handling live cardholder flows, pair per-request cryptographic CSP nonces in `src/middleware.ts` with Subresource Integrity (SRI) monitoring on payment script tags.
