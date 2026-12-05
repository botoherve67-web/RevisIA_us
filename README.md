# RévisIA 2.0.3

Plateforme web d'apprentissage et de révision avec Next.js, Supabase et Google Gemini (Google AI Studio).

## Prérequis
- Node.js 20.9 ou supérieur (Node 22 LTS recommandé pour l'environnement de production).
- Projet Supabase.
- Clé Google AI Studio et identifiant exact d'un modèle Flash/Flash-Lite disponible en gratuit dans le compte.

## Installation (Windows / Git Bash)
```bash
npm install
cp .env.example .env.local
```
Renseigner `.env.local` :
```env
NEXT_PUBLIC_SUPABASE_URL=https://TON_PROJET.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=TA_CLE_ANON
GEMINI_API_KEY=TA_CLE_AI_STUDIO
GEMINI_MODEL=IDENTIFIANT_MODELE_DISPONIBLE
FREE_MONTHLY_LIMIT=2
PREMIUM_MONTHLY_LIMIT=100
PREMIUM_AI_MONTHLY_LIMIT=100
MAX_UPLOAD_MB=4
```
Ne jamais préfixer `GEMINI_API_KEY` par `NEXT_PUBLIC_` et ne jamais la committer.

## Base de données
Dans Supabase > SQL Editor, exécuter `supabase/schema.sql` sur une base de test d'abord. Le script crée les tables et politiques RLS nécessaires aux modules présents et aux fondations des modules avancés. Vérifier les politiques dans le tableau de bord Supabase avant ouverture au public.

## Démarrer
```bash
npm run dev
```
Puis ouvrir http://localhost:3000.

## Pages
- `/` : authentification, import de cours et bibliothèque.
- `/course/[id]` : supports générés (résumé, questions, flashcards, quiz et évaluation).
- `/workspace` : notes, objectifs, séances, minuteur, statistiques et professeur IA Premium.
- `/features` : catalogue des 70 fonctionnalités avec répartition des offres.
- `/pricing` : offres Freemium, Premium et Établissement.

## Contrôles
```bash
node --check app/api/generate/route.js
node --check app/api/grade/route.js
node --check app/api/tutor/route.js
npm run build
```

## Limites importantes
Le catalogue comprend 70 fonctionnalités cibles, mais certaines sont encore planifiées. Voir `docs/ROADMAP-2.0.md` pour l'état précis. Les paiements Mobile Money, le portail établissement complet, la messagerie/forum, les applications natives et les workflows avancés ne sont pas livrés dans cette archive. La PWA n'est pas une application Android/iOS publiée sur les stores.

Le palier gratuit Gemini peut permettre à Google d'utiliser les contenus soumis pour améliorer ses produits selon ses conditions applicables. Ne pas envoyer de documents confidentiels ou de données personnelles sensibles. Les quotas RévisIA sont des plafonds applicatifs et ne garantissent pas les quotas Google.


## Profil et paramètres (2.0.2)

Une page `/profile` permet à chaque utilisateur connecté de modifier son profil (nom, téléphone, établissement, niveau et présentation), ses préférences (langue, thème, objectif hebdomadaire, heure de rappel), ses notifications, ses options de confidentialité et d’accessibilité. Elle permet également de changer le mot de passe, de fermer la session et d’exporter les principales données du compte au format JSON.

**Migration requise :** après déploiement de cette version, exécutez à nouveau le fichier `supabase/schema.sql` dans Supabase SQL Editor. La migration ajoute les colonnes de préférences et une politique RLS d’édition du profil. Les droits SQL d’édition sont limités aux colonnes de profil : l’utilisateur ne peut pas modifier son offre `plan` ni son `subscription_status`.

Certaines préférences sont enregistrées mais ne pilotent pas encore un service côté serveur : rappels e-mail/push, visibilité publique du profil, effets sonores et suivi automatique de l’objectif hebdomadaire. L’export est un fichier JSON local ; la suppression de compte reste volontairement désactivée tant qu’un processus serveur sécurisé de suppression et de purge n’est pas en place.

## Tarification et paiements AlphaPay

La politique commerciale est décrite dans `docs/ALPHAPAY-INTEGRATION.md` : Gratuit (2 imports/mois, pas de QCM, export à 200 FCFA), Premium (1 000 FCFA/30 jours), Établissement (3 500 FCFA/30 jours) et activation à la carte (200 FCFA par fonctionnalité). Configurez `ALPHAPAY_SECRET_KEY`, `ALPHAPAY_WEBHOOK_SECRET` et `SUPABASE_SERVICE_ROLE_KEY` dans `.env.local`, puis exécutez le schéma `supabase/schema.sql`. Le webhook AlphaPay doit pointer vers `/api/payments/webhook`.


## Administration et mobile (2.0.4)
1. Supabase > SQL Editor : exécuter `supabase/admin.sql`, puis décommenter et lancer la requête « Premier administrateur » avec ton e-mail.
2. La console est sur `/admin` (aperçu chiffré, utilisateurs avec changement d'offre, tickets). Elle passe uniquement par des fonctions SQL qui vérifient `is_admin`.
3. Validation par e-mail : Supabase > Authentication > Sign In / Providers > Email > désactiver « Confirm email ».
4. Sous 850 px, une barre d'onglets façon application s'affiche ; la PWA propose son installation (Android/Chrome) ou une aide (iPhone).
