# Architecture durable Inbox / Outbox — proposition de conception

> Date : 11 décembre 2026  
> Statut : **PROPOSITION — NON IMPLÉMENTÉE, NON VALIDÉE EN PRODUCTION**  
> Base examinée : branche `fix/senior-audit-2026-12-11`, HEAD `abf56bdc0011dc70485f313751ae9d82387428f8`  
> Portée : conception préalable à une implémentation séparée. Aucun changement Kapso/Meta, aucune migration de production.

## 1. Problème vérifié

Le webhook actuel valide la signature HMAC puis répond HTTP 200 avant d'avoir écrit l'événement en base. Après l'ACK, il convertit le payload, appelle `seen()`, puis place le traitement dans une file mémoire par numéro. Un crash après l'ACK peut donc perdre un message. En outre, `seen()` marque le message avant que le traitement métier soit terminé : une reprise naïve peut être bloquée par le doublon.

Les envois WhatsApp passent par `graph()`, qui retourne un booléen. Le résultat des réponses client et notifications owner n'est pas conservé dans une file durable. Un redémarrage peut donc perdre une réponse ou un relais.

Références de code : `src/server.js` (webhook, `seen`, queues, `sendText`, `notifyOwner`), `src/db.js` (tables actuelles), `src/booking.js` (mutations rendez-vous).

## 2. Objectifs et garanties réalistes

1. **Persistance avant ACK** : retourner 2xx uniquement après validation de l'enveloppe et commit SQLite de tous les éléments exploitables du batch.
2. **Reprise après crash** : tout événement durable non terminé doit redevenir éligible après expiration de son lease.
3. **Déduplication durable** : une contrainte unique sur l'identifiant fournisseur doit empêcher l'insertion répétée d'un même événement.
4. **Ordre par contact** : préserver l'ordre d'arrivée par contact, sans prétendre garantir un ordre global entre contacts.
5. **Outbox durable** : toute réponse/notification à envoyer est inscrite en base avant livraison et reste consultable après redémarrage.
6. **Contrôle des mutations métier** : une réservation ou annulation ne doit pas être rejouée comme une nouvelle opération à la suite d'un crash.
7. **Dead-letter observable** : les événements invalides ou épuisant leurs tentatives doivent être isolés, sans faire perdre les éléments valides du même batch.

**Limite fondamentale :** l'API WhatsApp/Kapso peut accepter un envoi puis la connexion peut expirer avant que le backend reçoive la réponse. Sans mécanisme d'idempotence fournisseur documenté et testé, une livraison exactement une fois ne peut pas être garantie. La conception doit exposer cet état ambigu au lieu de prétendre le résoudre.

## 3. Modèle de données proposé (à adapter après revue)

### `inbox`

- `id` : clé primaire interne.
- `provider` : valeur fixe identifiant le transport (Kapso).
- `provider_event_id` : identifiant WhatsApp/Kapso stable, unique avec `provider`.
- `contact_key` : identifiant de contact normalisé, nullable pour les événements non adressables.
- `event_type` : type normalisé.
- `payload_version` : version du normaliseur.
- `payload_json` : projection minimale nécessaire au traitement, pas le payload brut complet par défaut.
- `payload_hash` : empreinte du corps brut pour diagnostic/déduplication d'enveloppe, sans exposer son contenu.
- `status` : `received | processing | retry | completed | dead_letter`.
- `attempts`, `next_attempt_at`, `lease_owner`, `lease_until`, `last_error_code`.
- `received_at`, `processed_at`, `updated_at`.

Index/contraintes : UNIQUE(`provider`, `provider_event_id`), index sur (`status`, `next_attempt_at`, `lease_until`), index sur (`contact_key`, `id`).

### `outbox`

- `id` : clé primaire.
- `dedupe_key` : clé métier déterministe et UNIQUE.
- `inbox_id` : événement source.
- `recipient_key`, `message_kind`, `template_name`, `payload_json`.
- `status` : `pending | sending | sent | retry | delivery_unknown | dead_letter`.
- `attempts`, `next_attempt_at`, `lease_owner`, `lease_until`.
- `provider_message_id`, `last_error_code`, `created_at`, `sent_at`.

Ne pas journaliser le texte client, les réponses complètes du LLM, les tokens, les secrets ou les données de paiement. Le contenu strictement nécessaire à l'envoi doit être soumis à une politique de rétention approuvée.

### `business_operations` (idempotence métier)

