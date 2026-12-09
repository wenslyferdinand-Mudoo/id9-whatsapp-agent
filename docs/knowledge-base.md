# Bibliothèque de connaissances commerciales ID9

## Architecture

Le catalogue est une couche de lecture seule utilisée par search_knowledge. Il est séparé en trois domaines :
- impact-digital-9
- focus-photographie
- focus-topup

Les entrées sont stockées dans src/knowledge/domains/. index.js valide les identifiants, domaines, types et statuts au chargement. search.js effectue une recherche déterministe par mots-clés, titre, intention et domaine.

## Statuts

- draft : brouillon, jamais exposé à l'agent.
- needs_review : information à confirmer, jamais exposée à l'agent.
- validated : entrée disponible pour la recherche, sous réserve des règles de sécurité.

Les contenus commerciaux fournis sont repris dans des fiches. Les réponses peuvent être reformulées brièvement par l'agent, mais les chiffres, devises, inclusions, exclusions et conditions ne doivent pas être modifiés.

## Domaines et règles

### Impact Digital 9
Services, processus de commande, tarifs connus des tableaux PVC et des tasses, brief logo et informations de collecte pour badges.

### Focus Photographie
Packages Graduation (BRONZE, SILVER, GOLD, Mini Session) et Mariage (TAN, SILVER, GOLD). BRONZE et TAN sont deux offres distinctes : BRONZE concerne la Graduation, TAN concerne le Mariage.

### Focus Topup
Règlements de compte et information générale Crunchyroll. Les affirmations du message de réassurance client restent en needs_review.

## Sécurité des paiements

Aucune coordonnée bancaire, portefeuille mobile ou adresse PayPal n'est stockée dans ce catalogue. Toute demande de coordonnées, paiement, reçu ou confirmation de transaction doit être transférée à un humain. Aucun mot de passe, code ou PIN ne doit être demandé ou communiqué par l'agent.

## Points à confirmer par le propriétaire

1. La description de livraison du package Mariage civil contient la formulation « Donner par jump » : l'entrée reste en needs_review et toute demande Mariage civil est transférée.
2. Les délais de production doivent être confirmés selon la commande avant tout engagement.
3. Les tarifs non présents dans les fiches restent sur devis et nécessitent une validation humaine.
4. Le message de réassurance Focus Topup évoque des preuves et références qui doivent être vérifiées avant toute réutilisation.

## Ajouter ou modifier une fiche

1. Modifier le fichier du domaine concerné, sans placer de coordonnées de paiement ou de secrets.
2. Utiliser un identifiant stable et unique.
3. Ajouter des mots-clés et intentions représentatifs des formulations clients (français et créole si nécessaire).
4. Mettre status: validated uniquement après vérification par le propriétaire ; sinon utiliser draft ou needs_review.
5. Incrémenter version et mettre à jour source lors d'une révision.
6. Exécuter npm test et vérifier le résultat de GitHub Actions avant de demander la fusion.

## Limites

La recherche est déterministe et locale ; elle ne consulte pas WhatsApp Business ni ne synchronise automatiquement ses réponses rapides. Les contenus doivent être mis à jour dans le dépôt par une modification contrôlée.

## Issues de recherche et routage

`search_knowledge` distingue quatre issues :

- `matches` : informations validées, citables telles quelles.
- `clarify` : demande incomplète (activité, variante de package) — l'agent pose la question de précision, sans transfert ni silence.
- `unclear` : demande incompréhensible ou sans correspondance — l'agent reformule ; après deux tentatives consécutives il propose un humain (jamais de transfert sans accord).
- `requires_human` avec `severity` :
  - `hard` (paiement, acompte, proforma, négociation, offre ambiguë validée par l'équipe) → `handoff_to_human` + silence 12 h, inchangé.
  - `soft` (tarif absent, information non critique) → notification dédupliquée à l'équipe **sans mute**, et proposition de demande de devis (`start_quote_request`).

Les demandes de devis suivent le cycle documenté dans `docs/quotes.md`.
