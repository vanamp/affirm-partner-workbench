import { z } from 'zod';

export const AuthorizeOrderRequestSchema = z.object({
  checkoutToken: z.string().trim().min(1, 'checkoutToken is required'),
  orderId: z.string().trim().min(1, 'orderId is required'),
  expectedTotalCents: z
    .number()
    .int('expectedTotalCents must be an integer')
    .positive('expectedTotalCents must be > 0')
    .refine((v) => Number.isSafeInteger(v), 'expectedTotalCents must be a safe integer'),
  mismatchKeyFault: z.boolean().optional(),
  simulateNearExpiryCliff: z.boolean().optional(),
  simulateSplitCaptureDisabled: z.boolean().optional(),
  simulateDisputeFreeze: z.boolean().optional(),
});

export const CaptureShipmentRequestSchema = z.object({
  loanId: z.string().trim().min(1, 'loanId is required'),
  orderId: z.string().trim().min(1, 'orderId is required'),
  amountCents: z.unknown().optional(),
  carrier: z.string().trim().min(1).default('FedEx Freight'),
  trackingNumber: z.string().trim().min(1).default('FX-88412093'),
  simulateSplitCaptureDisabled: z.boolean().optional(),
  simulateInFlightConflict: z.boolean().optional(),
});

export const AdjustmentIntentSchema = z.enum([
  'CANCEL_UNSHIPPED',
  'RETURN_CAPTURED',
  'AUTO_BIFURCATE',
]);

export const LoanAdjustmentRequestSchema = z.object({
  loanId: z.string().trim().min(1, 'loanId is required'),
  intent: AdjustmentIntentSchema.default('AUTO_BIFURCATE'),
  amountCents: z.unknown().optional(),
  reason: z.string().trim().optional(),
  simulateExpired120d: z.boolean().optional(),
  simulateDisputeFreeze: z.boolean().optional(),
  simulateInFlightConflict: z.boolean().optional(),
});

export type AuthorizeOrderRequest = z.infer<typeof AuthorizeOrderRequestSchema>;
export type CaptureShipmentRequest = z.infer<typeof CaptureShipmentRequestSchema>;
export type AdjustmentIntent = z.infer<typeof AdjustmentIntentSchema>;
export type LoanAdjustmentRequest = z.infer<typeof LoanAdjustmentRequestSchema>;
