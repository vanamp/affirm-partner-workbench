import type { Metadata } from 'next';
import React from 'react';
import '../components/ui/workbench.css';

export const metadata: Metadata = {
  title: 'Affirm Partner Workbench — Split-Shipment OMS & Direct API Diagnostic Lab',
  description:
    'Dual-persona Solutions Engineering reference workbench for Affirm Direct API split-shipment capture, bifurcated void/refund guardrails, and orchestrator parity.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
