'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { getSupabase } from '@/lib/supabase';
import { FEATURES, PLAN_LABELS } from '@/lib/features';
import { useSession } from '@/lib/useSession';

export default function FeaturesPage() {
  const session = useSession();
  const [category, setCategory] = useState('Toutes');
  const [search, setSearch] = useState('');
  const [plan, setPlan] = useState('free');
  const [featureIds, setFeatureIds] = useState([]);
  useEffect(() => { if (session?.user?.id) Promise.all([getSupabase().from('profiles').select('plan,subscription_status,subscription_ends_at').eq('id', session.user.id).maybeSingle(), getSupabase().from('feature_entitlements').select('feature_id').eq('user_id', session.user.id).eq('active', true)]).then(([p, f]) => { const valid = p.data?.subscription_status === 'active' && (!p.data.subscription_ends_at || new Date(p.data.subscription_ends_at) > new Date()); setPlan(valid ? (p.data?.plan || 'free') : 'free'); setFeatureIds((f.data || []).map(row => row.feature_id)); }); }, [session?.user?.id]);
  const categories = ['Toutes', ...new Set(FEATURES.map(item => item.category))];
  const visible = useMemo(() => FEATURES.filter(item => (category === 'Toutes' || item.category === category) && `${item.name} ${item.description}`.toLowerCase().includes(search.toLowerCase())), [category, search]);
  return <main className="shell">
    <header className="topbar"><Link href="/" className="back-link">← Tableau de bord</Link><span className="plan-pill">Votre offre : {PLAN_LABELS[plan] || 'Freemium'}</span></header>
    <section className="page-hero"><div className="eyebrow">Centre des fonctionnalités</div><h1>Tout pour apprendre plus efficacement.</h1><p>Découvrez les outils de RévisIA. La majorité des outils avancés sont réservés à Premium ou aux établissements.</p><Link className="btn" href="/pricing">Découvrir Premium</Link></section>
    <div className="feature-tools"><input className="input" placeholder="Rechercher une fonctionnalité…" value={search} onChange={e => setSearch(e.target.value)} /><select className="input" value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option key={c}>{c}</option>)}</select></div>
    <div className="feature-grid">{visible.map(item => {
      const unlocked = featureIds.includes(item.id) || item.plan === 'free' || (item.plan === 'premium' && ['premium','school'].includes(plan)) || (item.plan === 'school' && plan === 'school');
      return <article className={`feature-card surface ${unlocked ? '' : 'locked'}`} key={item.id}><div className="feature-card-top"><span className="eyebrow">{item.category}</span><span className={`plan-tag ${item.plan}`}>{PLAN_LABELS[item.plan]}</span></div><h3>{item.name}</h3><p>{item.description}</p><div className="feature-card-bottom">{unlocked ? <span className={item.available ? 'available' : 'muted'}>{item.available ? 'Disponible maintenant' : 'En développement'}</span> : <Link href="/pricing" className="unlock-link">{featureIds.includes(item.id) ? 'Activée' : 'Activer · 200 FCFA'} →</Link>}</div></article>;
    })}</div>
    <p className="muted small-note">Le statut « Disponible maintenant » identifie les fonctions présentes dans cette version. « En développement » désigne une fonctionnalité planifiée, même si votre offre la prévoit. L’abonnement ne débloque pas un module qui n’a pas encore été livré.</p>
  </main>;
}
