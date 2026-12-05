import { NextResponse } from 'next/server';
import { authFrom } from '@/lib/supabase';
export async function GET(request, { params }) {
  const { sb, user } = await authFrom(request);
  if (!user) return NextResponse.json({ error: 'Session invalide.' }, { status: 401 });
  const { id } = await params; const orderId = new URL(request.url).searchParams.get('order');
  const { data: profile } = await sb.from('profiles').select('plan,subscription_status').eq('id', user.id).maybeSingle();
  const subscribed = ['premium', 'school'].includes(profile?.plan) && profile?.subscription_status === 'active';
  if (!subscribed) {
    if (!orderId) return NextResponse.json({ error: 'L’export coûte 200 FCFA avec le plan Gratuit.' }, { status: 402 });
    const { data: order } = await sb.from('payment_orders').select('id').eq('id', orderId).eq('user_id', user.id).eq('course_id', id).eq('kind', 'export').eq('status', 'paid').maybeSingle();
    if (!order) return NextResponse.json({ error: 'Paiement de cet export non confirmé.' }, { status: 402 });
  }
  const { data: course, error } = await sb.from('courses').select('id,title,content,created_at').eq('id', id).eq('user_id', user.id).single();
  if (error || !course) return NextResponse.json({ error: 'Cours introuvable.' }, { status: 404 });
  return new Response(JSON.stringify(course, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="revisia-cours-${id}.json"` } });
}
