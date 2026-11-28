import { useEffect, useRef } from 'react';
import { useLocale } from './i18n.js';
import { isLocale, localeLabels, type Locale } from './locale.js';

const flags: Record<Locale, string> = { en: '/flags/gb.svg', pl: '/flags/pl.svg' };

function LanguageLabel({ locale }: { locale: Locale }) {
  return <>
    <img className="language-flag" src={flags[locale]} alt="" width="20" height="12" />
    <span lang={locale}>{localeLabels[locale]}</span>
  </>;
}

export function LanguageSwitcher() {
  const { locale, selectLocale, t } = useLocale();
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (details.current?.open && event.target instanceof Node && !details.current.contains(event.target)) {
        details.current.open = false;
      }
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);

  return <details ref={details} className="language-switcher" onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
  }} onKeyDown={event => {
    if (event.key === 'Escape' && event.currentTarget.open) {
      event.preventDefault();
      event.currentTarget.open = false;
      summary.current?.focus();
    }
  }}>
    <summary ref={summary} className="button secondary language-trigger">
      <span className="sr-only">{t.language}: </span>
      <LanguageLabel locale={locale} />
      <svg className="language-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </summary>
    <ul className="language-options">
      {Object.keys(localeLabels).filter(isLocale).map(code => <li key={code}>
        <button type="button" aria-pressed={code === locale} onClick={() => {
          selectLocale(code);
          if (details.current) details.current.open = false;
          summary.current?.focus();
        }}><LanguageLabel locale={code} /></button>
      </li>)}
    </ul>
  </details>;
}
