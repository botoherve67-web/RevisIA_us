 'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';

const shuffle = items => [...items].sort(() => Math.random() - 0.5);

function Summary({ text = '' }) {
  const lines = String(text).split('\n');
  return (
    <div className="content-card surface">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={index} style={{ height: 8 }} />;
        if (trimmed.startsWith('#')) return <h3 key={index}>{trimmed.replace(/^#+\s*/, '')}</h3>;
        if (trimmed.startsWith('- ')) return <ul key={index}><li>{trimmed.slice(2)}</li></ul>;
        return <p key={index}>{trimmed}</p>;
      })}
    </div>
  );
}

function Flashcards({ cards = [] }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  if (!cards.length) return <div className="surface empty">Aucune flashcard disponible pour ce cours.</div>;
  const card = cards[index];
  const move = direction => {
    setFlipped(false);
    setIndex(current => (current + direction + cards.length) % cards.length);
  };
  return (
    <section>
      <div className="surface flashcard" role="button" tabIndex={0}
        aria-label="Retourner la carte de mémorisation"
        onClick={() => setFlipped(value => !value)}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') setFlipped(value => !value); }}>
        <div>
          <div className="eyebrow">{flipped ? 'Réponse' : 'À mémoriser'}</div>
          <div style={{ marginTop: 12 }}>{flipped ? card.back : card.front}</div>
        </div>
      </div>
      <div className="flash-actions">
        <button className="btn secondary" onClick={() => move(-1)}>← Précédente</button>
        <span>{index + 1} / {cards.length}</span>
        <button className="btn" onClick={() => move(1)}>Suivante →</button>
      </div>
      <p className="muted" style={{ textAlign: 'center' }}>Touchez la carte pour afficher la réponse.</p>
    </section>
  );
}

