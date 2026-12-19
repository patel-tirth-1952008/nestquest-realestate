import { useId, useState } from 'react';
import { Calculator } from 'lucide-react';
import { emi, formatINR, formatPriceShort } from '../lib/format';

/** Home-loan EMI estimate: how Indian buyers actually judge affordability. */
export function EmiCalculator({ price }: { price: number }) {
  const id = useId();
  const [down, setDown] = useState(20); // % of price paid upfront
  const [rate, setRate] = useState(8.5); // % p.a.
  const [years, setYears] = useState(20);
  const loan = Math.round((price * (100 - down)) / 100);
  const monthly = emi(loan, rate, years);
  const totalInterest = monthly * years * 12 - loan;

  const row = (label: string, key: string, value: number, set: (n: number) => void, min: number, max: number, step: number, fmt: (n: number) => string) => (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <label htmlFor={`${id}-${key}`} className="text-slate-600">{label}</label>
        <span className="font-semibold text-slate-900">{fmt(value)}</span>
      </div>
      <input id={`${id}-${key}`} type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} className="mt-1.5 w-full accent-emerald-700" />
    </div>
  );

  return (
    <section className="card p-6" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="flex items-center gap-2 text-xl font-bold">
        <Calculator className="size-5 text-emerald-700" /> Home loan EMI estimate
      </h2>
      <div className="mt-5 grid gap-6 md:grid-cols-[1fr_15rem]">
        <div className="space-y-4">
          {row('Down payment', 'down', down, setDown, 10, 90, 5, (n) => `${n}% · ${formatPriceShort(Math.round((price * n) / 100))}`)}
          {row('Interest rate', 'rate', rate, setRate, 6, 14, 0.05, (n) => `${n.toFixed(2)}% p.a.`)}
          {row('Loan tenure', 'years', years, setYears, 5, 30, 1, (n) => `${n} years`)}
        </div>
        <div className="flex flex-col justify-center rounded-2xl bg-emerald-50 p-5 text-center" aria-live="polite">
          <p className="text-sm text-emerald-800">Monthly EMI</p>
          <p className="font-display text-3xl font-extrabold text-emerald-900">{formatINR(Math.round(monthly))}</p>
          <p className="mt-2 text-xs text-emerald-800">
            Loan {formatPriceShort(loan)} · Interest {formatPriceShort(Math.max(0, Math.round(totalInterest)))}
          </p>
        </div>
      </div>
      <p className="mt-4 text-xs text-slate-500">An estimate only. Your bank's rate and eligibility decide the actual EMI.</p>
    </section>
  );
}
