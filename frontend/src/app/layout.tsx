import type { Metadata, Viewport } from 'next';
import { Alatsi, Instrument_Sans, Red_Hat_Mono } from 'next/font/google';
import { AuthProvider } from '@/lib/auth';
import { ToastProvider } from '@/components/ui/Toast';
import { OfflineBanner } from '@/components/layout/OfflineBanner';
import './globals.css';

const alatsi = Alatsi({ weight: '400', subsets: ['latin'], variable: '--font-alatsi', display: 'swap' });
const instrument = Instrument_Sans({ weight: ['400', '500', '600', '700'], subsets: ['latin'], variable: '--font-instrument', display: 'swap' });
const redHatMono = Red_Hat_Mono({ weight: '500', subsets: ['latin'], variable: '--font-redhat-mono', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'EventHub — Event Management Marketplace', template: '%s · EventHub' },
  description: 'Find catering, decoration, photography and other services for your event. Compare itemized quotations and track every service booking.',
};

export const viewport: Viewport = { themeColor: '#4E342E' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${alatsi.variable} ${instrument.variable} ${redHatMono.variable}`}>
      <head>
        {/* Icon ligatures must not flash as raw text, so the icon font intentionally blocks. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font, @next/next/google-font-display */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
        />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-sm focus:left-sm focus:z-[70] focus:px-md focus:py-sm focus:rounded focus:bg-orange focus:text-on-orange font-label text-label-lg"
        >
          Skip to content
        </a>
        <AuthProvider>
          <ToastProvider>
            <OfflineBanner />
            {children}
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
