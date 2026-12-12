import type { Metadata } from 'next';
import PageHero from '@/components/site/PageHero';
import ClosingCta from '@/components/site/ClosingCta';

export const metadata: Metadata = {
  title: 'Services — 53′ Dry Van OTR Freight | Wildfire Express',
  description: 'What Wildfire Express hauls: 53′ dry van OTR freight across the lower 48 — pre-booked loads, no-touch freight, weekly settlements, a fuel program and 24/7 live dispatch.',
  alternates: { canonical: '/services' },
};

const SERVICES = [
  { t: '53′ dry van OTR', d: 'Full truckload dry van freight over the road across the lower 48. Long-haul lanes planned for consistent miles and predictable home time.' },
  { t: 'Pre-booked freight', d: 'Loads are booked before you roll through a network of more than 300 brokers, so you aren’t sitting at a truck stop waiting for the next one.' },
  { t: 'No-touch freight', d: 'You drive; you don’t unload. Freight is no-touch, and there is no forced dispatch. You have a say in the loads you take.' },
  { t: 'Weekly settlements', d: 'Saturday-to-Saturday settlement weeks, a detailed statement to review, and direct deposit every Friday. Discrepancies are fixed before payout.' },
  { t: 'Fuel program', d: 'A fuel card on day one with a fleet discount averaging 30–50¢ per gallon. No personal cash at the pump.' },
  { t: '24/7 live dispatch', d: 'A dispatcher answers around the clock, with roadside help coordinated fast when a tire blows or a load changes.' },
];

const FLOW = [
  { k: 'Before you roll', t: 'Booked', d: 'Dispatch books the load and sends pickup, delivery and rate details.' },
  { k: 'Pickup', t: 'Dispatched', d: 'You confirm, roll to the shipper and hook a sealed, no-touch load.' },
  { k: 'In transit', t: 'On the road', d: 'ELD-tracked miles with a live dispatcher a call away, day or night.' },
  { k: 'Friday', t: 'Settled', d: 'Review your Saturday statement; direct deposit lands the next Friday.' },
];

export default function Page() {
  return (
    <>
      <PageHero
        id="services-title"
        kicker="Services"
        title={<>What we <span className="fire">haul.</span></>}
        lead="53′ dry van, over the road, across the lower 48. Here is everything that comes with a load."
      />

      <div className="after">
        <section className="block" aria-label="Services">
          <div className="lanes grid-6" data-stagger="">
            {SERVICES.map((s, i) => (
              <article className="lane reveal" key={s.t}>
                <p className="lane-n">{String(i + 1).padStart(2, '0')}</p>
                <h2>{s.t}</h2>
                <p>{s.d}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="block" aria-labelledby="flow-title">
          <div className="block-head reveal">
            <p className="rule-title">The flow</p>
            <h2 className="display" id="flow-title">How a load <span className="fire">moves.</span></h2>
          </div>
          <ol className="steps steps-row steps-4" data-stagger="">
            {FLOW.map((f, i) => (
              <li className="reveal" key={f.t}>
                <b>{String(i + 1).padStart(2, '0')}</b>
                <strong>{f.t}</strong>
                <span><em>{f.k}.</em> {f.d}</span>
              </li>
            ))}
          </ol>
        </section>

        <ClosingCta />
      </div>
    </>
  );
}
