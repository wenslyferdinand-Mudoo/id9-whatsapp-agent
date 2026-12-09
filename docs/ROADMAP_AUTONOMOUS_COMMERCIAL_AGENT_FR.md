# ID9 WhatsApp Agent — feuille de route vers un assistant commercial autonome

> Version du plan : 1.0 — 9 décembre 2026  
> Dépôt : `wenslyferdinand-Mudoo/id9-whatsapp-agent`  
> Branche de documentation : `planning/autonomous-commercial-agent-roadmap`  
> Branche applicative de référence inspectée : `master`  
> Objectif : rendre l'agent fiable, sûr, commercialement exact et exploitable en continu, sans dépense non approuvée.

## 1. Règles de gouvernance

1. **Une seule tâche active à la fois** pour le mainteneur. Ne pas démarrer la tâche suivante avant validation de la précédente.
2. Toute modification applicative se fait dans une branche dédiée, puis dans une Pull Request vers `master`. Aucun commit direct sur `master`.
3. ChatGPT définit la tâche, vérifie les preuves et tient le suivi. Windsurf réalise les modifications guidées. Devin peut analyser ou implémenter une tâche isolée dans le même périmètre. Un seul agent modifie le code à la fois.
4. Aucun secret, fichier `.env`, numéro personnel non anonymisé, donnée client ou export de conversation privée dans GitHub, les logs, les issues ou les rapports.
5. Aucun déploiement, changement Kapso/Meta, modification de facturation, achat, activation d'un service payant ou changement du numéro officiel sans autorisation explicite de Wensly.
6. Une case n'est cochée que si le critère d'acceptation est satisfait et qu'une preuve est ajoutée (run CI, commit/PR, test report anonymisé, capture expurgée).
7. Un test simulé, une CI verte ou une PR fusionnée ne prouvent pas à eux seuls un comportement réel WhatsApp.
8. En cas d'incertitude, documenter le blocage ; ne pas inventer un tarif, une disponibilité, une intégration ou un résultat de test.

## 2. État de départ vérifié dans le dépôt

### Éléments présents sur `master`
- Webhook Kapso avec vérification HMAC du corps brut, validation d'événement et déduplication.
- Consentement par contact : `ID9` → demande de consentement → `OUI`; `NON`/`STOP` désactive l'assistant.
- File de traitement par numéro, limitation de débit, relais humain et silence temporaire après relais.
- SQLite : rendez-vous, paramètres, consentement, messages vus et historique de conversation.
- Réservation, consultation et annulation de rendez-vous ; index unique contre les doubles réservations.
- Rappels J-1 optionnels, avec contrôle du consentement et nombre de tentatives borné.
- Registre de fournisseurs IA : Gemini, Groq, OpenRouter, OpenAI, Claude ; bascule sur erreurs récupérables.
- CI GitHub Actions via `.github/workflows/test.yml`, Node 22, `npm ci`, `npm test`.
- Base de connaissances institutionnelles (fondateur, année, devise, activité) et tests FR/HT/EN.

### Preuve d'un test WhatsApp réel déjà documenté
Le rapport `docs/test-reports/2026-12-09-whatsapp-live-validation.md` documente un test réel sur un numéro distinct : activation `ID9`/ `OUI`, réponse en créole et consultation des rendez-vous. Il précise aussi les limites : fournisseur réellement utilisé non tracé, fallback non attribuable avec certitude, rappel non rejoué en direct et consultation du rendez-vous du numéro propriétaire non validée.

### Travail en cours à ne pas considérer comme intégré
La PR #10 `feat: add three-domain commercial knowledge base` est une PR brouillon ouverte. Elle ajoute les catalogues Impact Digital 9, Focus Photographie et Focus Topup, avec entrées validées et entrées à revoir. Elle n'est pas fusionnée et son test WhatsApp réel reste à faire. La revue doit aussi résoudre l'éventuelle contradiction avec le prompt actuel de `src/agent.js`, qui limite encore la mission à la prise de rendez-vous et oriente les prix/devis vers un humain.

### Limites connues à traiter
- Pas de synchronisation Google Calendar.
- SQLite exige un stockage persistant en production ; le README recommande une seule instance car file d'attente et anti-abus sont en mémoire.
- Le tunnel Quick Tunnel Cloudflare est temporaire ; il ne constitue pas un endpoint de production permanent.
- Les fournisseurs IA de secours et leurs quotas ne sont pas validés individuellement en conditions réelles.
- L'état de facturation Kapso doit être clarifié avant exploitation continue.
- La supervision, les sauvegardes/restaurations et la procédure de reprise ne sont pas démontrées.

## 3. Phases et critères de sortie

Les statuts ci-dessous sont des statuts de plan, pas des affirmations de réussite future.

