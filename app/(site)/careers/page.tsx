import Link from 'next/link';
import type { Metadata } from 'next';
import PageHero from '@/components/site/PageHero';
import ClosingCta from '@/components/site/ClosingCta';
import { Arrow } from '@/components/site/icons';

export const metadata: Metadata = {
  title: 'Careers — CDL-A Driver Jobs | Wildfire Express',
  description: 'Pick your lane at Wildfire Express: owner-operator, company driver or lease partner. One 90-second application for CDL-A OTR dry van jobs across the lower 48.',
  alternates: { canonical: '/careers' },
};

const ROLES = [
  {
    id: 'owner', roman: 'I.', title: 'Owner Operator', fig: '$4.00', cap: 'Up to, per mile · settled weekly',
    text: 'Run your own tractor on our pre-booked dry van freight. Loads pay $2.08 to $4.00 a mile, you review every statement before payday, and decide which loads you take.',
    items: ['Class A CDL, any state · 2 years recent OTR', 'Fuel card day one, 30–50¢/gal average discount', 'Trailer interchange available', 'No forced dispatch, no-touch freight'],
    cta: { href: '/owner-operators', label: 'The full program' },
  },
  {
    id: 'company', roman: 'II.', title: 'Company Driver', fig: '$0.70', cap: 'Up to, per mile', hot: true,
    text: 'Drive our equipment over the road across the lower 48. Consistent miles, home time as promised, and pay stubs you can actually read.',
    items: ['Class A CDL, any state · 2 years recent OTR', 'Weekly pay, direct deposit every Friday', 'Live dispatch 24/7', 'Secure parking at our central yard'],
    cta: { href: '/apply?role=company', label: 'Apply as company driver' },
  },
  {
    id: 'partner', roman: 'III.', title: 'Lease Partner', fig: '24/7', cap: 'Live dispatch behind you',
    text: 'Lease onto our operation and run with the same dispatch, the same Saturday review window and accounting that fixes a discrepancy the same day.',
    items: ['Class A CDL, any state · 2 years recent OTR', 'Weekly settlements, Saturday to Saturday', 'Seasonal sign-on and referral bonuses', 'Partner parking network, no extra fee'],
    cta: { href: '/apply?role=partner', label: 'Apply as lease partner' },
  },
];

const STEPS = [
  { t: 'Apply', d: 'Ninety seconds online: your lane, your experience, your number.' },
  { t: 'Call back', d: 'An HR specialist calls within 15 minutes during business hours.' },
  { t: 'Onboard', d: 'Documents, fuel card and dispatch introductions. No runaround.' },
  { t: 'Roll', d: 'Your first pre-booked load, with dispatch on the line 24/7.' },
];

export default function Page() {
  return (
    <>
      <PageHero
        id="careers-title"
        kicker="Careers · Now hiring CDL-A"
        title={<>Pick your <span className="fire">lane.</span></>}
        lead="Three ways to run with Wildfire Express. One 90-second application, and HR calls you back within 15 minutes during business hours."
      >
        <div className="cta-row"><Link className="pill pill-lg" href="/apply">Apply in 90 seconds <Arrow /></Link></div>
      </PageHero>

      <div className="after">
        <section className="block" aria-labelledby="roles-title">
          <h2 className="rule-title reveal" id="roles-title">Positions</h2>
          <div className="lanes" data-stagger="">
            {ROLES.map((r) => (
              <article id={r.id} className={`lane${r.hot ? ' lane-hot' : ''} reveal`} key={r.id}>
                <p className="lane-n">{r.roman}</p>
                <h3>{r.title}</h3>
                <p className="lane-big fire-num">{r.fig}</p>
                <p className="lane-cap">{r.cap}</p>
                <p>{r.text}</p>
                <ul className="mini">{r.items.map((i) => <li key={i}>{i}</li>)}</ul>
                <Link className="textlink" href={r.cta.href}>{r.cta.label} <span aria-hidden="true">→</span></Link>
              </article>
            ))}
          </div>
        </section>

        <section className="block" aria-labelledby="process-title">
          <div className="block-head reveal">
            <p className="rule-title">The process</p>
            <h2 className="display" id="process-title">From application <span className="fire">to first load.</span></h2>
          </div>
          <ol className="steps steps-row steps-4" data-stagger="">
            {STEPS.map((s, i) => (
              <li className="reveal" key={s.t}>
                <b>{String(i + 1).padStart(2, '0')}</b>
                <strong>{s.t}</strong>
                <span>{s.d}</span>
              </li>
            ))}
          </ol>
        </section>

        <ClosingCta />
      </div>
    </>
  );
}
