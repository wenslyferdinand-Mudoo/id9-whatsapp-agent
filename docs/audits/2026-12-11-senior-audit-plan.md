# Plan d'audit senior — 2026-12-11

- Dépôt : `wenslyferdinand-Mudoo/id9-whatsapp-agent`
- Baseline : `master` @ `4af970240c943ad29838055710543c6d478a7361`
- Branche : `fix/senior-audit-2026-12-11`, créée depuis cette baseline.
- Portée : audit statique du code, des tests, de la CI et des documents présents dans l'arbre de master.
- Exécution locale : non disponible dans cet environnement ; la CI GitHub Actions sera la preuve d'exécution des changements.
- Gouvernance : aucune action sur PR #10/#19, aucune fermeture d'issue, aucun merge, déploiement ou changement Kapso/Meta.

## 1. Baseline observée

- Workflow `.github/workflows/test.yml` : Node.js 22, `npm ci`, `npm test`, permissions `contents: read`.
- Dernier run master observé : [run #50](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/actions/runs/48686226781), commit `4af9702`, conclusion `success`.
- `package.json` déclare Node `>=20.6`, tandis que le verrouillage de dépendances déclare `better-sqlite3@13.2.0` avec `engines.node >=22` : compatibilité Node 20 non démontrée.
- La suite `npm test` exécute neuf fichiers de test.
- L'arbre de master contient sept modules `src/*.js`, neuf tests, un seul rapport de test, et aucun Dockerfile ni mécanisme de sauvegarde.

## 2. Registre initial des constats

| ID | Gravité | Preuve | Constat / impact | Traitement envisagé |
|---|---|---|---|---|
| A-001 | Élevée | VÉRIFIÉ — `docs/test-reports/2026-12-09-whatsapp-live-validation.md:49` | Un nom de personne et les détails d'un rendez-vous sont exposés dans le dépôt public. Le caractère réellement client est À CONFIRMER. Le commit d'ajout est dans l'historique public. | Anonymiser le fichier courant. Ne pas réécrire l'historique sans décision explicite. |
| A-002 | Élevée | VÉRIFIÉ — `src/server.js:176-184` et `:140` | `kapsoToInternal` rejette tout type non texte avant `process_`; la réponse « écrivez en texte » est inaccessible pour ces événements. La transcription audio n'est pas mappée. | Ajouter un mapping limité de `message.kapso.transcript.text` et conserver une réponse contrôlée pour les médias sans transcription. |
| A-003 | Critique | VÉRIFIÉ — `src/server.js:73-82,146-150`; `src/db.js:6-26` | Les événements de relais et notifications sont en mémoire ; aucune table de demandes humaines ni outbox n'existe sur master. Une notification non envoyée est perdue. | Conception inbox/outbox durable à traiter séparément ; ne pas simuler une garantie de livraison. |
| A-004 | Élevée | VÉRIFIÉ — `src/consent.js`, `src/db.js:25-26,51-58` | STOP/NON change le consentement, mais l'historique et les identifiants de messages ne sont pas effacés ; aucune commande EFFACER n'existe. | DÉCISION requise sur la politique et les durées de rétention avant toute purge automatique. |
| A-005 | Moyenne | VÉRIFIÉ — `src/agent.js:361-400` | Le fournisseur est connu dans la boucle mais n'est ni retourné ni journalisé comme fournisseur gagnant. | Retourner un identifiant de fournisseur non sensible et tester le fallback. |
| A-006 | Élevée | VÉRIFIÉ — `src/server.js:267-279`, arbre Git | Pas de gestion SIGTERM/SIGINT, sauvegarde SQLite, Dockerfile ou procédure de restauration. | À traiter après conception d'exploitation et tests CI Linux ; pas de choix d'hébergeur implicite. |
| A-007 | Moyenne | VÉRIFIÉ — `src/server.js:164-190` | Les identifiants non téléphoniques/BSUID sont rejetés et ignorés sans réponse. | À CONFIRMER avec le contrat de payload Kapso et une décision de traitement des BSUID. |
| A-008 | Faible | VÉRIFIÉ — `test/agent.test.js:1,22-23`, `test/gemini.test.js:1,19-20` | BOM UTF-8 et chaînes de test mojibakées. | Corriger l'encodage sans changer le sens des tests. |
| A-009 | Moyenne | VÉRIFIÉ — `src/server.js:85-92` | La Map `hits` conserve les clés des numéros après expiration ; croissance mémoire possible. | Nettoyage borné sans relâcher le quota d'un contact actif. |
| A-010 | Critique | VÉRIFIÉ — `src/server.js:241-249`, `src/db.js:48-49` | HTTP 200 est envoyé avant la persistance ; ensuite `seen` marque le message avant son traitement. Crash/échec après ACK : perte définitive et aucun retry. | BLOQUÉ pour correction fiable sans architecture de file durable et tests de reprise. |
| A-011 | Élevée | VÉRIFIÉ — `src/server.js:51-70,142-150` | `sendText` retourne un booléen ignoré ; aucun outbox ni retry durable des réponses client/owner. | À traiter avec A-003/A-010, pas de retry ad hoc qui pourrait dupliquer. |
| A-012 | Moyenne | VÉRIFIÉ — `src/server.js:25-46` | Détection du numéro par recherche de chiffres dans le JSON sérialisé ; sélection automatique si un seul numéro est listé. Risque d'ambiguïté multi-numéro. | Valider le schéma Kapso réel avant de changer le mapping. |
| A-013 | Faible | VÉRIFIÉ — `README.md:20`, `.env.example:7` | README indique Kapso ; commentaire .env.example mentionne encore « webhook meta ». H13 est infirmée pour README mais une incohérence documentaire subsiste. | Corriger le commentaire. |
| A-014 | Moyenne | VÉRIFIÉ — `src/server.js:155-162,214-255` | La clé d'idempotence HTTP est en mémoire et optionnelle ; la déduplication persistante par ID WhatsApp est séparée, mais l'ACK prématuré domine le risque. | Conserver HMAC et déduplication ; traiter avec file durable. |
| A-015 | Moyenne | VÉRIFIÉ — `src/agent.js:57-103,168-202` | Schémas d'outils incomplets ; validation serveur limitée aux champs obligatoires et au service. Confirmation de réservation/annulation essentiellement portée par le prompt. | Renforcer validation de type/format ; conception dédiée pour une confirmation métier vérifiable. |
| A-016 | Moyenne | VÉRIFIÉ — `src/agent.js:204-270,330-358` | Limite de six tours présente ; plusieurs tool calls d'une même réponse sont exécutés, y compris après une mutation. | Tester et empêcher les mutations multiples ambiguës avant tout changement. |
| A-017 | Moyenne | VÉRIFIÉ — `src/reminders.js:58-69` | Les ticks asynchrones peuvent se chevaucher si un envoi dure plus que l'intervalle ; absence de claim atomique. | Ajouter un verrou d'exécution local et un test de concurrence si cela reste compatible. |
| A-018 | Moyenne | VÉRIFIÉ — `src/db.js:6-26`, `src/booking.js:31-105` | Pas d'index dédié aux recherches par téléphone/rappels ; tables history, seen_messages, muted et appointments sans purge démontrée. | Index non destructifs possibles ; rétention = DÉCISION. |
| A-019 | Moyenne | VÉRIFIÉ — `package.json`, `package-lock.json`, workflow | Node déclaré >=20.6 mais better-sqlite3 verrouillé annonce Node >=22 ; CI ne teste que Node 22. | DÉCISION sur le niveau Node supporté ou dépendance compatible ; ne pas modifier le lock sans exécution. |
| A-020 | Faible | VÉRIFIÉ — `src/server.js:218-220` | `/health` répond toujours 200 sans vérifier la base ou la capacité de traitement. | Distinguer liveness/readiness dans une évolution séparée. |
| A-021 | Moyenne | VÉRIFIÉ — `src/server.js:25-46,243-245` | `phone_number_id` reçu est appris avant validation du message et sans vérification d'association au numéro d'agence. | BLOQUÉ jusqu'à validation du payload et du routage multi-numéro Kapso. |
| A-022 | Faible | VÉRIFIÉ — `.github/workflows/test.yml` | Actions référencées par tags majeurs, pas par SHA immuable ; permissions de workflow limitées à lecture. | Risque de chaîne d'approvisionnement à arbitrer ; aucune modification urgente sans politique de pinning. |
| A-023 | Moyenne | VÉRIFIÉ — `src/booking.js:57-75` | Limite de deux RDV contrôlée par lecture puis insertion, sans transaction englobante ; la sérialisation n'est que par instance/processus. | Test de concurrence et stratégie multi-instance à définir. |
| A-024 | Moyenne | VÉRIFIÉ — `src/server.js:95-100,241-249` | Files par numéro uniquement en mémoire et aucune limite globale de jobs/numéros en attente ; les messages pré-consentement entrent aussi dans la file. | BLOQUÉ avec A-010 ; limiter sans perdre les messages exige une file durable. |
| A-025 | À confirmer | NON VALIDÉ — aucun audit de vulnérabilités disponible dans le workflow | Aucun `npm audit`/SBOM n'est exécuté dans la CI ; les versions verrouillées ont été inventoriées mais non auditées contre une base CVE à jour. | Audit dépendances séparé ; ne pas déclarer les dépendances sûres. |

## 3. Hypothèses H1–H13

- H1 : PARTIELLE — le rapport public contient un nom et des détails de rendez-vous ; l'identité réelle de la personne n'est pas confirmée. Le fichier a été introduit par le commit public `05b6f582bd61f08528e9c332dd90a65745917205`.
- H2 : CONFIRMÉE — le convertisseur accepte uniquement `message.type === "text"`; le traitement média n'est donc pas atteint. La transcription n'est pas lue.
- H3 : CONFIRMÉE — aucune table de relais/outbox ; l'envoi owner est en mémoire et son booléen est ignoré.
- H4 : CONFIRMÉE — STOP/NON met à jour le statut, mais aucune suppression d'historique ou commande EFFACER.
- H5 : CONFIRMÉE — `handleMessage` retourne uniquement `reply` et `events`.
- H6 : CONFIRMÉE — aucun handler d'arrêt, backup ni Dockerfile dans l'arbre de master.
- H7 : CONFIRMÉE — les identifiants alphanumériques sont rejetés puis ignorés.
- H8 : CONFIRMÉE — BOM et mojibake présents dans les deux tests cités.
- H9 : CONFIRMÉE — les clés `hits` ne sont supprimées que si le même numéro revient ; pas de purge globale.
- H10 : CONFIRMÉE — ACK avant `seen`, puis `seen` avant enqueue/traitement.
- H11 : CONFIRMÉE — le résultat de `sendText` n'est pas utilisé et aucun outbox n'existe.
- H12 : PARTIELLE — heuristique JSON + fallback mono-numéro vérifiés ; mauvais routage réel non reproduit.
- H13 : INFIRMÉE pour README ; commentaire `.env.example` incohérent.

## 4. Plan de correction proposé

1. Corriger la fuite documentaire actuelle et les encodages de tests.
2. Corriger le mapping des transcriptions audio Kapso et répondre de façon contrôlée aux autres types supportés par le convertisseur.
3. Borner/nettoyer la Map anti-abus sans diminuer les limites par contact.
4. Ajouter la traçabilité du fournisseur réellement gagnant sans journaliser le texte client.
5. Valider strictement les arguments des outils côté serveur et tester les cas malformés.
6. Empêcher le chevauchement local des cycles de rappels.
7. Aligner la documentation Kapso.
8. Chaque correction sera isolée dans un commit Conventional Commit et accompagnée d'un test inclus dans `npm test`.

## 5. Décisions requises

- Politique STOP/EFFACER : effacement immédiat de l'historique, des identifiants d'événements et des demandes ? Quelles exceptions légales/comptables pour les rendez-vous ?
- Durées de rétention distinctes : history, seen_messages, demandes humaines, rendez-vous passés/annulés, journaux.
- Relais humain : durée de silence, condition de réactivation, et template WhatsApp owner approuvé hors fenêtre de 24 h.
- BSUID : prise en charge ou rejet explicite, et parcours de réponse compatible Kapso.
- Compatibilité Node : maintenir >=20.6 avec une version better-sqlite3 compatible, ou relever le minimum à >=22.
- Hébergement et sauvegarde : cible, stockage persistant, fréquence, rotation, destination externe et procédure de restauration.
- Historique Git public : accepter que le nom déjà commité reste accessible, ou autoriser ultérieurement une réécriture coordonnée de l'historique (impact sur toutes les branches/PR).
- Confirmation des réservations/annulations : valider un protocole explicite serveur (état de confirmation) au-delà du seul prompt LLM.

## 6. Éléments bloqués / non validés

- Aucune exécution locale de `npm ci`/ `npm test` dans cet environnement ; la CI GitHub Actions est le mécanisme de preuve.
- Aucun appel réel Kapso/WhatsApp, fournisseur IA, webhook signé de production ou statut de livraison.
- Aucun test Docker ou déploiement d'hébergement.
- Aucune restauration réelle SQLite.
- Aucune vérification exhaustive des CVE par `npm audit`.
- Le rapport public peut être anonymisé dans le HEAD de la branche, mais son contenu historique reste dans Git tant qu'aucune réécriture autorisée n'est effectuée.

## 7. Risques résiduels prioritaires

1. Perte définitive d'événements après ACK (A-010) et échec de réponses sortantes (A-011).
2. Relais humain non durable (A-003).
3. Effacement/rétention non définis (A-004/A-018).
4. Confirmation métier reposant principalement sur le LLM (A-015/A-016).
5. Routage du numéro professionnel et BSUID non validés (A-007/A-012/A-021).
6. Exploitation, sauvegarde et arrêt non démontrés (A-006).
