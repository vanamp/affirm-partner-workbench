import React from 'react';

export type BadgeTone = 'ok' | 'warn' | 'err' | 'info';

export interface StatusBadgeProps {
  readonly label: string;
  readonly tone?: BadgeTone;
  readonly testId?: string;
}

export function StatusBadge({ label, tone = 'info', testId }: StatusBadgeProps) {
  return (
    <span className={`wb-badge wb-badge-${tone}`} data-testid={testId}>
      {label}
    </span>
  );
}
