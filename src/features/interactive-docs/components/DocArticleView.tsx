'use client';

import Link from 'next/link';
import React from 'react';
import { StatusBadge } from '../../../components/ui';
import type { DocWidgetSlot, InteractiveDocEntry } from '../content/types';
import { ColdStartHealthBanner } from './ColdStartHealthBanner';
import { InteractiveScenarioLauncher } from './InteractiveScenarioLauncher';
import { PayloadDiffPlayground } from './PayloadDiffPlayground';
import { WebhookCurlGenerator } from './WebhookCurlGenerator';

function renderWidgetSlot(slot: DocWidgetSlot) {
  switch (slot) {
    case 'COLD_START_HEALTH_BANNER':
      return <ColdStartHealthBanner key={slot} />;
    case 'SCENARIO_LAUNCHER':
      return <InteractiveScenarioLauncher key={slot} />;
    case 'PAYLOAD_DIFF_PLAYGROUND':
      return <PayloadDiffPlayground key={slot} />;
    case 'WEBHOOK_CURL_GENERATOR':
      return <WebhookCurlGenerator key={slot} />;
  }
}

export interface DocArticleViewProps {
  readonly doc: InteractiveDocEntry;
}

export function DocArticleView({ doc }: DocArticleViewProps) {
  return (
    <article data-testid={`doc-article-${doc.slug.replace(/\//g, '-')}`}>
      {doc.topWidgets?.map((slot) => renderWidgetSlot(slot))}

      <header style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          <StatusBadge label={doc.quadrant} tone="info" />
          <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
            {doc.readingTimeMinutes} min read • Authoritative Contract:{' '}
            <code>{doc.canonicalContractFile}</code>
          </span>
        </div>

        <h1 style={{ margin: '0.6rem 0 0.5rem', fontSize: '1.8rem', lineHeight: 1.25 }}>
          {doc.title}
        </h1>
        <p style={{ margin: 0, fontSize: '0.98rem', color: '#cbd5e1' }}>{doc.summary}</p>

        {doc.linkedScenarioIds.length > 0 ? (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '0.45rem',
              marginTop: '0.85rem',
            }}
          >
            <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Deep-Link Drills:</span>
            {doc.linkedScenarioIds.map((id) => (
              <Link
                key={id}
                href={`/?scenario=${id}`}
                className="wb-scenario-pill"
                style={{ textDecoration: 'none', padding: '0.2rem 0.55rem', fontSize: '0.75rem' }}
              >
                {id} -&gt;
              </Link>
            ))}
          </div>
        ) : null}
      </header>

      {doc.sections.map((section) => (
        <section key={section.id} id={section.id} className="docs-section">
          <h2 style={{ margin: '0 0 0.65rem', fontSize: '1.22rem', color: '#f8fafc' }}>
            {section.heading}
          </h2>

          {section.paragraphs.map((p, idx) => (
            <p
              key={`${section.id}-p-${idx}`}
              style={{ margin: '0 0 0.75rem', fontSize: '0.9rem', color: '#cbd5e1' }}
            >
              {p}
            </p>
          ))}

          {section.bullets ? (
            <ul style={{ margin: '0.5rem 0 0.9rem', paddingLeft: '1.25rem', color: '#cbd5e1', fontSize: '0.88rem' }}>
              {section.bullets.map((item, idx) => (
                <li key={`${section.id}-b-${idx}`} style={{ marginBottom: '0.35rem' }}>
                  {item}
                </li>
              ))}
            </ul>
          ) : null}

          {section.callout ? (
            <div
              style={{
                background:
                  section.callout.tone === 'ok'
                    ? 'rgba(16, 185, 129, 0.12)'
                    : section.callout.tone === 'warn'
                      ? 'rgba(245, 158, 11, 0.14)'
                      : 'rgba(79, 70, 229, 0.15)',
                border: '1px solid rgba(148, 163, 184, 0.3)',
                borderRadius: '0.65rem',
                padding: '0.85rem 1rem',
                margin: '0.9rem 0',
                fontSize: '0.85rem',
              }}
            >
              <strong style={{ display: 'block', marginBottom: '0.2rem' }}>
                {section.callout.title}
              </strong>
              <span style={{ color: '#cbd5e1' }}>{section.callout.body}</span>
            </div>
          ) : null}

          {section.sequenceFlow ? (
            <div className="docs-seq-list" aria-label={`${section.heading} sequence diagram`}>
              {section.sequenceFlow.map((step) => (
                <div key={step.stepNumber} className="docs-seq-step">
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: '#67e8f9',
                    }}
                  >
                    <span>
                      Step {step.stepNumber}: {step.sourceActor} -&gt; {step.targetActor}
                    </span>
                    <code>{step.message}</code>
                  </div>
                  <div style={{ fontSize: '0.81rem', color: '#cbd5e1', marginTop: '0.25rem' }}>
                    {step.detail}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {section.table ? (
            <div className="docs-table-wrap">
              <table className="docs-table">
                <caption
                  style={{
                    textAlign: 'left',
                    padding: '0.6rem 0.85rem',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: '#94a3b8',
                    background: '#0f162b',
                  }}
                >
                  {section.table.caption}
                </caption>
                <thead>
                  <tr>
                    {section.table.headers.map((header) => (
                      <th key={header}>{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.table.rows.map((row, rIdx) => (
                    <tr key={`${section.id}-row-${rIdx}`}>
                      {row.map((cell, cIdx) => (
                        <td key={`${section.id}-cell-${rIdx}-${cIdx}`}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {section.codeBlock ? (
            <div style={{ margin: '0.9rem 0' }}>
              <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginBottom: '0.25rem' }}>
                {section.codeBlock.label}
              </div>
              <pre className="wb-pre">{section.codeBlock.code}</pre>
            </div>
          ) : null}

          {section.widget ? renderWidgetSlot(section.widget) : null}

          {section.relatedLinks && section.relatedLinks.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginTop: '0.9rem' }}>
              {section.relatedLinks.map((lnk) => (
                <Link
                  key={lnk.href + lnk.label}
                  href={lnk.href}
                  className="wb-btn wb-btn-secondary"
                  style={{ textDecoration: 'none', fontSize: '0.8rem' }}
                >
                  {lnk.label} -&gt;
                </Link>
              ))}
            </div>
          ) : null}
        </section>
      ))}
    </article>
  );
}
