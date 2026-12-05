'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';

const PLANS = { free: 'Freemium', premium: 'Premium', school: 'Établissement' };
const STATUS = { open: 'Ouvert', in_progress: 'En cours', closed: 'Clos' };
const STATS = [
  ['users', 'Utilisateurs'], ['premium', 'Premium'], ['school', 'Établissements'], ['courses', 'Cours importés'],
  ['attempts', 'Quiz et tests'], ['ai_30d', 'Appels IA (30 j)'], ['open_tickets', 'Tickets ouverts'], ['revenue_xof', 'Revenus (XOF)']
];
const fmt = d => new Date(d).toLocaleDateString('fr-FR');

export default function AdminPage() {
  const session = useSession();
  const uid = session?.user?.id;
  const [allowed, setAllowed] = useState(null);
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState({});
  const [users, setUsers] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async (q = '') => {
    const sb = getSupabase();
    const s = await sb.rpc('admin_stats');
    if (s.error) { setAllowed(false); return; }
    setAllowed(true);
    setStats(s.data || {});
    const [u, t] = await Promise.all([sb.rpc('admin_users', { p_search: q, p_limit: 100 }), sb.rpc('admin_tickets')]);
    if (u.error || t.error) setMsg((u.error || t.error).message);
    setUsers(u.data || []);
    setTickets(t.data || []);
  }, []);

  useEffect(() => { if (uid) load(); }, [uid, load]);

  async function changePlan(id, plan) {
    const { error } = await getSupabase().rpc('admin_set_plan', { p_user: id, p_plan: plan, p_days: 30 });
    if (error) return setMsg(error.message);
    setUsers(users.map(u => (u.id === id ? { ...u, plan } : u)));
    setMsg(plan === 'free' ? 'Utilisateur repassé en Freemium.' : 'Offre activée pour 30 jours.');
  }

  async function changeTicket(id, status) {
    const { error } = await getSupabase().rpc('admin_set_ticket', { p_id: id, p_status: status });
    if (error) return setMsg(error.message);
    setTickets(tickets.map(t => (t.id === id ? { ...t, status } : t)));
  }

  if (session === undefined || (session && allowed === null)) return <div className="loading">Chargement…</div>;
  if (!session) return <main className="shell"><p>Connectez-vous pour continuer.</p><Link className="btn" href="/">Connexion</Link></main>;
  if (!allowed) {
    return (
      <main className="shell">
        <section className="surface panel">
          <h2>Accès réservé</h2>
          <p className="muted">Ce compte n’est pas administrateur, ou le fichier supabase/admin.sql n’a pas encore été exécuté.</p>
          <Link className="btn" href="/">Retour</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <header className="topbar">
        <Link href="/" className="brand"><span className="brand-mark">R</span>RévisIA</Link>
        <div className="top-actions"><span className="plan-pill">Administration</span></div>
      </header>
      <h1>Administration</h1>
      <nav className="tabs" aria-label="Sections d’administration">
        {[['overview', 'Aperçu'], ['users', 'Utilisateurs'], ['tickets', `Tickets (${stats.open_tickets || 0})`]].map(([id, label]) => (
          <button key={id} className={`tab${tab === id ? ' active' : ''}`} onClick={() => { setTab(id); setMsg(''); }}>{label}</button>
        ))}
      </nav>
      {msg && <p className="notice success" role="status">{msg}</p>}

      {tab === 'overview' && (
        <div className="metric-grid">
          {STATS.map(([key, label]) => (
            <article className="surface metric" key={key}><span>{label}</span><strong>{Number(stats[key] || 0).toLocaleString('fr-FR')}</strong></article>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <section className="surface panel">
          <form className="admin-search" onSubmit={e => { e.preventDefault(); load(search.trim()); }}>
            <input className="input" type="search" placeholder="Rechercher par e-mail ou nom" value={search} onChange={e => setSearch(e.target.value)} />
            <button className="btn">Chercher</button>
          </form>
          {users.map(u => (
            <div className="admin-row" key={u.id}>
              <div>
                <strong>{u.display_name || u.email}</strong>
                <small className="muted">{u.email} · {u.course_count} cours · inscrit le {fmt(u.created_at)}{u.is_admin ? ' · admin' : ''}</small>
              </div>
              <select className="input" value={u.plan || 'free'} onChange={e => changePlan(u.id, e.target.value)} aria-label={`Offre de ${u.email}`}>
                {Object.entries(PLANS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          ))}
          {!users.length && <p className="muted">Aucun utilisateur trouvé.</p>}
        </section>
      )}

      {tab === 'tickets' && (
        <section className="surface panel">
          {tickets.map(t => (
            <div className="admin-row" key={t.id}>
              <div>
                <strong>{t.subject}</strong>
                <small className="muted">{t.email} · {fmt(t.created_at)}</small>
                <p>{t.message}</p>
              </div>
              <select className="input" value={t.status} onChange={e => changeTicket(t.id, e.target.value)} aria-label="Statut du ticket">
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          ))}
          {!tickets.length && <p className="muted">Aucun ticket.</p>}
        </section>
      )}
    </main>
  );
}
