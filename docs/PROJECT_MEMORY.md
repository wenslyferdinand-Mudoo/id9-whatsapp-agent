# ID9 WhatsApp Agent — mémoire centrale du projet

> Document vivant de continuité stratégique et technique.  
> Dernière mise à jour : 11 décembre 2026  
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
| 2026-12-11 | ID9-PR27-FIX-01 publié sur fix/quote-hardening : commits 1af8991 et b358528, HEAD b358528e7a769041e244aa06c874adae98fb006a ; PR #27 ouverte vers integration/consolidation (base 3ca2d9700687e06a66e81b9358443bab2b433019). CI GitHub Actions Run #125 : SUCCESS, npm ci et npm test réussis sur le HEAD source. Aucun merge ni déploiement. | Rapport ID9-PR27-CI-AUDIT-02 ; Actions run #125 (48843404662) ; métadonnées PR #27 |
| 2026-12-11 | ID9-PR27-INTEGRATION-01 : Devin a confirmé les SHA distants attendus et Node v22.23.5 / npm 10.9.9, mais a arrêté avant création du worktree car le working tree local était sale (M test/quote.test.js, M docs/PROJECT_MEMORY.md). Wensly a autorisé une restauration limitée à ces deux fichiers après vérification de leur diff ; cette restauration n'est pas encore exécutée. Les tests d'intégration combinés restent NON EXÉCUTÉS. | Rapport d'arrêt Devin ID9-PR27-INTEGRATION-01 ; autorisation explicite du 11 décembre 2026 |

**Limite d'automatisation :** cette procédure est un engagement de travail pour les sessions auxquelles l'assistant participe. Elle ne garantit pas une synchronisation automatique des conversations auxquelles il n'a pas accès. Une automatisation GitHub supplémentaire nécessiterait une conception et une autorisation séparées.

## 12. Prochaine action recommandée

Reprendre la tâche Kapso en attente : obtenir la capture du panneau de configuration du bloc Webhook, examiner les champs et définir le contrat HTTP sécurisé avant de saisir une URL, un secret ou d'activer le workflow.

## 13. État courant — intégration PR #27 (11 décembre 2026)

### PR et références Git
- PR #27 : fix(quotes): harden no-op updates and duplicate submissions.
- Source : fix/quote-hardening @ b358528e7a769041e244aa06c874adae98fb006a.
- Cible : integration/consolidation @ 3ca2d9700687e06a66e81b9358443bab2b433019.
- PR rapportée ouverte et mergeable lors du dernier audit ; aucun merge effectué.
- CI source : GitHub Actions Run #125, ID 48843404662, événement push, commit source b358528e7a769041e244aa06c874adae98fb006a, conclusion SUCCESS. Le job a exécuté npm ci et npm test.
- Le workflow actuel déclenche les PR vers master, pas vers integration/consolidation. Aucun événement CI pull_request n'a donc été exécuté pour la PR #27 avec cette configuration. Aucune modification CI n'est autorisée ou effectuée.

### Arrêt de la validation combinée

- Tâche : ID9-PR27-INTEGRATION-01.
- Devin a vérifié origin/fix/quote-hardening = b358528e7a769041e244aa06c874adae98fb006a et origin/integration/consolidation = 3ca2d9700687e06a66e81b9358443bab2b433019.
- Environnement rapporté : Node v22.23.5, npm 10.9.9.
- Le processus s'est arrêté conformément à la règle de sécurité, car le working tree local contenait deux modifications non commitées : test/quote.test.js et docs/PROJECT_MEMORY.md.
- Selon le rapport Devin, ces changements locaux sont des versions redondantes des corrections déjà publiées dans les commits 1af8991 et b358528, mais leur diff doit être revérifié avant toute restauration.
- Autorisation donnée par Wensly : vérifier le diff des deux fichiers, puis exécuter uniquement git restore -- test/quote.test.js docs/PROJECT_MEMORY.md, vérifier git status --short, et ne toucher à aucun autre fichier.
- Cette autorisation locale n'est pas une preuve d'exécution. Ne pas prétendre que le working tree est propre tant que Devin n'a pas fourni le résultat des commandes et le statut Git.

### Prochaine séquence autorisée

1. Vérifier le diff local exact des deux fichiers ciblés.
2. Confirmer qu'il ne contient que les versions obsolètes déjà présentes sur la branche distante.
3. Restaurer uniquement ces deux chemins avec git restore -- test/quote.test.js docs/PROJECT_MEMORY.md.
4. Confirmer le working tree propre avec git status --short.
5. Créer un worktree temporaire indépendant pour simuler la fusion locale de origin/fix/quote-hardening dans origin/integration/consolidation, sans commit.
6. Arrêter sur tout conflit ; ne pas résoudre automatiquement.
7. Exécuter npm ci, npm test, les tests ciblés devis, les vérifications syntaxiques, git diff --check et les tests de migrations SQLite sur une base temporaire.
8. Rapporter les SHA exacts, les résultats PASS/FAIL/BLOCKED et supprimer uniquement le worktree temporaire créé pour ce test, sans perte de travail utilisateur.

