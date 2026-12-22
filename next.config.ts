import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

const PRODUCTION_SCRIPT_SRC =
  "script-src 'self' 'unsafe-inline' https://cdn1-sandbox.affirm.com https://cdn1.affirm.com";
const DEVELOPMENT_SCRIPT_SRC =
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn1-sandbox.affirm.com https://cdn1.affirm.com";

const PRODUCTION_CONNECT_SRC =
  "connect-src 'self' https://api.sandbox.affirm.com https://sandbox.affirm.com https://cdn1-sandbox.affirm.com https://api.stripe.com";
const DEVELOPMENT_CONNECT_SRC =
  "connect-src 'self' ws: wss: http://localhost:* http://127.0.0.1:* https://api.sandbox.affirm.com https://sandbox.affirm.com https://cdn1-sandbox.affirm.com https://api.stripe.com";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  isDev ? DEVELOPMENT_SCRIPT_SRC : PRODUCTION_SCRIPT_SRC,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://cdn1-sandbox.affirm.com https://cdn-assets.affirm.com",
  isDev ? DEVELOPMENT_CONNECT_SRC : PRODUCTION_CONNECT_SRC,
  "frame-src 'self' https://api.sandbox.affirm.com https://cdn1-sandbox.affirm.com https://sandbox.affirm.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const SECURITY_HEADERS = [
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'X-Frame-Options',
    value: 'DENY',
  },
  {
    key: 'Permissions-Policy',
    value:
      'camera=(), microphone=(), geolocation=(), payment=(self "https://cdn1-sandbox.affirm.com" "https://www.affirm.com")',
  },
  {
    key: 'Content-Security-Policy',
    value: CONTENT_SECURITY_POLICY,
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: SECURITY_HEADERS,
      },
    ];
  },
};

export default nextConfig;