Une opération de réservation/annulation doit avoir une clé d'idempotence interne stable, une empreinte des arguments validés, un état et le résultat sérialisé minimal. Une même clé avec des arguments différents doit être rejetée. La mutation métier, l'enregistrement de l'opération et la création de l'outbox doivent être atomiques dans une transaction SQLite lorsque le traitement le permet.

La génération de cette clé et le contrat de confirmation explicite doivent être définis avant l'implémentation : le LLM ne doit pas pouvoir inventer une clé ou considérer une intention comme une confirmation.

### `handoffs`

Une demande de relais doit être persistée avec un identifiant, un contact, un motif normalisé, un état (`requested | owner_notified | human_active | resolved | notification_failed`), dates de création/mise à jour et lien vers l'outbox owner. Le motif doit être minimisé et ne pas recopier le texte intégral du client par défaut.

Les durées de silence, conditions de reprise du bot, destinataire owner et template éventuel restent des décisions métier en attente.

### `inbox_dead_letters` ou statut `dead_letter`

Conserver uniquement l'identifiant d'événement, le hash, le code de rejet, la date et une projection expurgée. Ne pas sauvegarder aveuglément un payload invalide complet : il peut contenir des données personnelles ou inattendues.

## 4. Séquence de réception

1. Lire le corps HTTP brut et vérifier la signature HMAC existante en comparaison constante.
2. Vérifier l'événement attendu, la structure de batch, les limites de taille et les champs d'enveloppe.
3. Normaliser chaque élément indépendamment. Un item invalide est transformé en dead-letter expurgée ; les items valides du même batch ne sont pas rejetés silencieusement.
4. Dans une transaction SQLite unique : insérer les items valides avec `INSERT ... ON CONFLICT DO NOTHING`, enregistrer les dead-letters expurgées, puis commit.
5. Répondre 2xx uniquement après le commit. En cas d'échec SQLite, répondre non-2xx pour permettre au fournisseur de réessayer.
6. Ne pas appeler le LLM, l'API WhatsApp ou une mutation métier dans le handler HTTP.

Le comportement exact des batches et les garanties de retry de Kapso doivent être confirmés avant de figer le code HTTP.

## 5. Worker Inbox et reprise

- Un worker unique est la cible initiale tant que SQLite et l'application restent mono-instance.
- Le claim doit être atomique : transition vers `processing`, attribution d'un lease court et incrément d'`attempts`.
- Le traitement doit vérifier le lease avant de finaliser. Un lease expiré rend l'événement récupérable après crash.
- Les événements d'un même contact sont traités dans l'ordre de leur clé interne, avec un seul événement actif par contact.
- Les erreurs transitoires utilisent un backoff exponentiel borné avec jitter ; les erreurs permanentes et les dépassements de tentatives vont en dead-letter.
- Un worker redémarré balaie les lignes `received`, `retry` échues et `processing` avec lease expiré.
- Une limite globale de concurrence et une limite par contact doivent être configurées ; aucune file non bornée en mémoire ne doit rester le mécanisme de durabilité.

Le nombre maximal de tentatives, les délais et la politique de rétention sont des paramètres à valider, pas des valeurs métier déjà approuvées.

## 6. Outbox et livraison

- Créer les messages sortants dans la même transaction que le résultat métier quand cela est possible.
- Le worker outbox claim une ligne par lease, tente l'envoi et enregistre le résultat.
- Succès avec identifiant fournisseur : `sent`.
- Échec explicite temporaire : `retry` avec backoff.
- Rejet permanent (destinataire invalide, template refusé, fenêtre de conversation) : `dead_letter` avec code d'erreur expurgé.
- Timeout/réseau coupé après envoi potentiel : `delivery_unknown`, pas un retry aveugle.
- Corréler les webhooks de statut de livraison avec `provider_message_id` lorsqu'ils existent et que leur schéma est validé.
- La politique de résolution de `delivery_unknown` dépend de la prise en charge d'une clé d'idempotence par Kapso/Meta ; cette capacité n'est pas vérifiée.

Les réponses client, notifications owner, alertes d'erreur et messages de relais doivent toutes utiliser la même mécanique outbox, avec des classes de priorité distinctes.

## 7. Confirmation métier et rendez-vous

La validation des arguments d'outils LLM ne constitue pas une confirmation client. Proposition :

