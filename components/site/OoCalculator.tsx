'use client';

import { useId, useState } from 'react';

// Owner-operator pay calculator: rate per mile × miles, and on request the fuel bill
// (miles ÷ MPG × price per gallon) taken off the total.

const RATE = { min: 2.08, max: 4, step: 0.01, value: 3.2 };
const MILES = { min: 1000, max: 6000, step: 50, value: 3000 };
const FUEL = { min: 4, max: 9, step: 0.01, value: 4.5 };
const MPG = { min: 5, max: 9, step: 0.1, value: 6.5 };

const usd = (n: number, dec = 0) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: dec, maximumFractionDigits: dec });
const num = (n: number, dec = 0) => n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });

function Slider({ label, value, set, range, show, unit }: {
  label: string;
  value: number;
  set: (v: number) => void;
  range: { min: number; max: number; step: number };
  show: (v: number) => string;
  unit?: string;
}) {
  const id = useId();
  const pct = ((value - range.min) / (range.max - range.min)) * 100;
  return (
    <div className="field calc-field">
      <div className="calc-row">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="calc-val">{show(value)}{unit && <small>{unit}</small>}</output>
      </div>
      <input
        id={id}
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        onChange={(e) => set(Number(e.target.value))}
        style={{ '--pct': `${pct}%` } as React.CSSProperties}
      />
      <div className="calc-scale" aria-hidden="true"><span>{show(range.min)}</span><span>{show(range.max)}</span></div>
    </div>
  );
}

export default function OoCalculator() {
  const [rate, setRate] = useState(RATE.value);
  const [miles, setMiles] = useState(MILES.value);
  const [withFuel, setWithFuel] = useState(false);
  const [fuel, setFuel] = useState(FUEL.value);
  const [mpg, setMpg] = useState(MPG.value);
  const fuelId = useId();

  const gross = rate * miles;
  const gallons = miles / mpg;
  const fuelCost = gallons * fuel;
  const total = withFuel ? gross - fuelCost : gross;

  return (
    <div className="calc">
      <form className="form calc-form" onSubmit={(e) => e.preventDefault()} aria-label="Owner-operator pay calculator">
        <Slider label="Rate per mile" value={rate} set={setRate} range={RATE} show={(v) => usd(v, 2)} />
        <Slider label="Miles" value={miles} set={setMiles} range={MILES} show={(v) => num(v)} unit=" mi" />

        <div className="calc-fuel" id={fuelId} hidden={!withFuel}>
          <Slider label="Fuel price per gallon" value={fuel} set={setFuel} range={FUEL} show={(v) => usd(v, 2)} />
          <Slider label="Fuel economy" value={mpg} set={setMpg} range={MPG} show={(v) => num(v, 1)} unit=" mpg" />
        </div>

        <button
          type="button"
          className={withFuel ? 'ghost calc-toggle' : 'pill calc-toggle'}
          aria-expanded={withFuel}
          aria-controls={fuelId}
          onClick={() => setWithFuel((v) => !v)}
        >
          {withFuel ? '− Remove fuel cost' : '+ Add fuel cost'}
        </button>
      </form>

      <div className="calc-out" aria-live="polite">
        <p className="rule-title">Your result</p>
        <dl className="calc-lines">
          <div><dt>Gross</dt><dd>{usd(gross)}</dd><span>{usd(rate, 2)} × {num(miles)} mi</span></div>
          {withFuel && (
            <div><dt>Fuel</dt><dd>−{usd(fuelCost)}</dd><span>{num(gallons)} gal × {usd(fuel, 2)}</span></div>
          )}
        </dl>
        <p className="calc-total-l">{withFuel ? 'Total after fuel' : 'Total'}</p>
        <p className="calc-total fire-num">{usd(total)}</p>
        {withFuel && <p className="calc-note">{usd(total / miles, 2)} per mile after fuel</p>}
        <p className="fine">An estimate for planning. Your settlement statement and written offer set the exact numbers.</p>
      </div>
    </div>
  );
}
