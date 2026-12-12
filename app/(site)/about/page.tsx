import type { Metadata } from 'next';
import PageHero from '@/components/site/PageHero';
import ClosingCta from '@/components/site/ClosingCta';

export const metadata: Metadata = {
  title: "About Wildfire Express — OTR Dry Van Carrier, USDOT 3498707",
  description: "Wildfire Express LLC is a small, driver-first 53′ dry van carrier (USDOT 3498707, MC 1154036) running OTR freight across the lower 48 states.",
  alternates: { canonical: '/about' },
};

const PRINCIPLES = [
  { t: 'Pay you can read', d: 'Weekly settlements, Saturday to Saturday, with a detailed statement you confirm before money moves. Direct deposit every Friday. No held-back weeks, no surprise reserves.' },
  { t: 'Dispatch that picks up', d: 'Live dispatch around the clock. When something breaks on the road, a person answers and gets help rolling, whether it’s noon or midnight.' },
  { t: 'Freight that’s booked', d: 'Pre-booked loads across a network of more than 300 brokers. No forced dispatch and no-touch freight, so your miles are spent driving.' },
];

export default function Page() {
  return (
    <>
      <PageHero
        id="about-title"
        kicker="About Wildfire Express"
        title={<>A small carrier that runs <span className="fire">hot</span> and <span className="fire">honest.</span></>}
        lead="One authority, one dispatch board, one promise: freight that moves on time and drivers who get paid what they were told."
      >
        <ul className="tags"><li>USDOT 3498707</li><li>MC 1154036</li><li>53′ dry van</li><li>Lower 48</li></ul>
      </PageHero>

      <div className="after">
        <section className="block" aria-labelledby="story-title">
          <div className="split">
            <div className="block-head reveal">
              <p className="rule-title">Our story</p>
              <h2 className="display" id="story-title">Built from the <span className="fire">driver&apos;s seat.</span></h2>
            </div>
            <div className="prose reveal">
              <p>Wildfire Express started the way most good carriers do — with people who had spent years behind the wheel and were tired of hearing &quot;the check is in the mail.&quot; We built the company we wanted to drive for: a dry van operation where the settlement sheet is readable, the dispatcher picks up the phone, and a load offer comes with the real numbers attached.</p>
              <p>Today we run 53′ dry van freight from coast to coast for a network of more than three hundred brokers and direct shippers. Consumer goods, packaged food, paper, retail replenishment and building products — freight that keeps the shelves full and the miles steady.</p>
              <p>We stay deliberately small. Every driver has a direct line to dispatch, safety and payroll, and our leadership still answers the phone. Growth is welcome, but never at the price of the people already on the road with us.</p>
              <p>Whether you bring your own truck, take one of ours or lease toward ownership, you join the same board, the same standards and the same promise: run hot, stay honest, get home.</p>
            </div>
          </div>
        </section>

        <section className="block" aria-labelledby="principles-title">
          <div className="block-head reveal">
            <p className="rule-title">Principles</p>
            <h2 className="display" id="principles-title">Three things we <span className="fire">don’t bend on.</span></h2>
          </div>
          <div className="lanes" data-stagger="">
            {PRINCIPLES.map((p, i) => (
              <article className="lane reveal" key={p.t}>
                <p className="lane-n">{String(i + 1).padStart(2, '0')}</p>
                <h3>{p.t}</h3>
                <p>{p.d}</p>
              </article>
            ))}
          </div>
          <dl className="extras reveal" aria-label="Compliance">
            <div><dt>Regulatory</dt><dd>FMCSA compliant</dd></div>
            <div><dt>Coverage</dt><dd>A-rated insurance</dd></div>
            <div><dt>Equipment</dt><dd>Trailer interchange</dd></div>
            <div><dt>Tracking</dt><dd>ELD on every unit</dd></div>
          </dl>
        </section>

        <ClosingCta />
      </div>
    </>
  );
}
