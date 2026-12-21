import { NextResponse } from 'next/server';
import { executeCaptureShipment } from '../../../../../../features/oms-ledger';

export const runtime = 'nodejs';

export async function POST(
  request: Request,
  context: { params: Promise<{ shipmentId: string }> }
) {
  const { shipmentId } = await context.params;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: 'UPSTREAM_PROVIDER_ERROR', httpStatus: 400, message: 'Invalid JSON request body.' } },
      { status: 400 }
    );
  }

  const idempotencyKey = request.headers.get('idempotency-key');
  const outcome = await executeCaptureShipment(shipmentId, payload, idempotencyKey);
  return NextResponse.json(outcome.body, { status: outcome.httpStatus });
}
