# ID9 WhatsApp Agent — mémoire centrale du projet

> Document vivant de continuité stratégique et technique.  
> Dernière mise à jour : 10 décembre 2026  
> Dépôt : `wenslyferdinand-Mudoo/id9-whatsapp-agent`  
> Branche de cette mémoire : `docs/project-memory` (créée depuis `master`)  
> Référence applicative observée pendant cette mise à jour : `master` @ `84bce4feb43c07eb589e4b974c8800832b4cf80b`

## 1. Rôle de cette mémoire

Cette page est la référence de continuité du projet. Elle doit permettre à ChatGPT, Wensly, Windsurf, Devin et tout intervenant autorisé de comprendre rapidement :

- la mission et les objectifs d'ID9 WhatsApp Agent ;
- l'architecture et les contraintes connues ;
- les décisions techniques et métier déjà prises ;
- les fonctionnalités intégrées, en cours ou non validées ;
- les risques, blocages, preuves et prochaines étapes.

Cette mémoire complète le code, les tests, les issues et les rapports détaillés. Elle ne remplace aucune preuve technique. En cas de divergence, le code du commit examiné et les résultats reproductibles priment sur ce document.

### Règles de qualification des informations

- **VÉRIFIÉ** : observé dans le dépôt, une PR/issue GitHub, un test ou une preuve explicitement identifiée.
- **RAPPORTÉ** : communiqué dans une conversation ou un rapport, mais pas revérifié indépendamment dans cette mise à jour.
- **À CONFIRMER** : hypothèse, constat d'audit statique ou état externe qui exige une vérification.
- **DÉCISION** : règle ou orientation explicitement retenue.
- **NON VALIDÉ** : ne doit pas être présenté comme une capacité opérationnelle.

Ne jamais transformer un test simulé en preuve de fonctionnement réel WhatsApp ou de production.

## 2. Identité et mission

**Projet :** ID9 WhatsApp Agent — assistant WhatsApp d'Impact Digital 9 Agency.

**Mission cible :** construire un assistant commercial autonome, sécurisé, fiable et disponible 24 h/24, capable de :
- accueillir les clients et répondre dans leur langue ;
- comprendre et qualifier les besoins ;
- présenter uniquement les services, tarifs et conditions validés ;
- gérer les rendez-vous : disponibilité, création après confirmation explicite, consultation et annulation ;
- conserver les demandes commerciales et devis ;
- notifier l'équipe et transférer les cas complexes à un humain ;
- assurer le suivi dans le respect du consentement et des règles WhatsApp.

**Principe métier non négociable :** aucune invention de tarif, disponibilité, délai, condition, moyen de paiement ou statut de demande. Si l'information n'est pas validée, l'agent doit demander une précision ou transférer à un humain.

**Langues visées :** français, créole haïtien et anglais. La couverture réelle de chaque parcours doit être testée.

## 3. Gouvernance et garde-fous

1. Une tâche active à la fois ; branche dédiée et Pull Request pour toute modification applicative.
2. Examiner le HEAD, le diff, les dépendances et les tests avant modification.
3. ChatGPT définit le périmètre, les critères et vérifie les preuves ; Windsurf/Devin interviennent sur une tâche isolée. Un seul agent modifie le code à la fois.
4. Aucun secret, fichier `.env`, donnée client ou numéro personnel non anonymisé dans GitHub, les logs ou les rapports.
5. Aucun merge, déploiement, changement Kapso/Meta, dépense, activation payante ou changement du numéro officiel sans GO explicite de Wensly.
6. Une tâche n'est déclarée terminée qu'avec preuves : commit/PR, tests, CI et test réel lorsque nécessaire.
7. Ne pas supprimer de données réelles pendant le développement ; utiliser des données synthétiques.
8. Toujours distinguer code modifié, tests automatisés réussis, validation d'intégration réelle et fonctionnement en production.

## 4. Architecture et état technique observés sur master

### Stack identifiée

