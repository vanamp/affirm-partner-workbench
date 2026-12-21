import { NextResponse } from 'next/server';
import { runSandboxSmokeProbe } from '../../../../features/oms-ledger';

export const runtime = 'nodejs';

export async function POST() {
  const report = await runSandboxSmokeProbe();
  return NextResponse.json(report, { status: 200 });
}