### Garde-fous

- Aucun commit, push, merge distant, modification de workflow CI, changement de configuration sensible ou déploiement autorisé par cette séquence.
- Ne pas modifier les branches master ou integration/consolidation.
- La réussite CI de la branche source ne remplace pas la validation combinée de la PR.
- Aucune preuve de test d'intégration combiné n'est disponible à ce stade.

**Statut de PR #27 :** À VÉRIFIER — CI source verte ; intégration combinée bloquée par le working tree local sale, nettoyage autorisé mais non encore exécuté ; merge et déploiement non autorisés.


## 14. Reprise ChatGPT après épuisement du quota Devin — 11 décembre 2026
### Audit en lecture seule de PR #28 — 11 décembre 2026

- PR #28 relue sur son diff exact : uniquement deux modifications de filtres dans `.github/workflows/test.yml` ; pas de modification de permissions, secrets, actions, commandes ou étapes d'exécution.
- Le filtre `pull_request.branches` ajoute explicitement `integration/consolidation` ; le filtre `push.branches` ajoute `integration/**`. Les motifs sont conformes au besoin et aux règles de filtrage de GitHub Actions.
- Le job reste limité à checkout, setup Node 22, `npm ci`, `npm test`. Permissions explicites : `contents: read`.
- Run #127, ID `48855681310` : job `test` SUCCESS ; toutes les étapes, y compris `npm ci` et `npm test`, terminées avec succès.
- PR #28 : ouverte, non fusionnée, `mergeable=true`, un commit, un fichier modifié, aucune revue GitHub enregistrée.
- Verdict technique : **APPROUVÉE POUR FUSION, SOUS RÉSERVE DE L'AUTORISATION DU PROPRIÉTAIRE**. La fusion n'a pas été effectuée.
- Limite après fusion : vérifier qu'un événement `pull_request` est bien déclenché pour PR #27 et qu'il teste le merge result. Le succès du push de PR #28 ne prouve pas encore le déclenchement du workflow sur PR #27.
- Source documentaire GitHub : [Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) et [Workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax).

### Actions GitHub effectuées

- Audit de PR #27 : ouverte, non fusionnée, `mergeable=true`. Source `fix/quote-hardening` @ `7e64ecb758b7742927f004f6e97c7c1457d5d430`, cible `integration/consolidation` @ `3ca2d9700687e06a66e81b9358443bab2b433019`.
- Diff de PR #27 : 3 fichiers (`src/quotes/index.js`, `test/quote.test.js`, `docs/PROJECT_MEMORY.md`), 5 commits.
- CI source PR #27 : Run #125, ID `48843404662`, SUCCESS sur l'ancien HEAD `b358528`.
- Revue complémentaire A-06 : détection d'un cas où une ancienne demande déjà transmise pouvait masquer une demande plus récente annulée. Correction : `submitQuote` ne vérifie désormais que la dernière demande du client avant de retourner `already: true`.
- Test de régression ajouté : ancienne demande `submitted`, nouvelle demande créée puis annulée, nouvelle soumission doit renvoyer l'erreur « aucune demande » et ne pas réutiliser l'ancien devis.
- Deux commits supplémentaires sur `fix/quote-hardening` : `28bbfac80d53372b131118fcb290fa59399aa03e` (code) et `7e64ecb758b7742927f004f6e97c7c1457d5d430` (test).
- GitHub Actions Run #129 : SUCCESS sur le commit de code `28bbfac80d53372b131118fcb290fa59399aa03e`.
- GitHub Actions Run #130 : SUCCESS sur le HEAD actuel `7e64ecb758b7742927f004f6e97c7c1457d5d430`. Les jobs ont exécuté `npm ci` et `npm test`.
- Description de PR #27 corrigée pour refléter les 5 commits, le nouveau HEAD, le cas de régression ajouté et les limites de validation.
- Défaut CI constaté : le workflow ne déclenchait pas les PR ciblant `integration/consolidation`.
- PR #28 créée : [ci: run tests for integration consolidation](https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/pull/28), branche `fix/ci-integration-validation`, commit `9537ad4419350f34d4255bbab2bbaff43e7b5e35`, cible `integration/consolidation`. Elle ajoute `integration/consolidation` aux cibles `pull_request` et `integration/**` aux branches `push`.
- GitHub Actions Run #127, ID `48855681310`, sur le commit de PR #28 : SUCCESS ; `npm ci` et `npm test` réussis.
- PR #28 : ouverte, non fusionnée, `mergeable=true`. La correction CI n'est pas encore active sur la branche cible.

### Limites non résolues

- Aucun événement `pull_request` n'a encore validé l'arbre combiné de PR #27 avec `integration/consolidation`, car PR #28 n'est pas fusionnée.
- La validation locale combinée Devin n'a pas été exécutée. Devin s'était arrêté sur un working tree local modifié ; le quota est désormais épuisé.
- ChatGPT n'a pas accès au répertoire local de Devin : aucun backup local n'a été créé, aucun fichier local restauré, aucun worktree local créé, et aucun test local n'a été exécuté.
- Les runs #125, #129 et #130 prouvent la réussite de la suite sur des commits de la branche source #27 ; le run #127 prouve la réussite de la suite sur la branche source de la correction CI #28. Ils ne prouvent pas le fonctionnement WhatsApp réel ni la production.
- Aucun merge, déploiement, changement de `master` ou modification directe de `integration/consolidation` n'a été effectué.

