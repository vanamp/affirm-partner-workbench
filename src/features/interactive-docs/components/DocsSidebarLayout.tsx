'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React from 'react';
import type { DiataxisQuadrant } from '../content/types';
import { listInteractiveDocsByQuadrant } from '../registry/docsRegistry';
import './docs-portal.css';

const QUADRANT_SECTIONS: readonly {
  readonly quadrant: DiataxisQuadrant;
  readonly label: string;
}[] = [
  { quadrant: 'TUTORIAL', label: '1. Tutorials (Cold Start)' },
  { quadrant: 'HOW_TO_GUIDE', label: '2. How-To Playbooks' },
  { quadrant: 'REFERENCE', label: '3. Technical Reference' },
  { quadrant: 'EXPLANATION', label: '4. Architecture & RFCs' },
];

export interface DocsSidebarLayoutProps {
  readonly children: React.ReactNode;
}

export function DocsSidebarLayout({ children }: DocsSidebarLayoutProps) {
  const pathname = usePathname() ?? '/docs';
  const normalizedPath = pathname.replace(/\/+$/, '') || '/docs';

  return (
    <div className="docs-shell" data-testid="docs-sidebar-layout">
      <aside className="docs-sidebar" aria-label="Diataxis 4-Quadrant Documentation Navigation">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.85rem' }}>
            <span className="wb-brand-mark">A</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Diataxis Developer Portal</div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                Affirm Partner SE Reference
              </div>
            </div>
          </div>

          <Link
            href="/"
            className="docs-return-link"
            data-testid="docs-return-workbench-link"
          >
            &lt;- Return to Partner Workbench
          </Link>
        </div>

        {QUADRANT_SECTIONS.map((group) => {
          const entries = listInteractiveDocsByQuadrant(group.quadrant);
          return (
            <nav
              key={group.quadrant}
              className="docs-quadrant-group"
              aria-label={group.label}
            >
              <div className="docs-quadrant-heading">{group.label}</div>
              {entries.map((entry) => {
                const isActive =
                  normalizedPath === entry.href ||
                  (entry.href === '/docs' &&
                    normalizedPath === '/docs/01-five-minute-cold-start');
                return (
                  <Link
                    key={entry.slug}
                    href={entry.href}
                    data-active={isActive ? 'true' : 'false'}
                    data-testid={`docs-nav-${entry.slug.replace(/\//g, '-')}`}
                    className="docs-nav-item"
                  >
                    {entry.title}
                  </Link>
                );
              })}
            </nav>
          );
        })}
      </aside>

      <main className="docs-content-pane">{children}</main>
    </div>
  );
}
