# Demandes de devis — fonctionnement et procédure équipe

## Cycle de vie d'une demande

```
collecting ──(nom + e-mail renseignés)──▶ completed ──(confirm + submit)──▶ submitted
     │                                        │                              │
     └────────(abandon explicite client)──────▶ cancelled          équipe : submitted ──▶ quote_in_progress ──▶ quote_sent
```

- **`collecting`** : l'agent collecte les réponses du formulaire, par messages courts (2-3 questions max), réponses partielles acceptées.
- **`completed`** : automatique dès que `nom` **et** `email` sont renseignés.
- **`submitted`** : exige une confirmation explicite du client **enregistrée côté application** (`confirm_quote_request`), liée à la version des réponses (`confirmed_version = fields_version`). Toute correction invalide la confirmation.
- **`quote_in_progress` / `quote_sent`** : transitions réservées à l'équipe (jamais par l'agent).
- **`cancelled`** : abandon explicite ; les réponses sont conservées en base.

Un client ne peut avoir qu'**une seule demande active** (`collecting` ou `completed`) à la fois.

## Formulaires disponibles

| Service (`service_id`) | Formulaire |
|---|---|
| `branding` (identité visuelle) | logo — 17 questions |
| `packaging` | packaging — 10 questions |
| `shooting` | photo — 8 questions |
| `web` | web — 12 questions |
| `motion_3d` | motion — 9 questions |

Les autres prestations (`consultation`, `content`, `social_media`, `design`, `suivi`) n'ont **pas** de parcours de devis : l'agent oriente vers une prise en charge humaine plutôt que de simuler une qualification.

## Protection des données

- Seules les clés déclarées dans `src/quotes/forms.js` sont acceptées ; `nom` et `email` en plus.
- Les clés et valeurs assimilables à des coordonnées de paiement (RIB, compte, carte, PIN, mobile money…) sont **rejetées à l'écriture** et jamais stockées ni transmises.
- L'e-mail n'est exigé qu'à la complétion ; il sert uniquement à l'envoi du devis par l'équipe.
- La notification WhatsApp est minimisée : ID du devis, service, nom et numéro de contact uniquement. Les réponses détaillées et l'e-mail restent dans SQLite et sont consultables par l'équipe via `node scripts/quotes.js show <id>`.

## Notifications équipe

- `quote_submitted` → notification WhatsApp à `OWNER_PHONE` avec un résumé minimisé (ID, service, nom et numéro du client).
- File persistante `notify_log` : états `pending → sending → sent | failed`, retry automatique toutes les 5 min (max 5 tentatives, fenêtre 48 h). Chaque claim enregistre `sending_at` ; seuls les claims vieux de plus de 5 min sont récupérés, y compris après redémarrage.
- Une même demande ne peut générer qu'**une** notification (`signature = quote:<id>`).
- Les notifications « tarif à confirmer » (`commercial_notify`) sont dédupliquées sur 24 h par requête normalisée.
- Limite connue : si Kapso accepte un message mais que la réponse réseau se perd, un retry peut produire un doublon côté WhatsApp — compromis at-least-once assumé ; la notification contient l'ID de demande.

## Procédure équipe — sans interface d'administration

```bash
node scripts/quotes.js list                      # toutes les demandes
node scripts/quotes.js list --status submitted   # en attente de traitement
node scripts/quotes.js show <id>                 # détail complet (réponses, e-mail)
node scripts/quotes.js set-status <id> quote_in_progress
node scripts/quotes.js set-status <id> quote_sent
```

Transitions autorisées : `submitted → quote_in_progress → quote_sent`. Tout autre changement est rejeté.

1. Recevoir la notification `Demande de devis #N` sur WhatsApp.
2. `node scripts/quotes.js show N` → analyser le projet.
3. Préparer le devis et l'envoyer **par e-mail** au client (l'agent n'envoie jamais de devis).
4. `node scripts/quotes.js set-status N quote_in_progress` pendant la préparation, `quote_sent` après envoi.

## Comportement de l'agent

- Ne cite un prix que si `search_knowledge` retourne des données `validated`.
- Tarif absent (`severity: soft`) → propose le devis ; **ne promet jamais de rappel automatique ni de délai**.
- Paiement, acompte, proforma, négociation (`severity: hard`) → `handoff_to_human` + silence 12 h (comportement existant inchangé).
- Après soumission : le client reçoit une confirmation et **peut continuer à converser** — aucun mute.
- Demande incompréhensible (`unclear`) → reformulation ; après 2 tentatives consécutives → proposition de transfert (uniquement sur accord du client).