### Prochaines étapes

1. Revue propriétaire de PR #28 ; fusion uniquement après autorisation explicite.
2. Après intégration de #28 dans `integration/consolidation`, vérifier qu'un événement `pull_request` s'exécute sur PR #27 et que `npm test` passe sur le merge result.
3. Refaire l'audit du diff #27 au HEAD `7e64ecb`, puis demander un GO séparé avant toute fusion.
4. Reprendre la validation locale combinée seulement dans un environnement local autorisé et après vérification des modifications locales.

**Statut PR #27 :** À VÉRIFIER — CI source PASS ; validation combinée non exécutée.
**Statut PR #28 :** À VÉRIFIER — CI push PASS ; revue et intégration dans la branche cible en attente.
**Statut global :** aucun merge ni déploiement autorisé ou effectué.


## 15. Fusion de PR #28 dans integration/consolidation — 11 décembre 2026

### Autorisation et contrôles préalables

- GO explicite de Wensly reçu le 11 décembre 2026 : fusion autorisée uniquement pour PR #28 dans `integration/consolidation`, sans fusion de PR #27 et sans déploiement.
- Juste avant la fusion, PR #28 était ouverte, non brouillon et `mergeable=true`; `mergeable_state=clean`.
- HEAD source vérifié : `fix/ci-integration-validation` @ `9537ad4419350f34d4255bbab2bbaff43e7b5e35`.
- HEAD cible vérifié : `integration/consolidation` @ `3ca2d9700687e06a66e81b9358443bab2b433019`.
- Deux check-runs GitHub Actions sur le HEAD source étaient terminés avec conclusion SUCCESS (runs #127 et #128). Aucun avis de revue GitHub n'était enregistré.
- La fusion a été exécutée avec la méthode merge et une protection `expected_head_sha` égale au HEAD source vérifié. GitHub a confirmé : `merged=true`.

### Résultat vérifié

- PR #28 : CLOSED / MERGED.
- Merge commit : `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- HEAD observé ensuite sur `integration/consolidation) : `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- PR #27 reste OPEN et NON FUSIONNÉE ; aucune action de fusion n'a été exécutée sur PR #27.
- Aucun déploiement n'a été effectué.
- GitHub Actions Run #131, ID `48877710283`, événement `push` sur `integration/consolidation`, commit `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`, était `in_progress` au moment de la dernière vérification. Résultat final à confirmer.
- Aucun run `pull_request` associé à PR #27 n'était encore visible lors de la vérification initiale post-merge. Il faut vérifier son déclenchement et son résultat séparément ; ne pas assimiler le run push #131 à un test du merge result de PR #27.
- Les métadonnées PR #27 ont temporairement renvoyé `mergeable=false` après le déplacement de la branche cible ; cela ne suffit pas à conclure à un conflit. Recharger les métadonnées et le diff avant toute décision ultérieure.

### Prochaines étapes

1. Suivre le run #131 jusqu'à sa conclusion et examiner les jobs.
2. Vérifier si le workflow `pull_request` s'est déclenché pour PR #27 sur la nouvelle base ; si absent, analyser une méthode sûre de re-déclenchement sans modifier le code métier.
3. Recharger HEAD, mergeability, checks et diff de PR #27, puis refaire l'audit complet du merge result.
4. Demander un GO explicite distinct avant toute fusion de PR #27.
5. Ne pas fusionner PR #27, ne pas modifier `master), ne pas déployer sans autorisation spécifique.

**Statut PR #28 : TERMINÉE — fusion vérifiée.**
**Statut PR #27 : À VÉRIFIER — ouverte, non fusionnée ; validation d'intégration après mise à jour de la base en attente.**
**Statut déploiement : NON EFFECTUÉ.**


## 16. Validation post-fusion #28 et audit d'intégration PR #27 — 11 décembre 2026

### Run #131 — validation de la branche cible

- GitHub Actions Run #131, ID `48877710283`, événement `push`, branche `integration/consolidation`, HEAD `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- Conclusion finale : **SUCCESS**.
- Job `test` : PASS ; étapes Checkout, Setup Node.js, `npm ci), `npm test) toutes réussies.
- Lien : https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/actions/runs/48877710283
- Cela valide la suite automatisée sur le commit de la branche cible après fusion #28. Cela ne valide pas à lui seul le merge result de PR #27.

### Audit actualisé PR #27

