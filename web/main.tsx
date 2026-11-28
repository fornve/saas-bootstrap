import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { auth } from './auth.js';
import { useConsent } from './consent.js';
import { Home, Login, Privacy } from './public-pages.js';
import { product } from './product.js';
import { Workspace } from './workspace.js';
import './style.css';

document.title = product.name;
const icon = document.createElement('link');
icon.rel = 'icon';
icon.href = product.logo;
document.head.appendChild(icon);

function Protected({ user }: { user: User | null | undefined }) {
  const location = useLocation();
  if (user === undefined) return <p role="status">Sprawdzanie sesji…</p>;
  if (!user) return <Navigate replace to="/login" state={{ next: location.pathname }} />;
  return <Workspace key={user.uid} user={user} />;
}

function App() {
  const [user, setUser] = useState<User | null>();
  const [signOutError, setSignOutError] = useState(false);
  const consent = useConsent();
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return <>
    <header className="site-header">
      <div className="container header-inner">
        <Link className="brand" to="/"><img src={product.logo} alt="" width="34" height="34" />{product.name}</Link>
        <nav aria-label="Menu główne">
          {user ? <><Link to="/app">Panel</Link><button className="button secondary" onClick={() => { setSignOutError(false); void signOut(auth).catch(() => setSignOutError(true)); }}>Wyloguj</button></> :
            <><Link to="/login">Zaloguj się</Link><Link className="button primary" to="/register">Zarejestruj się</Link></>}
        </nav>
      </div>
    </header>
    <main className="container site-main">
      {signOutError && <p className="error" role="alert">Nie udało się wylogować. Spróbuj ponownie.</p>}
      <Routes>
        <Route path="/" element={<Home signedIn={Boolean(user)} />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/login" element={<Login user={user} />} />
        <Route path="/register" element={<Login user={user} register />} />
        <Route element={<Protected user={user} />}>
          <Route path="/app" />
          <Route path="/profile" />
          <Route path="/invitations" />
          <Route path="/accounts/:accountId/*" />
        </Route>
        <Route path="*" element={<section className="panel"><h1>Nie znaleziono strony</h1><Link to="/">Wróć na stronę główną</Link></section>} />
      </Routes>
    </main>
    <footer className="site-footer"><div className="container footer-inner">
      <span>© {new Date().getFullYear()} {product.name}</span>
      <nav aria-label="Stopka"><Link to="/privacy">Polityka prywatności</Link><button className="text-button" onClick={consent.open}>Ustawienia cookies</button></nav>
    </div></footer>
    {consent.ui}
  </>;
}

createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>);
