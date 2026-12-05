'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/lib/useSession';
export default function PaymentReturnPage() {
  const session = useSession(); const [orderId, setOrderId] = useState(null);
  useEffect(() => { setOrderId(new URLSearchParams(window.location.search).get('order')); }, []);
  const [state, setState] = useState('checking'); const [order, setOrder] = useState(null); const downloaded = useRef(false);
  useEffect(() => {
    if (!session?.access_token || !orderId) return;
    let active = true;
    const check = async () => { try { const res = await fetch(`/api/payments/status?order=${encodeURIComponent(orderId)}`, { headers: { authorization: `Bearer ${session.access_token}` } }); const payload = await res.json(); if (!res.ok) throw new Error(payload.error); if (!active) return; setOrder(payload.order); setState(payload.order.status === 'paid' ? 'paid' : payload.order.status === 'failed' ? 'failed' : 'pending'); if (payload.order.status === 'paid' && payload.order.kind === 'export' && payload.order.course_id && !downloaded.current) { downloaded.current = true; const file = await fetch(`/api/courses/${payload.order.course_id}/export?order=${payload.order.id}`, { headers: { authorization: `Bearer ${session.access_token}` } }); if (file.ok) { const blob = await file.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `revisia-cours-${payload.order.course_id}.json`; anchor.click(); URL.revokeObjectURL(url); } } } catch { if (active) setState('error'); } };
    check(); const timer = window.setInterval(check, 4000); return () => { active = false; window.clearInterval(timer); };
  }, [session?.access_token, orderId]);
  return <main className="shell"><section className="page-hero"><div className="eyebrow">Paiement AlphaPay</div><h1>{state === 'paid' ? 'Paiement confirmé' : state === 'failed' ? 'Paiement non abouti' : 'Vérification du paiement'}</h1><p>{state === 'paid' ? (order?.kind === 'export' ? 'Votre règlement a été confirmé. Le téléchargement du cours est lancé.' : 'Votre règlement a été confirmé. Vos droits sont activés.') : state === 'failed' ? 'La transaction a échoué. Vous pouvez recommencer depuis les offres.' : 'Nous attendons la confirmation sécurisée d’AlphaPay. Cette page vérifie le statut auprès de RévisIA.'}</p>{order && <p className="muted">Commande {order.id} · {order.amount} FCFA · {order.status}</p>}<div className="hero-actions"><Link className="btn" href="/workspace">Mon espace</Link><Link className="btn secondary" href="/pricing">Retour aux offres</Link></div></section></main>;
}