- PR #27 reste OPEN, NON FUSIONNÉE, non brouillon ; GitHub rapporte `mergeable=true`, `mergeable_state=clean`.
- HEAD source actuel : `fix/quote-hardening` @ `7e64ecb758b7742927f004f6e97c7c1457d5d430`.
- HEAD cible actuel : `integration/consolidation` @ `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- Comparaison GitHub `integration/consolidation...fix/quote-hardening` : `status=diverged`, 5 commits ahead, 2 commits behind, merge base `3ca2d9700687e06a66e81b9358443bab2b433019), 3 fichiers changés.
- Fichiers du diff : `src/quotes/index.js`, `test/quote.test.js`, `docs/PROJECT_MEMORY.md). Le patch examiné correspond aux corrections A-05/A-06 et au test de non-réutilisation d'un ancien devis soumis après annulation d'une demande plus récente.
- Lecture du code actuel : le chemin `submit_quote_request` dans `src/agent.js` n'émet l'événement `quote_submitted` que si `!r.already) ; un rejeu idempotent n'émet donc pas de nouvel événement de soumission. Le patch métier n'a pas modifié `src/agent.js`.
- Revue GitHub et threads inline : aucun avis de revue ni thread enregistré.
- Aucun check-run n'est associé au SHA de merge PR synthétique actuellement retourné par l'API (`34fc877db0bffaa774a62d7f3ca38beabfd8402c`) ; aucune exécution `pull_request` récente pour le HEAD source #27 n'apparaît dans la liste des Actions.
- Le workflow sur la branche cible contient bien `pull_request.branches: [master, "integration/consolidation"]), mais le seul Run #131 visible est un événement `push` sur la branche cible. Il ne faut pas le présenter comme une validation CI du merge result de PR #27.
- Audit statique du diff : aucun défaut bloquant nouveau identifié dans les changements A-05/A-06 examinés. Limite : pas d'exécution locale ni de test combiné isolé effectué dans cette session ; le verdict de fusion reste conditionné à une CI PR #27 sur le merge result et à la validation combinée.
- Aucun changement de code, commit, push, mise à jour de branche, fermeture/réouverture de PR ou fusion #27 effectué pendant cette étape.

### Prochaines étapes et garde-fous

1. Obtenir une exécution CI `pull_request` de PR #27 sur le merge result actuel. Aucun run correspondant n'a été observé après la fusion #28.
2. Pour déclencher cette exécution, étudier une méthode minimale et sûre. Toute mise à jour de branche source ou opération de fermeture/réouverture pouvant modifier l'état GitHub doit faire l'objet d'une autorisation distincte ; ne pas pousser de commit vide ou modifier la branche automatiquement.
3. Si CI PR #27 passe, refaire une dernière vérification des refs, checks, diff et mergeability.
4. Demander un GO explicite distinct avant toute fusion de PR #27.
5. Ne pas toucher à `master) et ne pas déployer.

**Run #131 : TERMINÉ — PASS.**
**PR #27 : À VÉRIFIER — audit statique sans défaut bloquant identifié ; CI du merge result non exécutée.**
**Statut global : aucune fusion #27, aucun déploiement.**


## 17. Recontrôle CI et PR #27 — 11 décembre 2026

### État GitHub revérifié

