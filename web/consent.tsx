import { useEffect, useRef, useState, type FormEvent } from 'react';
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
    {!saved && <aside className="cookie-banner" aria-label="Zgody cookies">
      <div><strong>Decydujesz, co zapisujemy</strong><p>Niezbędne dane służą do logowania i zapamiętania ustawień. Pozostałe cele są opcjonalne.</p></div>
      <div className="flex flex-wrap gap-2">
        <button className="button secondary" onClick={open}>Ustawienia</button>
        <button className="button secondary" onClick={() => store(denied)}>Tylko niezbędne</button>
        <button className="button primary" onClick={() => store({ analytics: true, marketing: true })}>Zaakceptuj wszystkie</button>
      </div>
    </aside>}
    <dialog ref={dialog} className="panel cookie-dialog" aria-labelledby="cookie-title">
      <form onSubmit={submit} className="grid gap-4">
        <div><h2 id="cookie-title">Ustawienia cookies</h2><p>Niezbędne funkcje są zawsze aktywne.</p></div>
        <label className="check"><input type="checkbox" checked={draft.analytics} onChange={e => setDraft({ ...draft, analytics: e.target.checked })} /> Analityka</label>
        <label className="check"><input type="checkbox" checked={draft.marketing} onChange={e => setDraft({ ...draft, marketing: e.target.checked })} /> Marketing</label>
        <div className="flex flex-wrap gap-2">
          <button className="button secondary" type="button" onClick={() => dialog.current?.close()}>Anuluj</button>
          <button className="button primary">Zapisz wybór</button>
        </div>
      </form>
    </dialog>
  </> };
}
