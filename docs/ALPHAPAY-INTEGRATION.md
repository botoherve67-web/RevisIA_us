# RévisIA — Tarification et intégration AlphaPay

## Tarification
- Gratuit : 2 imports de cours par mois, QCM désactivés, export de cours à 200 FCFA par export.
- Premium : 1 000 FCFA pour 30 jours, toutes les fonctionnalités du catalogue.
- Établissement : 3 500 FCFA pour 30 jours, fonctionnalités Premium et modules établissement prévus.
- Activation à la carte : 200 FCFA par fonctionnalité du catalogue (70 fonctionnalités).

## Configuration serveur
Ajouter uniquement dans `.env.local` (ne jamais exposer ces clés avec le préfixe `NEXT_PUBLIC_`) :

```env
ALPHAPAY_SECRET_KEY=sk_test_...
ALPHAPAY_WEBHOOK_SECRET=secret_de_signature_fourni_par_AlphaPay
SUPABASE_SERVICE_ROLE_KEY=cle_service_role_supabase
```

Utiliser `sk_test_...` pour les tests, puis `sk_live_...` après validation. La clé service role Supabase doit rester exclusivement côté serveur.

## Configuration AlphaPay
1. Dans le tableau de bord AlphaPay, vérifier que le compte marchand accepte les paiements XOF et les réseaux actifs au Togo.
2. Configurer une URL webhook HTTPS : `https://VOTRE-DOMAINE/api/payments/webhook`.
3. S'abonner aux événements `transaction.success`, `transaction.failed` et `transaction.cancelled`.
4. Copier le secret de signature généré par AlphaPay dans `ALPHAPAY_WEBHOOK_SECRET`. Le secret peut ne plus être visible après sa création/rotation : le conserver de façon sécurisée.
5. Tester d'abord avec une clé `sk_test_...` et les moyens de paiement sandbox fournis par AlphaPay.

## Flux
- Le navigateur demande un checkout à `/api/payments/create`.
- Le serveur crée une commande interne, puis une session hébergée via `POST https://api.alphapay.me/api/v1/checkout-sessions/`.
- Le client est redirigé vers `checkout_url`.
- Le webhook vérifie la signature HMAC SHA-256 et l'âge du timestamp (5 minutes).
- Seul un événement de succès signé marque la commande payée et active le plan ou la fonctionnalité.
- Le retour navigateur ne déclenche jamais lui-même l'activation.

## Limites à traiter avant la production
- La réconciliation dépend de la présence du `metadata.order_id` dans les événements AlphaPay. Effectuer un test de bout en bout et vérifier le payload réel reçu en sandbox.
- Les abonnements sont activés pour 30 jours. Le renouvellement automatique n'est pas configuré : l'utilisateur doit repayer à l'échéance.
- La liste des 70 fonctionnalités est vendable à l'unité, mais toutes les fonctionnalités du catalogue ne sont pas encore intégralement développées. L'achat ne doit pas être présenté comme preuve que chaque module est déjà livré.
- Les QCM et le professeur IA sont les premiers droits à la carte raccordés à l'interface existante. Les autres droits sont stockés et prêts à être reliés à leurs modules respectifs.
- L'export du cours est actuellement fourni en JSON.