- PR #27 reste OPEN, non fusionnée et non brouillon ; titre : `fix(quotes): harden no-op updates and duplicate submissions`.
- HEAD source : `fix/quote-hardening` @ `7e64ecb758b7742927f004f6e97c7c1457d5d430`.
- HEAD cible : `integration/consolidation` @ `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- GitHub indique `mergeable=true`. Comparaison : `diverged`, 5 commits ahead, 2 behind, merge base `3ca2d9700687e06a66e81b9358443bab2b433019`, 3 fichiers changés (`src/quotes/index.js`, `test/quote.test.js`, `docs/PROJECT_MEMORY.md`).
- SHA synthétique de merge rapporté par GitHub : `34fc877db0bffaa774a62d7f3ca38beabfd8402c`.
- Recherche des runs `pull_request` pour le HEAD source et pour le SHA synthétique de merge : aucun run retourné.
- Le workflow réellement présent sur `integration/consolidation` est bien configuré avec `pull_request.branches: [master, "integration/consolidation"]` et `push.branches: [master, "fix/**", "integration/**"]`. Blob SHA observé : `d229124ca644a9ca1f1364615df17c0c0242d00f`.
- Les outils GitHub disponibles dans cette session exposent la lecture des runs et le rerun de jobs échoués, mais aucun déclenchement manuel `workflow_dispatch` ou endpoint de relance d'un run réussi. Aucun mécanisme sûr et non mutatif de création d'un événement `pull_request` n'est donc disponible via cette intégration.
- Aucun run #131 (événement `push` sur `integration/consolidation`) ne doit être assimilé à une CI de merge result PR #27.

### Audit du diff

- Le patch actuel a été relu sur les trois fichiers. Les changements A-05/A-06 et les tests de non-régression correspondent au périmètre annoncé ; aucun défaut bloquant nouveau n'a été identifié par cet audit statique.
- Aucun avis de revue ni thread inline GitHub n'est enregistré.
- Limites : aucun test combiné local n'a été exécuté dans cette session ; pas de test multiprocessus, WhatsApp réel ou production.

### Décision et prochaine action

- Ne pas fusionner PR #27 : la preuve CI sur le merge result reste absente.
- Ne pas pousser de commit vide, mettre à jour la branche source, fermer/réouvrir la PR ou modifier le workflow uniquement pour forcer un événement sans autorisation distincte.
- Option la moins risquée : exécuter dans un clone local propre une simulation de merge de `fix/quote-hardening` dans `integration/consolidation` sans commit, puis `npm ci` et `npm test`, avec sauvegarde et vérification préalable du working tree. L'environnement local de Devin n'est pas accessible à ChatGPT ; l'exécution doit être faite par Wensly/Windsurf ou un agent local autorisé.
- Après preuve de validation combinée, refaire le contrôle des refs, checks et diff ; demander un GO distinct avant merge #27.

**Statut PR #27 : À VÉRIFIER — audit statique favorable ; validation CI du merge result absente.**
**Statut CI branche cible : PASS sur le push #131 uniquement.**
**Aucun merge #27, aucun déploiement, aucune modification de code applicatif ou de branche source.**


## 18. Audit distant complémentaire PR #27 — 16 décembre 2026

### Références vérifiées sur GitHub

- PR #27 toujours OPEN, non fusionnée, non brouillon ; `mergeable=true`.
- HEAD source inchangé : `fix/quote-hardening` @ `7e64ecb758b7742927f004f6e97c7c1457d5d430`.
- HEAD cible : `integration/consolidation` @ `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- SHA synthétique de merge communiqué par GitHub : `34fc877db0bffaa774a62d7f3ca38beabfd8402c`.
- Comparaison : `diverged`, 5 commits ahead, 2 behind, merge base `3ca2d9700687e06a66e81b9358443bab2b433019`, 3 fichiers modifiés : `src/quotes/index.js`, `test/quote.test.js`, `docs/PROJECT_MEMORY.md`.
- Les recherches d'exécutions `pull_request` sur le HEAD source et le SHA synthétique de merge ne retournent aucun run. Les statuts commit consultés ne fournissent aucun statut additionnel.
- CI source vérifiée : Run #130 (ID `48856096195`), événement `push` sur le HEAD source, conclusion SUCCESS.
- CI cible vérifiée : Run #131 (ID `48877710283`), événement `push` sur le HEAD cible, conclusion SUCCESS ; job `test` et étapes Checkout, Setup Node.js, `npm ci`, `npm test` terminés avec succès.
- Workflow `.github/workflows/test.yml` sur la cible : PR vers `master` et `integration/consolidation`, push sur `master`, `fix/**` et `integration/**`, permissions `contents: read`, actions référencées par SHA.
- Aucune revue GitHub ni thread inline sur PR #27.

### Audit du code et des métadonnées

- Patch relu : A-05 évite les écritures lors d'une mise à jour de devis sans changement effectif ; A-06 vérifie le statut de la dernière demande du client avant de retourner un résultat idempotent.
- Le chemin `submit_quote_request` de `src/agent.js` ne crée l'événement `quote_submitted` que lorsque `!r.already` ; les répétitions idempotentes n'émettent donc pas une nouvelle soumission.
- Le script `npm test` du `package.json` de la branche cible enchaîne 19 fichiers de test. La CI #131 a exécuté `npm test` avec succès ; cela ne remplace pas une exécution du merge result PR #27.
- Incohérence documentaire dans le corps de PR #27 : il indique encore que PR #28 n'est pas intégrée et cite l'ancien HEAD cible `3ca2d970...`. Ces informations sont périmées depuis le merge de PR #28 ; le corps de PR devrait être actualisé avant une décision finale.
- Aucun défaut bloquant nouveau n'a été établi par l'audit statique de ce patch. Ce constat ne constitue pas une preuve de tests combinés.

### Limites et décision

- L'accès GitHub permet de lire les sources, commits, PR, workflows et résultats, mais ne donne pas accès au clone local de Wensly : état du working tree, modifications non publiées, index Git et sauvegardes locales restent inconnus.
- Aucun outil GitHub disponible dans cette session ne permet de lancer directement `workflow_dispatch` ou de créer un événement `pull_request` sans modifier l'état distant. Aucun test local n'a été exécuté par ChatGPT.
- Ne pas créer de branche temporaire, modifier la PR, mettre à jour la source, fermer/réouvrir la PR, fusionner ou déployer sans autorisation adaptée.
- Prochaine étape sûre : actualiser le corps de PR #27 pour corriger les références obsolètes, puis réaliser une simulation de merge sans commit dans un clone local propre et exécuter `npm ci` + `npm test`. Le contrôle du working tree local doit précéder toute opération locale.
**PR #27 : À VÉRIFIER — audit statique favorable ; CI source et cible PASS, mais CI du merge result absente.**
**Aucun changement de code, branche, PR, merge ou déploiement effectué dans cette intervention.**


### Complément — description PR #27 actualisée — 16 décembre 2026

