# BRAND, STYLING & DUAL-PERSONA UI GUIDELINES

`affirm-partner-workbench` enforces an intentional visual and lexical boundary between commercial shopper checkout UX and high-density technical diagnostic surfaces.

---

## 1. Dual-Persona Theme Architecture

| Surface | Canvas & Card Palette | Typography | Information Density & Lexicon |
| :--- | :--- | :--- | :--- |
| **Merchant Storefront** (`src/features/checkout-spa/components/`) | Light Ivory Canvas (`#f8fafc`), Pure White Cards (`#ffffff`), Crisp Slate Borders (`#e2e8f0`), Indigo Accent (`#4f46e5`). | Clean Sans-Serif (`Inter` / system-ui), commercial hierarchy. | Friendly retail language only. **Prohibited:** stack traces, env var names, HTTP status codes, raw DTO fields. |
| **Partner SE Diagnostic Lab** (`src/features/fault-injector/`, `oms-ledger/`) | Midnight Navy Canvas (`#0b1020`), Elevated Slate Panels (`#121931` / `#192241`), Cyan/Indigo Focus (`#06b6d4` / `#4f46e5`). | Sans-Serif headers + Monospace (`JetBrains Mono`) wire payloads & cent ledgers. | Full diagnostic transparency: redacted `Authorization: Basic` previews, `Idempotency-Key`, `OmsErrorCode`, immutable event JSON. |
| **Interactive Diataxis `/docs` Portal** (`src/features/interactive-docs/`) | High-contrast Deep Slate Sidebar (`#070b17`) + Structured Technical Reader (`#0f172a` / `#121931`) with interactive sandbox widgets. | Scannable Diataxis quadrant badges, tabular cent matrices, copyable monospace cURL/JSON editors. | Zero marketing splash friction; lands immediately on executable 5-Minute Cold-Start telemetry and interactive playgrounds. |

---

## 2. Semantic Status & Guardrail Badge System

Implemented via [StatusBadge.tsx](src/components/ui/StatusBadge.tsx) and CSS custom properties in [workbench.css](src/components/ui/workbench.css):

- **`ok` (`#10b981` Emerald):** Validated checkout payloads, `CAPTURED` / `PARTIALLY_CAPTURED` settlement states, verified `200 OK` `v0` HMAC-SHA512 webhooks, and `GOLDEN_PATH_CLEAN` status.
- **`warn` (`#f59e0b` Amber):** Armed Break-Fix chaos switches, `T-7d` 30-day authorization expiration cliff alerts, and pending unshipped authorizations.
- **`err` (`#ef4444` Coral Red):** Fail-closed financial guardrails (`400 EXPLICIT_AMOUNT_REQUIRED`, `401 INVALID_WEBHOOK_SIGNATURE`, `403 DISPUTE_FREEZE_ACTIVE`, `409 SPLIT_CAPTURE_DISABLED_ON_MERCHANT`, `422 POST_AUTH_AMOUNT_MISMATCH_VOIDED`, `422 REFUND_WINDOW_EXPIRED_120D`) and Stripe single-capture constraint callouts.
- **`info` (`#4f46e5` Indigo / `#06b6d4` Cyan):** Active `AdapterMode` (`LOCAL_DETERMINISTIC_SIMULATOR` / `LIVE_AFFIRM_SANDBOX`), Diataxis quadrant tags (`TUTORIAL`, `HOW_TO_GUIDE`, `REFERENCE`, `EXPLANATION`), and promotional 0% APR financing callouts.

---

## 3. Accessibility, Contrast & Automated Lexicon Enforcement

1. **WCAG AA High Contrast & Semantic Roles:** Interactive chaos switches expose `aria-pressed`, scenario tabs expose `role="tablist"` / `role="tab"` / `aria-selected`, and validation failures expose `role="alert"` with explicit `data-testid` hooks for deterministic Playwright assertions.
2. **Automated Storefront Lexicon Gate:** [scripts/scan-lexicon.mjs](scripts/scan-lexicon.mjs) runs inside `npm run lint:boundaries` to guarantee diagnostic tokens never bleed from `/docs` or `fault-injector` into `MerchantStorefrontView.tsx`.
3. **Zero-Placeholder Enforcement:** [scripts/scan-placeholders.mjs](scripts/scan-placeholders.mjs) and [scripts/audit-docs-links.mjs](scripts/audit-docs-links.mjs) block placeholder copy across every page and registry module.
