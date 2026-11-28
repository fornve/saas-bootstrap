import type { User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, NavLink, useLocation, useMatch, useNavigate } from 'react-router-dom';
import type { Account, Bootstrap, Invitation, Roster, Session } from '../shared/contracts.js';
import { createApi, errorText, type Api } from './api.js';

const accountPath = (id: string) => `/accounts/${id}`;
const membersPath = (id: string) => `${accountPath(id)}/members`;
const nextPath = (id: string | null) => id ? membersPath(id) : '/profile';
type Run = (action: () => Promise<void>) => void;

export function Workspace({ user }: { user: User }) {
  const api = useMemo(() => createApi(user), [user]);
  const [session, setSession] = useState<Session>();
  const [showChooser, setShowChooser] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const match = useMatch('/accounts/:accountId/*');

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    void api<Bootstrap>('/session', 'POST').then(result => {
      if (current) { setSession(result); setShowChooser(result.chooseInvitation); }
    }).catch(error => { if (current) setError(errorText(error)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [api, retry]);

  const run: Run = action => {
    setError('');
    setBusy(true);
    void action().catch(error => setError(errorText(error))).finally(() => setBusy(false));
  };
  const refresh = useCallback(async () => {
    const next = await api<Session>('/me');
    setSession(next);
    return next;
  }, [api]);

  if (loading) return <p role="status">Wczytywanie panelu…</p>;
  if (!session) return <section className="panel narrow grid gap-4">
    <h1>Nie udało się otworzyć panelu</h1><p role="alert">{error}</p>
    <button className="button primary" onClick={() => setRetry(current => current + 1)}>Spróbuj ponownie</button>
  </section>;

  const choosing = showChooser && session.invitations.length > 1;
  if (choosing && location.pathname !== '/app') return <Navigate replace to="/app" />;
  if (location.pathname === '/app' && !choosing) return <Navigate replace to={nextPath(session.activeAccountId)} />;

  function activate(id: string) {
    run(async () => {
      await api(`${accountPath(id)}/activate`, 'POST');
      const session = await refresh();
      setShowChooser(false);
      navigate(nextPath(session.activeAccountId));
    });
  }
  function accept(invitation: Invitation) {
    run(async () => {
      const result = await api<Session>(`${accountPath(invitation.accountId)}/invitations/${invitation.id}/accept`, 'POST');
      setSession(result);
      setShowChooser(false);
      navigate(nextPath(result.activeAccountId));
    });
  }
  const account = session.accounts.find(current => current.id === match?.params.accountId);

  return <div className="workspace">
    <aside className="panel sidebar">
      <p className="eyebrow">Panel</p>
      <label className="field">Przełącz account
        <select disabled={busy || !session.accounts.length} value={account?.id ?? ''} onChange={e => activate(e.target.value)}>
          <option value="" disabled>Wybierz account</option>
          {session.accounts.map(account => <option value={account.id} key={account.id}>{account.name} ({account.role})</option>)}
        </select>
      </label>
      <nav className="sidebar-nav" aria-label="Menu panelu">
        <NavLink to="/profile">Mój profil</NavLink>
        <NavLink to="/invitations">Moje zaproszenia ({session.invitations.length})</NavLink>
        {account && <><NavLink to={membersPath(account.id)}>Członkowie</NavLink><NavLink to={`${accountPath(account.id)}/settings`}>Ustawienia accounta</NavLink></>}
      </nav>
      <form className="grid gap-2" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const name = new FormData(form).get('name');
        run(async () => {
          const { id } = await api<{ id: string }>('/accounts', 'POST', { name });
          await refresh();
          form.reset();
          setShowChooser(false);
          navigate(membersPath(id));
        });
      }}>
        <label className="field">Nowy account<input name="name" maxLength={100} required placeholder="Nazwa accounta" /></label>
        <button disabled={busy} className="button secondary">Utwórz account</button>
      </form>
    </aside>
    <div className="workspace-content">
      {error && <p className="error" role="alert">{error}</p>}
      {location.pathname === '/profile' && <Profile key={session.user.displayName} session={session} busy={busy} save={displayName => {
        run(async () => { await api('/me', 'PATCH', { displayName }); await refresh(); });
      }} />}
      {(choosing || location.pathname === '/invitations') && <section className="panel grid gap-4">
        <div><p className="eyebrow">Zaproszenia</p><h1>{choosing ? 'Wybierz account' : 'Moje zaproszenia'}</h1></div>
        {choosing && <p>Wybierz, do którego accounta chcesz dołączyć. Pozostałe zaproszenia znajdziesz w panelu.</p>}
        {!session.invitations.length && <p>Nie masz oczekujących zaproszeń.</p>}
        <ul className="row-list">{session.invitations.map(invitation => <li key={invitation.id}>
          <span><strong>{invitation.accountName}</strong> <span className="badge">{invitation.role}</span></span>
          <button className="button primary" disabled={busy} onClick={() => accept(invitation)}>Dołącz</button>
        </li>)}</ul>
        <div className="flex flex-wrap gap-2">
          <button className="button secondary" disabled={busy} onClick={() => run(async () => { await refresh(); })}>Odśwież</button>
          {choosing && <button className="button secondary" onClick={() => { setShowChooser(false); navigate(nextPath(session.activeAccountId), { replace: true }); }}>Pomiń na razie</button>}
        </div>
      </section>}
      {match && (account ? <AccountPanel key={`${account.id}/${match.params['*']}`} account={account} page={match.params['*'] ?? ''} userId={session.user.id} api={api} busy={busy} run={run} refresh={refresh} /> :
        <section className="panel grid gap-3"><h1>Brak dostępu do accounta</h1><p>Wybierz inną przestrzeń w panelu.</p><Link to={nextPath(session.activeAccountId)}>Otwórz dostępny account lub profil</Link></section>)}
    </div>
  </div>;
}

