import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocale } from './i18n.js';
import { product } from './product.js';

type Purpose = 'analytics' | 'marketing';
type Preferences = Record<Purpose, boolean>;
const storageKey = `${product.name}:consent:${product.consentVersion}`;
const denied: Preferences = { analytics: false, marketing: false };

// Optional integrations belong here, not in index.html or top-level imports.
// Each integration starts only with its consent and must return a stop/cleanup function.
const integrations: { purpose: Purpose; start: () => () => void }[] = [];

function load(): Preferences | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (typeof saved?.analytics === 'boolean' && typeof saved?.marketing === 'boolean') return saved;
  } catch { /* Unavailable storage or an old preference is equivalent to no consent. */ }
  return null;
}

export function useConsent() {
  const { t } = useLocale();
  const [saved, setSaved] = useState(load);
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Preferences>(denied);
  const analytics = saved?.analytics ?? false;
  const marketing = saved?.marketing ?? false;
  useEffect(() => {
    const stops = integrations.filter(integration => integration.purpose === 'analytics' && analytics).map(integration => integration.start());
    return () => stops.forEach(stop => stop());
  }, [analytics]);
  useEffect(() => {
    const stops = integrations.filter(integration => integration.purpose === 'marketing' && marketing).map(integration => integration.start());
    return () => stops.forEach(stop => stop());
  }, [marketing]);

  function store(preferences: Preferences) {
    try { localStorage.setItem(storageKey, JSON.stringify(preferences)); } catch { /* Keep the choice in memory. */ }
    setSaved(preferences);
    dialog.current?.close();
  }
  function open() {
    setDraft(saved ?? denied);
    dialog.current?.showModal();
  }
  function submit(event: FormEvent) { event.preventDefault(); store(draft); }

  return { open, ui: <>
    {!saved && <aside className="cookie-banner" aria-label={t.cookieConsent}>
      <div><strong>{t.cookieTitle}</strong><p>{t.cookieSummary}</p></div>
      <div className="flex flex-wrap gap-2">
        <button className="button secondary" onClick={open}>{t.settings}</button>
        <button className="button secondary" onClick={() => store(denied)}>{t.essentialOnly}</button>
        <button className="button primary" onClick={() => store({ analytics: true, marketing: true })}>{t.acceptAll}</button>
      </div>
    </aside>}
    <dialog ref={dialog} className="panel cookie-dialog" aria-labelledby="cookie-title">
      <form onSubmit={submit} className="grid gap-4">
        <div><h2 id="cookie-title">{t.cookieSettings}</h2><p>{t.essentialAlwaysOn}</p></div>
        <label className="check"><input type="checkbox" checked={draft.analytics} onChange={e => setDraft({ ...draft, analytics: e.target.checked })} /> {t.analytics}</label>
        <label className="check"><input type="checkbox" checked={draft.marketing} onChange={e => setDraft({ ...draft, marketing: e.target.checked })} /> {t.marketing}</label>
        <div className="flex flex-wrap gap-2">
          <button className="button secondary" type="button" onClick={() => dialog.current?.close()}>{t.cancel}</button>
          <button className="button primary">{t.saveChoice}</button>
        </div>
      </form>
    </dialog>
  </> };
}
