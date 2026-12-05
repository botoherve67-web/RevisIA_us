 'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';

function Brand() {
  return <div className="brand"><span className="brand-mark">R</span><span>RévisIA</span></div>;
}

function Auth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState('login');

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const client = getSupabase();
      const result = mode === 'signup'
        ? await client.auth.signUp({ email: email.trim(), password })
        : await client.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (mode === 'signup' && !result.data.session) {
        setMessage('Compte créé. Consultez votre boîte mail pour confirmer votre adresse.');
      }
    } catch (error) {
      setMessage(error.message || 'Impossible de vous connecter. Vérifiez vos identifiants.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <section className="surface auth-card">
        <Brand />
        <h1>{mode === 'login' ? 'Bon retour.' : 'Créer votre compte.'}</h1>
        <p>Centralisez vos cours et transformez-les en outils de révision personnalisés.</p>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">Adresse e-mail</label>
            <input className="input" id="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="password">Mot de passe</label>
            <input className="input" id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} value={password} onChange={e => setPassword(e.target.value)} required />
            <small className="muted">8 caractères minimum.</small>
          </div>
          {message && <p className={message.startsWith('Compte créé') ? 'notice success' : 'notice'} role="status">{message}</p>}
          <div className="form-actions">
            <button className="btn full" disabled={busy}>{busy ? 'Veuillez patienter…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}</button>
            <button type="button" className="btn secondary full" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMessage(''); }}>
              {mode === 'login' ? 'Créer un compte' : 'J’ai déjà un compte'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function Home() {
  const session = useSession();
  const router = useRouter();
  const inputRef = useRef(null);
  const [courses, setCourses] = useState([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!session?.user?.id) return;
    let active = true;
    const cacheKey = `revisia:courses:${session.user.id}`;
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || '[]');
      if (Array.isArray(cached) && active) setCourses(cached);
    } catch { localStorage.removeItem(cacheKey); }

    getSupabase().from('courses').select('id,title,created_at').order('created_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) { setError(queryError.message); return; }
        const safeData = data || [];
        setCourses(safeData);
        localStorage.setItem(cacheKey, JSON.stringify(safeData));
      });
    return () => { active = false; };
  }, [session?.user?.id]);

  async function upload(file) {
    if (!file) return;
    const allowed = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx', 'pptx', 'jpg', 'jpeg', 'png', 'webp', 'gif'].includes(extension) || (!allowed.includes(file.type) && !file.type.startsWith('image/'))) {
      setError('Format non pris en charge. Utilisez un fichier PDF, DOCX, PPTX ou une image JPG, PNG, WEBP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Le fichier dépasse la limite de 4 Mo.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('Analyse du document en cours. Cela peut prendre une minute.');
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { authorization: `Bearer ${session.access_token}` },
        body: form
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'La génération a échoué.');
      setNotice('Votre espace de révision est prêt. Ouverture…');
      router.push(`/course/${payload.id}`);
    } catch (uploadError) {
      setError(uploadError.message || 'Échec de l’analyse. Vérifiez votre connexion.');
      setNotice('');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function signOut() {
    await getSupabase().auth.signOut();
    localStorage.removeItem(`revisia:courses:${session.user.id}`);
  }

  if (session === undefined) return <div className="loading">Chargement de votre espace…</div>;
  if (!session) return <main className="shell"><Auth /></main>;

  return (
    <main className="shell">
      <header className="topbar">
        <Brand />
        <div className="top-actions">
          <Link href="/workspace" className="btn secondary small">Mon espace complet</Link><Link href="/profile" className="btn secondary small">Profil & paramètres</Link><Link href="/features" className="btn secondary small">Fonctionnalités</Link>
          <Link href="/pricing" className="btn small">Passer à Premium</Link>
          <span className="muted" style={{ fontSize: '.88rem' }}>{session.user.email}</span>
          <button className="btn secondary small" onClick={signOut}>Déconnexion</button>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">Votre espace d’apprentissage · Offre Freemium</div>
          <h1>Apprenez mieux.<br />Retenez durablement.</h1>
          <p>Le plan Gratuit inclut 2 imports de cours et aucun QCM. Exportez un cours pour 200 FCFA, activez des fonctionnalités à l’unité ou choisissez Premium.</p>
        </div>
        <div><span className="eyebrow">Bibliothèque personnelle</span><h2 style={{ fontSize: '2rem', marginTop: 5 }}>{courses.length} <span className="muted" style={{ fontSize: '1rem', fontWeight: 500 }}>cours</span></h2></div>
      </section>

      <section className="surface upload-panel">
        <label
          className={`drop${dragging ? ' dragging' : ''}`}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files?.[0]); }}
        >
          <span className="upload-icon">{busy ? <span className="spinner" style={{ borderColor: '#3157d566', borderTopColor: '#3157d5' }} /> : '↑'}</span>
          <strong>{busy ? 'Analyse de votre document…' : 'Ajoutez un support de cours'}</strong>
          <small>Glissez-déposez un fichier ici ou cliquez pour parcourir votre appareil.</small>
          <small>PDF, Word, PowerPoint ou image · 4 Mo maximum</small>
          <input ref={inputRef} className="file-input" type="file" accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png,.webp,.gif" disabled={busy} onChange={e => upload(e.target.files?.[0])} />
        </label>
        <p className="notice" role="note">Confidentialité : RévisIA utilise le palier gratuit de Gemini. Selon les conditions Google du palier gratuit, les contenus envoyés peuvent être utilisés pour améliorer les produits Google. N’importez aucun document confidentiel ou contenant des données personnelles sensibles.</p>
        {notice && <p className="notice success" role="status">{notice}</p>}
        {error && <p className="notice" role="alert">{error}</p>}
      </section>

      <div className="section-head">
        <div><h2>Mes cours</h2><p>Retrouvez vos supports et vos espaces de révision.</p></div>
      </div>

      {courses.length ? (
        <div className="course-grid">
          {courses.map(course => (
            <Link key={course.id} href={`/course/${course.id}`} className="course-card">
              <span className="course-icon">▤</span>
              <strong>{course.title}</strong>
              <small>Ajouté le {new Date(course.created_at).toLocaleDateString('fr-FR')}</small>
            </Link>
          ))}
        </div>
      ) : (
        <div className="surface empty">
          <div className="upload-icon">✦</div>
          <h3>Votre bibliothèque est prête</h3>
          <p>Importez votre premier cours pour créer automatiquement vos supports de révision.</p>
        </div>
      )}
    </main>
  );
}
