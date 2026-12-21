import { notFound } from 'next/navigation';
import React from 'react';
import { DocArticleView, resolveInteractiveDocBySlug } from '../../../features/interactive-docs';

export default async function DocsQuadrantArticlePage(props: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await props.params;
  const doc = resolveInteractiveDocBySlug(slug);
  if (!doc) {
    notFound();
  }

  return <DocArticleView doc={doc} />;
}
