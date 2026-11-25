import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'كاشير',
};

/** Root layout: the whole panel is Arabic and right-to-left (plan A2). */
export default function RootLayout({ children }: { readonly children: ReactNode }): ReactNode {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
