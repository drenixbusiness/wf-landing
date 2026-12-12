import { Barlow_Condensed, Inter, Montserrat } from 'next/font/google';

// The wildfire-3d design's three typefaces, self-hosted by next/font and shared by both root layouts.
// landing.css reads them through --font-barlow-condensed, --font-inter and --font-montserrat.

const barlow = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['700', '800', '900'],
  style: ['italic'],
  variable: '--font-barlow-condensed',
  display: 'swap',
});
const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});
const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['700', '800', '900'],
  variable: '--font-montserrat',
  display: 'swap',
});

export const fontVars = `${barlow.variable} ${inter.variable} ${montserrat.variable}`;
