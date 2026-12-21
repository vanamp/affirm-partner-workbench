# ENVIRONMENT & ZERO-KEY COLD-START AUDIT (`ENV_AUDIT.md`)

## 1. Zero-Key Cold-Start Guarantee
`affirm-partner-workbench` boots, builds, passes all unit/integration/E2E gates, and serves interactive `TC-01`..`TC-07` simulations with **zero API credentials configured**.

- Running `npm run setup` executes [setup-cold-start.mjs](scripts/setup-cold-start.mjs), verifying Node.js `>= 20` and copying [.env.example](.env.example) to `.env.local` if absent.
- Environment variables are read lazily per request via `getServerEnv()` and `getPublicEnv()` in [env.ts](src/lib/env.ts). No external adapter (`AffirmDirectAdapter` or Stripe probe) is ever instantiated at module top-level scope.

---

## 2. Environment Variable Inventory

| Variable | Exposure Boundary | Required for Cold Start? | Fallback Behavior When Blank |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_BASE_URL` | Public (`NEXT_PUBLIC_`) | No | Defaults to `http://localhost:3000`. |
| `NEXT_PUBLIC_AFFIRM_PUBLIC_KEY` | Public (`NEXT_PUBLIC_`) | No | `useAffirmPromo` runs in deterministic `HEADLESS_LOCAL_PREVIEW` mode; `resolveAffirmAdapter()` selects `LocalSimulatorAdapter`. |
| `NEXT_PUBLIC_AFFIRM_SCRIPT_URL` | Public (`NEXT_PUBLIC_`) | No | Defaults to `https://cdn1-sandbox.affirm.com/js/v2/affirm.js`. |
| `AFFIRM_PRIVATE_KEY` | **Server-Only Secret** | No | `hasAffirmSandboxKeys = false`; OMS routes use `LocalSimulatorAdapter`. |
| `AFFIRM_API_BASE_URL` | Server-Only Config | No | Defaults to `https://sandbox.affirm.com`. |
| `AFFIRM_WEBHOOK_SECRET` | **Server-Only Secret** | No | `hasWebhookSecret = false`; `/api/webhooks/affirm` verifies `v0` HMAC-SHA512 using deterministic simulator secret in `LOCAL_SIMULATOR_SECRET` mode. |
| `STRIPE_SECRET_KEY` | **Server-Only Secret** | No | `hasStripeTestKey = false`; `/api/parity/stripe-intent` runs in `DETERMINISTIC_SPEC_SIMULATOR` mode. |

---

## 3. Secret Boundary Controls
1. **No `NEXT_PUBLIC_` Secret Prefixing**: Private keys (`AFFIRM_PRIVATE_KEY`, `AFFIRM_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`) never carry a `NEXT_PUBLIC_` prefix.
2. **Storefront Lexicon Scanner**: [scan-lexicon.mjs](scripts/scan-lexicon.mjs) fails CI (`Exit Code 1`) if `src/features/checkout-spa/components/` ever references secret variable names, raw auth headers, stack traces, or internal ledger struct fields.
3. **Redacted DevTools Preview**: Inside `Partner SE Diagnostic Lab`, `DevToolsTelemetryInspector` renders only redacted Basic Auth previews (`••••••••REDACTED_PRIVATE_KEY••••••••`).