### P0 — Gouvernance, inventaire et baseline
- [ ] Confirmer la branche `master`, le HEAD, les branches actives et les PR ouvertes.
- [ ] Relever les résultats CI actuels et exécuter `npm ci` + `npm test` sur une branche de contrôle.
- [ ] Vérifier le rapport WhatsApp réel existant et distinguer les scénarios réussis/non testés.
- [ ] Vérifier les variables d'environnement attendues par nom seulement ; ne jamais lire/copier leur valeur.
- [ ] Vérifier la configuration Kapso/facturation avec captures expurgées, sans modifier le compte.
- [ ] Définir un environnement de test et un numéro de test distinct du numéro officiel.
**Sortie P0 :** inventaire versionné, CI verte sur le HEAD retenu, risques et blocages confirmés, aucun secret exposé.

### P1 — Finaliser la connaissance commerciale et les règles de réponse
- [ ] Revoir la PR #10 : périmètre, diff, tests, sécurité des données et exactitude de chaque entrée commerciale.
- [ ] Vérifier les trois domaines : ID9 Agency, Focus Photographie, Focus Topup.
- [ ] Confirmer que seules les entrées `validated` sont exposées ; aucune entrée `needs_review` ne doit être utilisée comme fait.
- [ ] Résoudre la contradiction entre le catalogue commercial et le prompt de `src/agent.js` (mission rendez-vous seule, prix/devis toujours transférés).
- [ ] Définir les règles de vérité : tarifs, conditions, délais, disponibilité, moyens de paiement et offres inconnus → clarification ou transfert humain ; aucune invention.
- [ ] Ajouter des tests pour chaque intention, les ambiguïtés, les variantes non validées et les réponses FR/HT/EN.
- [ ] Tester sur WhatsApp réel avec numéro de test et messages anonymisés.
**Sortie P1 :** catalogue validé par le propriétaire, prompt cohérent, tests CI verts et rapport de validation réelle. La PR #10 ne doit être fusionnée qu'après revue et autorisation.

### P2 — Sécurité, consentement et robustesse WhatsApp
- [ ] Tester sur WhatsApp : message spontané sans `ID9` → silence.
- [ ] Tester `ID9` → demande de consentement ; `OUI` → activation ; `NON` et `STOP` → désactivation et silence.
- [ ] Tester réactivation après refus/STOP et comportement après relais humain.
- [ ] Vérifier que les rappels ne partent que pour les contacts actifs.
- [ ] Tester signature HMAC absente, invalide, corps altéré, événement inconnu et payload malformé.
- [ ] Tester doublons, batch, livraison répétée et redémarrage du serveur.
- [ ] Vérifier les limites de débit, les erreurs Kapso et les timeouts sans double réponse.
- [ ] Définir rétention, suppression et accès aux données client ; vérifier les logs sans données sensibles.
**Sortie P2 :** rapport de sécurité et rapport WhatsApp réel couvrant tous les scénarios critiques, aucun message automatique sans consentement.

### P3 — Fiabilité du moteur IA et traçabilité
- [ ] Vérifier le fournisseur réellement sélectionné au démarrage sans journaliser de clé.
- [ ] Ajouter une trace structurée et expurgée : fournisseur, modèle, durée, statut, fallback, identifiant de corrélation.
- [ ] Tester Gemini en direct ; vérifier quota, 429, timeout, réponse vide et erreurs 5xx.
- [ ] Tester chaque fournisseur de secours uniquement s'il est configuré et autorisé.
- [ ] Vérifier que le fallback ne se produit jamais après une mutation métier (réservation, annulation, handoff).
- [ ] Vérifier tool calling, arguments malformés, limites de tokens, contexte et langue.
- [ ] Définir un comportement sûr si tous les fournisseurs sont indisponibles : réponse d'indisponibilité et relais humain, sans perte ni duplication.
- [ ] Mesurer latence, taux d'erreur et coût estimé par conversation.
**Sortie P3 :** matrice de tests par fournisseur réellement activé, traçabilité fiable et aucun double effet métier.

### P4 — Parcours commercial et rendez-vous de bout en bout
- [ ] Définir les parcours distincts : nouveau prospect, demande de service, client existant/suivi, rendez-vous, plainte, devis/prix et demande de paiement.
- [ ] Vérifier que le bot identifie le domaine et le service avant de qualifier le besoin.
- [ ] Confirmer les champs minimaux à collecter ; ne pas demander de données sensibles ou de paiement dans le chat.
- [ ] Tester les disponibilités réelles selon le fuseau `America/Port-au-Prince`, horaires, jours fermés et délai minimal.
- [ ] Tester réservation avec confirmation explicite, double réservation, annulation et consultation par le bon numéro.
- [ ] Décider et documenter la source de vérité du calendrier : SQLite seul au lancement ou synchronisation Google Calendar ; ne pas prétendre à une synchro inexistante.
- [ ] Vérifier le relais humain : notification à l'équipe, motif, silence du bot, reprise contrôlée et absence de perte de demande.
- [ ] Vérifier les rappels WhatsApp : template approuvé, fenêtre de 24 h, consentement actif, fuseau et désinscription.
- [ ] Réaliser une recette complète prospect → qualification → rendez-vous → confirmation → suivi.
**Sortie P4 :** tous les parcours métier critiques validés, données enregistrées une seule fois, aucun rendez-vous annoncé sans écriture confirmée.

