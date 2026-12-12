'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { COMPANY } from '@/lib/site';
import Select from '@/components/Select';
import { Arrow } from '@/components/site/icons';
import { formatPhone, sendLead, validEmail, validPhone } from '@/lib/leads';

// The full driver application (/apply), laid out like the home page's 3-step wizard. It also asks for the
// home state and an optional email, and carries the optional SMS opt-in (/apply is the registered opt-in page).

const ROLES = [
  { value: 'owner', title: 'Owner Operator', note: 'Your tractor · up to $4.00 per mile' },
  { value: 'company', title: 'Company Driver', note: 'Our equipment · up to $0.70 per mile' },
  { value: 'partner', title: 'Lease Partner', note: 'Lease onto our operation' },
];
const CDL = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'Not yet' },
];
const EXPERIENCE = [
  { value: '<2', label: 'Under 2 yrs' },
  { value: '2-5', label: '2–5 yrs' },
  { value: '5-10', label: '5–10 yrs' },
  { value: '10+', label: '10+ yrs' },
];
const STATES = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'District of Columbia', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming'];
const STEPS = ['Lane', 'Experience', 'Contact'];

type Key = 'role' | 'cdl' | 'experience' | 'state' | 'name' | 'phone' | 'email' | 'submit';

export default function ApplyForm() {
  const [step, setStep] = useState(0);
  const [v, setV] = useState({ role: '', cdl: '', experience: '', state: '', name: '', phone: '', email: '' });
  const [sms, setSms] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // ?role=owner|company|partner preselects the lane
  useEffect(() => {
    const role = new URLSearchParams(location.search).get('role');
    if (role && ROLES.some((r) => r.value === role)) setV((s) => ({ ...s, role }));
  }, []);

  useEffect(() => {
    if (!moved.current) { moved.current = true; return; }
    heading.current?.focus({ preventScroll: true });
    const top = (panel.current?.getBoundingClientRect().top ?? 0) + scrollY - 100;
    if (scrollY > top) scrollTo({ top, behavior: 'smooth' });
  }, [step, done]);

  const set = (k: keyof typeof v) => (val: string) => {
    setV((s) => ({ ...s, [k]: val }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  function validate(i: number) {
    const e: Partial<Record<Key, string>> = {};
    if (i === 0 && !v.role) e.role = 'Choose the lane you are applying for.';
    if (i === 1) {
      if (!v.cdl) e.cdl = 'Let us know about your CDL.';
      if (!v.experience) e.experience = 'Pick your recent OTR experience.';
      if (!v.state) e.state = 'Select your home state.';
    }
    if (i === 2) {
      if (v.name.trim().length < 2) e.name = 'Enter your full name.';
      if (!validPhone(v.phone)) e.phone = 'Enter a 10-digit US phone number.';
      if (v.email && !validEmail(v.email.trim())) e.email = 'Check the email address.';
    }
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(`[data-field="${first}"] input, [data-field="${first}"] button`)?.focus());
    return !first;
  }

  async function onSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validate(step)) return;
    if (step < 2) { setStep(step + 1); return; }
    const [first, ...rest] = v.name.trim().split(/\s+/);
    setSending(true);
    try {
      await sendLead({
        form: 'application',
        fields: {
          role: v.role, cdl_a: v.cdl, experience: v.experience, home_state: v.state,
          first_name: first, last_name: rest.join(' '), phone: v.phone, email: v.email.trim(),
        },
        sms_consent: sms,
        consent_page: location.href,
      });
      setDone(true);
    } catch {
      setErrors({ submit: `Something went wrong sending your application. Please call us at ${COMPANY.phone}.` });
    } finally {
      setSending(false);
    }
  }

  const err = (k: Key) => errors[k] ? <p className="err" role="alert">{errors[k]}</p> : null;
  const bad = (k: Key) => (errors[k] ? ' bad' : '');

  if (done) {
    return (
      <div ref={panel} className="form form-done">
        <p className="rule-title">Application received</p>
        <h2 ref={heading} tabIndex={-1} className="step-q">You&apos;re in line, <span className="fire-txt">{v.name.trim().split(/\s+/)[0]}</span>.</h2>
        <p className="lane-big fire-num" aria-hidden="true">15:00</p>
        <p className="lead">An HR specialist will call within 15 minutes during business hours, or first thing the next business morning. The call comes from {COMPANY.phone}.</p>
        <div className="wiz-nav">
          <a className="ghost" href="/">← Home</a>
          <a className="pill pill-lg" href={`tel:${COMPANY.tel}`}>Call us now <Arrow /></a>
        </div>
      </div>
    );
  }

  return (
    <div ref={panel} className="form">
      <ol className="wizard" aria-label="Application steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i <= step ? 'on' : undefined} aria-current={i === step ? 'step' : undefined}>
            {String(i + 1).padStart(2, '0')} {s}
          </li>
        ))}
      </ol>

      <form noValidate onSubmit={onSubmit}>
        {step === 0 && (
          <fieldset className={`step${bad('role')}`} data-field="role">
            <legend className="step-q"><h2 ref={heading} tabIndex={-1}>Which lane are you applying for?</h2></legend>
            <div className="choices">
              {ROLES.map((r) => (
                <label key={r.value}>
                  <input type="radio" name="role" value={r.value} checked={v.role === r.value} onChange={() => set('role')(r.value)} />
                  <span><b>{r.title}</b>{r.note}</span>
                </label>
              ))}
            </div>
            {err('role')}
          </fieldset>
        )}

        {step === 1 && (
          <div className="step">
            <h2 ref={heading} tabIndex={-1} className="step-q">Your experience</h2>
            <fieldset className={`field seg${bad('cdl')}`} data-field="cdl">
              <legend>Do you hold a Class A CDL?</legend>
              {CDL.map((c) => (
                <label key={c.value}>
                  <input type="radio" name="cdl" value={c.value} checked={v.cdl === c.value} onChange={() => set('cdl')(c.value)} />
                  <span>{c.label}</span>
                </label>
              ))}
              {err('cdl')}
              {v.cdl === 'no' && <p className="hint">All driving positions require a Class A CDL. Apply anyway — we&apos;ll keep your details on file.</p>}
            </fieldset>
            <fieldset className={`field seg seg-4${bad('experience')}`} data-field="experience">
              <legend>Recent OTR experience</legend>
              {EXPERIENCE.map((x) => (
                <label key={x.value}>
                  <input type="radio" name="experience" value={x.value} checked={v.experience === x.value} onChange={() => set('experience')(x.value)} />
                  <span>{x.label}</span>
                </label>
              ))}
              {err('experience')}
            </fieldset>
            <div className={`field${bad('state')}`} data-field="state">
              <label htmlFor="state">Home state</label>
              <Select id="state" value={v.state} options={STATES} placeholder="Select your state" invalid={!!errors.state} onChange={set('state')} />
              {err('state')}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="step">
            <h2 ref={heading} tabIndex={-1} className="step-q">How do we reach you?</h2>
            <div className={`field${bad('name')}`} data-field="name">
              <label htmlFor="name">Full name</label>
              <input id="name" type="text" placeholder="First and last name" autoComplete="name" value={v.name} aria-invalid={!!errors.name} onChange={(e) => set('name')(e.target.value)} />
              {err('name')}
            </div>
            <div className={`field${bad('phone')}`} data-field="phone">
              <label htmlFor="phone">Phone</label>
              <input id="phone" type="tel" placeholder="(513) 555-0142" inputMode="tel" autoComplete="tel-national" value={v.phone} aria-invalid={!!errors.phone} onChange={(e) => set('phone')(formatPhone(e.target.value))} />
              {err('phone')}
            </div>
            <div className={`field${bad('email')}`} data-field="email">
              <label htmlFor="email">Email (optional)</label>
              <input id="email" type="email" placeholder="you@example.com" inputMode="email" autoComplete="email" value={v.email} aria-invalid={!!errors.email} onChange={(e) => set('email')(e.target.value)} />
              {err('email')}
            </div>
            {/* optional, unchecked SMS opt-in (A2P 10DLC) — wording must match SMS_CONSENT.application */}
            <label className="consent" data-sms-consent="">
              <input type="checkbox" name="sms_consent" checked={sms} onChange={(e) => setSms(e.target.checked)} />
              <span>
                Yes, Wildfire Express LLC may text me at the mobile number above about my application, interviews, orientation and
                onboarding. Recurring automated messages; frequency varies (up to about 10/week). Msg &amp; data rates may apply. Reply STOP
                to opt out, HELP for help. Consent is not a condition of applying or being hired. See{' '}
                <Link href="/terms#sms" target="_blank">SMS Terms</Link> and <Link href="/privacy" target="_blank">Privacy Policy</Link>.
              </span>
            </label>
            {errors.submit && <p className="err submit-err" role="alert">{errors.submit}</p>}
          </div>
        )}

        <div className="wiz-nav">
          {step === 0
            ? <Link className="ghost" href="/careers">← Back</Link>
            : <button className="ghost" type="button" onClick={() => setStep(step - 1)}>← Back</button>}
          <button className="pill pill-lg" type="submit" disabled={sending}>
            {step < 2 ? <>Continue <Arrow /></> : sending ? 'Sending…' : <>Send application <Arrow /></>}
          </button>
        </div>
        {step === 2 && (
          <p className="fine">
            By submitting, you agree to our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link> and authorize us to call or email you about your application.
          </p>
        )}
      </form>
    </div>
  );
}
