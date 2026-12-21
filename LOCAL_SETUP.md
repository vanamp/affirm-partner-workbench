# LOCAL SETUP GUIDE — Cross-Platform Cold-Start & Live Sandbox Verification

`affirm-partner-workbench` runs identically on **Windows 11 PowerShell/cmd**, **macOS**, and **Linux CI** without Unix-only shell scripts, Docker containers, or external databases.

---

## 1. Prerequisites

- **Node.js `>= 20.16.0`** (verified on Node `v22.x` CI and `v24.x` local workstations)
- **npm `>= 10.x`**
- *(Optional for E2E browser binary on fresh machines)*: `npx playwright install chromium`

---

## 2. Three-Command 5-Minute Cold Start (Zero API Keys Required)

From the `affirm-partner-workbench/` root directory:

```bash
npm install
npm run setup
npm test
npm run dev
```

1. `npm run setup` executes [scripts/setup-cold-start.mjs](scripts/setup-cold-start.mjs), asserting Node `>= 20` and copying [.env.example](.env.example) to `.env.local` if missing.
2. Because private keys in `.env.local` default to blank strings, `resolveAffirmAdapter()` automatically activates **`LOCAL_DETERMINISTIC_SIMULATOR`** mode (`LocalSimulatorAdapter`).
3. Visit `http://localhost:3000/docs` ([/docs](/docs)) to confirm live environment health and click **"Run Live Credential Probe"** inside `ColdStartHealthBanner`, or open `http://localhost:3000/` ([/](/)).

---

## 3. Optional Live Affirm Sandbox & Stripe Parity Credentials

To switch from `LOCAL_DETERMINISTIC_SIMULATOR` to `LIVE_AFFIRM_SANDBOX` or live Stripe `PaymentIntents` parity probing, populate `.env.local` (never commit `.env.local`) and run the non-mutating smoke verifier:

```bash
npm run verify:sandbox
```

- When keys are blank, `npm run verify:sandbox` prints `[verify:sandbox] SKIPPED (Zero-Key Cold-Start Mode — LocalSimulatorAdapter active)` and exits `0`.
- When keys are configured, `npm run verify:sandbox` executes a non-mutating `GET` read check against Affirm Sandbox and/or Stripe Test Mode with a 5,000ms timeout, printing redacted fingerprints (`pub_...last4`) and latency while exiting `1` on `401`/`403` credential errors.

| Variable | Classification | Where to Obtain | Cold-Start Fallback When Blank |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_BASE_URL` | Public | Local server origin (`http://localhost:3000`) | `http://localhost:3000` |
| `NEXT_PUBLIC_AFFIRM_PUBLIC_KEY` | Public | Affirm Sandbox Dashboard -> **API Keys** -> Public Key | Activates `HEADLESS_LOCAL_PREVIEW` & `LocalSimulatorAdapter` |
| `NEXT_PUBLIC_AFFIRM_SCRIPT_URL` | Public | Sandbox CDN (`https://cdn1-sandbox.affirm.com/js/v2/affirm.js`) | `https://cdn1-sandbox.affirm.com/js/v2/affirm.js` |
| `AFFIRM_PRIVATE_KEY` | **Server Secret** | Affirm Sandbox Dashboard -> **API Keys** -> Private Key | `hasAffirmSandboxKeys: false` (`LocalSimulatorAdapter`) |
| `AFFIRM_API_BASE_URL` | Server Config | `https://sandbox.affirm.com` | `https://sandbox.affirm.com` |
| `AFFIRM_WEBHOOK_SECRET` | **Server Secret** | Affirm Sandbox Dashboard -> **Webhooks** -> Signing Secret | `LOCAL_SIMULATOR_SECRET` (`whsec_local_affirm_simulator_v0_secret`) |
| `STRIPE_SECRET_KEY` | **Server Secret** | Stripe Dashboard (Test Mode) -> **Developers -> API keys** (`sk_test_...`) | `DETERMINISTIC_SPEC_SIMULATOR` parity report |

> **Important Note on Live Affirm Sandbox Split Capture (`TC-04`):** Self-serve Affirm Sandbox MIDs disable Multiple Partial Capture by default and return HTTP `409 capture_not_equal_to_auth` on partial shipment captures until enabled by Affirm Partner Engineering / Merchant Ops. See [docs/PRODUCT_FEEDBACK_RFC.md](docs/PRODUCT_FEEDBACK_RFC.md) (`RFC-01`).

---

## 4. Production Build, CSP & Serial Playwright E2E Verification

Playwright E2E tests execute strictly against a compiled production build (`npm run build && npm run start`) on port `3000` with `workers: 1` and active PCI-DSS 4.0 CSP headers ([next.config.ts](next.config.ts))—never against `next dev`:

```bash
npm run typecheck
npm run lint:boundaries
npm test
npm run verify:sandbox
npm run test:e2e
```

Full environment boundary rules are documented in [ENV_AUDIT.md](ENV_AUDIT.md) and [`/docs/reference/secrets-and-env-matrix`](/docs/reference/secrets-and-env-matrix).