function Profile({ session, busy, save }: { session: Session; busy: boolean; save: (name: string) => void }) {
  return <section className="panel grid gap-4">
    <h1>Mój profil</h1>
    <p>E-mail: {session.user.email || 'nieznany'} {session.user.emailVerified && <span className="badge">Zweryfikowany</span>}</p>
    <form className="grid gap-3" onSubmit={e => { e.preventDefault(); save(String(new FormData(e.currentTarget).get('name'))); }}>
      <label className="field">Nazwa wyświetlana<input name="name" defaultValue={session.user.displayName} maxLength={100} required /></label>
      <div><button className="button primary" disabled={busy}>Zapisz profil</button></div>
    </form>
  </section>;
}

function AccountPanel({ account, page, userId, api, busy, run, refresh }: {
  account: Account; page: string; userId: string; api: Api; busy: boolean; run: Run; refresh: () => Promise<Session>;
}) {
  const path = accountPath(account.id);
  const navigate = useNavigate();
  if (!page) return <Navigate replace to={membersPath(account.id)} />;
  if (page !== 'settings' && page !== 'members') return <section className="panel"><h1>Nie znaleziono sekcji</h1><Link to={membersPath(account.id)}>Przejdź do członków</Link></section>;
  const can = account.permissions;
  function rename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = new FormData(e.currentTarget).get('name');
    run(async () => { await api(path, 'PATCH', { name }); await refresh(); });
  }
  return <div className="grid gap-4">
    <section className="panel grid gap-4">
      <div><p className="eyebrow">Account <span className="badge">{account.role}</span></p><h1>{account.name}</h1></div>
      {page === 'settings' && <>
        {can.editAccount ? <form className="grid gap-3" onSubmit={rename}>
          <label className="field">Nazwa accounta<input key={account.name} name="name" defaultValue={account.name} maxLength={100} required /></label>
          <div><button className="button primary" disabled={busy}>Zapisz ustawienia</button></div>
        </form> : <p>Tylko owner może zmieniać ustawienia accounta.</p>}
        <div><button className="button danger" disabled={busy} onClick={() => {
          if (window.confirm(`Opuścić account „${account.name}”?`)) run(async () => {
            await api(`${path}/leave`, 'POST');
            navigate(nextPath((await refresh()).activeAccountId));
          });
        }}>Opuść account</button></div>
      </>}
    </section>
    {page === 'members' && <Members {...{ account, userId, api, busy, run, refresh }} />}
  </div>;
}

