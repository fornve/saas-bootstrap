import type { User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, NavLink, useLocation, useMatch, useNavigate } from 'react-router-dom';
import type { Account, Bootstrap, Invitation, Roster, Session } from '../shared/contracts.js';
import { createApi, errorText, type Api } from './api.js';
import { useLocale } from './i18n.js';

const accountPath = (id: string) => `/accounts/${id}`;
const membersPath = (id: string) => `${accountPath(id)}/members`;
const nextPath = (id: string | null) => id ? membersPath(id) : '/profile';
type Run = (action: () => Promise<void>) => void;

export function Workspace({ user }: { user: User }) {
  const { locale, t } = useLocale();
  const api = useMemo(() => createApi(user), [user]);
  const [session, setSession] = useState<Session>();
  const [showChooser, setShowChooser] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState<{ cause: unknown } | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const match = useMatch('/accounts/:accountId/*');

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    void api<Bootstrap>('/session', 'POST').then(result => {
      if (current) { setSession(result); setShowChooser(result.chooseInvitation); }
    }).catch(cause => { if (current) setError({ cause }); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [api, retry]);

  const run: Run = action => {
    setError(null);
    setBusy(true);
    void action().catch(cause => setError({ cause })).finally(() => setBusy(false));
  };
  const refresh = useCallback(async () => {
    const next = await api<Session>('/me');
    setSession(next);
    return next;
  }, [api]);

  if (loading) return <p role="status">{t.loadingDashboard}</p>;
  if (!session) return <section className="panel narrow grid gap-4">
    <h1>{t.dashboardFailed}</h1>{error && <p role="alert">{errorText(error.cause, locale)}</p>}
    <button className="button primary" onClick={() => setRetry(current => current + 1)}>{t.retry}</button>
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
      <p className="eyebrow">{t.dashboard}</p>
      <label className="field">{t.switchAccount}
        <select disabled={busy || !session.accounts.length} value={account?.id ?? ''} onChange={e => activate(e.target.value)}>
          <option value="" disabled>{t.chooseAccount}</option>
          {session.accounts.map(account => <option value={account.id} key={account.id}>{account.name} ({t.roles[account.role]})</option>)}
        </select>
      </label>
      <nav className="sidebar-nav" aria-label={t.dashboardNav}>
        <NavLink to="/profile">{t.myProfile}</NavLink>
        <NavLink to="/invitations">{t.myInvitations} ({session.invitations.length})</NavLink>
        {account && <><NavLink to={membersPath(account.id)}>{t.members}</NavLink><NavLink to={`${accountPath(account.id)}/settings`}>{t.accountSettings}</NavLink></>}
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
        <label className="field">{t.newAccount}<input name="name" maxLength={100} required placeholder={t.accountName} /></label>
        <button disabled={busy} className="button secondary">{t.createAccount}</button>
      </form>
    </aside>
    <div className="workspace-content">
      {error && <p className="error" role="alert">{errorText(error.cause, locale)}</p>}
      {location.pathname === '/profile' && <Profile key={session.user.displayName} session={session} busy={busy} save={displayName => {
        run(async () => { await api('/me', 'PATCH', { displayName }); await refresh(); });
      }} />}
      {(choosing || location.pathname === '/invitations') && <section className="panel grid gap-4">
        <div><p className="eyebrow">{t.invitations}</p><h1>{choosing ? t.chooseAccount : t.myInvitations}</h1></div>
        {choosing && <p>{t.chooseInvitation}</p>}
        {!session.invitations.length && <p>{t.noMyInvitations}</p>}
        <ul className="row-list">{session.invitations.map(invitation => <li key={invitation.id}>
          <span><strong>{invitation.accountName}</strong> <span className="badge">{t.roles[invitation.role]}</span></span>
          <button className="button primary" disabled={busy} onClick={() => accept(invitation)}>{t.join}</button>
        </li>)}</ul>
        <div className="flex flex-wrap gap-2">
          <button className="button secondary" disabled={busy} onClick={() => run(async () => { await refresh(); })}>{t.refresh}</button>
          {choosing && <button className="button secondary" onClick={() => { setShowChooser(false); navigate(nextPath(session.activeAccountId), { replace: true }); }}>{t.skip}</button>}
        </div>
      </section>}
      {match && (account ? <AccountPanel key={`${account.id}/${match.params['*']}`} account={account} page={match.params['*'] ?? ''} userId={session.user.id} api={api} busy={busy} run={run} refresh={refresh} /> :
        <section className="panel grid gap-3"><h1>{t.accountUnavailable}</h1><p>{t.chooseOtherAccount}</p><Link to={nextPath(session.activeAccountId)}>{t.openAccessible}</Link></section>)}
    </div>
  </div>;
}

function Profile({ session, busy, save }: { session: Session; busy: boolean; save: (name: string) => void }) {
  const { t } = useLocale();
  return <section className="panel grid gap-4">
    <h1>{t.myProfile}</h1>
    <p>{t.email}: {session.user.email || t.unknown} {session.user.emailVerified && <span className="badge">{t.verified}</span>}</p>
    <form className="grid gap-3" onSubmit={e => { e.preventDefault(); save(String(new FormData(e.currentTarget).get('name'))); }}>
      <label className="field">{t.displayName}<input name="name" defaultValue={session.user.displayName} maxLength={100} required /></label>
      <div><button className="button primary" disabled={busy}>{t.saveProfile}</button></div>
    </form>
  </section>;
}

function AccountPanel({ account, page, userId, api, busy, run, refresh }: {
  account: Account; page: string; userId: string; api: Api; busy: boolean; run: Run; refresh: () => Promise<Session>;
}) {
  const path = accountPath(account.id);
  const navigate = useNavigate();
  const { t } = useLocale();
  if (!page) return <Navigate replace to={membersPath(account.id)} />;
  if (page !== 'settings' && page !== 'members') return <section className="panel"><h1>{t.sectionNotFound}</h1><Link to={membersPath(account.id)}>{t.goToMembers}</Link></section>;
  const can = account.permissions;
  function rename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = new FormData(e.currentTarget).get('name');
    run(async () => { await api(path, 'PATCH', { name }); await refresh(); });
  }
  return <div className="grid gap-4">
    <section className="panel grid gap-4">
      <div><p className="eyebrow">{t.account} <span className="badge">{t.roles[account.role]}</span></p><h1>{account.name}</h1></div>
      {page === 'settings' && <>
        {can.editAccount ? <form className="grid gap-3" onSubmit={rename}>
          <label className="field">{t.accountName}<input key={account.name} name="name" defaultValue={account.name} maxLength={100} required /></label>
          <div><button className="button primary" disabled={busy}>{t.saveSettings}</button></div>
        </form> : <p>{t.ownerOnly}</p>}
        <div><button className="button danger" disabled={busy} onClick={() => {
          if (window.confirm(t.confirmLeave(account.name))) run(async () => {
            await api(`${path}/leave`, 'POST');
            navigate(nextPath((await refresh()).activeAccountId));
          });
        }}>{t.leaveAccount}</button></div>
      </>}
    </section>
    {page === 'members' && <Members {...{ account, userId, api, busy, run, refresh }} />}
  </div>;
}

