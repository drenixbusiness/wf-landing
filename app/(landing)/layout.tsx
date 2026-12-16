import type { Metadata, Viewport } from 'next';
import { fontVars } from '@/app/fonts';
import { SITE_URL } from '@/lib/site';
import './landing.css';

// Home page root layout. It is separate from app/(site)/layout.tsx so the 3D scene, its scroll story and
// Lenis never outlive the home page: moving between the two layouts is a full page load. Both share the
// same design (landing.css) and fonts.

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Wildfire Express — Run the roads that pay like fire · OTR Dry Van · 48 States',
  description:
    'Wildfire Express is hiring CDL-A drivers: owner operators at $2.80–$4.00 per mile settled weekly, company drivers up to $0.70 per mile, and lease partners. OTR dry van across 48 states. Apply in 90 seconds.',
  alternates: { canonical: '/' },
  icons: { icon: '/assets/3d/favicon.png', apple: '/assets/apple-touch-icon.png' },
  openGraph: {
    siteName: 'Wildfire Express',
    type: 'website',
    images: [{ url: '/assets/3d/frames/og.jpg', width: 1200, height: 630 }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#030a1f',
};

const SCENE_FILES = [
  'tractor.glb', 'wildfire.glb', 'tractor-lod.glb', 'env/rooftop_night_1k.hdr',
  'draco/draco_wasm_wrapper.js', 'draco/draco_decoder.wasm',
  ...['steel', 'concrete', 'asphalt'].flatMap((k) => ['color', 'normal', 'orm'].map((m) => `tex/${k}_${m}.webp`)),
];

export default function LandingLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVars} suppressHydrationWarning>
      <head>
        {/* everything the scene loads before the loader lifts: downloading with the HTML instead of after the JS */}
        {SCENE_FILES.map((f) => (
          <link key={f} rel="preload" href={`/assets/3d/${f}`} as="fetch" crossOrigin="anonymous" />
        ))}
      </head>
      <body>{children}</body>
    </html>
  );
}
