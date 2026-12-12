import Link from 'next/link';
import { COMPANY } from '@/lib/site';

// The design's footer, shared by the home page and the inner pages. (The 3D model's CC BY credit is in
// Terms §7.)
export default function SiteFooter() {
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
          <Link href="/apply">Apply now</Link>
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
      <div className="footer-base">
        <p className="fine">© {new Date().getFullYear()} {COMPANY.legalName} · All rights reserved. Pay figures as published by Wildfire Express; your written offer sets the exact rate.</p>
        <nav className="footer-legal" aria-label="Legal">
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms &amp; Conditions</Link>
        </nav>
      </div>
    </footer>
  );
}
