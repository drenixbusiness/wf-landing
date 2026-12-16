import Link from 'next/link';
import type { Metadata } from 'next';
import PageHero from '@/components/site/PageHero';
import ClosingCta from '@/components/site/ClosingCta';
import OoCalculator from '@/components/site/OoCalculator';
import { Arrow } from '@/components/site/icons';

export const metadata: Metadata = {
  title: 'Owner-Operators — $2.80 to $4.00 per Mile | Wildfire Express',
  description: 'Lease on with Wildfire Express: $2.80 to $4.00 per mile, settled every week, fuel card on day one, no forced dispatch and trailer interchange on 53′ dry van OTR freight. Run your numbers with the pay calculator.',
  alternates: { canonical: '/owner-operators' },
};

const WEEK = [
  { n: 'Sat', t: 'Week closes', d: 'Your settlement week runs Saturday to Saturday. At close you receive a detailed statement of every load, fuel purchase and deduction.' },
  { n: 'Sun–Thu', t: 'Review window', d: 'Confirm the statement or flag a line. Accounting corrects discrepancies before payout, usually the same day you call.' },
  { n: 'Fri', t: 'Direct deposit', d: 'Payment lands in your account the following Friday. No held-back weeks and no surprise reserves.' },
];

const PERKS = [
  { t: '$2.80–$4.00 a mile', d: 'The rate on the load is the rate you are paid. No fuel surcharge games.' },
  { t: 'Fuel card, day one', d: 'Fleet discount averaging 30–50¢ per gallon from your first load.' },
  { t: 'No forced dispatch', d: 'You decide which loads you run. Freight is pre-booked and no-touch.' },
  { t: 'Trailer interchange', d: 'Pull our 53′ dry vans without owning a trailer.' },
  { t: 'Secure parking', d: 'Central U.S. yard plus a partner network for out-of-region drivers, at no extra fee.' },
  { t: 'Seasonal bonuses', d: 'Sign-on, referral and clean-inspection bonuses. Ask recruiting for the current offer.' },
];

export default function Page() {
  return (
    <>
      <PageHero
        id="oo-title"
        kicker="Owner-operator program"
        title={<>Up to $4.00 a mile. <span className="fire">Keep the keys.</span></>}
        lead="Your truck, our freight and our dispatch. Loads pay $2.80 to $4.00 per mile, settled every week, with no forced dispatch."
      >
        <div className="cta-row">
          <Link className="pill pill-lg" href="/apply?role=owner">Apply as owner-operator <Arrow /></Link>
          <a className="ghost" href="#calculator">Run your numbers</a>
        </div>
      </PageHero>

      <div className="after">
        <section className="block" id="calculator" aria-labelledby="calc-title">
          <div className="block-head reveal">
            <p className="rule-title">Pay calculator</p>
            <h2 className="display" id="calc-title">Run your <span className="fire">numbers.</span></h2>
            <p className="lead">Set the rate and the miles. Add your fuel price and MPG to see what is left after the fuel bill.</p>
          </div>
          <div className="reveal"><OoCalculator /></div>
        </section>

        <section className="block" aria-labelledby="week-title">
          <div className="block-head reveal">
            <p className="rule-title">Settlements</p>
            <h2 className="display" id="week-title">How a week <span className="fire">settles.</span></h2>
            <p className="lead">The review window is the whole point. You see every line before money moves, and accounting fixes anything that looks off before Friday.</p>
          </div>
          <div className="lanes" data-stagger="">
            {WEEK.map((w) => (
              <article className="lane reveal" key={w.t}>
                <p className="lane-big fire-num">{w.n}</p>
                <h3>{w.t}</h3>
                <p>{w.d}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="block" aria-labelledby="perks-title">
          <div className="block-head reveal">
            <p className="rule-title">The program</p>
            <h2 className="display" id="perks-title">What comes <span className="fire">with the load.</span></h2>
          </div>
          <div className="lanes grid-6" data-stagger="">
            {PERKS.map((p, i) => (
              <article className="lane reveal" key={p.t}>
                <p className="lane-n">{String(i + 1).padStart(2, '0')}</p>
                <h3>{p.t}</h3>
                <p>{p.d}</p>
              </article>
            ))}
          </div>
          <div className="cta-bar reveal">
            <p>Requirements: <em>Class A CDL</em> and <em>2 years recent OTR</em> in a sleeper.</p>
            <Link className="pill" href="/apply?role=owner">Start application <Arrow /></Link>
          </div>
        </section>

        <ClosingCta />
      </div>
    </>
  );
}
