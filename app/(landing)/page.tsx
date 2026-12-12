import LandingClient from '@/components/landing/LandingClient';
import SiteFooter from '@/components/site/SiteFooter';

// Home page: markup of the wildfire-3d design. The 3D scene, scroll story and intro animation run from
// lib/landing/scene.ts, the apply wizard from lib/landing/form.ts (both started by LandingClient).

const Arrow = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11m-4.5-4.5L15 10l-4.5 4.5" /></svg>
);
const Phone = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h2.6l1.4 4.2-2 1.4a12 12 0 0 0 6.3 6.3l1.4-2 4.2 1.4v2.6A2.1 2.1 0 0 1 18.4 20 15 15 0 0 1 4 5.6 2.1 2.1 0 0 1 6.6 3.5Z" /></svg>
);

export default function Home() {
  return (
    <>
      <div id="loader" role="status" aria-live="polite">
        <img src="/assets/3d/mark.png" alt="" className="loader-mark" />
        <div className="loader-bar"><span id="loaderFill" /></div>
        <p className="loader-text"><span id="loaderPct">0</span>% · warming up the engine</p>
      </div>

      <canvas id="scene" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <div id="progress" aria-hidden="true" />

      <header className="topbar" id="topbar">
        <a href="#top" className="brand" aria-label="Wildfire Express home"><img src="/assets/3d/logo-white.png" alt="Wildfire Express" width={132} height={65} /></a>
        <nav className="nav" aria-label="Main">
          <a href="#pay">88%</a>
          <a href="#dispatch">Dispatch</a>
          <a href="#lanes">Positions</a>
          <a href="#faq">FAQ</a>
        </nav>
        <a className="phone" href="tel:+15132065093">+1 (513) 206-5093</a>
        <a className="pill pill-sm" href="#apply">Apply in 90 sec <Arrow /></a>
      </header>

      <main>
        <section className="hero" id="top">
          <div className="hero-copy">
            <h1>
              <span className="h-white" data-split="">Run the roads</span>{' '}
              <span className="h-line"><span className="h-white" data-split="">that pay</span> <span className="h-fire" data-split="">like fire.</span></span>
            </h1>
            <div className="hero-tag">
              <p className="wide-caps">Now hiring <i>·</i> CDL-A <i>·</i> 48 states</p>
            </div>
          </div>
          <div className="hero-cta">
            <div className="cta-row">
              <a className="pill pill-lg" href="#apply">Apply in 90 seconds <Arrow /></a>
              <a className="ghost" href="#haul">See what we haul</a>
            </div>
          </div>
          <p className="scroll-cue" aria-hidden="true"><span />Scroll to roll</p>
        </section>

        <div id="story">
          <section className="chapter" id="pay" data-range="0,0.165" style={{ '--span': 0.165 } as React.CSSProperties}>
            <div className="panel panel-left">
              <p className="rule-title">Owner operators</p>
              <p className="huge fire-num">88%</p>
              <h2 className="display-sans">of the gross goes to the owner-operator.</h2>
              <p className="lead">No forced dispatch, no hidden fees, settlement statements you can actually read.</p>
              <a className="textlink" href="#lanes">How the 88% works <span aria-hidden="true">→</span></a>
            </div>
          </section>

          <section className="chapter" id="haul" data-range="0.165,0.42" style={{ '--span': 0.255 } as React.CSSProperties}>
            <div className="panel panel-right">
              <p className="rule-title">What we haul</p>
              <h2 className="display">Booked before<br /><span className="fire">you roll.</span></h2>
              <p className="lead">OTR dry van freight for shippers and a network of 300+ brokers: consumer goods, packaged food, paper, retail replenishment and building products.</p>
              <ol className="steps">
                <li><b>01</b><strong>Booked</strong><span>The load is lined up before you arrive</span></li>
                <li><b>02</b><strong>Loaded</strong><span>53′ air-ride dry van at the dock</span></li>
                <li><b>03</b><strong>Rolling</strong><span>Lower 48, coast to coast</span></li>
              </ol>
            </div>
          </section>

          <section className="chapter" id="network" data-range="0.42,0.54" style={{ '--span': 0.12 } as React.CSSProperties}>
            <div className="panel panel-left">
              <p className="rule-title">The network</p>
              <h2 className="display">Forty-eight states.<br /><span className="fire">One dispatch board.</span></h2>
              <p className="lead">Freight is booked before you roll, across the lower 48. Home terminal just west of Cincinnati, on I-275 and I-74.</p>
            </div>
          </section>

          <section className="chapter" id="dispatch" data-range="0.54,0.643" style={{ '--span': 0.103 } as React.CSSProperties}>
            <div className="panel panel-right panel-center">
              <p className="rule-title">24/7 dispatch</p>
              <p className="huge fire-num">2 a.m.</p>
              <h2 className="display-sans">Dispatch that answers at 2&nbsp;a.m.</h2>
              <p className="lead">A breakdown in Wyoming or a detention fight in Georgia — a person picks up, not a phone tree.</p>
              <a className="call" href="tel:+15132065093"><Phone />Call dispatch</a>
            </div>
          </section>

          <section className="chapter" id="numbers" data-range="0.643,0.86" style={{ '--span': 0.217 } as React.CSSProperties}>
            <div className="panel panel-left">
              <p className="rule-title">By the numbers</p>
              <h2 className="display">Small company.<br /><span className="fire">Real results.</span></h2>
              <p className="lead">A small company doesn&apos;t mean small results. These are the figures we run on, and the ones we hold ourselves to every week.</p>
              <dl className="stats">
                <div><dt>On-time delivery</dt><dd data-count="94" data-suffix="%">94%</dd></div>
                <div><dt>Driver retention</dt><dd data-count="98" data-suffix="%">98%</dd></div>
                <div><dt>Broker network</dt><dd data-count="300" data-suffix="+">300+</dd></div>
                <div><dt>Per-mile average</dt><dd data-count="2.20" data-prefix="$" data-suffix="+" data-dec="2">$2.20+</dd></div>
              </dl>
            </div>
          </section>

          <section className="chapter" id="ready" data-range="0.86,1" style={{ '--span': 0.14 } as React.CSSProperties}>
            <div className="panel panel-center panel-low">
              <p className="rule-title">Ready when you are</p>
              <p className="statement">Apply once. <span className="fire-txt">Run for years.</span></p>
              <p className="inline-stats">88% of gross <i /> Up to $0.70 / mile <i /> Paid every Friday <i /> 24/7 dispatch</p>
            </div>
          </section>
        </div>

        <div className="after">
          <section className="block" id="lanes" aria-labelledby="lanesTitle">
            <div className="block-head">
              <p className="rule-title">Positions</p>
              <h2 className="display" id="lanesTitle">Pick your <span className="fire">lane.</span></h2>
            </div>
            <div className="lanes">
              <article className="lane">
                <p className="lane-n">I.</p>
                <h3>Owner Operator</h3>
                <p className="lane-big fire-num">88%</p>
                <p className="lane-cap">Of gross, settled weekly</p>
                <p>Run your own business on our freight. Fuel card on day one, no forced dispatch, and a statement you review before payday.</p>
                <ul className="mini">
                  <li>Trailer interchange: pull 53′ dry vans without owning one</li>
                  <li>Fleet fuel discount, 30–50¢ per gallon on average</li>
                  <li>Secure parking, no extra fee</li>
                </ul>
                <a className="textlink" href="#apply" data-role="owner">Apply as owner operator <span aria-hidden="true">→</span></a>
              </article>
              <article className="lane lane-hot">
                <p className="lane-n">II.</p>
                <h3>Company Driver</h3>
                <p className="lane-big fire-num">$0.70</p>
                <p className="lane-cap">Up to, per mile</p>
                <p>Drive our equipment on pre-booked OTR dry van freight. Consistent miles, home time as promised, and pay stubs that make sense.</p>
                <ul className="mini">
                  <li>2023–2025 Volvo VNL, I-Shift automatic, APU</li>
                  <li>2,500+ miles a week on average</li>
                  <li>Home time 3/4, 2/3 or your call</li>
                </ul>
                <a className="textlink" href="#apply" data-role="company">Apply as company driver <span aria-hidden="true">→</span></a>
              </article>
              <article className="lane">
                <p className="lane-n">III.</p>
                <h3>Lease Partner</h3>
                <p className="lane-big fire-num">24/7</p>
                <p className="lane-cap">Live dispatch behind you</p>
                <p>Lease onto our operation with the same dispatch, the same settlement window, and accounting that fixes a discrepancy the same day.</p>
                <ul className="mini">
                  <li>Partner parking network, no extra fee</li>
                  <li>Seasonal sign-on and referral bonuses</li>
                  <li>$1,000 for every driver you refer who completes 90 days</li>
                </ul>
                <a className="textlink" href="#apply" data-role="partner">Apply as lease partner <span aria-hidden="true">→</span></a>
              </article>
            </div>
            <dl className="extras">
              <div><dt>Detention</dt><dd>$20/hr after 2 hours</dd></div>
              <div><dt>Layover</dt><dd>$100 per day</dd></div>
              <div><dt>Breakdown</dt><dd>$100 per day + hotel</dd></div>
              <div><dt>Extra stops</dt><dd>$25 after the first</dd></div>
            </dl>
          </section>

          <section className="block" id="words" aria-labelledby="wordsTitle">
            <div className="block-head">
              <p className="rule-title">Drivers</p>
              <h2 className="display" id="wordsTitle">In their own <span className="fire">words.</span></h2>
              <p className="lead">We don&apos;t pay for reviews and we don&apos;t script them. This is what drivers running with us have shared.</p>
            </div>
            <div className="quotes">
              <figure><blockquote>Miles are consistent, home time is what they told me, and nobody’s playing games with the fuel surcharge.</blockquote><figcaption><b>Marcus Calhoun</b>Owner Operator · Texas</figcaption></figure>
              <figure><blockquote>Had a blowout on I-40 around midnight. Called dispatch, guy picked up on the second ring. No attitude, just “we got you.”</blockquote><figcaption><b>Devontae Reyes</b>Company Driver · Georgia</figcaption></figure>
              <figure><blockquote>The pay stubs actually make sense. I called in once about a discrepancy and it was fixed by end of day.</blockquote><figcaption><b>Aziz Khasanov</b>Lease Partner · Illinois</figcaption></figure>
            </div>
          </section>

          <section className="block" id="faq" aria-labelledby="faqTitle">
            <div className="faq-grid">
              <div className="block-head">
                <p className="rule-title">Got questions</p>
                <h2 className="display" id="faqTitle">Straight <span className="fire">answers.</span></h2>
                <p className="lead">Don&apos;t see yours? Call recruiting. Somebody picks up.</p>
                <a className="call" href="tel:+15132065093"><Phone />Talk to recruiting</a>
              </div>
              <div className="faq">
                <details><summary>What CDL do I need?</summary><p>A valid Class A CDL. Hazmat and tanker endorsements are not required for our dry van freight.</p></details>
                <details><summary>How much experience do you require?</summary><p>At least 12 months of verifiable tractor-trailer experience in the last three years, a safe MVR, and the ability to pass a DOT drug screen and physical.</p></details>
                <details><summary>How often do you pay?</summary><p>Weekly. The week closes Saturday, settlement is prepared Sunday–Thursday, and direct deposit lands every Friday.</p></details>
                <details><summary>Do you offer fuel cards or sign-on bonuses?</summary><p>Owner-operators and lease partners get a fleet fuel card with discounts at major truck-stop networks from day one. Bonuses vary by lane and season — ask your recruiter what is running now.</p></details>
                <details><summary>Where do I park between loads?</summary><p>Dispatch plans loads around safe parking on your lane, and your recruiter will go over home-time parking options for your area before you start.</p></details>
              </div>
            </div>
          </section>

          <section className="apply" id="apply">
            <div className="apply-inner">
              <div className="apply-copy">
                <p className="rule-title">Ready when you are</p>
                <h2 className="display">Apply once.<br /><span className="fire">Run for years.</span></h2>
                <p className="lead">The application takes 90 seconds. An HR specialist calls you back within 15 minutes during business hours.</p>
                <a className="call" href="tel:+15132065093"><Phone />+1 (513) 206-5093</a>
              </div>
              <form className="form" id="applyForm" noValidate>
                <ol className="wizard" aria-label="Application steps">
                  <li className="on">01 Lane</li><li>02 Experience</li><li>03 Contact</li>
                </ol>
                <fieldset className="step" data-step="0">
                  <legend className="step-q">Which lane are you applying for?</legend>
                  <div className="choices">
                    <label><input type="radio" name="role" value="owner" required /><span><b>Owner Operator</b>Your tractor · 88% of gross</span></label>
                    <label><input type="radio" name="role" value="company" /><span><b>Company Driver</b>Our equipment · up to $0.70 per mile</span></label>
                    <label><input type="radio" name="role" value="partner" /><span><b>Lease Partner</b>Lease onto our operation</span></label>
                  </div>
                  <p className="err">Pick a lane to continue.</p>
                </fieldset>
                <fieldset className="step" data-step="1" hidden>
                  <legend className="step-q">Your experience</legend>
                  <div className="field seg">
                    <span className="seg-l">Class A CDL</span>
                    <label><input type="radio" name="cdl" value="yes" required /><span>Yes</span></label>
                    <label><input type="radio" name="cdl" value="no" /><span>Not yet</span></label>
                  </div>
                  <div className="field">
                    <label htmlFor="fExp">Verifiable tractor-trailer experience</label>
                    <select id="fExp" name="exp" required defaultValue="">
                      <option value="">Select</option>
                      <option>Less than 12 months</option>
                      <option>1–2 years</option>
                      <option>2–5 years</option>
                      <option>5+ years</option>
                    </select>
                  </div>
                  <p className="err">Answer both questions to continue.</p>
                </fieldset>
                <fieldset className="step" data-step="2" hidden>
                  <legend className="step-q">How do we reach you?</legend>
                  <div className="field">
                    <label htmlFor="fName">Full name</label>
                    <input id="fName" name="name" autoComplete="name" required placeholder="First and last name" />
                  </div>
                  <div className="field">
                    <label htmlFor="fPhone">Phone</label>
                    <input id="fPhone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="(513) 555-0142" />
                  </div>
                  <p className="err">Enter your name and a 10-digit phone number.</p>
                </fieldset>
                <div className="wiz-nav">
                  <button className="ghost" type="button" id="wizBack" hidden>← Back</button>
                  <button className="pill pill-lg" type="submit" id="wizNext">Continue <Arrow /></button>
                </div>
                <p className="form-status" id="formStatus" role="status" aria-live="polite" />
                <p className="fine">By submitting, you agree to our <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a> and authorize us to call you about your application.</p>
              </form>
            </div>
          </section>
        </div>
      </main>

      {/* the design's footer, linking the rest of the site (components/site/SiteFooter.tsx) */}
      <SiteFooter home />

      <LandingClient />
    </>
  );
}