1. Le LLM peut demander une disponibilité et préparer un récapitulatif.
2. Le backend crée une intention de réservation à durée limitée, sans la compter comme rendez-vous confirmé.
3. Le client confirme explicitement le récapitulatif par une action/commande reconnue côté serveur, liée à un identifiant d'intention opaque et à son propriétaire.
4. Le backend revalide le créneau dans une transaction, crée le rendez-vous confirmé et l'opération idempotente.
5. Le résultat et la réponse de confirmation sont écrits durablement avant envoi.
6. L'annulation suit un protocole équivalent : vérification du propriétaire, confirmation explicite et mutation idempotente.

Ce protocole est une proposition ; il doit être confronté à l'expérience commerciale attendue avant de modifier `booking.js` ou le catalogue d'outils.

## 8. STOP, EFFACER et rétention — dépendances bloquantes

Ne pas implémenter la purge ni l'effacement avant validation écrite des règles suivantes :

- STOP/NON : arrêt immédiat du traitement IA et des messages marketing ; conservation ou suppression des traces minimales de preuve de consentement.
- EFFACER : portée exacte (historique IA, données de contact, demandes de devis, handoffs, rendez-vous, inbox/outbox, logs) et procédure d'authentification de la demande.
- Exceptions : dossiers commerciaux/comptables, rendez-vous actifs, preuves de consentement, sécurité et obligations légales applicables.
- Durées distinctes par catégorie, point de départ, purge automatique, sauvegardes et propagation des effacements.
- Effacement logique temporaire versus effacement physique, y compris WAL, backups et exports.

Le stockage durable ne doit pas devenir une conservation illimitée. La rétention est un prérequis d'architecture et de sécurité.

## 9. Routage Kapso, BSUID et sécurité du webhook

Avant d'activer les nouvelles tables :
- obtenir des payloads de référence expurgés pour message texte, média/transcription, interaction, BSUID, batch et statut sortant ;
- confirmer le nom exact de l'identifiant d'événement stable et la sémantique de retry/ACK de Kapso ;
- confirmer comment le `phone_number_id` est associé au compte/numéro autorisé ; ne jamais apprendre un ID arbitraire d'un payload sans allowlist ;
- confirmer les en-têtes de signature, l'algorithme et l'éventuel timestamp signé. Ne pas inventer un header ni retirer HMAC ;
- tester le rejet d'un replay exact et d'un replay hors fenêtre si Kapso fournit un timestamp signé.

La détection actuelle par recherche de chiffres dans le JSON et le fallback mono-numéro ne sont pas des preuves de routage multi-numéro.

## 10. Exploitation, sauvegarde et arrêt propre

- SQLite doit résider sur un disque persistant compatible avec le verrouillage et les garanties de fsync requises.
- Définir sauvegarde cohérente via l'API backup SQLite ou mécanisme compatible WAL ; ne pas copier seulement le fichier principal pendant que le service écrit.
- Définir chiffrement, destination externe, fréquence, rotation, contrôle d'accès et alertes d'échec.
- Tester une restauration sur un environnement isolé et vérifier intégrité, rendez-vous, consentements, inbox/outbox et séquences d'identifiants.
- Implémenter SIGTERM/SIGINT : arrêter les nouvelles réceptions/claims, terminer ou libérer les leases, fermer le serveur HTTP, arrêter les timers, puis fermer SQLite.
- Ne pas déployer sur plusieurs instances tant que le stockage, les workers, les verrous et les limites de réservation ne sont pas conçus pour le multi-instance.

Aucune cible d'hébergement ni aucun service externe n'est choisi dans ce document.

## 11. Stratégie de tests et critères d'acceptation

Tests unitaires et intégration SQLite requis :

- ACK après commit seulement ; DB indisponible => non-2xx.
- Batch mixte : valid items persistés, invalid items dead-letter expurgés, aucun item valide perdu.
- Même événement reçu N fois => une seule ligne inbox.
- Crash simulé après commit avant ACK => retry fournisseur dédupliqué.
- Crash après claim => reprise après expiration lease.
- Crash après mutation métier avant outbox => transaction atomique ou replay idempotent sans double réservation.
- Plusieurs événements d'un même contact => ordre déterministe.
- Outbox : succès, rejet permanent, retry, lease expiré, timeout ambigu et statut webhook corrélé.
- Deux workers concurrents => pas de double claim valide ni de mutation dupliquée.
- STOP pendant une réponse/rappel en attente => comportement conforme à la politique approuvée.
- EFFACER => suppression conforme sur tables actives et backups selon politique approuvée.
- Rendez-vous : confirmation explicite, mauvais propriétaire, expiration d'intention, créneau concurrent et retry.
- Redémarrage : aucune ligne durable n'est perdue ; les éléments non terminés sont récupérés.

