import fs from 'node:fs';
import path from 'node:path';

const repoRoot = process.cwd();
const envLocalPath = path.join(repoRoot, '.env.local');

function loadEnvLocalIntoProcessEnv(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }
  const lines = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n').split('\n');
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1).trim();
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function redactPubFingerprint(pubKey) {
  if (!pubKey) return 'NOT_CONFIGURED';
  return pubKey.length <= 4 ? 'pub_...****' : `pub_...${pubKey.slice(-4)}`;
}

loadEnvLocalIntoProcessEnv(envLocalPath);

const affirmPub = (process.env.NEXT_PUBLIC_AFFIRM_PUBLIC_KEY ?? '').trim();
const affirmPriv = (process.env.AFFIRM_PRIVATE_KEY ?? '').trim();
const affirmBaseUrl = (process.env.AFFIRM_API_BASE_URL ?? 'https://sandbox.affirm.com')
  .trim()
  .replace(/\/+$/, '');
const stripeSecret = (process.env.STRIPE_SECRET_KEY ?? '').trim();

const hasAffirmKeys = Boolean(affirmPub && affirmPriv);
const hasStripeKey = Boolean(stripeSecret);

if (!hasAffirmKeys && !hasStripeKey) {
  console.log(
    '[verify:sandbox] SKIPPED (Zero-Key Cold-Start Mode — LocalSimulatorAdapter active)'
  );
  process.exit(0);
}

let exitFailed = false;

if (hasAffirmKeys) {
  const basicToken = Buffer.from(`${affirmPub}:${affirmPriv}`, 'utf8').toString('base64');
  const start = Date.now();
  try {
    const res = await fetch(
      `${affirmBaseUrl}/api/v1/transactions/probe-nonexistent-smoke-check`,
      {
        method: 'GET',
        headers: {
          Authorization: `Basic ${basicToken}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      }
    );
    const latency = Date.now() - start;
    if (res.status === 404 || res.status === 400 || res.status === 200) {
      console.log(
        `[verify:sandbox] Affirm Sandbox (${redactPubFingerprint(affirmPub)}): LIVE_AUTH_VERIFIED (HTTP ${res.status}, ${latency}ms)`
      );
    } else if (res.status === 401 || res.status === 403) {
      console.error(
        `[verify:sandbox] Affirm Sandbox (${redactPubFingerprint(affirmPub)}): LIVE_AUTH_REJECTED (HTTP ${res.status}, ${latency}ms)`
      );
      exitFailed = true;
    } else {
      console.error(
        `[verify:sandbox] Affirm Sandbox (${redactPubFingerprint(affirmPub)}): UPSTREAM_UNREACHABLE (HTTP ${res.status}, ${latency}ms)`
      );
      exitFailed = true;
    }
  } catch {
    console.error(
      `[verify:sandbox] Affirm Sandbox (${redactPubFingerprint(affirmPub)}): UPSTREAM_UNREACHABLE (network/timeout)`
    );
    exitFailed = true;
  }
}

if (hasStripeKey) {
  const start = Date.now();
  try {
    const res = await fetch('https://api.stripe.com/v1/payment_intents?limit=1', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });
    const latency = Date.now() - start;
    if (res.status === 200) {
      console.log(
        `[verify:sandbox] Stripe Test Mode (CONFIGURED_REDACTED): LIVE_STRIPE_TEST_VERIFIED (HTTP 200, ${latency}ms)`
      );
    } else {
      console.error(
        `[verify:sandbox] Stripe Test Mode (CONFIGURED_REDACTED): LIVE_STRIPE_AUTH_REJECTED (HTTP ${res.status}, ${latency}ms)`
      );
      exitFailed = true;
    }
  } catch {
    console.error(
      '[verify:sandbox] Stripe Test Mode (CONFIGURED_REDACTED): UPSTREAM_UNREACHABLE (network/timeout)'
    );
    exitFailed = true;
  }
}

process.exit(exitFailed ? 1 : 0);
