import React from 'react';

export interface PanelCardProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly variant?: 'dark' | 'light';
  readonly badge?: React.ReactNode;
  readonly testId?: string;
  readonly children: React.ReactNode;
}

export function PanelCard({
  title,
  subtitle,
  variant = 'dark',
  badge,
  testId,
  children,
}: PanelCardProps) {
  return (
    <section
      className={variant === 'light' ? 'wb-card-light' : 'wb-card-dark'}
      data-testid={testId}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '0.75rem',
          marginBottom: '1rem',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>{title}</h2>
          {subtitle ? (
            <p
              style={{
                margin: '0.25rem 0 0',
                fontSize: '0.84rem',
                color: variant === 'light' ? '#475569' : '#94a3b8',
              }}
            >
              {subtitle}
            </p>
          ) : null}
        </div>
        {badge}
      </header>
      {children}
    </section>
  );
}