- Node.js, modules ES ; version minimale déclarée : Node >= 20.6.
- Express 5.
- SQLite via `better-sqlite3`.
- Luxon pour dates et fuseaux.
- Intégrations IA déclarées : Gemini, Groq, OpenRouter, OpenAI et Claude.
- Kapso comme intégration WhatsApp et API de messagerie.
- GitHub Actions pour les tests.

### Modules et responsabilités documentés dans README

| Composant | Responsabilité connue |
|---|---|
| `src/server.js` | Serveur HTTP, webhook Kapso, validation HMAC, déduplication, consentement, file par client, anti-abus et envoi |
| `src/consent.js` | Activation et désactivation explicites du bot par contact |
| `src/agent.js` | Conversation IA et outils métier |
| `src/booking.js` | Logique de réservation |
| `src/db.js` | Persistance SQLite |
| `src/reminders.js` | Rappels de rendez-vous J-1 optionnels |
| `src/config.js` | Identité de l'agence, horaires, services, fuseau et paramètres métier |
| `test/` | Tests automatisés |
| `.github/workflows/test.yml` | CI décrite dans la feuille de route existante |

### Configuration métier visible sur master

- Fuseau : `America/Port-au-Prince`.
- Durée de rendez-vous déclarée : 30 minutes.
- Horizon de réservation : 21 jours.
- Préavis minimal : 2 heures.
- Maximum déclaré : 2 rendez-vous futurs par numéro.
- Limiteur déclaré : 20 messages par 10 minutes et par client.
- Horaires déclarés : du lundi au samedi, 09:00–17:00.
- Services présents dans la configuration : consultation stratégique, shooting/photographie, création de contenu, gestion des réseaux sociaux, branding, design graphique, packaging, motion design/3D, web et suivi de projet.

Ces paramètres sont des valeurs de code observées, pas une confirmation qu'ils ont tous été approuvés commercialement ou validés en production. Les vérifier avec le propriétaire avant toute exposition client.

### Comportements documentés dans README

- Consentement : message `ID9`, puis acceptation `OUI`; refus/arrêt via `NON` ou `STOP`.
- Les contacts inactifs ne doivent pas recevoir de réponse automatique.
- Réservation avec confirmation explicite et créneaux calculés.
- Index unique SQLite annoncé pour empêcher les doubles réservations.
- Rappels J-1 optionnels via template WhatsApp.
- Ordre de fallback déclaré par défaut : Gemini → Groq → OpenRouter → OpenAI → Claude ; seuls les fournisseurs configurés sont candidats.
- Les erreurs récupérables (quota, 5xx, timeout) peuvent déclencher le fallback ; pas après une mutation métier.
- Le README recommande une seule instance en raison de l'état en mémoire (file et anti-abus).
- SQLite nécessite un stockage persistant en hébergement.
- Les identifiants WhatsApp sans numéro (BSUID) ne sont pas pris en charge selon le README.
- Pas de synchronisation Google Calendar annoncée.
- Les règles de fenêtre WhatsApp de 24 h et l'usage de templates doivent être respectés.

Ces points décrivent la documentation de master ; toute modification ultérieure doit être vérifiée dans le code exact.

## 5. État GitHub connu au 10 décembre 2026

### Référence master

- Branche par défaut : `master`.
- HEAD observé : `84bce4feb43c07eb589e4b974c8800832b4cf80b`.
- Le dépôt est public et l'accès de lecture/écriture GitHub était disponible lors de la création de cette mémoire.

### Pull Requests ouvertes observées