function Members({ account, userId, api, busy, run, refresh }: {
  account: Account; userId: string; api: Api; busy: boolean; run: Run; refresh: () => Promise<Session>;
}) {
  const [roster, setRoster] = useState<Roster>();
  const [loadError, setLoadError] = useState('');
  const path = accountPath(account.id);
  const can = account.permissions;
  const load = useCallback(() => api<Roster>(`${path}/members`), [api, path]);
  useEffect(() => {
    let current = true;
    void load().then(result => { if (current) setRoster(result); }).catch(error => { if (current) setLoadError(errorText(error)); });
    return () => { current = false; };
  }, [load]);
  async function reload() {
    setRoster(await load());
    setLoadError('');
    await refresh();
  }
  const mutate = (url: string, method: string, data?: object) => run(async () => { await api(`${path}${url}`, method, data); await reload(); });
  return <>
    <section className="panel grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2>Członkowie</h2><button className="button secondary" disabled={busy} onClick={() => run(reload)}>Odśwież</button></div>
      {loadError ? <p role="alert" className="error">{loadError}</p> : !roster && <p role="status">Wczytywanie członków…</p>}
      {roster && <ul className="row-list">{roster.members.map(member => <li key={member.id}>
        <span><strong>{member.displayName}</strong>{member.id === userId && ' (Ty)'} <span className="badge">{member.role}</span></span>
        {can.manageRoles.includes(member.role) && <div className="flex flex-wrap gap-2">
          <select disabled={busy} aria-label={`Rola: ${member.displayName}`} value={member.role} onChange={e => mutate(`/members/${member.id}`, 'PATCH', { role: e.target.value })}>
            {can.manageRoles.map(role => <option key={role} value={role}>{role}</option>)}
          </select>
          {member.id !== userId && <button className="button danger" disabled={busy} onClick={() => {
            if (window.confirm(`Usunąć członka ${member.displayName}?`)) mutate(`/members/${member.id}`, 'DELETE');
          }}>Usuń</button>}
        </div>}
      </li>)}</ul>}
    </section>
    {can.inviteRoles.length > 0 && <section className="panel grid gap-4">
      <h2>Oczekujące zaproszenia</h2>
      <form className="invite-form" onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        run(async () => { await api(`${path}/invitations`, 'POST', data); form.reset(); await reload(); });
      }}>
        <label className="field">Adres e-mail<input name="email" type="email" maxLength={254} required /></label>
        <label className="field">Rola<select name="role" defaultValue="viewer">{can.inviteRoles.map(role => <option key={role}>{role}</option>)}</select></label>
        <button disabled={busy} className="button primary">Zaproś</button>
      </form>
      <p>Zaproszenie będzie widoczne po zalogowaniu zaproszonej osoby. Aplikacja nie wysyła e-maili.</p>
      {roster && (!roster.invitations.length ? <p>Brak oczekujących zaproszeń.</p> : <ul className="row-list">{roster.invitations.map(invitation => <li key={invitation.id}>
        <span>{invitation.email} <span className="badge">{invitation.role}</span></span>
        {can.inviteRoles.includes(invitation.role) && <button className="button danger" disabled={busy} onClick={() => mutate(`/invitations/${invitation.id}`, 'DELETE')}>Cofnij</button>}
      </li>)}</ul>)}
    </section>}
  </>;
}
