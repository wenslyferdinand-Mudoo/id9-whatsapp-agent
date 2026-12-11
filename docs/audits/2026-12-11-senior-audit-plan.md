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

Les constats ci-dessous décrivent l'état de **master au SHA de baseline** ; les corrections sont suivies dans la colonne traitement et la section 8.

| ID | Gravité | Preuve | Constat / impact | Traitement envisagé |
|---|---|---|---|---|
| A-001 | Élevée | VÉRIFIÉ — `docs/test-reports/2026-12-09-whatsapp-live-validation.md:49` | Un nom de personne et les détails d'un rendez-vous sont exposés dans le dépôt public. Le caractère réellement client est À CONFIRMER ; le commit d'ajout reste dans l'historique public. | Rapport courant anonymisé ; ne pas réécrire l'historique sans décision explicite. |
| A-002 | Élevée | VÉRIFIÉ — `src/server.js:169-190`, `:133-135` | Le convertisseur master rejetait les types non texte ; la réponse média était inaccessible et la transcription audio Kapso n'était pas mappée. | Corrigé : transcription `message.kapso.transcript.text`, réponses contrôlées aux médias, textes interactifs. |
| A-003 | Critique | VÉRIFIÉ — `src/server.js:74-84,136-145`, `src/db.js:6-26` | Aucun enregistrement durable des demandes de relais ni outbox owner ; les événements restent en mémoire et un envoi non accepté n'est pas repris. | BLOQUÉ : architecture inbox/outbox et tests de reprise nécessaires. |
| A-004 | Élevée | VÉRIFIÉ — `src/consent.js:7-21`, `src/db.js:25-26,51-58` | STOP/NON change le consentement mais ne supprime pas l'historique ; aucune commande EFFACER. | DÉCISION sur la politique et les durées de rétention avant toute purge. |
| A-005 | Moyenne | VÉRIFIÉ — `src/agent.js:361-400` | Le fournisseur gagnant n'était ni retourné ni journalisé. | Corrigé : identifiant fournisseur retourné/journalisé sans contenu client. |
| A-006 | Élevée | VÉRIFIÉ — `src/server.js:273-279`, arbre Git | Pas de gestion SIGTERM/SIGINT, sauvegarde SQLite, Dockerfile ni procédure de restauration. | BLOQUÉ/DÉCISION : concevoir l'exploitation, le stockage et la restauration avant ajout. |
| A-007 | Moyenne | VÉRIFIÉ — `src/server.js:160-167,169-190` | Les identifiants non téléphoniques/BSUID sont rejetés et ignorés sans réponse. | DÉCISION et validation du payload Kapso réel avant prise en charge. |
| A-008 | Faible | VÉRIFIÉ — `test/agent.test.js:1,22-23`, `test/gemini.test.js:1,19-20` | BOM UTF-8 et chaînes de test mojibakées. | Corrigé ; tests d'hygiène ajoutés. |
| A-009 | Moyenne | VÉRIFIÉ — `src/server.js:86`, `src/rate-limit.js` (branche) | La Map hits de master conservait les clés expirées ; croissance mémoire possible. | Corrigé : limiteur borné à 10 000 clés, purge amortie, mode fermé à capacité. |
| A-010 | Critique | VÉRIFIÉ — `src/server.js:225-254`, `src/db.js:48-49` | HTTP 200 est envoyé avant persistance ; ensuite seen marque le message avant son traitement. Crash/échec après ACK : perte définitive sans retry. | BLOQUÉ : file durable et états de reprise requis. |
| A-011 | Élevée | VÉRIFIÉ — `src/server.js:52-70,74-84,136-143` | `sendText` retourne un booléen ignoré ; pas d'outbox/retry durable pour les réponses client/owner. | BLOQUÉ avec A-003/A-010 ; pas de retry mémoire ad hoc. |
| A-012 | Moyenne | VÉRIFIÉ — `src/server.js:31-46,160-166` | Détection du numéro par recherche de chiffres dans le JSON sérialisé ; priorité à `conversation.phone_number` ; fallback mono-numéro. Mauvais routage multi-numéro possible. | BLOQUÉ jusqu'à validation du schéma Kapso réel et des comptes liés. |
| A-013 | Faible | VÉRIFIÉ — `README.md:20`, `.env.example:7` | README indiquait Kapso ; le commentaire .env.example mentionnait « webhook meta ». | Corrigé dans .env.example ; README précise les fournisseurs configurables. |
| A-014 | Moyenne | VÉRIFIÉ — `src/server.js:147-157,241-255`, `src/db.js:25,48-49` | Clé HTTP d'idempotence en mémoire et optionnelle ; déduplication persistante séparée par ID WhatsApp ; ACK prématuré reste dominant. | BLOQUÉ avec A-010 ; conserver HMAC et déduplication, concevoir une file durable. |
| A-015 | Élevée | VÉRIFIÉ — `src/agent.js:57-108,176-203` | Schémas d'outils et validation serveur insuffisants ; confirmation réservation/annulation surtout portée par le prompt. | Validation de types/formats corrigée ; confirmation serveur reste une décision/conception requise. |
| A-016 | Moyenne | VÉRIFIÉ — `src/agent.js:204-270,330-358` | Plusieurs tool calls d'une réponse pouvaient muter l'état après une première mutation. | Corrigé : une mutation métier par traitement ; test de deux réservations. |
| A-017 | Moyenne | VÉRIFIÉ — `src/reminders.js:58-69` | Les ticks asynchrones pouvaient se chevaucher dans une instance. | Corrigé par single-flight local ; multi-instance non couvert. |
| A-018 | Moyenne | VÉRIFIÉ — `src/db.js:6-26,39-58`, `src/booking.js:89-105` | Pas de purge démontrée pour history, seen_messages, muted et appointments ; index de recherche limités. | DÉCISION rétention ; indexation supplémentaire à mesurer avant ajout. |
| A-019 | Moyenne | VÉRIFIÉ — `package.json:10-17`, `package-lock.json` (métadonnées better-sqlite3), workflow | Node déclaré >=20.6 alors que better-sqlite3 13.2.0 annonce Node >=22 ; CI ne teste que Node 22. | DÉCISION : maintenir Node 20 avec dépendance compatible ou relever le minimum à 22. |
| A-020 | Faible | VÉRIFIÉ — master `src/server.js:218-220` | `/health` répondait toujours 200 sans contrôle SQLite/readiness. | Corrigé : /health reste liveness ; /ready vérifie SQLite et retourne 503 si indisponible. |
| A-021 | Moyenne | VÉRIFIÉ — `src/server.js:23-28,248-253` | `phone_number_id` reçu est appris après HMAC mais avant validation du message, sans vérifier son association au numéro d'agence. | BLOQUÉ jusqu'à validation du payload et du routage multi-numéro Kapso. |
| A-022 | Faible | VÉRIFIÉ — `.github/workflows/test.yml:16-21` | Actions initialement référencées par tags majeurs, non SHA immuable. | Corrigé : actions v5 épinglées par SHA, runtime Node 24 ; permissions lecture conservées. |
| A-023 | Moyenne | VÉRIFIÉ — `src/booking.js:57-75` | Limite de deux RDV vérifiée par lecture puis insertion sans transaction englobante ; sérialisation seulement par instance/processus. | À VÉRIFIER pour multi-instance ; README impose une instance unique. |
| A-024 | Moyenne | VÉRIFIÉ — `src/server.js:88-93,95-100,246-254` | Files par numéro en mémoire, sans limite globale ; messages pré-consentement aussi enfilés. | BLOQUÉ avec A-010 ; limiter sans perdre des messages exige une file durable. |
| A-025 | Faible | VÉRIFIÉ — logs CI #48723490066 | `npm ci` affiche « found 0 vulnerabilities » pour 77 paquets audités ; pas de job SBOM/audit CVE indépendant et périodique. | Audit indépendant périodique recommandé ; ne pas présenter le résultat npm comme garantie exhaustive. |
| A-026 | Moyenne | VÉRIFIÉ — master `src/server.js:264-270`, `.env.example` | Le démarrage n'acceptait que Gemini/Claude alors que LLM_PROVIDER documente aussi Groq/OpenRouter/OpenAI. | Corrigé : toute clé IA supportée suffit ; test de démarrage Groq seul. |
| A-027 | Moyenne | VÉRIFIÉ (présence) / À CONFIRMER (nature) — `src/config.js:10` | Un numéro déclaré comme numéro de l'agence est codé en dur dans la configuration publique ; sa nature personnelle/privée n'est pas établie. | DÉCISION : confirmer qu'il est public d'entreprise ou le déplacer en variable d'environnement. |
| A-028 | Moyenne | VÉRIFIÉ — `src/reminders.js:56-83` | Les cycles de rappels pouvaient se chevaucher dans une instance. | Corrigé par single-flight local et test concurrent. |
| A-029 | Élevée | VÉRIFIÉ — `src/agent.js:57-108,176-203` | Les outils n'imposaient pas strictement types/formats ni rejet des propriétés supplémentaires. | Corrigé : validation serveur stricte ; tests d'arguments malformés. |
| A-030 | Élevée | VÉRIFIÉ — `src/agent.js:205-240` | Plusieurs mutations métier d'une même réponse LLM pouvaient être exécutées. | Corrigé : une mutation par traitement ; test de deux réservations simultanées. |
| A-031 | Moyenne | VÉRIFIÉ — run CI #48722644071 / À CONFIRMER pour la nature du numéro | Une assertion intermédiaire a affiché une valeur téléphonique préexistante du fixture master ; le log historique reste accessible malgré le fixture synthétique final. | BLOQUÉ : confirmer si la valeur est publique ou personnelle et décider d'une éventuelle demande de suppression du log. |
| A-032 | Faible | VÉRIFIÉ — CI #48723177393 | Le test d'hygiène a échoué sur une expression régulière mal échappée après l'ajout du contrôle de pinning des actions. | Corrigé dans `198045b1` ; CI finale PASS. |
| A-033 | Moyenne | VÉRIFIÉ — `src/server.js:233-253`, `test/server.test.js` | Un batch peut contenir un objet sans message exploitable ; le webhook répond 200, ignore l'élément et n'a ni dead-letter ni métrique durable. | BLOQUÉ avec la file durable : isoler/persister les éléments invalides sans faire retraiter les éléments valides du même batch. |
| A-034 | Faible | VÉRIFIÉ — `src/server.js:199-203`, `src/db.js:25,48-49` | HMAC vérifié sur corps brut avec comparaison constante ; pas de timestamp signé/fenêtre de rejeu. L'ID WhatsApp persistant bloque le rejeu exact tant que la base est conservée. | À VÉRIFIER : confirmer si Kapso fournit un timestamp signé exploitable ; ne pas supposer un header. |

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
