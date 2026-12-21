/**
 * Lazy function-scoped environment inspector.
 * Never throws at module import time and never instantiates upstream SDK clients at top-level scope.
 */

export interface PublicEnvConfig {
  readonly appBaseUrl: string;
  readonly affirmPublicKey: string;
  readonly affirmScriptUrl: string;
}

export interface ServerEnvConfig extends PublicEnvConfig {
  readonly affirmPrivateKey: string;
  readonly affirmApiBaseUrl: string;
  readonly affirmWebhookSecret: string;
  readonly stripeSecretKey: string;
  readonly hasAffirmSandboxKeys: boolean;
  readonly hasStripeTestKey: boolean;
  readonly hasWebhookSecret: boolean;
}

export function getPublicEnv(): PublicEnvConfig {
  const appBaseUrl = (process.env.NEXT_PUBLIC_APP_BASE_URL ?? 'http://localhost:3000')
    .trim()
    .replace(/\/+$/, '');
  const affirmPublicKey = (process.env.NEXT_PUBLIC_AFFIRM_PUBLIC_KEY ?? '').trim();
  const affirmScriptUrl = (
    process.env.NEXT_PUBLIC_AFFIRM_SCRIPT_URL ?? 'https://cdn1-sandbox.affirm.com/js/v2/affirm.js'
  ).trim();

  return {
    appBaseUrl: appBaseUrl || 'http://localhost:3000',
    affirmPublicKey,
    affirmScriptUrl,
  };
}

export function getServerEnv(): ServerEnvConfig {
  const pub = getPublicEnv();
  const affirmPrivateKey = (process.env.AFFIRM_PRIVATE_KEY ?? '').trim();
  const affirmApiBaseUrl = (process.env.AFFIRM_API_BASE_URL ?? 'https://sandbox.affirm.com')
    .trim()
    .replace(/\/+$/, '');
  const affirmWebhookSecret = (process.env.AFFIRM_WEBHOOK_SECRET ?? '').trim();
  const stripeSecretKey = (process.env.STRIPE_SECRET_KEY ?? '').trim();

  return {
    ...pub,
    affirmPrivateKey,
    affirmApiBaseUrl: affirmApiBaseUrl || 'https://sandbox.affirm.com',
    affirmWebhookSecret,
    stripeSecretKey,
    hasAffirmSandboxKeys: Boolean(pub.affirmPublicKey && affirmPrivateKey),
    hasStripeTestKey: Boolean(stripeSecretKey),
    hasWebhookSecret: Boolean(affirmWebhookSecret),
  };
}
