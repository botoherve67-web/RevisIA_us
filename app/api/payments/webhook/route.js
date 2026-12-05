import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createHmac, timingSafeEqual } from 'node:crypto';
export const runtime = 'nodejs';
function validSignature(raw, signature, timestamp, secret) {
  if (!secret || !signature || !timestamp || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
  const a = Buffer.from(signature); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function POST(request) {
  try {
    const raw = await request.text();
    if (!validSignature(raw, request.headers.get('x-webhook-signature'), request.headers.get('x-webhook-timestamp'), process.env.ALPHAPAY_WEBHOOK_SECRET)) return NextResponse.json({ error: 'Signature invalide ou webhook expiré.' }, { status: 403 });
    const event = JSON.parse(raw); const data = event.data || {}; const metadata = data.metadata || data.meta || {};
    const descriptionOrder = String(data.description || '').match(/\[([0-9a-f-]{36})\]/i)?.[1];
    const orderId = metadata.order_id || data.order_id || data.external_reference || descriptionOrder;
    if (!orderId) return NextResponse.json({ received: true, ignored: true });
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Configuration serveur Supabase manquante.');
    const sb = createClient(url, key, { auth: { persistSession: false } });
    const { data: order, error } = await sb.from('payment_orders').select('*').eq('id', orderId).maybeSingle();
    if (error) throw error;
    if (!order || order.status === 'paid') return NextResponse.json({ received: true });
    const eventName = String(event.event || '').toLowerCase(); const status = String(data.status || '').toUpperCase();
    const success = ['transaction.success', 'payment.succeeded'].includes(eventName) || ['SUCCESS', 'PAID'].includes(status);
    const failure = ['transaction.failed', 'transaction.cancelled', 'payment.failed'].includes(eventName);
    if (!success && !failure) return NextResponse.json({ received: true, pending: true });
    if (success) {
      if (order.kind === 'subscription') {
        const starts = new Date(); const ends = new Date(starts); ends.setDate(ends.getDate() + 30);
        const { error: profileError } = await sb.from('profiles').update({ plan: order.plan, subscription_status: 'active', subscription_ends_at: ends.toISOString() }).eq('id', order.user_id);
        if (profileError) throw profileError;
        const { error: subError } = await sb.from('subscriptions').upsert({ user_id: order.user_id, plan: order.plan, status: 'active', provider: 'alphapay', provider_reference: data.id || order.id, starts_at: starts.toISOString(), ends_at: ends.toISOString() }, { onConflict: 'provider,provider_reference' });
        if (subError) throw subError;
      } else if (order.kind === 'feature') {
        const { error: entitlementError } = await sb.from('feature_entitlements').upsert({ user_id: order.user_id, feature_id: order.feature_id, payment_order_id: order.id, active: true }, { onConflict: 'user_id,feature_id' });
        if (entitlementError) throw entitlementError;
      }
      const { error: paidError } = await sb.from('payment_orders').update({ status: 'paid', paid_at: new Date().toISOString(), provider_transaction_id: data.id || null, provider_payload: event }).eq('id', order.id).eq('status', 'pending');
      if (paidError) throw paidError;
    } else await sb.from('payment_orders').update({ status: 'failed', provider_payload: event }).eq('id', order.id).eq('status', 'pending');
    return NextResponse.json({ received: true });
  } catch (error) { console.error('[payments/webhook]', error); return NextResponse.json({ error: 'Erreur de traitement du webhook.' }, { status: 500 }); }
}
