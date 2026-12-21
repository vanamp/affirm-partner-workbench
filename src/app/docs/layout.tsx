import React from 'react';
import { DocsSidebarLayout } from '../../features/interactive-docs';

export default function DocsPortalLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <DocsSidebarLayout>{children}</DocsSidebarLayout>;
}
