import Link from 'next/link';
import type { Metadata } from 'next';
import PageHero from '@/components/site/PageHero';
import ClosingCta from '@/components/site/ClosingCta';
import { Arrow } from '@/components/site/icons';
import { COMPANY } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Company Driver Offer — CDL-A OTR Dry Van | Wildfire Express',
  description: 'CDL-A company driver jobs at Wildfire Express: late-model Volvo VNL, up to $0.70 per mile, weekly pay, paid detention and layover, home time you plan, 24/7 dispatch.',
  alternates: { canonical: '/company-drivers' },
};

const PAY = [
  { v: '$0.70', l: 'Up to, per mile' },
  { v: '2,500+', l: 'Weekly miles, average' },
  { v: '$20', l: 'Detention per hour, after 2 hrs' },
  { v: 'Fri', l: 'Direct deposit, every week' },
];

const EXTRAS = [
  { t: 'Layover pay', d: '$100 for every day you are held over between loads. It shows up as its own line on your settlement.' },
  { t: 'Breakdown pay', d: '$100 per day while the truck is down, plus a hotel when the repair runs overnight.' },
  { t: 'Extra stops', d: '$25 for every stop after the first, paid on the same week the load delivers.' },
  { t: 'Paid orientation', d: 'Orientation is paid, with travel and lodging covered to get you there and into your truck.' },
  { t: 'Health & time off', d: 'Medical, dental and vision plan options after your eligibility period, and paid time off that grows with tenure.' },
  { t: 'Referral bonus', d: '$1,000 for every driver you refer who is hired and completes ninety days with us.' },
];

const HOME = [
  { n: '3/4', t: 'Classic OTR', d: 'Three weeks out, four days home. The most miles and the steadiest weekly settlement.' },
  { n: '2/3', t: 'Shorter runs', d: 'Two weeks out, three days home, with loads planned back toward your home state.' },
  { n: '∞', t: 'Your call', d: 'Tell us the dates that matter — a birthday, a game, a weekend — and dispatch routes you home for them.' },
];

const RIG = [
  ['Tractor', 'Volvo VNL, 2023 – 2025'],
  ['Transmission', 'Automated I-Shift'],
  ['Sleeper', 'Full sleeper, fridge, inverter, APU'],
  ['Trailer', '53′ dry van, air-ride'],
  ['Logging', 'FMCSA-registered ELD'],
  ['Maintenance', 'Scheduled PM, 24/7 roadside'],
];

export default function Page() {
  return (
    <>
      <PageHero
        id="offer-title"
        kicker="Company driver · CDL-A · OTR"
        title={<>Our truck. <span className="fire">Your miles.</span></>}
        lead="A late-model Volvo, pre-booked dry van freight, pay every Friday and a dispatcher who plans around your home time. You drive — we handle the rest."
      >
        <div className="cta-row">
          <Link className="pill pill-lg" href="/apply?role=company">Claim this offer <Arrow /></Link>
          <a className="ghost" href={`tel:${COMPANY.tel}`}>Talk to a recruiter</a>
        </div>
      </PageHero>

      <div className="after">
        <section className="block" aria-labelledby="pay-title">
          <div className="split split-center">
            <div className="block-head reveal">
              <p className="rule-title">Pay</p>
              <h2 className="display" id="pay-title">Every dollar, <span className="fire">on paper first.</span></h2>
              <p className="lead">Mileage, detention and accessorials are written into your offer letter before you roll — and itemized on every weekly settlement after.</p>
            </div>
            <div className="reveal">
              <dl className="stats">
                {PAY.map((p) => <div key={p.l}><dt>{p.l}</dt><dd>{p.v}</dd></div>)}
              </dl>
              <p className="fine">Mileage pay ranges from $0.60 to $0.70 per mile based on verifiable experience. Your written offer letter states your exact rate and controls.</p>
            </div>
          </div>
        </section>

        <section className="block" aria-labelledby="extras-title">
          <h2 className="rule-title reveal" id="extras-title">What else is paid</h2>
          <div className="lanes grid-6" data-stagger="">
            {EXTRAS.map((s, i) => (
              <article className="lane reveal" key={s.t}>
                <p className="lane-n">{String(i + 1).padStart(2, '0')}</p>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="block" aria-labelledby="home-title">
          <div className="block-head reveal">
            <p className="rule-title">Home time</p>
            <h2 className="display" id="home-title">Home time, <span className="fire">your rhythm.</span></h2>
          </div>
          <div className="lanes" data-stagger="">
            {HOME.map((h) => (
              <article className="lane reveal" key={h.t}>
                <p className="lane-big fire-num">{h.n}</p>
                <h3>{h.t}</h3>
                <p>{h.d}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="block" aria-labelledby="rig-title">
          <div className="split">
            <div className="block-head reveal">
              <p className="rule-title">The rig</p>
              <h2 className="display" id="rig-title">What you&apos;ll <span className="fire">drive.</span></h2>
              <p className="lead">Assigned equipment, kept on a preventive-maintenance schedule — not a slip-seat fleet.</p>
              <Link className="pill" href="/apply?role=company">Claim this offer <Arrow /></Link>
            </div>
            <dl className="specs reveal">
              {RIG.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </div>
          <dl className="extras reveal" aria-label="Requirements">
            <div><dt>License</dt><dd>Class A CDL</dd></div>
            <div><dt>Experience</dt><dd>12+ months verifiable</dd></div>
            <div><dt>Record</dt><dd>Clean MVR, 3 years</dd></div>
            <div><dt>Medical</dt><dd>DOT card &amp; drug screen</dd></div>
          </dl>
        </section>

        <ClosingCta />
      </div>
    </>
  );
}
