import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup, type User } from 'firebase/auth';
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { auth, emulatorUrl } from './auth.js';
import { privacy, product } from './product.js';

export function Home({ signedIn }: { signedIn: boolean }) {
  return <>
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow"><span></span> Twoje centrum współpracy</p>
        <h1>{product.headline}</h1>
        <p className="hero-description">{product.description}</p>
        <Link className="button primary" to={signedIn ? '/app' : '/register'}>{signedIn ? 'Otwórz panel' : 'Zacznij za darmo'} <span aria-hidden="true">↗</span></Link>
      </div>
      <div className="preview" aria-label="Podgląd produktu">
        <div className="preview-bar"><span>● ● ●</span><span>Podgląd przestrzeni roboczej</span></div>
        <div className="preview-content">
          <div className="flex items-center gap-3"><img src={product.logo} alt="" width="40" height="40" /><div><strong>Zespół projektowy</strong><p>Przykładowy account</p></div></div>
          <div className="preview-card"><span>01</span><div><strong>Ustawienia accounta</strong><p>Zarządzaj przestrzenią zespołu</p></div></div>
          <div className="preview-card"><span>02</span><div><strong>Członkowie i role</strong><p>Kontroluj dostęp do accounta</p></div></div>
          <div className="preview-card"><span>03</span><div><strong>Zaproszenia</strong><p>Dodaj kolejnych współpracowników</p></div></div>
        </div>
      </div>
    </section>
    <div className="feature-grid">
      <article className="panel"><h2>Osobne accounty</h2><p>Zmieniaj przestrzeń bez zmiany tożsamości.</p></article>
      <article className="panel"><h2>Role w zespole</h2><p>Każdy account ma własny skład i uprawnienia.</p></article>
      <article className="panel"><h2>Logowanie Google</h2><p>Rozpocznij pracę bez tworzenia dodatkowego hasła.</p></article>
    </div>
  </>;
}

export function Login({ user, register = false }: { user: User | null | undefined; register?: boolean }) {
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (user) {
    const next = location.state?.next;
    return <Navigate replace to={typeof next === 'string' && /^\/(accounts\/|profile$|invitations$)/.test(next) ? next : '/app'} />;
  }
  async function login(demo: boolean) {
    setError('');
    setBusy(true);
    try {
      if (demo && emulatorUrl) await signInWithEmailAndPassword(auth, 'demo@example.test', 'local-demo-only!');
      else await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? ` (${error.code})` : '';
      setError(`Logowanie nie powiodło się${code}. Spróbuj ponownie.`);
    } finally { setBusy(false); }
  }
  return <section className="panel narrow grid gap-4">
    <p className="eyebrow">{product.name}</p>
    <h1>{register ? 'Zarejestruj się za darmo' : 'Zaloguj się'}</h1>
    <p>{register ? 'Pierwsze logowanie utworzy Twój account.' : 'Użyj swojego konta Google, aby otworzyć panel.'}</p>
    <button className="button primary" disabled={busy || user === undefined} onClick={() => void login(false)}>Kontynuuj z Google</button>
    {emulatorUrl && <button className="button secondary" disabled={busy || user === undefined} onClick={() => void login(true)}>Wejdź jako użytkownik demo</button>}
    {error && <p className="error" role="alert">{error}</p>}
    <Link to={register ? '/login' : '/register'} state={location.state}>{register ? 'Masz już konto? Zaloguj się' : 'Nie masz konta? Zarejestruj się'}</Link>
  </section>;
}

export function Privacy() {
  return <article className="panel narrow grid gap-6">
    <h1>Polityka prywatności</h1>
    {privacy.map(section => <section key={section.title}><h2>{section.title}</h2><p>{section.text}</p></section>)}
  </article>;
}
