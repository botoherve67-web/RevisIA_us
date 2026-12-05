'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FEATURES, PLAN_LABELS } from '@/lib/features';
import { useSession } from '@/lib/useSession';
import { getSupabase } from '@/lib/supabase';

const categories = ['Toutes', ...new Set(FEATURES.map(item => item.category))];
export default function PricingPage() {
  const session = useSession();
  const [plan, setPlan] = useState('free');
  const [entitlements, setEntitlements] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Toutes');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!session?.user?.id) return;
    let active = true;
    Promise.all([
      getSupabase().from('profiles').select('plan,subscription_status,subscription_ends_at').eq('id', session.user.id).maybeSingle(),
      getSupabase().from('feature_entitlements').select('feature_id').eq('user_id', session.user.id).eq('active', true)
    ]).then(([profileResult, entitlementResult]) => {
      if (!active) return;
      const p = profileResult.data;
      const valid = p?.subscription_status === 'active' && (!p.subscription_ends_at || new Date(p.subscription_ends_at) > new Date());
      setPlan(valid ? (p.plan || 'free') : 'free');
      setEntitlements((entitlementResult.data || []).map(row => row.feature_id));
    });
    return () => { active = false; };
  }, [session?.user?.id]);
  const filtered = useMemo(() => FEATURES.filter(feature => (category === 'Toutes' || feature.category === category) && `${feature.name} ${feature.description}`.toLowerCase().includes(search.toLowerCase())), [category, search]);
  async function checkout(payload, key) {
    if (!session?.access_token) { setMessage('Connectez-vous avant de lancer un paiement.'); return; }
    setBusy(key); setMessage('Création sécurisée de la session AlphaPay…');
    try {
      const response = await fetch('/api/payments/create', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Paiement indisponible.');
      window.location.assign(data.checkoutUrl);
    } catch (error) { setMessage(error.message); setBusy(''); }
  }
  const subscribed = ['premium', 'school'].includes(plan);
  return <main className="shell"><header className="topbar"><Link href="/" className="back-link">← Tableau de bord</Link><span className="brand"><span className="brand-mark">R</span> RévisIA</span></header>
    <section className="page-hero"><div className="eyebrow">Offres et fonctionnalités</div><h1>Choisissez votre niveau d’accès.</h1><p>Le plan Gratuit inclut 2 imports de cours. Les exports coûtent 200 FCFA chacun. Vous pouvez aussi activer une fonctionnalité à l’unité pour 200 FCFA.</p></section>
    <div className="pricing-grid">
      <article className="pricing-card surface"><div className="eyebrow">Gratuit</div><h2>0 FCFA</h2><p>Pour découvrir RévisIA.</p><ul><li>2 imports de cours par mois</li><li>Résumé et consultation des cours</li><li>Pas de QCM</li><li>Export de cours : 200 FCFA par export</li><li>Activation individuelle : 200 FCFA par fonctionnalité</li></ul><span className="plan-tag">{plan === 'free' ? 'Votre formule actuelle' : 'Disponible'}</span></article>
      <article className="pricing-card surface featured"><div className="eyebrow">Premium</div><h2>1 000 FCFA <small>/ mois</small></h2><p>Tout RévisIA activé pendant 30 jours.</p><ul><li>Accès à toutes les 70 fonctionnalités</li><li>Imports et exports sans paiement à l’unité</li><li>QCM, examens et professeur IA</li><li>Outils avancés de révision et productivité</li></ul><button className="btn full" disabled={busy === 'premium' || plan === 'premium'} onClick={() => checkout({ kind: 'subscription', plan: 'premium' }, 'premium')}>{plan === 'premium' ? 'Formule actuelle' : busy === 'premium' ? 'Préparation…' : 'Payer 1 000 FCFA'}</button></article>
      <article className="pricing-card surface"><div className="eyebrow">Établissement</div><h2>3 500 FCFA <small>/ mois</small></h2><p>Pour écoles, centres et organismes.</p><ul><li>Toutes les fonctionnalités Premium</li><li>Fonctionnalités établissement et classe</li><li>Gestion collective des apprenants</li><li>Accès pendant 30 jours</li></ul><button className="btn full" disabled={busy === 'school' || plan === 'school'} onClick={() => checkout({ kind: 'subscription', plan: 'school' }, 'school')}>{plan === 'school' ? 'Formule actuelle' : busy === 'school' ? 'Préparation…' : 'Payer 3 500 FCFA'}</button></article>
    </div>
    {message && <p className="notice" role="status">{message}</p>}
    <section className="panel surface feature-shop"><div className="settings-section-title"><div className="eyebrow">Paiement à la carte</div><h2>Activez uniquement les fonctionnalités souhaitées</h2><p className="muted">Chaque fonctionnalité coûte 200 FCFA, avec activation après confirmation du paiement AlphaPay. Un abonnement Premium ou Établissement donne accès à tout.</p></div>
      {subscribed ? <p className="notice success">Votre abonnement {PLAN_LABELS[plan]} vous donne déjà accès à toutes les fonctionnalités.</p> : <>
        <div className="feature-filters"><input className="input" placeholder="Rechercher une fonctionnalité…" value={search} onChange={e => setSearch(e.target.value)} /><select className="input" value={category} onChange={e => setCategory(e.target.value)}>{categories.map(item => <option key={item}>{item}</option>)}</select></div>
        <div className="feature-shop-list">{filtered.map(feature => { const owned = entitlements.includes(feature.id); return <div className="feature-shop-row" key={feature.id}><div><strong>{feature.name}</strong><small>{feature.category} · {feature.description}</small></div>{owned ? <span className="plan-tag">Activée</span> : <button className="btn small" disabled={busy === `feature-${feature.id}`} onClick={() => checkout({ kind: 'feature', featureId: feature.id }, `feature-${feature.id}`)}>{busy === `feature-${feature.id}` ? '…' : 'Activer · 200 F'}</button>}</div>; })}</div>
      </>}
    </section>
    <p className="muted small-note">Paiement traité par AlphaPay. Une redirection vers leur page sécurisée est utilisée. Les droits ne sont activés qu’après réception et validation du webhook signé.</p>
  </main>;
}
