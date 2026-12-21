import { NextResponse } from 'next/server';
import { evaluateStripeAffirmParity } from '../../../../features/orchestrator-parity';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  let payload: unknown = {};
  try {
    payload = await request.json();
  } catch {
    payload = {};
  }

  const outcome = await evaluateStripeAffirmParity(payload);
  return NextResponse.json(outcome.body, { status: outcome.httpStatus });
}
