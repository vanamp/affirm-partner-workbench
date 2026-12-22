import { NextResponse } from 'next/server';
import {
  runSandboxSmokeProbe,
  type SandboxSmokeProbeReport,
} from '../../../../features/oms-ledger';

export const runtime = 'nodejs';

export async function POST(): Promise<NextResponse<SandboxSmokeProbeReport>> {
  const report = await runSandboxSmokeProbe();
  return NextResponse.json(report, {
    status: 200,
    headers: {
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}
