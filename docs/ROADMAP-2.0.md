# RévisIA 2.0.3 — périmètre produit et état d'implémentation

## Positionnement
RévisIA est un espace d'apprentissage assisté par IA : importer ses supports, comprendre les notions, réviser, s'organiser et mesurer ses progrès. Le fournisseur IA est Google Gemini via Google AI Studio. Le modèle est choisi dans `.env.local` et n'est pas figé dans le code.

## Répartition des offres
- **Gratuit** : 2 imports de cours par mois, aucun QCM inclus, export de cours à 200 FCFA par export; activation d’une fonctionnalité à l’unité à 200 FCFA.
- **Premium** : 1 000 FCFA / 30 jours, accès à toutes les fonctionnalités du catalogue.
- **Établissement** : classes, enseignants, élèves, devoirs, évaluations et rapports. Les tables de base sont préparées, mais les workflows complets d'établissement ne sont pas encore exposés dans l'interface.

Le plan est lu depuis `profiles` et ne doit jamais être modifié depuis le navigateur. Les paiements passent par AlphaPay; l’activation serveur dépend du webhook signé. Les abonnements sont valables 30 jours et le renouvellement automatique n’est pas configuré.

## Fonctionnalités réellement utilisables dans cette archive
- Authentification Supabase existante.
- Import et analyse de documents via Gemini sur l'API existante (PDF et images transmis en multimodal; DOCX/PPTX extraits en texte).
- Résumés, Q/R, flashcards et quiz générés dans la page de cours existante.
- Catalogue des 70 fonctionnalités et affichage des niveaux d'offre.
- Espace de travail `/workspace` : notes persistées, tâches/objectif persistés, séances planifiées, minuteur Pomodoro, indicateurs personnels.
- Professeur IA Gemini `/api/tutor`, réservé côté serveur à Premium/Établissement et plafonné par quota applicatif.
- Synthèse vocale du navigateur pour lire la réponse du professeur IA (selon compatibilité du navigateur).
- Offres Free/Premium/Établissement et documentation du palier gratuit Gemini.
- Schéma SQL pour les profils, abonnements, notes, tâches, groupes, planning, classes, devoirs, partages, usage IA et tickets support, avec RLS de base.

## Catalogue de 70 fonctionnalités
Le catalogue est défini dans `lib/features.js` et présenté dans `/features`. Il décrit la cible produit; les fonctions non listées comme utilisables ci-dessus sont des modules planifiés/verrouillés et ne doivent pas être présentées comme déjà livrées.

## 40 améliorations — suivi
Les améliorations sont documentées dans la section ci-dessous. Une amélioration de sécurité inscrite dans le plan ne remplace pas un audit de sécurité. Les sauvegardes doivent être configurées dans le projet Supabase et testées indépendamment.

### Design et UX
1. Refonte tableau de bord — en cours (espace de travail ajouté).
2. Navigation latérale — réalisée dans `/workspace`.
3. Navigation mobile — base responsive ajoutée.
4. Système de design — styles partagés existants, uniformisation à poursuivre.
5. Animations — micro-interactions existantes, à compléter.
6. Mode sombre/clair — dépend du thème système; contrôle manuel à compléter.
7. États de chargement — existants sur les parcours principaux, à harmoniser.
8. Messages d'erreur — améliorés sur les flux principaux.

### IA
9. Prompts pédagogiques — réalisés pour import et tuteur.
10. Validation JSON — parsing strict et extraction de secours dans `lib/gemini.js`.
11. Références documentaires — à compléter avec indexation/repérage des pages.
12. Réduction hallucinations — consignes de source et avertissement; aucune garantie absolue.
13. Réponses adaptées au niveau — à intégrer dans les préférences du profil.
14. Difficulté — présente dans la conception, interface à compléter.
15. Erreurs fournisseur — erreurs 429/403/404 gérées.
16. Historique conversations — schéma à ajouter dans une itération dédiée.

### Performance et qualité
17. Routes API — séparées et exécutées côté serveur.
18. Cache IA — à implémenter avec clé de cache et expiration.
19. Traitement progressif documents — extraction PPTX/DOCX; traitement asynchrone volumineux à faire.
20. Progression import — état de traitement visible, progression détaillée à faire.
21. Optimisation React — à profiler sur données réelles.
22. Tests unitaires — à créer.
23. Tests intégration — à créer.
24. Tests E2E — à créer.

### Sécurité
25. RLS — politiques ajoutées au schéma; audit externe nécessaire.
26. Rate limiting — quota mensuel sur imports et tuteur; limitation anti-bot/IP à compléter.
27. Validation fichiers — contrôles extension/MIME/taille, inspection antivirus non incluse.
28. Secrets — clés uniquement côté serveur sauf clés publiques Supabase.
29. Permissions serveur — contrôle session et plan sur le tuteur.
30. Suppression définitive — suppression du compte à implémenter.
31. Sauvegardes — dépend de la configuration Supabase, non activées par ce code.
32. Prompt injection — consignes de défense, sandbox documentaire avancée à faire.

### Administration et monétisation
33. Quotas IA — compteurs applicatifs pour import et tuteur.
34. Abonnements — schéma de données, activation automatisée à faire.
35. Administration — rôle et console complète à faire.
36. Statistiques — indicateurs personnels de base.
37. Paiements — checkout AlphaPay et webhook HMAC intégrés; tests réels/sandbox et configuration du compte marchand obligatoires.
38. Support — table tickets préparée, interface à faire.
39. Monitoring — logs serveur de base, observabilité à intégrer.
40. Documentation — README et docs techniques fournis.

## Non inclus / non prétendu comme livré
- Paiement Mobile Money opérationnel (Flooz/TMoney ou agrégateur).
- Applications natives Android/iOS : le site est PWA installable; ce n'est pas une application publiée sur les stores.
- Messagerie complète, forum modéré, classements publics et défis.
- Workflow complet enseignant/élève/établissement et portail administrateur.
- OCR spécialisé pour PDF scannés, annotations PDF riches, synchronisation offline avec résolution de conflits.
- Certification officielle ou attestation reconnue : les résultats générés par l'app ne sont pas des diplômes.

## Confidentialité Gemini
Le palier gratuit Google AI Studio peut traiter les contenus selon les conditions du niveau gratuit, y compris leur utilisation pour améliorer les produits Google. Ne pas envoyer de cours confidentiels, données personnelles sensibles, dossiers d'élèves identifiables ou documents soumis à une obligation de confidentialité. Vérifier les conditions Google en vigueur avant toute mise en production.


## Livraison 2.0.2 — Profil et paramètres
- Page `/profile` : profil personnel, préférences, notifications, confidentialité, accessibilité, sécurité et compte.
- Mise à jour du profil via Supabase avec RLS et privilèges limités aux colonnes autorisées. Le plan et le statut d’abonnement restent non modifiables côté client.
- Export JSON des données principales et changement de mot de passe via Supabase Auth.
- Les notifications automatiques, la visibilité communautaire réelle, la suppression sécurisée du compte et la synchronisation des objectifs restent à développer.
