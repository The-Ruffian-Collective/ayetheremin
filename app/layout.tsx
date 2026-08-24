import type { Metadata } from 'next';
import './globals.css';

const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(productionHost ? `https://${productionHost}` : 'http://localhost:3000'),
  title: 'ETHER — Web Theremin',
  description: 'Move through a field of pitch and volume with an expressive mouse-controlled web theremin.',
  openGraph: {
    title: 'ETHER — Web Theremin',
    description: 'Move slowly. Listen closely. A web theremin made of air.',
    type: 'website',
    images: [{ url: '/og.png', width: 1732, height: 909, alt: 'ETHER — Move slowly. Listen closely.' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ETHER — Web Theremin',
    description: 'Move slowly. Listen closely. A web theremin made of air.',
    images: ['/og.png'],
  },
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
