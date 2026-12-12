import type { Metadata } from 'next';
import '../globals.css';

// Own root layout: the panel sits outside [locale] (no i18n, no 3D scene) and is excluded from the proxy matcher.
export const metadata: Metadata = { title: 'Panel Pengelola · Ripplewise', robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-neutral-50 text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