function Practice({ course, mode, token, onRestart }) {
  const sourceQuestions = Array.isArray(course.content?.questions) ? course.content.questions : [];
  const questions = useMemo(() => shuffle(sourceQuestions).slice(0, mode === 'test' ? 20 : 10), [sourceQuestions, mode]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [results, setResults] = useState({});
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(questions.length * 60);
  const finishStarted = useRef(false);
  const finishRef = useRef(null);

  async function grade(question, answer) {
    if (question.type !== 'short') {
      const correct = String(answer).trim().toLocaleLowerCase() === String(question.answer).trim().toLocaleLowerCase();
      return { score: correct ? 1 : 0, feedback: question.explanation || (correct ? 'Bonne réponse.' : `Réponse attendue : ${question.answer}`) };
    }
    const response = await fetch('/api/grade', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token || ''}` },
      body: JSON.stringify({ question: question.q, reference: question.answer, answer })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'La correction automatique est indisponible.');
    return { score: payload.score ?? 0, feedback: `${payload.feedback || ''} Réponse attendue : ${question.answer}` };
  }

  async function finish(existingResults = results) {
    if (finishStarted.current || done) return;
    finishStarted.current = true;
    setBusy(true);
    setError('');
    try {
      const finalResults = { ...existingResults };
      for (let i = 0; i < questions.length; i += 1) {
        if (!finalResults[i]) {
          finalResults[i] = await grade(questions[i], answers[i] || '');
        }
      }
      setResults(finalResults);
      const totalScore = Object.values(finalResults).reduce((sum, result) => sum + Number(result.score || 0), 0);
      const { error: saveError } = await getSupabase().from('attempts').insert({
        course_id: course.id,
        mode,
        score: totalScore,
        total: questions.length
      });
      if (saveError) throw saveError;
      setDone(true);
    } catch (finishError) {
      setError(finishError.message || 'Impossible de terminer cette évaluation.');
      finishStarted.current = false;
    } finally {
      setBusy(false);
    }
  }

  finishRef.current = finish;

  const isTimeRunning = secondsLeft > 0;

  useEffect(() => {
    if (mode !== 'test' || done || !isTimeRunning) return undefined;
    const timer = window.setInterval(() => {
      setSecondsLeft(current => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, done, isTimeRunning]);

  useEffect(() => {
    if (mode === 'test' && secondsLeft === 0 && !done && !finishStarted.current) {
      finishRef.current?.();
    }
  }, [secondsLeft, mode, done]);

  if (!questions.length) return <div className="surface empty">Aucune question n’a été générée pour ce cours.</div>;

  if (done) {
    const score = Object.values(results).reduce((sum, result) => sum + Number(result.score || 0), 0);
    const percentage = Math.round((score / questions.length) * 100);
    return (
      <section>
        <div className="surface content-card">
          <div className="eyebrow">Résultat de votre session</div>
          <div className="score">{score} / {questions.length}</div>
          <p className="muted">{percentage}% de bonnes réponses</p>
          <button className="btn" onClick={onRestart}>Recommencer</button>
        </div>
        {questions.map((question, questionIndex) => (
          <details key={`${questionIndex}-${question.q}`} className="surface qa-item">
            <summary>{results[questionIndex]?.score === 1 ? '✓' : results[questionIndex]?.score ? '◐' : '×'} {question.q}</summary>
            <p>{results[questionIndex]?.feedback}</p>
          </details>
        ))}
      </section>
    );
  }

  const question = questions[index];
  const locked = mode === 'quiz' && Boolean(results[index]);
  const options = question.type === 'tf' ? ['Vrai', 'Faux'] : (question.options || []);
  const last = index === questions.length - 1;

  async function validateCurrent() {
    setBusy(true);
    setError('');
    try {
      const result = await grade(question, answers[index] || '');
      const nextResults = { ...results, [index]: result };
      setResults(nextResults);
      if (last) await finish(nextResults);
    } catch (validationError) {
      setError(validationError.message || 'La correction a échoué.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface practice-card">
      <div className="practice-top">
        <span>{mode === 'test' ? 'Examen chronométré' : 'Entraînement'} · Question {index + 1}/{questions.length}</span>
        {mode === 'test' && <strong>⏱ {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}</strong>}
      </div>
      <div style={{ height: 6, background: 'var(--line)', borderRadius: 99, marginTop: 13, overflow: 'hidden' }}>
        <div style={{ width: `${((index + 1) / questions.length) * 100}%`, height: '100%', background: 'var(--primary)', borderRadius: 99 }} />
      </div>
      <h2 className="question">{question.q}</h2>
      {question.type === 'short' ? (
        <textarea className="input" rows={4} placeholder="Écrivez votre réponse…" value={answers[index] || ''} disabled={locked || busy}
          onChange={event => setAnswers(current => ({ ...current, [index]: event.target.value }))} />
      ) : options.map(option => (
        <button key={option} className={`option${answers[index] === option ? ' selected' : ''}${locked && option === question.answer ? ' correct' : ''}${locked && answers[index] === option && option !== question.answer ? ' wrong' : ''}`}
          disabled={locked || busy} onClick={() => setAnswers(current => ({ ...current, [index]: option }))}>
          {option}
        </button>
      ))}
      {locked && <p className="notice success">{results[index].feedback}</p>}
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="practice-actions">
        {mode === 'test' ? (
          <button className="btn secondary" disabled={index === 0 || busy} onClick={() => setIndex(current => current - 1)}>Précédente</button>
        ) : <span />}
        {mode === 'quiz' && !locked ? (
          <button className="btn" disabled={busy || !String(answers[index] || '').trim()} onClick={validateCurrent}>{busy ? 'Correction…' : 'Valider la réponse'}</button>
        ) : (
          <button className="btn" disabled={busy} onClick={() => last ? finish() : setIndex(current => current + 1)}>
            {busy ? 'Traitement…' : last ? 'Terminer l’évaluation' : 'Question suivante →'}
          </button>
        )}
      </div>
    </section>
  );
}

export default function CoursePage() {
  const { id } = useParams();
  const session = useSession();
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('Résumé');
  const [attempt, setAttempt] = useState(0);
  const [plan, setPlan] = useState('free');
  const [featureIds, setFeatureIds] = useState([]);
  const [paymentMessage, setPaymentMessage] = useState('');

  useEffect(() => {
    if (session === undefined) return;
    if (!session) {
      setLoading(false);
      setError('Connectez-vous pour consulter ce cours.');
      return;
    }
    let active = true;
    Promise.all([
      getSupabase().from('profiles').select('plan,subscription_status,subscription_ends_at').eq('id', session.user.id).maybeSingle(),
      getSupabase().from('feature_entitlements').select('feature_id').eq('user_id', session.user.id).eq('active', true)
    ]).then(([profileResult, entitlementResult]) => {
      if (!active) return;
      const profile = profileResult.data;
      const valid = profile?.subscription_status === 'active' && (!profile.subscription_ends_at || new Date(profile.subscription_ends_at) > new Date());
      setPlan(valid ? (profile.plan || 'free') : 'free');
      setFeatureIds((entitlementResult.data || []).map(item => item.feature_id));
    });
    const cacheKey = `revisia:course:${session.user.id}:${id}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) setCourse(JSON.parse(cached));
    } catch { localStorage.removeItem(cacheKey); }

    getSupabase().from('courses').select('*').eq('id', id).single()
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) {
          if (!navigator.onLine) setError('Ce cours n’est pas disponible dans le cache hors ligne.');
          else setError('Cours introuvable ou accès non autorisé.');
        } else if (data) {
          setCourse(data);
          localStorage.setItem(cacheKey, JSON.stringify(data));
          setError('');
        }
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [id, session?.user?.id, session]);

  if (loading && !course) return <div className="loading">Chargement du cours…</div>;
  if (!course) return <main className="shell"><Link href="/" className="back-link">← Retour à mes cours</Link><div className="notice">{error || 'Cours indisponible.'}</div></main>;

  const content = course.content || {};
  const hasFullAccess = ['premium', 'school'].includes(plan);
  const hasQcmAccess = hasFullAccess || featureIds.includes(31);
  const tabs = ['Résumé', 'Questions-réponses', 'Flashcards', ...(hasQcmAccess ? ['Quiz', 'Test'] : [])];
  async function exportCourse() {
    setPaymentMessage('');
    if (!session?.access_token) { setPaymentMessage('Connectez-vous pour exporter ce cours.'); return; }
    if (!hasFullAccess) {
      setPaymentMessage('Préparation du paiement de 200 FCFA…');
      const response = await fetch('/api/payments/create', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ kind: 'export', courseId: id }) });
      const payload = await response.json();
      if (!response.ok) { setPaymentMessage(payload.error || 'Paiement indisponible.'); return; }
      window.location.assign(payload.checkoutUrl); return;
    }
    const response = await fetch(`/api/courses/${id}/export`, { headers: { authorization: `Bearer ${session.access_token}` } });
    if (!response.ok) { const payload = await response.json().catch(() => ({})); setPaymentMessage(payload.error || 'Export impossible.'); return; }
    const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `revisia-cours-${id}.json`; anchor.click(); URL.revokeObjectURL(url);
  }
  async function unlockQcm() {
    if (!session?.access_token) { setPaymentMessage('Connectez-vous pour activer cette fonctionnalité.'); return; }
    const response = await fetch('/api/payments/create', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ kind: 'feature', featureId: 31 }) });
    const payload = await response.json(); if (!response.ok) { setPaymentMessage(payload.error || 'Paiement indisponible.'); return; } window.location.assign(payload.checkoutUrl);
  }
  return (
    <main className="shell">
      <header className="topbar">
        <Link href="/" className="back-link" style={{ margin: 0 }}>← Mes cours</Link>
        <span className="brand"><span className="brand-mark">R</span> RévisIA</span>
      </header>
      <div className="eyebrow">Espace de révision</div>
      <h1 style={{ marginTop: 8 }}>{course.title}</h1>
      <p className="muted">Votre support a été transformé en outils d’apprentissage.</p>
      <div className="course-export-row"><button className="btn secondary small" onClick={exportCourse}>Exporter le cours {hasFullAccess ? '' : '· 200 FCFA'}</button>{paymentMessage && <span className="muted" role="status">{paymentMessage}</span>}</div>
      {!hasQcmAccess && <div className="notice">Les QCM sont désactivés dans le plan Gratuit. Activez cette fonctionnalité pour 200 FCFA ou passez à Premium. <button className="btn small" onClick={unlockQcm}>Activer les QCM · 200 F</button></div>}
      <nav className="tabs" aria-label="Contenus du cours">
        {tabs.map(item => <button key={item} className={`tab${tab === item ? ' active' : ''}`} onClick={() => setTab(item)}>{item}</button>)}
      </nav>
      {tab === 'Résumé' && <Summary text={content.summary || 'Aucun résumé disponible.'} />}
      {tab === 'Questions-réponses' && (
        Array.isArray(content.qa) && content.qa.length
          ? content.qa.map((item, index) => <details key={index} className="surface qa-item"><summary>{item.q}</summary><p>{item.a}</p></details>)
          : <div className="surface empty">Aucune question-réponse disponible.</div>
      )}
      {tab === 'Flashcards' && <Flashcards cards={content.flashcards || []} />}
      {(tab === 'Quiz' || tab === 'Test') && (
        <Practice key={`${tab}-${attempt}`} course={course} mode={tab === 'Quiz' ? 'quiz' : 'test'} token={session?.access_token} onRestart={() => setAttempt(value => value + 1)} />
      )}
    </main>
  );
}
