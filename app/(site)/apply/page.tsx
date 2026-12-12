import type { Metadata } from 'next';
import ApplyForm from '@/components/ApplyForm';
import { Phone } from '@/components/site/icons';
import { COMPANY } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Apply in 90 Seconds — CDL-A Driver Application | Wildfire Express',
  description: 'Apply to drive with Wildfire Express LLC in 90 seconds: choose your lane, share your experience and an HR specialist calls you back within 15 minutes during business hours.',
  alternates: { canonical: '/apply' },
};

// Laid out like the home page's apply section: copy on the left, the wizard on the right.
export default function Page() {
  return (
    <section className="apply apply-page" aria-labelledby="apply-title">
      <div className="apply-inner">
        <div className="apply-copy">
          <p className="rule-title">Driver application</p>
          <h1 className="display" id="apply-title">Ninety seconds <span className="fire">to the road.</span></h1>
          <p className="lead">An HR specialist calls you back within 15 minutes during business hours.</p>
          <a className="call" href={`tel:${COMPANY.tel}`}><Phone />{COMPANY.phone}</a>
        </div>
        <ApplyForm />
      </div>
    </section>
  );
}
