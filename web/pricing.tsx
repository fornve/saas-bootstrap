import { useState } from 'react';
import { useLocale } from './i18n.js';

export function Pricing() {
  const { locale, t } = useLocale();
  const copy = t.pricingCopy;
  const [yearly, setYearly] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 0 });
  const plans = [
    { name: 'Free', price: 0, description: copy.freeDescription, features: copy.freeFeatures },
    { name: 'Standard', price: 39, description: copy.standardDescription, features: copy.standardFeatures },
    { name: 'Enterprise', price: 79, description: copy.enterpriseDescription, features: copy.enterpriseFeatures },
  ];

  return <section className="pricing grid gap-6" aria-labelledby="pricing-title">
    <div className="pricing-heading grid gap-3">
      <p className="eyebrow">{t.pricing}</p>
      <h1 id="pricing-title">{copy.title}</h1>
      <p>{copy.description}</p>
      <div className="billing-toggle" role="group" aria-label={copy.billing}>
        <button className={`button ${yearly ? 'secondary' : 'primary'}`} aria-pressed={!yearly} onClick={() => setYearly(false)}>{copy.monthly}</button>
        <button className={`button ${yearly ? 'primary' : 'secondary'}`} aria-pressed={yearly} onClick={() => setYearly(true)}>{copy.yearly} <span className="badge">{copy.discount}</span></button>
      </div>
    </div>
    <p className="pricing-notice">{copy.placeholder}</p>
    <div className="pricing-grid">
      {plans.map(plan => {
        const recommended = plan.name === 'Standard';
        const monthly = plan.price * (yearly ? 0.75 : 1);
        return <article className={`panel pricing-card${recommended ? ' pricing-recommended' : ''}`} key={plan.name}>
          <div className="pricing-card-title"><h2>{plan.name}</h2>{recommended && <span className="badge">{copy.recommended}</span>}</div>
          <p>{plan.description}</p>
          <div><p className="pricing-amount">{currency.format(monthly)}</p><p>{copy.perSeat}</p></div>
          <p className="pricing-billing">{plan.price === 0 ? copy.freeBilling : yearly ? copy.annualBilling(currency.format(monthly * 12)) : copy.monthlyBilling}</p>
          <ul className="pricing-features">{plan.features.map(feature => <li key={feature}>{feature}</li>)}</ul>
          <button className={`button ${recommended ? 'primary' : 'secondary'}`} onClick={() => setSelected(plan.name)}>{copy.choose(plan.name)}</button>
        </article>;
      })}
    </div>
    <p role="status">{selected ? copy.comingSoon(selected) : ''}</p>
  </section>;
}
