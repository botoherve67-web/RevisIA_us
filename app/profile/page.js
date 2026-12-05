'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';

const DEFAULTS = {
  display_name: '', phone: '', bio: '', institution: '', education_level: 'university',
  language: 'fr', theme: 'system', email_notifications: true, study_reminders: true,
  product_updates: false, profile_visibility: 'private', show_progress: false,
  weekly_goal_minutes: 300, daily_reminder_time: '18:00', compact_mode: false,
  reduce_motion: false, sound_effects: false
};

const SECTIONS = [
  ['profile', 'Profil personnel', 'Identité et informations'],
  ['preferences', 'Préférences', 'Langue, apparence et apprentissage'],
  ['notifications', 'Notifications', 'E-mails et rappels'],
  ['privacy', 'Confidentialité', 'Visibilité et données'],
  ['accessibility', 'Accessibilité', 'Confort d’utilisation'],
  ['security', 'Sécurité', 'Mot de passe et session'],
  ['account', 'Compte', 'Offre et gestion du compte']
];

export default function ProfilePage() {
  const session = useSession();
  const router = useRouter();
  const [section, setSection] = useState('profile');
  const [form, setForm] = useState(DEFAULTS);
  const [plan, setPlan] = useState('free');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    if (!session?.user?.id) return;
    let alive = true;
    getSupabase().from('profiles').select('*').eq('id', session.user.id).maybeSingle().then(({ data, error }) => {
      if (!alive) return;
      if (error) setStatus(`Chargement du profil : ${error.message}`);
      if (data) setForm(current => ({ ...current, ...Object.fromEntries(Object.keys(DEFAULTS).map(key => [key, data[key] ?? current[key]])) }));
      const subscriptionValid = data?.subscription_status === 'active' && (!data.subscription_ends_at || new Date(data.subscription_ends_at) > new Date());
      setPlan(subscriptionValid ? (data?.plan || 'free') : 'free');
      setLoading(false);
    });
    return () => { alive = false; };
  }, [session?.user?.id]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = form.theme || 'system';
    document.documentElement.dataset.compact = form.compact_mode ? 'true' : 'false';
    document.documentElement.dataset.reduceMotion = form.reduce_motion ? 'true' : 'false';
  }, [form.theme, form.compact_mode, form.reduce_motion]);

  function update(key, value) { setForm(current => ({ ...current, [key]: value })); }
  async function saveProfile(event) {
    event?.preventDefault();
    setSaving(true); setStatus('');
    const payload = Object.fromEntries(Object.keys(DEFAULTS).map(key => [key, form[key]]));
    const { error } = await getSupabase().from('profiles').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', session.user.id);
    setSaving(false);
    setStatus(error ? `Enregistrement impossible : ${error.message}` : 'Paramètres enregistrés.');
  }
  async function changePassword(event) {
    event.preventDefault(); setStatus('');
    if (password.length < 8) return setStatus('Le mot de passe doit contenir au moins 8 caractères.');
    if (password !== confirmPassword) return setStatus('Les deux mots de passe ne correspondent pas.');
    const { error } = await getSupabase().auth.updateUser({ password });
    if (error) return setStatus(error.message);
    setPassword(''); setConfirmPassword(''); setStatus('Mot de passe mis à jour.');
  }
  async function exportData() {
    setStatus('Préparation de votre export…');
    const sb = getSupabase();
    const tables = ['profiles', 'courses', 'attempts', 'study_notes', 'study_tasks', 'study_schedules'];
    const results = await Promise.all(tables.map(async table => {
      const column = table === 'profiles' ? 'id' : 'user_id';
      const { data, error } = await sb.from(table).select('*').eq(column, session.user.id);
      return [table, error ? { error: error.message } : data || []];
    }));
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), account: session.user.email, data: Object.fromEntries(results) }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `revisia-donnees-${new Date().toISOString().slice(0, 10)}.json`; anchor.click(); URL.revokeObjectURL(url);
    setStatus('Export téléchargé.');
  }
  async function signOut() { await getSupabase().auth.signOut(); router.replace('/'); }

  if (session === undefined || loading) return <div className="loading">Chargement de votre profil…</div>;
  if (!session) return <main className="shell"><p>Connectez-vous pour gérer votre profil.</p><Link className="btn" href="/">Connexion</Link></main>;

  const email = session.user.email || 'Adresse non disponible';
  const initials = (form.display_name || email).split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('');
  return <main className="shell workspace-shell profile-shell">
    <header className="topbar"><Link href="/" className="brand"><span className="brand-mark">R</span>RévisIA</Link><div className="top-actions"><Link href="/workspace" className="btn secondary small">Mon espace</Link><Link href="/pricing" className="btn small">Offres</Link></div></header>
    <div className="profile-intro"><div><div className="eyebrow">Compte et personnalisation</div><h1>Profil et paramètres</h1><p className="muted">Gérez votre identité, vos préférences, votre confidentialité et la sécurité de votre compte.</p></div><div className="profile-identity"><span className="avatar">{initials || 'R'}</span><div><strong>{form.display_name || 'Votre profil'}</strong><small>{email}</small></div></div></div>
    {status && <p className={`notice ${/enregistrés|mis à jour|téléchargé/.test(status) ? 'success' : ''}`} role="status">{status}</p>}
    <div className="profile-layout">
      <aside className="surface profile-nav"><div className="eyebrow">Paramètres du compte</div>{SECTIONS.map(([id, label, hint]) => <button key={id} onClick={() => { setSection(id); setStatus(''); }} className={`profile-nav-item ${section === id ? 'active' : ''}`}><strong>{label}</strong><small>{hint}</small></button>)}</aside>
      <section className="surface profile-content">
        {section === 'profile' && <form onSubmit={saveProfile}><SectionTitle title="Profil personnel" subtitle="Ces informations permettent de personnaliser votre expérience RévisIA." />
          <div className="profile-form-grid"><Field label="Nom complet"><input className="input" value={form.display_name} onChange={e => update('display_name', e.target.value)} maxLength={100} placeholder="Votre nom complet" /></Field>
          <Field label="Adresse e-mail"><input className="input" value={email} disabled /><small className="muted">L’adresse e-mail est gérée par l’authentification.</small></Field>
          <Field label="Téléphone"><input className="input" value={form.phone} onChange={e => update('phone', e.target.value)} placeholder="+228 …" maxLength={30} /></Field>
          <Field label="Établissement"><input className="input" value={form.institution} onChange={e => update('institution', e.target.value)} placeholder="École, université ou organisme" maxLength={140} /></Field>
          <Field label="Niveau d’études"><select className="input" value={form.education_level} onChange={e => update('education_level', e.target.value)}><option value="secondary">Secondaire</option><option value="high_school">Lycée</option><option value="university">Université / supérieur</option><option value="professional">Formation professionnelle</option><option value="teacher">Enseignant / formateur</option><option value="other">Autre</option></select></Field>
          <Field label="Présentation"><textarea className="input textarea" rows={4} value={form.bio} onChange={e => update('bio', e.target.value)} maxLength={500} placeholder="Quelques mots sur votre parcours et vos objectifs…" /></Field></div>
          <SaveButton saving={saving} /></form>}
        {section === 'preferences' && <form onSubmit={saveProfile}><SectionTitle title="Préférences générales" subtitle="Adaptez la plateforme à votre langue, votre rythme et votre environnement." />
          <div className="profile-form-grid"><Field label="Langue de l’interface"><select className="input" value={form.language} onChange={e => update('language', e.target.value)}><option value="fr">Français</option><option value="en">English</option></select></Field>
          <Field label="Apparence"><select className="input" value={form.theme} onChange={e => update('theme', e.target.value)}><option value="system">Automatique (appareil)</option><option value="light">Clair</option><option value="dark">Sombre</option></select></Field>
          <Field label="Objectif hebdomadaire"><select className="input" value={form.weekly_goal_minutes} onChange={e => update('weekly_goal_minutes', Number(e.target.value))}><option value="120">2 heures / semaine</option><option value="300">5 heures / semaine</option><option value="600">10 heures / semaine</option><option value="900">15 heures / semaine</option><option value="1200">20 heures / semaine</option></select></Field>
          <Field label="Heure du rappel quotidien"><input className="input" type="time" value={form.daily_reminder_time} onChange={e => update('daily_reminder_time', e.target.value)} /></Field></div>
          <Toggle label="Mode compact" description="Réduit les espacements pour afficher davantage de contenu." checked={form.compact_mode} onChange={v => update('compact_mode', v)} />
          <SaveButton saving={saving} /></form>}
        {section === 'notifications' && <form onSubmit={saveProfile}><SectionTitle title="Notifications" subtitle="Choisissez les communications que vous souhaitez recevoir." />
          <Toggle label="Notifications par e-mail" description="Recevoir les informations importantes liées à votre compte." checked={form.email_notifications} onChange={v => update('email_notifications', v)} />
          <Toggle label="Rappels de révision" description="Recevoir des rappels pour vos séances et objectifs d’apprentissage." checked={form.study_reminders} onChange={v => update('study_reminders', v)} />
          <Toggle label="Actualités et nouveautés" description="Recevoir les annonces produit, conseils et nouvelles fonctionnalités." checked={form.product_updates} onChange={v => update('product_updates', v)} />
          <SaveButton saving={saving} /></form>}
        {section === 'privacy' && <form onSubmit={saveProfile}><SectionTitle title="Confidentialité et données" subtitle="Contrôlez les informations visibles et récupérez une copie de vos données." />
          <Field label="Visibilité du profil"><select className="input" value={form.profile_visibility} onChange={e => update('profile_visibility', e.target.value)}><option value="private">Privé — moi uniquement</option><option value="members">Membres connectés</option><option value="public">Public</option></select></Field>
          <Toggle label="Afficher mes progrès" description="Autoriser l’affichage de vos statistiques dans les espaces collaboratifs compatibles." checked={form.show_progress} onChange={v => update('show_progress', v)} />
          <div className="settings-action"><div><strong>Exporter mes données</strong><p className="muted">Télécharger une copie JSON de votre profil, cours, notes, objectifs et résultats.</p></div><button type="button" className="btn secondary" onClick={exportData}>Exporter</button></div>
          <p className="muted small-note">La visibilité est enregistrée comme préférence. Les espaces publics et le partage communautaire ne sont pas encore activés dans cette version.</p>
          <SaveButton saving={saving} /></form>}
        {section === 'accessibility' && <form onSubmit={saveProfile}><SectionTitle title="Accessibilité et confort" subtitle="Ajustez certains comportements visuels de l’application." />
          <Toggle label="Réduire les animations" description="Limiter les transitions et animations de l’interface." checked={form.reduce_motion} onChange={v => update('reduce_motion', v)} />
          <Toggle label="Effets sonores" description="Préférence pour les sons d’interface lorsqu’ils seront disponibles." checked={form.sound_effects} onChange={v => update('sound_effects', v)} />
          <SaveButton saving={saving} /></form>}
        {section === 'security' && <><SectionTitle title="Sécurité du compte" subtitle="Modifiez votre mot de passe et contrôlez votre session." />
          <div className="security-summary"><span className="security-icon">✓</span><div><strong>Connexion sécurisée</strong><p className="muted">Authentification gérée par Supabase Auth. E-mail du compte : {email}</p></div></div>
          <form onSubmit={changePassword}><Field label="Nouveau mot de passe"><input className="input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} required /></Field><Field label="Confirmer le nouveau mot de passe"><input className="input" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required /></Field><button className="btn">Mettre à jour le mot de passe</button></form>
          <div className="settings-action"><div><strong>Déconnexion</strong><p className="muted">Fermer cette session sur cet appareil.</p></div><button className="btn secondary" onClick={signOut}>Se déconnecter</button></div></>}
        {section === 'account' && <><SectionTitle title="Compte et abonnement" subtitle="Consultez votre formule actuelle et les actions liées à votre compte." />
          <div className="account-plan"><div><small className="muted">Votre formule actuelle</small><h2>{plan === 'school' ? 'Établissement' : plan === 'premium' ? 'Premium' : 'Freemium'}</h2><p className="muted">Les droits Premium sont activés uniquement après validation côté serveur.</p></div><Link href="/pricing" className="btn">Gérer mon offre</Link></div>
          <div className="settings-action"><div><strong>Identifiant du compte</strong><p className="muted">{session.user.id}</p></div><button className="btn secondary" onClick={() => navigator.clipboard?.writeText(session.user.id)}>Copier</button></div>
          <div className="danger-zone"><strong>Suppression du compte</strong><p className="muted">La suppression définitive doit être confirmée et exécutée par un processus serveur sécurisé. Elle n’est pas proposée depuis cette interface afin d’éviter une perte accidentelle de données.</p></div>
        </>}
      </section>
    </div>
  </main>;
}

function SectionTitle({ title, subtitle }) { return <div className="settings-section-title"><h2>{title}</h2><p className="muted">{subtitle}</p></div>; }
function Field({ label, children }) { return <label className="field"><span>{label}</span>{children}</label>; }
function Toggle({ label, description, checked, onChange }) { return <label className="setting-toggle"><span><strong>{label}</strong><small>{description}</small></span><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} /></label>; }
function SaveButton({ saving }) { return <div className="settings-save"><button className="btn" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer les modifications'}</button></div>; }
