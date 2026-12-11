# Agent WhatsApp de prise de rendez-vous — ID9 Agency (via Kapso)

Un client écrit sur WhatsApp après avoir activé volontairement l'assistant. L'IA répond aux questions commerciales à partir du catalogue validé (ID9, Focus Photographie, Focus Topup) et gère les rendez-vous.

## Fonctionnement
- `src/server.js` : webhook Kapso (signature HMAC, anti-doublons, consentement explicite par contact, file par client, anti-abus, repli en cas d'erreur) ; `/health` = liveness, `/ready` = disponibilité SQLite
- `src/consent.js` : activation volontaire avec `ID9`, acceptation `OUI`, refus/arrêt `NON` ou `STOP` ; les contacts inactifs ne reçoivent aucune réponse automatique
- `src/agent.js` : Gemini (palier gratuit) ou Claude + 12 outils (créneaux, réserver, lister, annuler, recherche commerciale, 6 outils de devis, passer la main). Le numéro du client vient du serveur, jamais du modèle.
- `src/booking.js` + `src/db.js` : SQLite, **double réservation impossible** (index unique)
- `src/reminders.js` : rappels J-1 par template (optionnel)
- `src/knowledge/` : catalogue commercial en lecture seule, recherche déterministe et trois domaines indépendants ; seules les entrées validées sont exposées.
- `src/quotes/` + `src/notify.js` : demandes de devis par service (formulaires progressifs, confirmation versionnée, file de notifications avec retry). Voir `docs/quotes.md` et `scripts/quotes.js`.
- `docs/knowledge-base.md` : guide de mise à jour, sécurité des paiements et points à confirmer.
- `src/config.js` : **à adapter** — horaires, services, durée, fuseau (par défaut Port-au-Prince). Le bloc `about` (fondateur, année, devise, activité) alimente le prompt : l'agent répond directement aux questions institutionnelles sans transfert.
- `test/` : `npm test` (créneaux, boucle de l'agent avec faux Claude, relais, rappels)
- `.agents/skills/` : skills Kapso installés (`integrate`, `automate`, `observe`, `calling`) — à relire avant usage

## Mise en route
1. `npm install`, puis `cp .env.example .env` et remplis `KAPSO_API_KEY`, `WEBHOOK_SECRET` (inventé) et au moins une clé IA :
   `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_API_KEY` ou `ANTHROPIC_API_KEY`.
   Gemini est le principal par défaut s'il est configuré ; pour choisir Groq, OpenRouter ou OpenAI comme principal,
   définis aussi `LLM_PROVIDER=groq`, `LLM_PROVIDER=openrouter` ou `LLM_PROVIDER=openai`.
   - Clé Kapso : tableau de bord → API keys.
   - `PHONE_NUMBER_ID` est optionnel : l'agent le détecte via Kapso au démarrage, ou à défaut au premier message reçu.
     Pour le voir quand même : `kapso whatsapp numbers list` (CLI Kapso) ou `curl -s https://api.kapso.ai/platform/v1/whatsapp/phone_numbers -H "X-API-Key: TA_CLE"`.
2. Adapte `src/config.js` (horaires, services).
3. `npm test`, puis `node --env-file=.env src/server.js`.
4. Expose en HTTPS : `cloudflared tunnel --url http://localhost:3000` (test) ou un hébergeur (ci-dessous).
5. Dans Kapso, ajoute pour ton numéro un webhook WhatsApp de type kapso (le type par défaut), avec l'événement whatsapp.message.received, sans buffering, l'URL https://TON-DOMAINE/webhook et une secret_key identique à WEBHOOK_SECRET.
6. Écris au numéro depuis un autre téléphone.

## Déploiement
SQLite est un fichier : il faut un **disque persistant** (volume Fly.io / Railway, ou un petit VPS),
sinon les rendez-vous disparaissent à chaque redéploiement. Mets `DB_PATH=/data/data.db` (chemin du volume),
les variables du `.env` dans l'hébergeur, commande de démarrage `npm start`, puis mets à jour l'URL du webhook dans Kapso.
Garde **une seule instance** (la file d'attente et le anti-abus sont en mémoire).

## Rappels J-1 (optionnel)
Crée un template WhatsApp (catégorie *Utility*, langue fr) nommé par ex. `rappel_rdv` :
`Bonjour {{1}}, rappel de votre rendez-vous avec ID9 Agency : {{2}} à {{3}}. Répondez à ce message pour le modifier ou l'annuler.`
Une fois approuvé, mets `REMINDER_TEMPLATE=rappel_rdv` dans `.env`. Les RDV pris moins de 24 h à l'avance n'ont pas de rappel.

## Fournisseurs IA et secours automatique
Le moteur essaie les fournisseurs **dans l'ordre du registre** et passe au suivant en cas d'erreur récupérable
(quota, 5xx, timeout) — jamais après une mutation métier (réservation, annulation, passage de relais).
Ordre par défaut : `gemini` → `groq` → `openrouter` → `openai` → `claude` ; seuls ceux dont la clé est présente sont essayés.
- Gemini (`GEMINI_API_KEY`, gratuit) est le principal par défaut ; `LLM_PROVIDER=claude` inverse.
- Groq (`GROQ_API_KEY`), OpenRouter (`OPENROUTER_API_KEY`), OpenAI (`OPENAI_API_KEY`) utilisent la même API compatible OpenAI.
- Claude (`ANTHROPIC_API_KEY`) reste disponible en dernier recours.
- Modèles : `MODEL` (principal), `FALLBACK_MODEL` (secours gemini/claude), ou `<ID>_MODEL` par fournisseur
  (ex. `GROQ_MODEL`, `OPENROUTER_MODEL`, `OPENAI_MODEL`). Ordre explicite possible via `LLM_ORDER=gemini,groq,openrouter`.
- Erreurs 400/401/403 : le fournisseur est sauté sans retry ; 429/5xx : 2 tentatives puis fournisseur suivant.

## IA gratuite : ce qu'il faut savoir
- Sur le palier gratuit de Gemini, Google indique que les contenus peuvent servir à améliorer ses produits
  (le palier payant non). L'agent ne demande que le nom du client, mais préviens tes clients si besoin.
- Quotas limités et variables selon le modèle (voir aistudio.google.com/rate-limit). En cas de dépassement (erreur 429),
  l'agent réessaie 2 fois puis s'excuse auprès du client. Si ça arrive souvent : modèle plus léger via `MODEL=gemini-3.5-flash-lite`, ou palier payant.
- Modèle par défaut : `gemini-3.5-flash` (changeable avec `MODEL`).

## Consentement WhatsApp (usage personnel et professionnel)
- Par défaut, l'agent ignore tous les messages entrants : il ne répond pas aux messages personnels ou spontanés.
- Le contact doit envoyer exactement `ID9` pour recevoir une demande de consentement.
- `OUI` active l'assistant pour ce numéro ; `NON` refuse ; `STOP` arrête l'assistance.
- Après un refus ou un arrêt, l'agent reste silencieux jusqu'à une nouvelle commande `ID9`.
- Le statut (`inactive`, `awaiting_consent`, `active`, `declined`) est conservé dans SQLite, séparément pour chaque numéro.

## Comportements à connaître
- Passage de relais : le bot se tait 12 h pour ce client (l'équipe répond depuis Kapso / l'app). Le client doit envoyer `ID9`, puis accepter avec `OUI`, pour relancer l'assistant.
- Historique de conversation : le contexte fourni au LLM expire après 24 h d'inactivité (la donnée reste en base, seule l'injection est coupée) — les anciens créneaux ne peuvent plus être reproposés.
- Créneaux : une réponse ne peut citer un horaire de rendez-vous que si `get_available_slots` (ou une donnée RDV réelle) a été obtenue pendant ce tour ; sinon le segment est retiré avant envoi.
- Rendez-vous passés : statut `expired` (les lignes sont conservées ; jamais `completed`).
- Limite : 2 rendez-vous à venir par numéro ; 20 messages / 10 min par client.
- Hors fenêtre de 24 h, WhatsApp n'autorise que les templates : l'alerte `OWNER_PHONE` n'arrive que si ton numéro a écrit au bot récemment.
- Les messages sans numéro (identifiant BSUID) sont ignorés pour l'instant.
- Pas de synchro Google Calendar. Rien n'a été testé avec les vrais services Kapso / Claude (pas de clés ici).
