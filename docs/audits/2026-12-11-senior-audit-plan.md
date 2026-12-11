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
| A-022 | Faible | VÉRIFIÉ — `.github/workflows/test.yml:16-21` | Actions initialement référencées par tags majeurs, pas par SHA immuable. | Corrigé : actions checkout/setup-node épinglées par SHA sur des versions v5 exécutées avec Node 24 ; permissions lecture conservées. |
| A-023 | Moyenne | VÉRIFIÉ — `src/booking.js:57-75` | Limite de deux RDV contrôlée par lecture puis insertion, sans transaction englobante ; la sérialisation n'est que par instance/processus. | Test de concurrence et stratégie multi-instance à définir. |
| A-024 | Moyenne | VÉRIFIÉ — `src/server.js:95-100,241-249` | Files par numéro uniquement en mémoire et aucune limite globale de jobs/numéros en attente ; les messages pré-consentement entrent aussi dans la file. | BLOQUÉ avec A-010 ; limiter sans perdre les messages exige une file durable. |
| A-025 | À confirmer | VÉRIFIÉ — logs CI #48722330198 | `npm ci` a affiché « found 0 vulnerabilities » pour 77 paquets ; aucun job `npm audit`/SBOM dédié ni scan indépendant n'est configuré. | Conserver le résultat observé, prévoir un audit explicite périodique. |

| A-026 | Moyenne | VÉRIFIÉ — `src/server.js:264-270`, `.env.example` | Le démarrage n'acceptait que Gemini/Claude alors que `LLM_PROVIDER` documente aussi Groq/OpenRouter/OpenAI. | Corrigé : toute clé IA supportée suffit ; test de démarrage Groq seul. |
| A-032 | Faible | VÉRIFIÉ — CI #48723177393 | Le test d'hygiène a échoué sur une expression régulière mal échappée après l'ajout du contrôle de pinning des actions. | Corrigé dans `198045b1` ; CI finale PASS. |
| A-033 | Moyenne | VÉRIFIÉ — `src/server.js:233-253`, `test/server.test.js` | Un batch peut contenir un objet sans message exploitable ; le webhook répond 200, ignore l'élément et n'a ni dead-letter ni métrique durable. | BLOQUÉ avec la file durable : rejeter tout le batch pourrait faire retraiter les éléments valides ; isoler/persister les éléments invalides. |
| A-034 | Faible | VÉRIFIÉ — `src/server.js:199-203`, `src/db.js:25,48-49` | HMAC vérifié sur le corps brut et comparaison constante ; pas de timestamp signé/fenêtre de rejeu. L'ID WhatsApp persistant bloque le rejeu exact tant que la base est conservée. | À VÉRIFIER : vérifier si Kapso fournit un timestamp signé exploitable ; ne pas ajouter un header supposé. |
| A-027 | À confirmer | VÉRIFIÉ — `src/config.js:10` | Un numéro de l'agence est codé en dur dans la configuration publique. Le fait qu'il soit personnel/privé n'est pas établi. | Décision : confirmer qu'il s'agit d'un numéro public d'entreprise ou le déplacer en variable d'environnement. |
| A-028 | Moyenne | VÉRIFIÉ — `src/reminders.js:56-83` | Les cycles de rappels pouvaient se chevaucher dans une instance. | Corrigé par un verrou single-flight local et test concurrent. |
| A-029 | Élevée | VÉRIFIÉ — `src/agent.js:57-108,176-203` | Les schémas et validations serveur n'imposaient pas de types/formats stricts ni le rejet des propriétés supplémentaires. | Corrigé : validation serveur stricte ; tests d'arguments malformés. |
| A-030 | Élevée | VÉRIFIÉ — `src/agent.js:205-240` | Plusieurs mutations métier d'une même réponse LLM pouvaient être exécutées. | Corrigé : une mutation par tour ; test de deux réservations simultanées. |
| A-031 | Moyenne | VÉRIFIÉ — run CI #48722644071 | Une assertion d'un run intermédiaire a affiché une valeur de téléphone préexistante du fixture master ; le log historique reste accessible même si le fixture final est synthétique. | À CONFIRMER : nature publique/personnelle du numéro et éventuelle demande de suppression du log auprès de GitHub. |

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


