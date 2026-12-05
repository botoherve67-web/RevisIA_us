# Configuration Google Gemini — palier gratuit

RévisIA utilise l'API Gemini via l'API REST `generateContent` afin de ne pas ajouter de dépendance SDK et de garder le fournisseur configurable.

## Variables

- `GEMINI_API_KEY` : clé créée dans Google AI Studio.
- `GEMINI_MODEL` : identifiant exact d'un modèle Flash ou Flash-Lite marqué « Free of charge » dans le compte AI Studio utilisé.

Le projet ne fixe volontairement pas d'identifiant de modèle par défaut. Les modèles et leurs conditions de disponibilité évoluent ; copier l'identifiant actuellement affiché dans AI Studio.

## Types de fichiers

- PDF : contenu envoyé à Gemini sous forme `inline_data` avec `mime_type: application/pdf`.
- Images JPEG, PNG, GIF et WEBP : envoyées en multimodal `inline_data`.
- DOCX : texte extrait par Mammoth puis envoyé comme texte.
- PPTX : texte extrait des diapositives avec JSZip puis envoyé comme texte.

Les PDF et images bénéficient de l'analyse multimodale native de Gemini. Les tableaux complexes, formules manuscrites, scans de mauvaise qualité et mises en page peuvent toutefois être mal interprétés.

## Quotas

Les limites de génération de RévisIA sont configurées séparément des quotas Google :

- Gratuit : 2 imports de cours par mois (règle commerciale RévisIA).
- Premium / Établissement : imports non plafonnés par la règle commerciale de RévisIA, sous réserve des quotas du fournisseur Gemini.
- Taille maximale : `MAX_UPLOAD_MB` (4 Mo par défaut).

Ces limites internes ne garantissent pas la disponibilité du palier Google. Les limites RPM/TPM/RPD peuvent être atteintes avant le quota RévisIA.

## Confidentialité et usage

La page de tarification Gemini indique que le contenu traité au palier gratuit peut être utilisé pour améliorer les produits Google. En conséquence :

- ne pas téléverser de cours confidentiels ou sous NDA ;
- ne pas envoyer de données personnelles sensibles ni de dossiers d'élèves identifiables ;
- avertir les testeurs avant tout envoi ;
- pour un déploiement commercial traitant des données privées, réévaluer les conditions du palier payant et les obligations de protection des données.

Référence officielle : https://ai.google.dev/gemini-api/docs/pricing
