import { NextResponse } from 'next/server';
import { executeReconcileLoan } from '../../../../../features/oms-ledger';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  context: { params: Promise<{ loanId: string }> }
) {
  const { loanId } = await context.params;
  const outcome = await executeReconcileLoan(loanId);
  return NextResponse.json(outcome.body, { status: outcome.httpStatus });
}