Critères de sortie :
- tous les tests précédents passent sur Node minimum retenu et Node 22 ;
- migration SQLite non destructive testée sur une copie d'une base antérieure ;
- aucun secret, payload brut non nécessaire, numéro personnel ou texte client dans les logs ;
- CI verte sur le HEAD exact ;
- recette Kapso/WhatsApp réelle sur numéro de test distinct ;
- restauration SQLite vérifiée ;
- revue de sécurité et approbation métier ;
- merge et déploiement autorisés séparément par Wensly.

## 12. Questions de décision à trancher avant implémentation

1. Politique STOP/EFFACER/rétention : quelles données, quelles exceptions, quelles durées ?
2. Relais humain : durée de silence, règle de reprise, propriétaire, notifications et template approuvé hors fenêtre de 24 h ?
3. Rendez-vous : confirmation explicite par « OUI » lié à un récapitulatif, bouton interactif ou autre mécanisme ?
4. Node : maintenir Node >=20.6 en choisissant une dépendance compatible, ou relever le minimum à >=22 ?
5. Kapso : fournir payloads expurgés et documentation du contrat batch, retries, message IDs, phone_number_id, BSUID et statuts sortants ?
6. Numéro de `src/config.js` : confirmer s'il s'agit d'un numéro public d'entreprise ; sinon le déplacer vers une configuration privée.
7. Log CI historique : confirmer si la valeur de téléphone affichée par le run #48722644071 est publique ou privée ; décider si une demande de suppression auprès de GitHub est nécessaire.
8. Historique Git : autoriser ou non une réécriture coordonnée pour retirer l'ancien rapport public ; opération destructive à ne pas lancer sans autorisation.
9. Hébergement : stockage persistant disponible, budget, destination de sauvegarde et fréquence de restauration testée ?

## 13. État des éléments non validés au 11 décembre 2026

| ID | Sujet | État |
|---|---|---|
| A-003 | Handoff/notification owner durable | BLOQUÉ — conception ci-dessus, non implémentée |
| A-004/A-018 | STOP/EFFACER/rétention | BLOQUÉ — décisions Wensly requises |
| A-006 | SIGTERM/SIGINT, backup, Docker/hébergement | NON VALIDÉ — conception seulement |
| A-007 | BSUID | NON VALIDÉ — payload Kapso réel requis |
| A-010/A-014/A-024 | Inbox durable, ACK, déduplication, files | BLOQUÉ — conception seulement |
| A-011 | Outbox, retries et livraison | BLOQUÉ — support idempotence Kapso inconnu |
| A-012/A-021 | Routage multi-numéro et phone_number_id | NON VALIDÉ — schéma et allowlist à confirmer |
| A-015 | Confirmation serveur réservation/annulation | BLOQUÉ — protocole métier à valider |
| A-019 | Node minimum / better-sqlite3 | DÉCISION REQUISE |
| A-023 | Concurrence réservation multi-instance | NON VALIDÉ — une instance reste la contrainte actuelle |
| A-025 | SBOM/audit CVE périodique indépendant | NON VALIDÉ — npm ci « 0 vulnérabilité » n'est pas une preuve exhaustive |
| A-027 | Nature publique/privée du numéro de config | À CONFIRMER |
| A-031 | Valeur affichée dans le log CI historique | À CONFIRMER ; log non supprimé |
| A-033 | Batch invalide et dead-letter | BLOQUÉ — conception seulement |
| A-034 | Timestamp signé / fenêtre anti-rejeu Kapso | NON VALIDÉ — documentation et test requis |
| Réel | Webhook, réponse, livraison WhatsApp/Kapso | NON VALIDÉ — aucun test réel dans cette intervention |
| Exploitation | Backup/restauration, Docker, Windows, monitoring | NON VALIDÉ |
| CI | Node 20, compatibilité réelle et audit CVE indépendant | NON VALIDÉ |

Aucune ligne de ce tableau ne doit être interprétée comme une correction applicative livrée. Ce document prépare la revue d'architecture avec Devin et Wensly.

## 14. Historique

- 2026-12-11 : première proposition à partir de l'audit statique de la branche `fix/senior-audit-2026-12-11`. Aucune migration, modification de runtime, politique de rétention, intégration Kapso ou opération de production effectuée.
