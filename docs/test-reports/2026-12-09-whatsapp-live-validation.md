# Test WhatsApp réel — validation de bout en bout

**Date** : 9 décembre 2026
**Type** : test WhatsApp réel de bout en bout (production locale + tunnel Cloudflare + webhook Kapso)

## A. Contexte

- **Projet** : ID9 WhatsApp Agent
- **Branche testée** : `feat/agent-knowledge-base`
- **Commit testé** : `caebbbf`
- **Fonctionnalités couvertes** : consentement explicite (PR #5), base de connaissances institutionnelles (PR #8), réponses multilingues (français / créole haïtien), consultation des rendez-vous (`list_my_appointments`)
- **Numéro de test** : `594XXXXXXXX19` (anonymisé — numéro de test distinct du numéro officiel de l'agence)
- **Infrastructure** : serveur Node.js local (PID 14700, port 3000), tunnel Cloudflare actif, webhook Kapso officiel pointant vers le tunnel

## B. Scénarios et résultats

| Scénario | Résultat |
|---|---|
| Commande `ID9` | Demande de consentement envoyée |
| Statut initial | `awaiting_consent` |
| Réponse `OUI` | Passage à `active` |
| Réactivation | Unmute confirmé |
| Message de bienvenue | Reçu |
| Message en créole | Réponse pertinente reçue |
| Proposition de rendez-vous | Fonctionnelle |
| `Mes rendez-vous` | `list_my_appointments` appelé |
| Résultat consultation | Liste vide correcte pour ce numéro |

## C. Messages réellement échangés

| Heure (UTC) | Message envoyé | Réponse du bot |
|---|---|---|
| 18:08:38 | `ID9` | Demande de consentement envoyée |
| 18:11:30 | `OUI` | Passage à `active` + message de bienvenue |
| 18:11:47 | Message en créole (« Bb mte kouri al fe manje pou timoun yo ») | Réponse en créole + proposition de rendez-vous |
| 18:15:02 | `Mes rendez-vous` | « Vous n'avez aucun rendez-vous à venir pour le moment. Souhaitez-vous en planifier un ? » |

## D. Contrôles techniques

- ✅ Mise à jour de `contact_consent` vérifiée en base (`inactive`/`awaiting_consent` → `active`)
- ✅ Passage à `active` confirmé après `OUI`
- ✅ Levée du mute confirmée (le contact redevient éligible aux réponses de l'agent)
- ✅ Réponses Kapso sans erreur 400 observée (contrairement aux notifications owner avant correction d'`OWNER_PHONE`)
- ✅ Aucune erreur serveur visible dans les vérifications effectuées
- ✅ PR #5 (consentement explicite) et PR #8 (base de connaissances) intégrées dans la branche testée

## E. Limites et réserves

- Le rendez-vous #1 de Celestin Ronald (shooting, 9 décembre 2026 à 15 h, `confirmed`) **n'appartient pas** au numéro utilisé pour ce test : son absence dans la liste est donc normale et attendue. La consultation depuis le numéro propriétaire du RDV reste à valider.
- Le fournisseur LLM réellement utilisé pendant ce scénario n'a pas pu être confirmé dans les logs (sortie console du serveur non relue a posteriori).
- Le fallback après épuisement du quota Gemini (HTTP 429) semble avoir fonctionné — une réponse a bien été délivrée — mais la trace exacte du provider ayant répondu n'est pas vérifiable après coup.
- Le consentement ne couvre que les échanges entrants ; les rappels automatiques sont désormais conditionnés au statut `active` (vérifié par les tests automatisés, non rejoué en live lors de ce scénario).
