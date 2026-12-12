import Link from 'next/link';
import { COMPANY } from '@/lib/site';

// The design's footer, shared by the home page and the inner pages. On the home page "Apply now" scrolls to
// the form on the page; elsewhere it opens /apply.
export default function SiteFooter({ home = false }: { home?: boolean }) {
  return (
    <footer className="footer">
      <div className="footer-cols">
        <div className="footer-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/3d/logo-white.png" alt="Wildfire Express" width={150} height={74} />
          <p>{COMPANY.legalName}, a dry van OTR carrier built around the people who drive.</p>
          <p className="mono">USDOT {COMPANY.usdot} · MC {COMPANY.mc}</p>
        </div>
        <nav aria-label="Drivers">
          <h4>Drivers</h4>
          {home ? <a href="#apply">Apply now</a> : <Link href="/apply">Apply now</Link>}
          <Link href="/owner-operators">Owner operator</Link>
          <Link href="/company-drivers">Company driver</Link>
          <Link href="/careers#partner">Lease partner</Link>
        </nav>
        <nav aria-label="Company">
          <h4>Company</h4>
          <Link href="/about">About</Link>
          <Link href="/services">Services</Link>
          <Link href="/careers">Careers</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <div>
          <h4>Reach us</h4>
          <a href={`tel:${COMPANY.tel}`}>{COMPANY.phone}</a>
          <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
          <p>{COMPANY.address}</p>
        </div>
      </div>
      <p className="fine">© {new Date().getFullYear()} {COMPANY.legalName} · All rights reserved. Pay figures as published by Wildfire Express; your written offer sets the exact rate.</p>
      <p className="fine"><Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms &amp; Conditions</Link></p>
      <p className="fine credit">Tractor 3D model based on “volvo vnl 2025” by liebherr996litronic (<a href="https://sketchfab.com/3d-models/volvo-vnl-2025-70f96b5a3eaa429c8a1097abb1cfd3e9" rel="noopener" target="_blank">Sketchfab</a>), licensed <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener" target="_blank">CC BY 4.0</a>; repainted and simplified. Textures from <a href="https://ambientcg.com" rel="noopener" target="_blank">ambientCG</a> (CC0), sky light from <a href="https://polyhaven.com" rel="noopener" target="_blank">Poly Haven</a> (CC0).</p>
    </footer>
  );
}