### P5 — Hébergement permanent, persistance et reprise
- [ ] Comparer des options compatibles avec le budget : VPS économique, Fly.io/Railway si coût acceptable, ou autre offre validée.
- [ ] Vérifier le coût total réel, les limites gratuites, le stockage persistant, la région, les sauvegardes et la politique de suspension.
- [ ] Ne choisir/déployer aucune option payante sans approbation explicite.
- [ ] Préparer variables d'environnement et secrets dans le gestionnaire de secrets de l'hébergeur, jamais dans GitHub.
- [ ] Garantir un volume SQLite persistant et tester sauvegarde/restauration ; évaluer migration DB si plusieurs instances deviennent nécessaires.
- [ ] Remplacer le Quick Tunnel par une URL HTTPS stable et documenter la mise à jour webhook Kapso.
- [ ] Définir health checks, redémarrage automatique, logs, alertes et procédure de rollback.
- [ ] Tester redémarrage, panne réseau, indisponibilité IA, restauration et reprise des messages.
**Sortie P5 :** déploiement permanent approuvé, données persistantes, procédure de reprise testée, endpoint stable et coût accepté.

### P6 — Préproduction, lancement contrôlé et exploitation
- [ ] Exécuter une checklist de recette complète sur numéro de test.
- [ ] Faire approuver par Wensly les textes, catalogue, horaires, services, tarifs publiés et règles de transfert.
- [ ] Vérifier les politiques WhatsApp/Meta, modèles approuvés, fenêtres de conversation et facturation.
- [ ] Définir un lancement progressif, un contact humain de secours et une procédure de désactivation.
- [ ] Suivre quotidiennement les erreurs, messages non traités, transferts, rendez-vous et coûts au démarrage.
- [ ] Vérifier les indicateurs après une période pilote et corriger les incidents avant ouverture plus large.
**Sortie P6 :** autorisation explicite de lancement, critères d'exploitation atteints et responsable humain identifié.

## 4. Definition of Done — obligatoire pour chaque tâche

Une tâche n'est terminée que si :
- [ ] Le changement est dans une branche dédiée et une PR documentée.
- [ ] Le diff est limité au périmètre annoncé ; aucun secret/donnée personnelle ajouté.
- [ ] `npm test` passe et GitHub Actions est verte.
- [ ] Les tests ciblés couvrent le cas nominal, les erreurs et les régressions.
- [ ] Les tests réels sont effectués lorsqu'une intégration externe est concernée, avec rapport anonymisé.
- [ ] Les critères d'acceptation de l'issue sont cochés avec preuves/liens.
- [ ] ChatGPT a revu le diff et les preuves ; Wensly a validé les décisions métier sensibles.
- [ ] La PR est fusionnée uniquement après autorisation de Wensly.
- [ ] Le statut de l'issue est mis à jour ; la tâche suivante seulement peut commencer.

## 5. Format de travail obligatoire pour Windsurf / Devin

Pour chaque issue :
1. Lire cette feuille de route et l'issue liée.
2. Résumer le comportement actuel et les fichiers qui seraient touchés.
3. Proposer un plan minimal ; attendre validation avant modification si le périmètre ou le risque dépasse l'issue.
4. Travailler uniquement dans une branche dédiée ; ne pas toucher `master`.
5. Ne jamais modifier `.env`, secrets, facturation, Kapso/Meta, déploiement ou données réelles sans autorisation explicite.
6. Exécuter les tests et fournir les commandes, résultats exacts, commit SHA et liste des fichiers modifiés.
7. Ouvrir une PR avec critères cochés et limites restantes ; ne pas fusionner.
8. Mettre à jour l'issue avec preuves. En cas d'échec, laisser la case décochée et expliquer le blocage.

## 6. Indicateurs de pilotage

Les valeurs sont des objectifs à mesurer, pas des performances déjà atteintes :
- Messages entrants acceptés traités ou explicitement rejetés : 100 % traçables.
- Messages automatiques envoyés sans consentement : 0.
- Double réservation confirmée : 0.
- Réservation confirmée sans persistance : 0.
- Réponse contenant tarif/délai/disponibilité non vérifié : 0.
- Incident critique non signalé : 0.
- Sauvegarde restaurable : testée périodiquement.
- Disponibilité et latence : mesurer d'abord une baseline avant de fixer un SLA réaliste.

## 7. Ordre de démarrage

Commencer par l'issue P0-01. Ne pas commencer par refactoriser ou ajouter des fonctionnalités. Le dépôt possède déjà une base utile ; le but est de vérifier, combler les écarts, intégrer le catalogue commercial de manière sûre, puis prouver l'exploitation réelle.

---
**Règle finale :** aucune mise en production n'est considérée comme autorisée par l'existence de cette feuille de route. L'autorisation de lancement reste une décision explicite de Wensly.
