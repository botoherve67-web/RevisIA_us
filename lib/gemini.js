function extractJson(text) {
  const cleaned = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch {}
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
  throw new Error('La réponse de Gemini ne contient pas de JSON valide. Réessayez avec une consigne plus courte.');
}

export async function gemini(parts, system, maxOutputTokens = 12000) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey) throw new Error('Clé Gemini absente. Ajoutez GEMINI_API_KEY dans .env.local.');
  if (!model || model.includes('YOUR_')) throw new Error('Modèle Gemini non configuré. Dans Google AI Studio, choisissez un modèle Flash ou Flash-Lite marqué « Free of charge », puis renseignez GEMINI_MODEL dans .env.local.');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        maxOutputTokens,
        temperature: 0.25
      }
    }),
    signal: AbortSignal.timeout(55000)
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const providerMessage = payload?.error?.message || `Erreur Gemini (${response.status}).`;
    if (response.status === 429) throw new Error('Quota ou limite de débit Gemini atteint. Consultez les limites de votre projet dans Google AI Studio et réessayez plus tard.');
    if (response.status === 403) throw new Error('Accès Gemini refusé. Vérifiez la clé API, le projet Google et la disponibilité du modèle.');
    if (response.status === 404) throw new Error('Modèle Gemini introuvable ou indisponible. Vérifiez GEMINI_MODEL dans AI Studio.');
    throw new Error(providerMessage);
  }

  const text = (payload.candidates?.[0]?.content?.parts || [])
    .map(part => part.text || '')
    .join('\n').trim();
  if (!text) {
    const reason = payload.promptFeedback?.blockReason;
    throw new Error(reason ? `La requête a été bloquée par les règles de sécurité Gemini (${reason}).` : 'Gemini a renvoyé une réponse vide.');
  }
  return extractJson(text);
}
