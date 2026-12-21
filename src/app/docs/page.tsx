import React from 'react';
import { DocArticleView, getRootColdStartDoc } from '../../features/interactive-docs';

export default function DocsColdStartRootPage() {
  const doc = getRootColdStartDoc();
  return <DocArticleView doc={doc} />;
}
