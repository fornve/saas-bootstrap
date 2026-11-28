import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup, type User } from 'firebase/auth';
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { auth, emulatorUrl } from './auth.js';
import { useLocale } from './i18n.js';
import { product } from './product.js';

export function Home({ signedIn }: { signedIn: boolean }) {
  const { locale, t } = useLocale();
  const copy = product.copy[locale];
  return <>
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow"><span></span>{copy.eyebrow}</p>
        <h1>{copy.headline}</h1>
        <p className="hero-description">{copy.description}</p>
        <Link className="button primary" to={signedIn ? '/app' : '/register'}>{signedIn ? t.openDashboard : t.startFree} <span aria-hidden="true">↗</span></Link>
      </div>
      <div className="preview" aria-label={copy.previewLabel}>
        <div className="preview-bar"><span>● ● ●</span><span>{copy.previewTitle}</span></div>
        <div className="preview-content">
          <div className="flex items-center gap-3"><img src={product.logo} alt="" width="40" height="40" /><div><strong>{copy.exampleTeam}</strong><p>{copy.exampleAccount}</p></div></div>
          {copy.previewItems.map(([title, description], index) => <div key={title} className="preview-card"><span>{String(index + 1).padStart(2, '0')}</span><div><strong>{title}</strong><p>{description}</p></div></div>)}
        </div>
      </div>
    </section>
    <div className="feature-grid">
      {copy.features.map(([title, description]) => <article className="panel" key={title}><h2>{title}</h2><p>{description}</p></article>)}
    </div>
  </>;
}

export function Login({ user, register = false }: { user: User | null | undefined; register?: boolean }) {
  const location = useLocation();
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: string } | null>(null);
  if (user) {
    const next = location.state?.next;
    return <Navigate replace to={typeof next === 'string' && /^\/(accounts\/|profile$|invitations$)/.test(next) ? next : '/app'} />;
  }
  async function login(demo: boolean) {
    setError(null);
    setBusy(true);
    try {
      if (demo && emulatorUrl) await signInWithEmailAndPassword(auth, 'demo@example.test', 'local-demo-only!');
      else await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (error) {
      const code = error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : '';
      setError({ code });
    } finally { setBusy(false); }
  }
  return <section className="panel narrow grid gap-4">
    <p className="eyebrow">{product.name}</p>
    <h1>{register ? t.signUpFree : t.signIn}</h1>
    <p>{register ? t.firstSignIn : t.useGoogle}</p>
    <button className="button primary" disabled={busy || user === undefined} onClick={() => void login(false)}>{t.continueGoogle}</button>
    {emulatorUrl && <button className="button secondary" disabled={busy || user === undefined} onClick={() => void login(true)}>{t.demoSignIn}</button>}
    {error && <p className="error" role="alert">{t.signInFailed}{error.code && ` (${error.code})`}</p>}
    <Link to={register ? '/login' : '/register'} state={location.state}>{register ? t.alreadyRegistered : t.notRegistered}</Link>
  </section>;
}

export function Privacy() {
  const { locale, t } = useLocale();
  return <article className="panel narrow grid gap-6">
    <h1>{t.privacy}</h1>
    {product.copy[locale].privacy.map(([title, text]) => <section key={title}><h2>{title}</h2><p>{text}</p></section>)}
  </article>;
}