- Le corps de PR #27 a été actualisé via GitHub pour remplacer les informations obsolètes sur PR #28 et l'ancien HEAD cible.
- La description distingue explicitement les Runs #130 (push sur la source) et #131 (push sur la cible) d'une CI sur merge result ; elle conserve la décision PR #27 « À VÉRIFIER » et les limites de validation.
- Après mise à jour, GitHub confirme que PR #27 reste OPEN, non fusionnée, cible `integration/consolidation`, source HEAD inchangé `7e64ecb758b7742927f004f6e97c7c1457d5d430`, et `mergeable=true`.
- Aucun fichier applicatif, branche applicative, workflow, statut de PR, merge ou déploiement n'a été modifié.


## 19. Validation indépendante de l'intégration PR #27 — 16 décembre 2026

### Relecture du corps et état de PR #27

- PR #27 est OPEN et NON FUSIONNÉE ; cible `integration/consolidation`, source `fix/quote-hardening`.
- HEAD source observé : `7e64ecb758b7742927f004f6e97c7c1457d5d430`.
- HEAD cible observé : `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- La description actuelle confirme que PR #28 est intégrée à `integration/consolidation` via le merge commit `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- Aucune fermeture, réouverture ou fusion de PR #27 n'est autorisée sans GO explicite distinct.

### Simulation de fusion indépendante — exécutée par Claude (Anthropic)

Claude (Anthropic) a exécuté le test sur un clone neuf depuis GitHub. Il n'a PAS été exécuté sur la machine de Wensly.

