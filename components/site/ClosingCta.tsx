import Link from 'next/link';
import { COMPANY } from '@/lib/site';
import { Arrow, Phone } from '@/components/site/icons';

// "Apply once. Run for years." — closes the content pages, styled like the home page's last chapter.
export default function ClosingCta({ reveal = true }: { reveal?: boolean }) {
  return (
    <section className={`block site-cta${reveal ? ' reveal' : ''}`} aria-labelledby="cta-title">
      <p className="rule-title">Ready when you are</p>
      <h2 className="statement" id="cta-title">Apply once. <span className="fire-txt">Run for years.</span></h2>
      <p className="lead">The application takes 90 seconds. An HR specialist calls you back within 15 minutes during business hours.</p>
      <div className="cta-row">
        <Link className="pill pill-lg" href="/apply">Start my application <Arrow /></Link>
        <a className="call" href={`tel:${COMPANY.tel}`}><Phone />{COMPANY.phone}</a>
      </div>
    </section>
  );
}
