# Brief Devin — revue de conception Inbox/Outbox ID9

**Mode demandé : revue et recommandations uniquement. Ne modifier aucun fichier applicatif pendant cette étape.**

Dépôt : `wenslyferdinand-Mudoo/id9-whatsapp-agent`  
Branche de référence : `master` (ne pas pousser dessus)  
Document à examiner : `docs/architecture/2026-12-11-durable-inbox-outbox.md`  
Audit de référence : `docs/audits/2026-12-11-senior-audit-plan.md`  
Mémoire : `docs/PROJECT_MEMORY.md`

## Objectif

Effectuer une revue indépendante de la conception durable Inbox/Outbox et vérifier qu'elle répond aux risques constatés dans le code réel, sans supposer que les garanties proposées existent déjà.

## Étape 1 — établir les faits

1. Examiner le HEAD de `master`, l'arbre Git, les dépendances et les migrations existantes.
2. Lire les fichiers réellement concernés : `src/server.js`, `src/db.js`, `src/booking.js`, `src/reminders.js`, `src/consent.js`, `src/config.js`, tests et workflows CI.
3. Tracer le chemin complet webhook : raw body, HMAC, validation, batch, ACK, déduplication, queue, traitement IA, mutation métier, réponse sortante.
4. Tracer les notifications owner et les handoffs, et déterminer si un événement peut être perdu après ACK ou si une opération peut être répétée.
5. Relever les contrats Kapso/Meta réellement documentés dans le dépôt. Ne pas inventer les champs d'ID, la sémantique de retry, les statuts, les BSUID ou les garanties d'idempotence.

## Étape 2 — challenger l'architecture

Examiner notamment :
- transaction d'insertion inbox et ACK après commit ;
- traitement des batches partiellement invalides ;
- contrainte unique sur l'ID fournisseur réellement stable ;
- leases atomiques, concurrence SQLite et récupération des leases expirés ;
- ordre des messages par contact ;
- crash entre mutation métier et création outbox ;
- crash après acceptation fournisseur mais avant persistance du résultat ;
- statut `delivery_unknown` et stratégie de réconciliation ;
- idempotence des réservations/annulations ;
- confirmation client non déduite d'une simple sortie LLM ;
- gestion des handoffs et des rappels ;
- STOP/EFFACER, rétention, WAL, backups et effacement dans les sauvegardes ;
- mono-instance, SIGTERM/SIGINT, stockage persistant et restauration.

Identifier les hypothèses incorrectes, les courses critiques, les risques de double envoi et les risques de perte de données. Proposer des alternatives plus simples si elles offrent les mêmes garanties.

## Étape 3 — compatibilité et sécurité

Vérifier précisément :
- version Node réellement compatible avec le `package-lock.json` et les modules natifs ;
- version SQLite/better-sqlite3 et stratégie de migration rétrocompatible ;
- signature webhook et possibilité d'un timestamp signé/rejeu selon documentation disponible ;
- données personnelles qui seraient conservées dans inbox/outbox/logs/backups ;
- secrets, numéro configuré, allowlist phone_number_id et routage multi-numéro.

## Étape 4 — livrable demandé

Rédiger un rapport de revue avec :
1. Faits confirmés par fichier et fonction.
2. Écarts entre code actuel et conception.
3. Défauts ou risques nouveaux découverts.
4. Modifications nécessaires à la conception.
5. Plan d'implémentation en PR petites et indépendantes.
6. Schéma de migration et stratégie de rollback.
7. Tests de panne/concurrence/idempotence nécessaires.
8. Décisions métier qui bloquent l'implémentation.
9. Points qui exigent une confirmation documentaire Kapso/Meta.
10. Verdict : APPROUVABLE, APPROUVABLE SOUS CONDITIONS ou À REVOIR.

## Contraintes impératives

- Ne pas modifier `master`.
- Ne pas fusionner ou fermer de PR.
- Ne pas déployer et ne pas modifier Kapso/Meta.
- Ne pas lire, afficher, copier ou inclure des secrets ou le contenu des fichiers `.env`.
- Ne pas toucher PR #10, #19 ou #25.
- Ne pas supprimer de données ni réécrire l'historique Git.
- Ne pas modifier le runtime, les migrations ou les dépendances dans cette phase.
- Ne pas affirmer qu'un test réel WhatsApp/Kapso a été réalisé.
- Toute recommandation doit distinguer fait, hypothèse et décision requise.

À la fin, fournir uniquement le rapport et les références de fichiers/lignes. Attendre l'autorisation de Wensly avant toute implémentation.