function Members({ account, userId, api, busy, run, refresh }: {
  account: Account; userId: string; api: Api; busy: boolean; run: Run; refresh: () => Promise<Session>;
}) {
  const { locale, t } = useLocale();
  const [roster, setRoster] = useState<Roster>();
  const [loadError, setLoadError] = useState<{ cause: unknown } | null>(null);
  const path = accountPath(account.id);
  const can = account.permissions;
  const load = useCallback(() => api<Roster>(`${path}/members`), [api, path]);
  useEffect(() => {
    let current = true;
    void load().then(result => { if (current) setRoster(result); }).catch(cause => { if (current) setLoadError({ cause }); });
    return () => { current = false; };
  }, [load]);
  async function reload() {
    setRoster(await load());
    setLoadError(null);
    await refresh();
  }
  const mutate = (url: string, method: string, data?: object) => run(async () => { await api(`${path}${url}`, method, data); await reload(); });
  return <>
    <section className="panel grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2>{t.members}</h2><button className="button secondary" disabled={busy} onClick={() => run(reload)}>{t.refresh}</button></div>
      {loadError ? <p role="alert" className="error">{errorText(loadError.cause, locale)}</p> : !roster && <p role="status">{t.loadingMembers}</p>}
      {roster && <ul className="row-list">{roster.members.map(member => <li key={member.id}>
        <span><strong>{member.displayName}</strong>{member.id === userId && ` (${t.you})`} <span className="badge">{t.roles[member.role]}</span></span>
        {can.manageRoles.includes(member.role) && <div className="flex flex-wrap gap-2">
          <select disabled={busy} aria-label={t.memberRole(member.displayName)} value={member.role} onChange={e => mutate(`/members/${member.id}`, 'PATCH', { role: e.target.value })}>
            {can.manageRoles.map(role => <option key={role} value={role}>{t.roles[role]}</option>)}
          </select>
          {member.id !== userId && <button className="button danger" disabled={busy} onClick={() => {
            if (window.confirm(t.confirmRemove(member.displayName))) mutate(`/members/${member.id}`, 'DELETE');
          }}>{t.remove}</button>}
        </div>}
      </li>)}</ul>}
    </section>
    {can.inviteRoles.length > 0 && <section className="panel grid gap-4">
      <h2>{t.pendingInvitations}</h2>
      <form className="invite-form" onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        run(async () => { await api(`${path}/invitations`, 'POST', data); form.reset(); await reload(); });
      }}>
        <label className="field">{t.emailAddress}<input name="email" type="email" maxLength={254} required /></label>
        <label className="field">{t.role}<select name="role" defaultValue="viewer">{can.inviteRoles.map(role => <option key={role} value={role}>{t.roles[role]}</option>)}</select></label>
        <button disabled={busy} className="button primary">{t.invite}</button>
      </form>
      <p>{t.invitationNote}</p>
      {roster && (!roster.invitations.length ? <p>{t.noPendingInvitations}</p> : <ul className="row-list">{roster.invitations.map(invitation => <li key={invitation.id}>
        <span>{invitation.email} <span className="badge">{t.roles[invitation.role]}</span></span>
        {can.inviteRoles.includes(invitation.role) && <button className="button danger" disabled={busy} onClick={() => mutate(`/invitations/${invitation.id}`, 'DELETE')}>{t.revoke}</button>}
      </li>)}</ul>)}
    </section>}
  </>;
}
