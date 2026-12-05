import { NextResponse } from 'next/server';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { authFrom } from '@/lib/supabase';
import { gemini } from '@/lib/gemini';

export const runtime = 'nodejs';
export const maxDuration = 60;

const SYSTEM_PROMPT = `Tu es un assistant pédagogique rigoureux. Analyse uniquement le contenu du cours transmis et réponds avec un JSON valide, sans Markdown autour.
Structure obligatoire :
{
 "title": "Titre court du cours",
 "summary": "Résumé structuré en texte simple avec titres Markdown et listes",
 "qa": [{"q":"Question","a":"Réponse"}],
 "flashcards": [{"front":"Recto","back":"Verso"}],
 "questions": [{"type":"mcq|tf|short","q":"Question","options":["option 1","option 2","option 3","option 4"],"answer":"Réponse exacte","explanation":"Explication pédagogique"}]
}
Produis 10 à 15 questions-réponses, 10 à 20 flashcards et 15 à 25 questions variées (QCM, vrai/faux, réponse courte). Les QCM ont exactement quatre options. Pour vrai/faux, la réponse est exactement "Vrai" ou "Faux". N'invente pas de faits absents du document. Si le document est incomplet, signale-le dans le résumé. Rédige dans la langue dominante du cours.`;

function xmlText(xml) {
  return xml
    .replace(/<a:br\s*\/>/g, '\n')
    .replace(/<\/a:p>/g, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n');
}

async function extractPptx(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const names = Object.keys(zip.files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  names.sort((a, b) => Number(a.match(/slide(\d+)/)[1]) - Number(b.match(/slide(\d+)/)[1]));
  if (!names.length) throw new Error('Aucune diapositive lisible trouvée dans ce PowerPoint.');
  const parts = await Promise.all(names.map(async (name, index) => {
    const xml = await zip.file(name).async('string');
    return `Diapositive ${index + 1}\n${xmlText(xml)}`;
  }));
  return parts.join('\n\n');
}

export async function POST(request) {
  try {
    const { sb, user } = await authFrom(request);
    if (!user) return NextResponse.json({ error: 'Votre session a expiré. Reconnectez-vous.' }, { status: 401 });

    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Aucun fichier reçu.' }, { status: 400 });
    }

    const maxBytes = (Number(process.env.MAX_UPLOAD_MB) || 4) * 1024 * 1024;
    if (file.size <= 0 || file.size > maxBytes) {
      return NextResponse.json({ error: `Le fichier doit peser entre 1 octet et ${Math.round(maxBytes / 1024 / 1024)} Mo.` }, { status: 413 });
    }

    const since = new Date();
    since.setDate(1);
    since.setHours(0, 0, 0, 0);
    const { count, error: countError } = await sb.from('courses')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', since.toISOString());
    if (countError) throw countError;
    const { data: profile } = await sb.from('profiles').select('plan,subscription_status,subscription_ends_at').eq('id', user.id).maybeSingle();
    const subscriptionValid = profile?.subscription_status === 'active' && (!profile?.subscription_ends_at || new Date(profile.subscription_ends_at) > new Date());
    const activePlan = subscriptionValid ? (profile?.plan || 'free') : 'free';
    const freeLimit = 2;
    const monthlyLimit = activePlan === 'premium' || activePlan === 'school' ? Number.MAX_SAFE_INTEGER : freeLimit;
    if ((count || 0) >= monthlyLimit) {
      return NextResponse.json({ error: activePlan === 'free'
        ? `Votre quota Gratuit de ${freeLimit} imports par mois est atteint. Passez à Premium ou achetez des fonctionnalités à l’unité.`
        : `Votre quota mensuel de ${monthlyLimit} imports est atteint.` }, { status: 402 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const filename = String(file.name || 'document').toLowerCase();
    const mime = String(file.type || '');
    let content;

    if (filename.endsWith('.pdf') && mime === 'application/pdf') {
      content = [{ inline_data: { mime_type: 'application/pdf', data: buffer.toString('base64') } }];
    } else if (filename.endsWith('.docx')) {
      const result = await mammoth.extractRawText({ buffer });
      if (!result.value.trim()) throw new Error('Aucun texte exploitable dans ce document Word.');
      content = [{ text: result.value.slice(0, 180000) }];
    } else if (filename.endsWith('.pptx')) {
      const text = await extractPptx(buffer);
      if (!text.trim()) throw new Error('Aucun texte exploitable dans ce PowerPoint.');
      content = [{ text: text.slice(0, 180000) }];
    } else if (['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mime)) {
      content = [{ inline_data: { mime_type: mime, data: buffer.toString('base64') } }];
    } else {
      return NextResponse.json({ error: 'Format non pris en charge. Formats acceptés : PDF, DOCX, PPTX, JPG, PNG, GIF et WEBP.' }, { status: 415 });
    }

    content.push({ text: 'Analyse ce support de cours et génère les données pédagogiques demandées.' });
    const generated = await gemini(content, SYSTEM_PROMPT, 12000);
    if (!generated.summary || !Array.isArray(generated.questions) || !generated.questions.length) {
      throw new Error('Le contenu généré est incomplet. Réessayez avec un document plus lisible.');
    }

    const safeTitle = String(generated.title || file.name).slice(0, 180);
    const { data, error } = await sb.from('courses')
      .insert({ user_id: user.id, title: safeTitle, content: generated })
      .select('id')
      .single();
    if (error) throw error;

    return NextResponse.json({ id: data.id }, { status: 201 });
  } catch (error) {
    console.error('[generate]', error);
    return NextResponse.json({ error: error.message || 'Une erreur est survenue pendant l’analyse.' }, { status: 500 });
  }
}