- Source : `fix/quote-hardening` @ `7e64ecb758b7742927f004f6e97c7c1457d5d430`.
- Cible : `integration/consolidation` @ `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- Fusion simulée sans création de commit.
- Environnement : Node.js 22.
- `npm ci` : succès rapporté.
- `npm test` : succès rapporté, « 39 lignes OK ».
- Aucun conflit signalé.
- `package-lock.json` inchangé.
- Aucun commit créé.

**Niveau de preuve : RAPPORTÉ — test indépendant exécuté par Claude (Anthropic), non reproduit par ChatGPT.** Ce résultat n'est pas une GitHub Actions CI du merge result de PR #27 et ne doit pas être présenté comme tel. Les Runs #130 et #131 restent des exécutions `push` distinctes sur les branches source et cible.

### Diagnostic du déclenchement CI — niveau À CONFIRMER

- Le workflow `.github/workflows/test.yml` sur la branche source `fix/quote-hardening` conserve l'ancienne règle : `pull_request.branches: [master]`.
- Le workflow sur la branche cible `integration/consolidation` contient la règle étendue : `pull_request.branches: [master, "integration/consolidation"]`. Cette extension provient du commit `9537ad4419350f34d4255bbab2bbaff43e7b5e35` sur la branche cible.
- PR #27 a été ouverte avant ce commit. Hypothèse : aucun run `pull_request` n'a été créé à l'ouverture parce que la règle de workflow disponible alors ne ciblait pas `integration/consolidation`, et la seule évolution ultérieure de la branche cible n'a pas déclenché un nouvel événement `pull_request`.
- Cette lecture est cohérente avec les fichiers de workflow et la chronologie GitHub observés, mais la causalité exacte reste **À CONFIRMER**. La règle présente sur la branche source ne détermine pas à elle seule le filtre de branche cible appliqué par GitHub ; l'analyse doit être comprise comme une hypothèse sur le workflow disponible au moment de l'ouverture et sur l'absence d'événement admissible ultérieur.

### Portée et limites

- Cette simulation teste le résultat combiné des deux références rapportées, sans démontrer les scénarios multiprocessus, l'intégration WhatsApp/Kapso réelle ni le fonctionnement en production.
- Les HEAD et checks GitHub devront être revérifiés avant toute décision de fusion.
- Aucun changement de code applicatif, de branche applicative ou de workflow n'est documenté par ce test.

**PR #27 : À VÉRIFIER — test combiné indépendant RAPPORTÉ PASS ; CI GitHub du merge result non démontrée.**

## 20. Analyse du déclenchement CI pour PR #27 — 16 décembre 2026

### Constats vérifiés sur GitHub

- PR #27 a été créée le 11 décembre 2026 à 17:47:17 UTC.
- Le commit `9537ad4419350f34d4255bbab2bbaff43e7b5e35` (« ci: validate integration consolidation pull requests ») a été créé le 11 décembre 2026 à 19:12:24 UTC, donc après l'ouverture de PR #27.
- Ce commit modifie `.github/workflows/test.yml` : il ajoute `integration/consolidation` au filtre `pull_request.branches` et `integration/**` au filtre `push.branches`.
- Sur `integration/consolidation`, le workflow contient désormais `pull_request.branches: [master, "integration/consolidation"]` et `push.branches: [master, "fix/**", "integration/**"]`.
- Sur `fix/quote-hardening`, le workflow conserve l'ancienne règle : `pull_request.branches: [master]` et `push.branches: [master, "fix/**"]`.
- Le workflow ne précise pas `types` pour `pull_request`. Les types par défaut sont donc `opened`, `synchronize` et `reopened`.
- Les recherches GitHub Actions précédentes n'ont retrouvé aucun run `pull_request` pour le HEAD source ni pour le SHA synthétique de merge communiqué par GitHub. Run #130 est un `push` sur la source ; Run #131 est un `push` sur la cible.

### Hypothèse — À CONFIRMER

L'explication plausible est que PR #27 a été ouverte avant le commit 9537ad4 : à l'ouverture, le filtre du workflow ne couvrait pas encore la cible `integration/consolidation`. Le commit 9537ad4 a ensuite modifié le workflow sur la branche cible, mais une mise à jour de la branche de base seule ne correspond pas à l'un des événements `pull_request` par défaut (`opened`, `synchronize`, `reopened`). Cela expliquerait l'absence de run PR après l'actualisation de la cible.

Cette explication est cohérente avec la chronologie et les runs observés, mais le mécanisme exact qui a empêché le déclenchement n'est pas démontré par les seuls éléments disponibles. Ne pas la présenter comme une certitude.

### Recommandation et garde-fous

- Ne pas fermer/réouvrir PR #27 sans GO explicite de Wensly.
- Ne pas modifier la branche source, la branche cible, le workflow, ni fusionner quoi que ce soit sans autorisation distincte.
- Option alternative à étudier en priorité, si une CI GitHub du merge result est jugée indispensable : créer une branche temporaire de vérification pointant exactement sur le HEAD source actuel, puis ouvrir une PR temporaire vers `integration/consolidation`. L'événement `opened` devrait faire exécuter le workflow de la cible sur le merge result de cette PR de vérification. Cela crée une branche et une PR supplémentaires, peut générer des notifications et exige de vérifier que les HEAD source/cible sont identiques à ceux de PR #27 ; fermeture de la PR temporaire et suppression de sa branche exigeraient également une autorisation.
- Autre possibilité : attendre une prochaine mise à jour légitime de la branche source de PR #27 ; elle générera normalement un événement `synchronize`. Cela modifie toutefois la branche applicative et ne doit être fait que si un changement réel est nécessaire et autorisé.
- La fermeture/réouverture peut déclencher `reopened`, mais change l'état et l'historique visible de la PR, peut notifier les abonnés et peut réinitialiser certains éléments de revue ou d'approbation selon la configuration. Elle est donc à éviter ici.
- À ce stade, la recommandation est de conserver PR #27 ouverte et inchangée. Ne pas forcer de nouvel événement avant un GO spécifique.
**Analyse du déclenchement CI : À CONFIRMER.**
**Aucune fermeture/réouverture, modification de branche applicative, modification de workflow ou fusion effectuée.**


## 21. Fermeture/réouverture contrôlée PR #27 et contrôle CI — 16 décembre 2026

### Actions autorisées et exécutées

- Après mise à jour documentaire de la section 19, PR #27 a été fermée puis rouverte via GitHub, dans cet ordre.
- Les réponses GitHub ont confirmé successivement `state=closed, merged=false`, puis `state=open, merged=false`.
- Aucun commit, Update branch, changement de branche applicative, changement de base, fusion ou déploiement n'a été effectué.

### État PR après réouverture — VÉRIFIÉ sur GitHub

- PR #27 : `open`, `merged=false`.
- Base : `integration/consolidation`, HEAD cible `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- Head : `fix/quote-hardening`, HEAD source `7e64ecb758b7742927f004f6e97c7c1457d5d430`.
- SHA synthétique de merge communiqué par GitHub après réouverture : `96f1d7bf2125fbaf4804efa541b85f2d496e49e1`.
- GitHub indiquait `mergeable=true` au dernier contrôle.

### Recherche de la CI du merge result — VÉRIFIÉ au moment des contrôles

- Recherche des exécutions GitHub Actions avec événement `pull_request` sur le SHA synthétique `96f1d7bf2125fbaf4804efa541b85f2d496e49e1` : aucun run retourné lors des contrôles effectués après la réouverture, y compris après une attente de plusieurs minutes.
- Recherche complémentaire sur le HEAD source `7e64ecb...` et le HEAD cible `9dcc9c4...` avec événement `pull_request` : aucun run retourné.
- Aucun numéro de run, aucune étape `npm ci` ou `npm test`, et aucun résultat de job ne peuvent donc être rapportés pour la CI du merge result.
- Les Runs #130 et #131 restent des événements `push` distincts sur les branches source et cible ; ils ne valident pas le merge result.

**Résultat : PR #27 est bien ouverte et non fusionnée, avec les HEAD source/cible inchangés. Aucun run `pull_request` « Tests » n'a été observé après la réouverture pendant la fenêtre de contrôle. CI merge result : ABSENTE au moment du contrôle ; npm ci / npm test : NON EXÉCUTÉS dans ce run inexistant.**

Aucune autre tentative de déclenchement n'a été effectuée. Ne pas fermer/réouvrir à nouveau, modifier une branche, mettre à jour la branche, changer le workflow ou fusionner sans nouvelle autorisation explicite.


## 22. Validation CI temporaire du merge result de PR #27 — 16 décembre 2026

### Identification et périmètre

- PR temporaire brouillon : #29 — `[TEMPORAIRE] Vérification CI du merge result de PR #27 — ne pas fusionner`.
- Branche temporaire : `ci-check/pr27-7e64ecb`, créée directement depuis le commit exact `7e64ecb758b7742927f004f6e97c7c1457d5d430`, sans commit supplémentaire.
- Branche cible : `integration/consolidation` au HEAD `9dcc9c4bea76cae4ba668307cd0502ce4c6ded4e`.
- PR #29 utilise le même HEAD source que PR #27 : `7e64ecb758b7742927f004f6e97c7c1457d5d430`.
- SHA synthétique du merge result de PR #29 : `a3580242d0ec903f8b23992f1e490b6e6f3982f8`.

### Équivalence du diff — VÉRIFIÉ sur GitHub

Comparaison de PR #27 et PR #29 contre le même HEAD cible : exactement les mêmes 3 fichiers et les mêmes statistiques.

| Fichier | Ajouts | Suppressions |
|---|---:|---:|
| `docs/PROJECT_MEMORY.md` | 12 | 0 |
| `src/quotes/index.js` | 19 | 6 |
| `test/quote.test.js` | 108 | 0 |
| **Total** | **139** | **6** |

### GitHub Actions — VÉRIFIÉ sur GitHub

- Workflow : `Tests` ; événement : `pull_request` ; run #132 ; run ID `49759901882`.
- Lien : https://github.com/wenslyferdinand-Mudoo/id9-whatsapp-agent/actions/runs/49759901882
- Le journal confirme le checkout de `refs/remotes/pull/29/merge` au SHA `a3580242d0ec903f8b23992f1e490b6e6f3982f8` (« Merge 7e64ecb... into 9dcc9c4... »).
- Environnement : Ubuntu 26.04, Node `v22.23.5`, npm `10.9.9`.
- `npm ci` : **SUCCESS** — 76 packages ajoutés, 77 packages audités, 0 vulnérabilité signalée.
- `npm test` : **SUCCESS** — étape terminée avec succès ; journal de test indique « OK : tous les tests passent » et les suites exécutées se terminent sans échec.
- Job `test` : `completed / success`. Le run #132 est la preuve GitHub de la validation du merge result temporaire.

**Niveau de preuve : VÉRIFIÉ**, avec la réserve obligatoire : « run exécuté sur une PR temporaire équivalente, pas sur la PR #27 elle-même ».

### Nettoyage

- La PR temporaire #29 doit être fermée sans fusion.
- Seule la branche `ci-check/pr27-7e64ecb` est autorisée à être supprimée. Aucune autre branche ne doit être touchée.
- PR #27, `fix/quote-hardening`, `integration/consolidation` et le workflow ne sont pas modifiés par cette validation.
- Toute fusion de PR #27 nécessite un GO séparé.

## 23. Règle permanente de préservation des validations — 16 décembre 2026

### Décision

À chaque intervention, audit, correction ou suivi, préserver les validations déjà acquises et concentrer le travail sur les éléments qui restent à valider ou à intégrer.

1. **Tests verts préservés :** lorsqu'un test est réussi, entièrement vert et toujours pertinent pour le code et le périmètre concernés, ne pas modifier ce test, son implémentation, sa configuration ni le résultat acquis sans anomalie démontrée, régression constatée ou justification technique précise. Toute modification nécessaire doit être limitée et accompagnée d'une raison documentée.
2. **Cases cochées préservées :** toute case de checklist déjà cochée/validée reste cochée. Ne pas la décocher ni la requalifier en tâche à refaire, sauf preuve qu'elle est devenue invalide ou qu'une modification ultérieure a affecté son périmètre.
3. **Travail ciblé :** prioriser les éléments non validés, non intégrés, échoués, bloqués ou à vérifier. Ne pas refaire inutilement un travail dont la preuve reste valide.
4. **Suivis actualisés systématiquement :** après chaque intervention substantielle, mettre à jour les issues, tableaux de suivi, checklists et cette mémoire lorsque pertinente : statut, preuve, commit/PR, run CI, date de contrôle, limites et prochaine action.
5. **Statuts distincts :** ne pas confondre test réussi, validation fonctionnelle, revue approuvée, intégration/merge et fonctionnement réel en production. Une case ne peut être cochée que si son critère d'acceptation est réellement satisfait par une preuve identifiable.
6. **Invalidation contrôlée :** si un changement de code, de dépendance, de configuration ou de périmètre rend une validation antérieure obsolète, expliquer précisément pourquoi, identifier les validations affectées et ne rouvrir que celles-ci. Conserver l'historique de la validation précédente.

### Application obligatoire aux prochaines interventions

- Avant toute modification, relever les tests et cases déjà verts/cochés dans le périmètre.
- Établir une liste séparée des éléments restant à faire.
- Éviter les changements sur les zones déjà validées.
- Après intervention, actualiser les suivis et ne modifier que les statuts justifiés par les nouvelles preuves.

**Statut : DÉCISION — règle permanente de gouvernance du projet.**
