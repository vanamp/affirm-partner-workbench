# ENVIRONMENT, CSP SECURITY & ZERO-KEY COLD-START AUDIT (`ENV_AUDIT.md`)

## 1. Zero-Key Cold-Start & Non-Mutating Smoke Probe Guarantee
`affirm-partner-workbench` boots, builds, passes all unit/integration/E2E gates, and serves interactive `TC-01`..`TC-07` simulations with **zero API credentials configured**.

- Running `npm run setup` executes [setup-cold-start.mjs](scripts/setup-cold-start.mjs), verifying Node.js `>= 20` and copying [.env.example](.env.example) to `.env.local` if absent.
- Running `npm run verify:sandbox` executes [verify-live-sandbox.mjs](scripts/verify-live-sandbox.mjs):
  - When `.env.local` keys are blank, prints `[verify:sandbox] SKIPPED (Zero-Key Cold-Start Mode — LocalSimulatorAdapter active)` and exits `0`.
  - When live Affirm Sandbox or Stripe Test keys are present, executes non-mutating read probes (`GET /api/v1/transactions/probe-nonexistent-smoke-check` and `GET /v1/payment_intents?limit=1`) with a 5,000ms timeout and redacted telemetry.
- Interactive `/docs` reviewers can trigger the same non-mutating probe inline via `POST /api/system/smoke-probe` ([sandboxSmokeProbe.service.ts](src/features/oms-ledger/services/sandboxSmokeProbe.service.ts)) inside `ColdStartHealthBanner`.
- Environment variables are read lazily per request via `getServerEnv()` and `getPublicEnv()` in [env.ts](src/lib/env.ts). No external adapter (`AffirmDirectAdapter` or Stripe probe) is ever instantiated at module top-level scope.

---

## 2. Environment Variable Inventory

| Variable | Exposure Boundary | Required for Cold Start? | Fallback Behavior When Blank |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_BASE_URL` | Public (`NEXT_PUBLIC_`) | No | Defaults to `http://localhost:3000`. |
| `NEXT_PUBLIC_AFFIRM_PUBLIC_KEY` | Public (`NEXT_PUBLIC_`) | No | `useAffirmPromo` runs in deterministic `HEADLESS_LOCAL_PREVIEW` mode; `resolveAffirmAdapter()` selects `LocalSimulatorAdapter`. |
| `NEXT_PUBLIC_AFFIRM_SCRIPT_URL` | Public (`NEXT_PUBLIC_`) | No | Defaults to `https://cdn1-sandbox.affirm.com/js/v2/affirm.js`. |
| `AFFIRM_PRIVATE_KEY` | **Server-Only Secret** | No | `hasAffirmSandboxKeys = false`; OMS routes use `LocalSimulatorAdapter` and smoke probe reports `OFFLINE_SIMULATOR_READY`. |
| `AFFIRM_API_BASE_URL` | Server-Only Config | No | Defaults to `https://sandbox.affirm.com`. |
| `AFFIRM_WEBHOOK_SECRET` | **Server-Only Secret** | No | `hasWebhookSecret = false`; `/api/webhooks/affirm` verifies `v0` HMAC-SHA512 using deterministic simulator secret in `LOCAL_SIMULATOR_SECRET` mode. |
| `STRIPE_SECRET_KEY` | **Server-Only Secret** | No | `hasStripeTestKey = false`; `/api/parity/stripe-intent` runs in `DETERMINISTIC_SPEC_SIMULATOR` mode and smoke probe reports `OFFLINE_SPEC_FALLBACK`. |

---

## 3. PCI-DSS 4.0 HTTP Security & CSP Header Hardening
Configured globally across `/(.*)` via [next.config.ts](next.config.ts) and verified statically by [verify-guardrails.mjs](scripts/verify-guardrails.mjs) as well as at runtime in Playwright (`e2e/workbench-golden-path.spec.ts`):

- `Content-Security-Policy`: Restricts `default-src 'self'`, scopes `script-src`, `connect-src`, `frame-src`, and `img-src` explicitly to Affirm Sandbox/Production CDNs and Stripe API origins, locks `frame-ancestors 'none'`, `base-uri 'self'`, and `form-action 'self'`.
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Frame-Options: DENY`
- `Permissions-Policy`: Disables `camera`, `microphone`, and `geolocation`, scoping `payment` strictly to `self`, `https://cdn1-sandbox.affirm.com`, and `https://www.affirm.com`.

---

## 4. Secret Boundary Controls
1. **No `NEXT_PUBLIC_` Secret Prefixing**: Private keys (`AFFIRM_PRIVATE_KEY`, `AFFIRM_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`) never carry a `NEXT_PUBLIC_` prefix.
2. **Strict Smoke-Probe Redaction**: `runSandboxSmokeProbe` and `scripts/verify-live-sandbox.mjs` emit only `pub_...last4` for public keys and `CONFIGURED_REDACTED` / `NOT_CONFIGURED` for private secrets—zero characters of any private key are ever echoed.
3. **Storefront Lexicon Scanner**: [scan-lexicon.mjs](scripts/scan-lexicon.mjs) fails CI (`Exit Code 1`) if `src/features/checkout-spa/components/` ever references secret variable names, raw auth headers, stack traces, or internal ledger struct fields.