## 8. Résultats d'implémentation et preuves

### Corrections appliquées

| Constat | Correction | Commit(s) | Test / preuve |
|---|---|---|---|
| A-001 | Rapport courant anonymisé ; l'historique Git n'a pas été réécrit. | `36c06cdf` | `test/repository-hygiene.test.js` |
| A-002 | Transcription audio `message.kapso.transcript.text` et réponses contrôlées pour médias sans texte ; réponses interactives textuelles reconnues. | `55e59304`, `2a72c63f` | `test/server.test.js`, `test/consent.test.js` |
| A-005 | Fournisseur réellement gagnant retourné et journalisé sans numéro/texte client. | `29e3382b` | `test/provider-trace.test.js` |
| A-008 | BOM retirés et mojibake corrigé dans les tests agent/Gemini. | `36c06cdf`, `5e8c6f61` | `test/repository-hygiene.test.js` |
| A-009 | Limiteur glissant extrait dans un module borné à 10 000 numéros ; nettoyage amorti tous les 128 appels, refus en mode fermé à capacité. | `40d034c5`, `ab3736ec` | `test/rate-limit.test.js` |
| A-013 | Commentaire `.env.example` aligné sur Kapso ; README précise les fournisseurs principaux configurables. | `36c06cdf`, `196a6566` | `test/repository-hygiene.test.js` |
| A-015 | Schémas stricts, rejet des propriétés inconnues, types/longueurs/date/heure/ID validés côté serveur. | `3856cb5e`, `3c400b84`, `b2ca335e` | `test/providers.test.js` |
| A-016 | Une seule mutation métier autorisée par tour LLM. | `42b4ce5f`, `361028db` | `test/providers.test.js` |
| A-017/A-028 | Verrou single-flight contre le chevauchement des ticks de rappels dans une instance. | `8d2cb3de`, `614c219c` | `test/reminder-single-flight.test.js` |
| A-020 | Ajout de `/ready` avec test de succès SQLite et d'indisponibilité ; `/health` reste liveness. | `97cd78d8`, `198045b1` | `test/server.test.js` |
| A-022 | Actions GitHub épinglées par SHA sur v5/Node24. | `97cd78d8`, `198045b1`, `651d7ae9` | `test/repository-hygiene.test.js` |
| A-026 | Validation de démarrage accepte toute clé fournisseur prise en charge. | `ae031619`, `04f3fbbc` | `test/provider-config.test.js` |

### CI observée

