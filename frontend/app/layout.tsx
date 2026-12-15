import type { Metadata } from 'next';
import { Space_Grotesk, Ubuntu, Space_Mono } from 'next/font/google';
import './globals.css';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const ubuntu = Ubuntu({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-ubuntu',
  display: 'swap',
});

const spaceMono = Space_Mono({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-space-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SentiOS — Analisis Sentimen & Skor',
  description:
    'Aplikasi analisis sentimen dan skor teks real-time bergaya Y2K OS dengan deteksi kata kunci pemicu dan ringkasan nada.',
  openGraph: {
    title: 'SentiOS — Analisis Sentimen & Skor',
    description:
      'Aplikasi analisis sentimen dan skor teks real-time bergaya Y2K OS dengan deteksi kata kunci pemicu dan ringkasan nada.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SentiOS — Analisis Sentimen & Skor',
    description:
      'Aplikasi analisis sentimen dan skor teks real-time bergaya Y2K OS dengan deteksi kata kunci pemicu dan ringkasan nada.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${spaceGrotesk.variable} ${ubuntu.variable} ${spaceMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="font-body text-light-on-surface bg-light-primary-container antialiased selection:bg-light-secondary-container selection:text-light-on-secondary-container"
      >
        {children}
      </body>
    </html>
  );
}
