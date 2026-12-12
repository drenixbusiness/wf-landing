import type { Metadata, Viewport } from 'next';
import SiteBackdrop from '@/components/site/SiteBackdrop';
import SiteHeader from '@/components/site/SiteHeader';
import SiteFooter from '@/components/site/SiteFooter';
import SiteEffects from '@/components/site/SiteEffects';
import { fontVars } from '@/app/fonts';
import { SITE_URL } from '@/lib/site';
import '../(landing)/landing.css';
import './site.css';

// Root layout of the inner pages. Same design as the home page (landing.css + fonts); site.css adds the
// pieces the home page doesn't have (page heroes, menu, contact form, map, legal text). Instead of the live
// 3D scene, each page sits over a still frame rendered from it (SiteBackdrop).

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Wildfire Express — CDL-A OTR Dry Van Driver Jobs',
  description: 'Wildfire Express LLC (USDOT 3498707, MC 1154036) — 53′ dry van OTR carrier hiring CDL-A drivers across the lower 48 states.',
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
  viewportFit: 'cover',
  themeColor: '#030a1f',
};

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVars} suppressHydrationWarning>
      <head>
        {/* marks JS as available before paint so reveal styles never flash */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <SiteBackdrop />
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <SiteEffects />
      </body>
    </html>
  );
}
