import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { auth } from './auth.js';
import { initialLocale, type Locale } from './locale.js';
import { messages } from './messages.js';
import { product } from './product.js';

const storageKey = `${product.name}:locale`;

function readLocale() {
  let saved = null;
  try { saved = localStorage.getItem(storageKey); } catch { /* Fall back to browser preferences. */ }
  return initialLocale(navigator.languages?.length ? navigator.languages : [navigator.language], saved);
}

const LocaleContext = createContext({ locale: 'en' as Locale, selectLocale: (_locale: Locale) => {} });

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState(readLocale);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.querySelector('meta[name="description"]')?.setAttribute('content', product.copy[locale].description);
    auth.languageCode = locale;
  }, [locale]);

  function selectLocale(locale: Locale) {
    setLocale(locale);
    try { localStorage.setItem(storageKey, locale); } catch { /* Keep the preference for this visit. */ }
  }

  return <LocaleContext.Provider value={{ locale, selectLocale }}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const context = useContext(LocaleContext);
  return { ...context, t: messages[context.locale] };
}
