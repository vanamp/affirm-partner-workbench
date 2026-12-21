import { getServerEnv } from '../../../lib/env';
import type { AdapterError } from '../adapters/types';

function requireNodeCrypto(): typeof import('node:crypto') {
  const mod = process.getBuiltinModule('node:crypto');
  if (!mod) {
    throw new Error('node:crypto builtin module is required on the server runtime.');
  }
  return mod;
}

export const DEFAULT_WEBHOOK_REPLAY_TOLERANCE_SECONDS = 300;
export const LOCAL_SIMULATOR_WEBHOOK_SECRET = 'whsec_local_affirm_simulator_v0_secret';

export interface WebhookVerificationSuccess {
  readonly ok: true;
  readonly timestampSec: number;
  readonly verificationMode: 'LIVE_ENV_SECRET' | 'LOCAL_SIMULATOR_SECRET';
  readonly eventPayload: Record<string, unknown>;
}

export interface WebhookVerificationFailure {
  readonly ok: false;
  readonly error: AdapterError;
}

export type WebhookVerificationResult =
  | WebhookVerificationSuccess
  | WebhookVerificationFailure;

export function signAffirmWebhookPayload(
  rawBody: string,
  secret: string,
  timestampSec = Math.floor(Date.now() / 1000)
): string {
  const signedContent = `${timestampSec}.${rawBody}`;
  const digest = requireNodeCrypto()
    .createHmac('sha512', secret)
    .update(signedContent, 'utf8')
    .digest('hex');
  return `t=${timestampSec},v0=${digest}`;
}

function parseSignatureHeader(
  headerValue: string
): { readonly timestampSec: number; readonly v0Hex: string } | null {
  const parts = headerValue.split(',').map((segment) => segment.trim());
  let timestampStr: string | undefined;
  let v0Hex: string | undefined;

  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) {
      continue;
    }
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key === 't') {
      timestampStr = val;
    } else if (key === 'v0') {
      v0Hex = val;
    }
  }

  if (!timestampStr || !v0Hex || !/^\d+$/.test(timestampStr) || !/^[0-9a-fA-F]{128}$/.test(v0Hex)) {
    return null;
  }

  const timestampSec = Number(timestampStr);
  if (!Number.isSafeInteger(timestampSec) || timestampSec <= 0) {
    return null;
  }

  return { timestampSec, v0Hex: v0Hex.toLowerCase() };
}

/**
 * Verifies `X-Affirm-Signature` (`t=<unix_sec>,v0=<hmac_sha512_hex>`) using
 * `crypto.timingSafeEqual` and a strict replay tolerance window.
 */
export function verifyAffirmWebhookSignature(params: {
  readonly rawBody: string;
  readonly signatureHeader: string | null | undefined;
  readonly secretOverride?: string;
  readonly nowUnixSec?: number;
  readonly toleranceSeconds?: number;
}): WebhookVerificationResult {
  const { rawBody, signatureHeader } = params;
  if (!signatureHeader || signatureHeader.trim().length === 0) {
    return {
      ok: false,
      error: {
        code: 'INVALID_WEBHOOK_SIGNATURE',
        httpStatus: 401,
        message: 'Missing X-Affirm-Signature header on webhook request.',
        diagnosticHint: 'Include X-Affirm-Signature formatted as "t=<unix_sec>,v0=<hmac_sha512>".',
      },
    };
  }

  const parsed = parseSignatureHeader(signatureHeader);
  if (!parsed) {
    return {
      ok: false,
      error: {
        code: 'INVALID_WEBHOOK_SIGNATURE',
        httpStatus: 401,
        message: 'Malformed X-Affirm-Signature header; expected t=<unix_sec>,v0=<128-char hex>.',
      },
    };
  }

  const nowUnixSec = params.nowUnixSec ?? Math.floor(Date.now() / 1000);
  const tolerance = params.toleranceSeconds ?? DEFAULT_WEBHOOK_REPLAY_TOLERANCE_SECONDS;
  const ageSec = Math.abs(nowUnixSec - parsed.timestampSec);

  if (ageSec > tolerance) {
    return {
      ok: false,
      error: {
        code: 'INVALID_WEBHOOK_SIGNATURE',
        httpStatus: 401,
        message: `Webhook timestamp outside ${tolerance}s replay window (skew: ${ageSec}s).`,
        diagnosticHint: 'Reject stale webhook replays to protect OMS state from out-of-order replay attacks.',
      },
    };
  }

  const env = getServerEnv();
  const activeSecret =
    params.secretOverride ??
    (env.hasWebhookSecret ? env.affirmWebhookSecret : LOCAL_SIMULATOR_WEBHOOK_SECRET);
  const verificationMode =
    params.secretOverride || env.hasWebhookSecret
      ? 'LIVE_ENV_SECRET'
      : 'LOCAL_SIMULATOR_SECRET';

  const nodeCrypto = requireNodeCrypto();
  const expectedHex = nodeCrypto
    .createHmac('sha512', activeSecret)
    .update(`${parsed.timestampSec}.${rawBody}`, 'utf8')
    .digest('hex')
    .toLowerCase();

  const expectedBuffer = Buffer.from(expectedHex, 'hex');
  const receivedBuffer = Buffer.from(parsed.v0Hex, 'hex');

  if (
    expectedBuffer.length !== receivedBuffer.length ||
    !nodeCrypto.timingSafeEqual(expectedBuffer, receivedBuffer)
  ) {
    return {
      ok: false,
      error: {
        code: 'INVALID_WEBHOOK_SIGNATURE',
        httpStatus: 401,
        message: 'X-Affirm-Signature v0 HMAC-SHA512 digest verification failed.',
        diagnosticHint:
          'Compute HMAC-SHA512 over `${t}.${rawRequestBody}` before JSON parsing and compare via crypto.timingSafeEqual.',
      },
    };
  }

  let eventPayload: Record<string, unknown> = {};
  try {
    const parsedJson: unknown = JSON.parse(rawBody);
    if (parsedJson && typeof parsedJson === 'object') {
      eventPayload = parsedJson as Record<string, unknown>;
    }
  } catch {
    return {
      ok: false,
      error: {
        code: 'INVALID_WEBHOOK_SIGNATURE',
        httpStatus: 401,
        message: 'Webhook signature matched, but body was not valid JSON.',
      },
    };
  }

  return {
    ok: true,
    timestampSec: parsed.timestampSec,
    verificationMode,
    eventPayload,
  };
}
