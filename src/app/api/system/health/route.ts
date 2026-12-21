import { NextResponse } from 'next/server';
import { getSystemHealthSnapshot } from '../../../../features/oms-ledger';

export const runtime = 'nodejs';

export async function GET() {
  const snapshot = getSystemHealthSnapshot();
  return NextResponse.json(snapshot, { status: 200 });
}
