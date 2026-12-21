import { NextResponse } from 'next/server';
import { executeWebhookIngestion } from '../../../../features/oms-ledger';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signatureHeader = request.headers.get('x-affirm-signature');
  const outcome = executeWebhookIngestion(rawBody, signatureHeader);
  return NextResponse.json(outcome.body, { status: outcome.httpStatus });
}
