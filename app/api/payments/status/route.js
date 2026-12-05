import { NextResponse } from 'next/server';
import { authFrom } from '@/lib/supabase';
export async function GET(request) {
  const { sb, user } = await authFrom(request);
  if (!user) return NextResponse.json({ error: 'Session invalide.' }, { status: 401 });
  const id = new URL(request.url).searchParams.get('order');
  if (!id) return NextResponse.json({ error: 'Commande manquante.' }, { status: 400 });
  const { data, error } = await sb.from('payment_orders').select('id,kind,plan,feature_id,course_id,amount,currency,status,paid_at').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Commande introuvable.' }, { status: 404 });
  return NextResponse.json({ order: data });
}