| PR | Sujet | État observé | Conséquence |
|---|---|---|---|
| [#19](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/pull/19) | Feuille de route vers un assistant commercial autonome | Ouverte, brouillon, branche `planning/autonomous-commercial-agent-roadmap` | Documentation non fusionnée ; revue propriétaire en attente |
| [#10](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/pull/10) | Base de connaissances commerciale à trois domaines | Ouverte, brouillon, branche `feat/commercial-knowledge-base` | Catalogue commercial non intégré à master ; test WhatsApp réel et approbation métier encore requis |

**PR #10 — contenu annoncé :**
- catalogues séparés pour Impact Digital 9, Focus Photographie et Focus Topup ;
- seules les entrées validées sont destinées à être exposées ;
- les entrées à revoir restent exclues ;
- les données de paiement ne sont pas stockées dans le catalogue ;
- les demandes de paiement, acomptes, proforma, devis et ambiguïtés sensibles sont transférées à un humain ;
- le corps de la PR rapporte une CI `npm test` réussie sur le commit `9a6b16bf469bc89f86d6d9b9254ee2a85c6bf6ba`, mais le test WhatsApp réel et l'approbation restent non cochés.
- Le rapport de PR signale une incohérence possible entre le catalogue et le prompt actuel qui reste centré sur les rendez-vous. À vérifier sur le diff courant avant toute intégration.

**PR #19 — contenu annoncé :**
- feuille de route P0 à P6, critères de sortie et protocole ChatGPT/Windsurf/Devin ;
- garde-fous de merge, déploiement, dépenses et changements Kapso/Meta ;
- audits statiques complémentaires et tâches #20 à #22.
- Le document est disponible sur sa branche : `docs/ROADMAP_AUTONOMOUS_COMMERCIAL_AGENT_FR.md`. Il n'est pas sur master tant que la PR n'est pas fusionnée.

### Issues de suivi ouvertes observées

Les issues #11 à #22 étaient ouvertes et en statut Backlog lors de la vérification. Les titres constituent le plan de suivi actuel :

- [#11](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/11) : suivi global de la feuille de route.
- [#12](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/12) : inventaire du dépôt, baseline CI et état opérationnel.
- [#13](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/13) : finaliser et valider la base de connaissances commerciale.
- [#14](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/14) : recette sécurité WhatsApp, HMAC, consentement, STOP et idempotence.
- [#15](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/15) : fournisseurs IA, fallback et observabilité.
- [#16](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/16) : parcours commerciaux, réservations et relais humain.
- [#17](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/17) : hébergement permanent, stockage durable et reprise.
- [#18](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/18) : préproduction et autorisation de lancement.
- [#20](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/20) : fiabiliser le transfert humain et la notification propriétaire.
- [#21](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/21) : STOP, rétention et effacement de l'historique client.
- [#22](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/issues/22) : durcir les entrées WhatsApp, outils IA et mapping du numéro.

Le détail et les critères d'acceptation restent dans chaque issue et dans la feuille de route PR #19.

## 6. Rapports et validations rapportés dans les conversations

Les éléments suivants ont été communiqués dans les conversations du projet. Ils sont conservés pour la continuité, mais ne sont pas tous revérifiés dans cette mise à jour GitHub.

### Test WhatsApp réel du 9 décembre

La feuille de route PR #19 indique qu'un rapport `docs/test-reports/2026-12-09-whatsapp-live-validation.md` documente un test réel sur un numéro distinct :
- activation `ID9` puis consentement `OUI` ;
- réponse en créole ;
- consultation de rendez-vous.

Limites explicitement signalées dans ce rapport selon la feuille de route :
- fournisseur IA réellement utilisé non tracé ;
- fallback non attribuable avec certitude ;
- rappel non rejoué en direct ;
- consultation du rendez-vous du numéro propriétaire non validée.

Ne pas élargir la portée de ce test à des scénarios qu'il ne couvre pas.

### Corrections et audit PR #10

Les conversations mentionnent un audit final de PR #10, des corrections de routage de numéro et un commit `7c2a387`, avec tests locaux et validations de consentement. La PR #10 a depuis un HEAD affiché différent (`c6214b90fedadd0aef8f717cbe88162718fbb05c`) ; il faut examiner son historique et son diff avant de réutiliser les conclusions d'un ancien audit.

### Rapport P0-04 — performances et Workers Free

Un rapport intitulé « Optimisation performances & faisabilité Workers Free » a été communiqué le 10 décembre. Il traite notamment des limites Workers Free rapportées dans le contexte de l'étude : CPU, sous-requêtes externes, accès D1 et opérations Queue. Le rapport complet doit être relu avant de considérer ses conclusions ou une adaptation comme intégrées. Aucune migration Cloudflare Workers/D1 ne doit être présumée réalisée.

### État de l'intégration Kapso — session en cours

Le travail récent porte sur la configuration d'un workflow Kapso :
- le constructeur affichait un workflow `Untitled workflow` en état Draft ;
- les blocs disponibles observés incluent Webhook (requête HTTP), AI Agent, Custom Function, Handoff et Call Workflow ;
- l'étape en cours consiste à ouvrir la configuration du bloc Webhook et examiner ses champs (méthode HTTP, corps JSON, en-têtes, identifiants de message, réponse et gestion d'erreur).
- La capture d'écran de ce panneau n'a pas encore été fournie dans la conversation de référence.

**Décision d'architecture déjà retenue :** Kapso orchestre les événements et les interactions WhatsApp ; le backend Node reste la source de vérité pour le consentement, les règles métier, la base de données, les rendez-vous et l'appel IA. Éviter un second agent IA Kapso qui contournerait le backend et créerait des traitements concurrents.

**Risque de sécurité à résoudre :** le webhook Node vérifie une signature HMAC Kapso. Ne pas supposer qu'une étape Webhook d'un workflow Kapso transmet automatiquement la même signature. Examiner les en-têtes disponibles et concevoir une authentification dédiée sans affaiblir ni supprimer la vérification HMAC existante.

**Risque d'idempotence :** ne pas faire traiter le même message entrant à la fois par l'ancien webhook et par un nouveau workflow sans mécanisme anti-doublon commun et vérifié.

### Durcissement du cycle de devis — ID9-QUOTE-HARDENING-01 (11 décembre 2026)

- **Contexte** : audit ID9-GIT-CONSOLIDATION-05 sur `integration/consolidation` @ `3ca2d97` ; anomalies A-05 et A-06 corrigées sur `fix/quote-hardening`, branche publiée sur GitHub. La PR [#27](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/pull/27) est ouverte vers `integration/consolidation` ; aucune fusion ni aucun déploiement.
- **A-05 corrigée** : `updateQuote` (`src/quotes/index.js`) acceptait `fields: {}` ou des valeurs entièrement rejetées par sanitization, ce qui incrémentait `fields_version` et réinitialisait `confirmed_version`. Désormais : les valeurs vides après sanitization sont ignorées, et si le patch fusionné est identique aux champs stockés et à l'e-mail, la fonction retourne `{ ok: true, unchanged: true }` sans écriture — `fields_version`, `confirmed_version` et `updated_at` préservés. Les vraies modifications invalident toujours la confirmation.
- **A-06 corrigée** : `submitQuote` ne reconnaissait l'idempotence que pour `status='submitted'`. La recherche « already » couvre désormais `submitted`, `quote_in_progress` et `quote_sent` ; `cancelled` et les brouillons jamais soumis conservent leurs règles (erreur métier). Aucun nouveau devis, aucune transition régressée, aucune notification dupliquée (l'event `quote_submitted` exige `!r.already`).
- **Tests** : sections 13 et 14 ajoutées à `test/quote.test.js` (no-op, valeurs rejetées, valeurs identiques, invalidation sur vraie modification ; double submit, post-`quote_in_progress`, post-`quote_sent`, devis annulé). `npm test` complet : 19/19 suites PASS sous Node v22.23.5 ; `node --check` et `git diff --check` propres.
- **Fichiers modifiés** : `src/quotes/index.js`, `test/quote.test.js`, `docs/PROJECT_MEMORY.md`.
- **Risques résiduels** : A-01/A-02/A-03 de l'audit (envois non durables, ACK avant persistance) restent ouverts — relevant de la phase Inbox/Outbox ; concurrence multi-processus non applicable (SQLite synchrone mono-instance).
- **État Git** : commit initial `cf2e1ac` publié sur `origin/fix/quote-hardening` ; PR #27 ouverte vers `integration/consolidation`. Les corrections de test et de mémoire de la tâche ID9-PR27-FIX-01 sont publiées dans un commit ultérieur sur cette même branche. Aucun merge ni déploiement ; `master` et `integration/consolidation` ne sont pas modifiés par cette PR.

## 7. Décisions d'architecture et principes retenus

1. Le backend Node.js demeure l'autorité métier ; Kapso est la couche d'orchestration WhatsApp.
2. Un seul chemin d'entrée doit traiter un événement donné, avec idempotence durable ou démontrée.
3. La signature HMAC existante ne doit jamais être désactivée pour faciliter une intégration.
4. La base SQLite exige un volume persistant en production ; pas de déploiement multi-instance sans revoir les états en mémoire et le stockage.
5. L'ordinateur personnel ne doit pas être requis pour le fonctionnement permanent. Un backend hébergé et un endpoint HTTPS stable sont nécessaires.
6. Priorité à une solution gratuite ou à coût nul tant que le budget ne permet pas de payer ; comparer les limites et la persistance réelles avant de choisir.
7. Cloudflare Workers/D1 n'est pas un remplacement direct du serveur Express + better-sqlite3 : une migration implique une adaptation d'architecture et des tests. Ne pas la considérer comme un simple changement d'hébergeur.
8. Aucun choix d'hébergement ou changement de production sans comparaison du coût total, des limites, de la persistance, des sauvegardes et GO explicite.
9. Pas de synchronisation Google Calendar tant qu'elle n'est pas développée et testée.
10. Les données de paiement et informations sensibles ne doivent pas être demandées ou conservées dans le parcours conversationnel sans décision de sécurité et validation métier appropriées.

## 8. Risques et limites actuellement prioritaires

| Priorité | Risque / limite | Statut |
|---|---|---|
| P0 | Handoff humain : demande durable, notification et reprise doivent être garanties | Issue #20 ouverte ; non validé |
| P0 | STOP/NON, rétention et réutilisation de l'historique IA | Issue #21 ouverte ; politique à définir |
| P0 | Baseline du dépôt et état opérationnel exact | Issue #12 ouverte ; à confirmer sur HEAD courant |
| P1 | Cohérence catalogue commercial / prompt et validation des données | PR #10 ouverte ; non intégrée à master |
| P1 | Types de messages, schémas stricts des outils et mapping phone ID | Issue #22 ouverte |
| P2 | Couverture complète HMAC, consentement, doublons, redémarrage | Issue #14 ouverte |
| P3 | Traçabilité du fournisseur IA et du fallback en conditions réelles | Issue #15 ouverte |
| P4 | Parcours commerciaux et rendez-vous de bout en bout | Issue #16 ouverte |
| P5 | Hébergement 24/7, disque persistant, sauvegarde/restauration, supervision | Issue #17 ouverte |
| P6 | Préproduction, recette et autorisation de lancement | Issue #18 ouverte |

Autres limites documentées :
- Quick Tunnel Cloudflare est temporaire et ne constitue pas un endpoint permanent.
- Les quotas et la disponibilité des fournisseurs IA gratuits varient.
- Les rappels et notifications doivent respecter la fenêtre WhatsApp et les templates approuvés.
- Les garanties de sauvegarde, restauration, monitoring et reprise ne sont pas démontrées par le seul code du dépôt.

## 9. Feuille de route de référence

La feuille de route détaillée est suivie dans [PR #19](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/pull/19), fichier `docs/ROADMAP_AUTONOMOUS_COMMERCIAL_AGENT_FR.md` sur la branche `planning/autonomous-commercial-agent-roadmap`.

Ordre de priorité courant, à respecter sauf décision explicite :
1. P0 — baseline et inventaire exact du HEAD ;
2. P0 — fiabiliser handoff et notification humaine (#20) ;
3. P0 — politique STOP, rétention et effacement (#21) ;
4. P1 — valider la base commerciale et sa cohérence avec l'agent (#10 / #13) ;
5. P1 — durcir les entrées WhatsApp, outils et mapping du numéro (#22) ;
6. P2 — recette sécurité WhatsApp (#14) ;
7. P3 — IA, fallback et observabilité (#15) ;
8. P4 — parcours commerciaux et rendez-vous (#16) ;
9. P5 — hébergement permanent, persistance et reprise (#17) ;
10. P6 — préproduction et GO de lancement (#18).

Ne pas commencer une phase ultérieure si une tâche bloquante précédente n'est pas validée.

## 10. Definition of Done

Une tâche est **TERMINÉE** uniquement si :
- le comportement initial et le périmètre sont documentés ;
- le changement est dans une branche dédiée et une PR ;
- le diff est limité et relu ;
- les tests ciblés et `npm test` passent ;
- GitHub Actions est verte sur le commit concerné ;
- les tests d'intégration réels sont réalisés lorsque Kapso, WhatsApp ou un fournisseur externe est concerné ;
- les preuves sont liées à l'issue ;
- les risques résiduels sont documentés ;
- les décisions métier sensibles sont approuvées par Wensly ;
- merge et déploiement restent soumis à une autorisation distincte.

Statuts autorisés : **À FAIRE**, **EN COURS**, **BLOQUÉ**, **À VÉRIFIER**, **TERMINÉ**.

## 11. Protocole de mise à jour de cette mémoire

À la fin de chaque session de travail substantielle :
1. relire cette mémoire avant de décider ;
2. examiner les nouveaux commits, PR, issues, rapports et résultats de tests ;
3. ajouter les décisions et constats nouveaux avec leur niveau de preuve ;
4. mettre à jour les statuts et les liens ;
5. consigner les éléments non vérifiés dans « À confirmer » ;
6. conserver un historique concis des mises à jour ;
7. ne jamais déclarer une fonctionnalité opérationnelle sur la seule base d'une intention ou d'un test simulé.

### Journal des mises à jour

| Date | Mise à jour | Preuve / source |
|---|---|---|
| 2026-12-10 | Création de la mémoire centrale ; inventaire master, PR #10/#19, issues #11–#22, décisions Kapso et rapports de session consignés. | Dépôt GitHub consulté ; README, package.json, config, PR et issues ; conversations du projet |
| 2026-12-11 | ID9-PR27-FIX-01 : test du devis annulé corrigé pour utiliser explicitement `phone2`, avec assertion préalable sur le statut `cancelled` ; mémoire actualisée pour refléter la publication et la PR #27. Corrections locales validées selon le rapport Devin ; publication GitHub effectuée ensuite. | Rapport ID9-PR27-FIX-01 ; commit GitHub sur `fix/quote-hardening` ; PR #27 |
| 2026-12-11 | ID9-QUOTE-HARDENING-01 : correction A-05 (patch devis vide n'invalide plus la confirmation) et A-06 (submit idempotent sur `quote_in_progress`/`quote_sent`) sur `fix/quote-hardening` ; 19/19 suites PASS sous Node 22. | `src/quotes/index.js`, `test/quote.test.js` ; audit ID9-GIT-CONSOLIDATION-05 |
| 2026-12-11 | Audit senior master @ `4af9702` ; PR brouillon #25 créée depuis master ; corrections de confidentialité documentaire, médias/transcriptions, limiteur mémoire, validation outils, traçabilité IA, rappels, configuration fournisseurs, readiness SQLite et pinning des actions CI. Les risques inbox/outbox, STOP/rétention, routage réel et exploitation restent non validés. | [PR #25](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/pull/25) ; master CI [run #50](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/actions/runs/48686226781) SUCCESS ; branche CI [run PR #48723342816](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/actions/runs/48723342816) et [run push #48723336416](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/actions/runs/48723336416) SUCCESS sur `651d7ae` ; rapport `docs/audits/2026-12-11-senior-audit-plan.md` |

**Limite d'automatisation :** cette procédure est un engagement de travail pour les sessions auxquelles l'assistant participe. Elle ne garantit pas une synchronisation automatique des conversations auxquelles il n'a pas accès. Une automatisation GitHub supplémentaire nécessiterait une conception et une autorisation séparées.

## 12. Prochaine action recommandée

Reprendre la tâche Kapso en attente : obtenir la capture du panneau de configuration du bloc Webhook, examiner les champs et définir le contrat HTTP sécurisé avant de saisir une URL, un secret ou d'activer le workflow.
