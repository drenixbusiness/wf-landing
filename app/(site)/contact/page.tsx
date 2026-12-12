import Link from 'next/link';
import type { Metadata } from 'next';
import ContactForm from '@/components/ContactForm';
import OfficeMap from '@/components/OfficeMap';
import PageHero from '@/components/site/PageHero';
import ClosingCta from '@/components/site/ClosingCta';
import { COMPANY } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Contact Wildfire Express — 24/7 Dispatch & Recruiting',
  description: 'Call Wildfire Express 24/7 at +1 (513) 206-5093, email hr@wildfireexpress.com or send a message to recruiting, owner-operator support, accounting or brokers.',
  alternates: { canonical: '/contact' },
};

export default function Page() {
  return (
    <>
      <PageHero id="contact-title" kicker="Contact" title={<>Somebody <span className="fire">picks up.</span></>}>
        <dl className="extras extras-3">
          <div><dt>Recruiting &amp; dispatch · 24/7</dt><dd><a href={`tel:${COMPANY.tel}`}>{COMPANY.phone}</a></dd></div>
          <div><dt>Email HR</dt><dd><a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a></dd></div>
          <div><dt>Yard &amp; HQ</dt><dd>Cleves, Ohio</dd></div>
        </dl>
      </PageHero>

      <div className="after">
        <section className="block" aria-labelledby="msg-title">
          <div className="split">
            <div className="block-head reveal">
              <p className="rule-title">Message</p>
              <h2 className="display" id="msg-title">Send a <span className="fire">message.</span></h2>
              <p className="lead">Questions about pay, equipment or a settlement? Write to us and the right department will answer. For a job, the application is faster.</p>
              <Link className="textlink" href="/apply">Go to the 90-second application <span aria-hidden="true">→</span></Link>
            </div>
            <div className="reveal">
              <ContactForm />
            </div>
          </div>
        </section>

        <section className="block" aria-labelledby="office-title">
          <div className="split split-center">
            <div className="block-head reveal">
              <p className="rule-title">The yard</p>
              <h2 className="display" id="office-title">Find the <span className="fire">yard.</span></h2>
            </div>
            <p className="lead reveal">Our office and home terminal sit just west of Cincinnati, minutes from I-275 and I-74 — an easy stop between the Midwest and the East Coast lanes.</p>
          </div>
          <div className="reveal office-wrap">
            <OfficeMap />
          </div>
        </section>

        <ClosingCta />
      </div>
    </>
  );
}
