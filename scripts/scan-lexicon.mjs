import fs from 'node:fs';
import path from 'node:path';

const repoRoot = process.cwd();
const storefrontComponentsDir = path.join(
  repoRoot,
  'src',
  'features',
  'checkout-spa',
  'components'
);

const PROHIBITED_STOREFRONT_TOKENS = [
  { label: 'AFFIRM_PRIVATE_KEY', regex: /AFFIRM_PRIVATE_KEY/ },
  { label: 'STRIPE_SECRET_KEY', regex: /STRIPE_SECRET_KEY/ },
  { label: 'AFFIRM_WEBHOOK_SECRET', regex: /AFFIRM_WEBHOOK_SECRET/ },
  { label: 'Error stack trace (.stack)', regex: /\.(?:stack)\b|captureStackTrace|stackTrace/ },
  { label: 'Authorization: Basic header preview', regex: /Authorization:\s*Basic/i },
  { label: 'X-Affirm-Signature header', regex: /X-Affirm-Signature/i },
  {
    label: 'Raw internal ledger DTO fields',
    regex: /\b(?:remainingCapturableCents|voidedAmountCents|refundExpiresAtIso|authExpiresAtIso)\b/,
  },
  {
    label: 'Raw internal OMS error enum dump',
    regex: /\b(?:POST_AUTH_AMOUNT_MISMATCH_VOIDED|IDEMPOTENCY_KEY_IN_FLIGHT|IDEMPOTENCY_KEY_PARAMETER_MISMATCH|SPLIT_CAPTURE_DISABLED_ON_MERCHANT)\b/,
  },
];

function collectStorefrontFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) {
    return results;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectStorefrontFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

const files = collectStorefrontFiles(storefrontComponentsDir);
if (files.length === 0) {
  console.error(
    '[scan-lexicon] FAIL: No storefront components found in src/features/checkout-spa/components/.'
  );
  process.exit(1);
}

const violations = [];
for (const filePath of files) {
  const relPosix = path.relative(repoRoot, filePath).split(path.sep).join('/');
  const lines = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n').split('\n');

  lines.forEach((lineText, idx) => {
    for (const rule of PROHIBITED_STOREFRONT_TOKENS) {
      if (rule.regex.test(lineText)) {
        violations.push(`${relPosix}:${idx + 1} leaked diagnostic token (${rule.label})`);
      }
    }
  });
}

if (violations.length > 0) {
  console.error(
    '[scan-lexicon] FAIL — Presentation Boundary violation in Merchant Storefront components:'
  );
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  `[scan-lexicon] PASS: ${files.length} Merchant Storefront component(s) verified clean (diagnostic tokens remain isolated to fault-injector and interactive-docs).`
);