- Baseline master : [run #50](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/actions/runs/48686226781), SUCCESS sur `4af9702`.
- Branche PR #25 : [run PR #48723342816](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/actions/runs/48723342816) et [run push #48723336416](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/actions/runs/48723336416), SUCCESS sur `651d7ae95cc98f1ffc02592256dd007e2253d31d`.
- Runner : Node.js 22.23.5, npm 10.9.9 ; `npm ci` a installé 76 paquets et indiqué 0 vulnérabilité sur 77 paquets audités.
- `npm test` exécute 14 fichiers de test ; toutes les étapes du job CI final sont PASS.
- Le HEAD du code applicatif validé est `651d7ae95cc98f1ffc02592256dd007e2253d31d` ; le commit documentaire de clôture est `47e9b9856f456f618884281e7baabf508e3ac92b` (rapport/mémoire uniquement).
- L'exécution locale n'a pas été réalisée ; la preuve d'exécution est GitHub Actions.

### Échecs CI intermédiaires corrigés

- Run #48721905504 : assertion de test trop stricte sur le message d'erreur de validation d'un motif vide.
- Run #48722067545 : le test d'hygiène a révélé deux séquences mojibakées restantes dans `test/gemini.test.js`.
- Run #48722263635 : le test de démarrage a révélé une référence `PROVIDERS` non définie dans `src/server.js` ; corrigée dans `04f3fbbc`.
- Runs #48722644071/#48722698359 : une fixture de normalisation attendait une valeur synthétique alors que l'entrée conservait l'ancien numéro d'agence du test master ; fixture remplacée par une valeur synthétique dans `51a0314b`.
- Run #48723177393 : `SyntaxError: Invalid regular expression flags` dans le nouveau test de pinning ; motif corrigé dans `198045b1`.
- Corrections publiées ensuite ; runs #48723336416 et #48723342816 PASS. Aucun échec n'a été masqué.
- Le log intermédiaire #48722644071 a affiché la valeur de téléphone préexistante du fixture master dans le détail d'une assertion. Le code de test final n'utilise plus cette valeur ; le log historique de l'exécution reste conservé par GitHub Actions. La nature publique ou personnelle du numéro doit être confirmée par Wensly.

## 9. Statut final des constats

- **TERMINÉ sur cette branche** : A-001 (fichier courant seulement), A-002, A-005, A-008, A-009, A-013, A-015 (validation d'arguments), A-016 (mutation unique), A-017/A-028, A-020 (/ready SQLite), A-022 (actions SHA/v5 Node24), A-026, A-032.
- **BLOQUÉ** : A-003, A-006, A-010, A-011, A-012, A-014, A-021, A-024, A-031, A-033. Ils exigent une architecture durable inbox/outbox, des preuves Kapso, une validation du routage ou une confirmation sur les logs ; un retry mémoire serait dangereux.
- **DÉCISION** : A-004/A-018 (rétention et effacement), A-007 (BSUID), A-019 (Node >=20.6 vs better-sqlite3 >=22), A-027 (nature publique/privée du numéro de configuration), confirmation serveur des réservations/annulations et réécriture historique Git.
- **À VÉRIFIER** : A-023 (concurrence hors instance unique), A-025 (audit CVE indépendant), A-034 (timestamp/rejeu Kapso).

## 10. Limites et risques résiduels

- Le rapport a été anonymisé dans le HEAD de la branche ; le commit historique `05b6f582bd61f08528e9c332dd90a65745917205` conserve l'ancienne version. Pas de réécriture d'historique sans autorisation.
- L'ACK webhook précède toujours la persistance ; `seen` précède toujours le traitement. Perte après crash toujours possible.
- Les envois client/owner ne disposent toujours pas d'outbox/retry durable ; les demandes de relais ne sont pas persistées.
- STOP/NON ne supprime toujours pas l'historique ; aucune commande EFFACER n'est implémentée. Aucun choix de rétention n'a été présumé.
- La confirmation de réservation/annulation demeure principalement une instruction au LLM ; la barrière serveur explicite n'est pas implémentée.
- Aucun test réel Kapso/WhatsApp, aucun statut de livraison, aucun test Docker/hébergement/restauration ou Windows.
- Le numéro configuré dans `src/config.js` est déclaré comme numéro de l'agence ; sa nature personnelle ou publique doit être confirmée par Wensly.
- Les tests du HEAD final utilisent uniquement des numéros synthétiques de forme `509000000xx`. Les logs d'un run intermédiaire ne sont pas réécrits par la correction du dépôt.
- Le résultat « 0 vulnérabilité » est celui affiché par `npm ci` dans ce run ; ce n'est pas un audit de sécurité exhaustif ni une garantie future.

## 11. Recommandation

Ne pas fusionner cette PR avant :
1. décision sur STOP/EFFACER/rétention et confirmation serveur des rendez-vous ;
2. conception et tests d'une file durable inbox/outbox pour messages et handoff ;
3. validation du routage multi-numéro et BSUID sur des payloads réels Kapso ;
4. décision de compatibilité Node et validation de sauvegarde/restauration ;
5. recette réelle WhatsApp/Kapso et revue finale de la PR.
