export default [
  {
    id: "topup-streaming-platforms",
    domain: "focus-topup",
    kind: "service",
    title: "Services streaming Focus Topup",
    keywords: ["streaming", "abonnement", "netflix", "disney plus", "prime video", "crunchyroll", "plateforme"],
    intents: ["services", "streaming", "abonnement"],
    content: "Service Streaming :\\n• Netflix\\n• Disney Plus\\n• Prime Video\\n• Crunchyroll.",
    price: null,
    conditions: "Les prix, disponibilités, durées et modalités de chaque abonnement doivent être confirmés par l'équipe.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide WhatsApp Business fournie le 2026-12-09"
  },

  {
    id: "topup-account-rules-fr",
    domain: "focus-topup",
    kind: "condition",
    title: "Règlement FOCUS_TOPUP — français",
    keywords: ["focus topup", "règlement", "règles", "compte", "partage", "profil", "pin", "appareil", "mot de passe", "remboursement"],
    intents: ["reglement", "conditions", "compte"],
    content: `Règlement : FOCUS_TOPUP

1. Ne partage pas ton compte avec d'autres personnes après avoir reçu ton abonnement.
2. Tu n'es pas autorisé à modifier le profil sur le compte.
3. Ne communique jamais ton code PIN à qui que ce soit.
4. En cas de partage de compte, si nous détectons plusieurs utilisateurs connectés, nous procéderons à un changement de mot de passe. Le nouveau code te sera envoyé dans un délai de 72 heures.
5. N'utilise pas le compte sur plusieurs appareils à la fois (téléphone, TV, ordinateur, tablette).
6. Après avoir visionné ou téléchargé du contenu en hors ligne, merci de le supprimer pour permettre aux autres utilisateurs de télécharger sans problème.
7. N'essaie pas de modifier ou changer quoi que ce soit sur le compte. Si tu changes le mot de passe ou effectues toute modification non autorisée, tu seras retiré du compte sans remboursement.

Note importante : lorsque FOCUS_TOPUP modifie un mot de passe à l'expiration d'un abonnement, le nouveau mot de passe sera automatiquement envoyé à l'utilisateur concerné.

Merci pour ta compréhension.`,
    price: null,
    conditions: "Ne jamais demander ni communiquer un code PIN ou un mot de passe dans la conversation avec l'agent.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide WhatsApp Business fournie le 2026-12-09"
  },
  {
    id: "topup-account-rules-ht",
    domain: "focus-topup",
    kind: "condition",
    title: "Règlement FOCUS_TOPUP — créole haïtien",
    keywords: ["focus topup", "règ", "kont", "pataje", "modpas", "pin", "aparèy"],
    intents: ["reglement", "conditions", "compte"],
    content: `RÈG : FOCUS_TOPUP

1. Pa pataje kont lan ak pèsonn apre ou fin resevwa abònman pa w la.
2. Ou pa gen dwa modifye okenn nan pwofil yo sou kont lan.
3. Pa janm bay kòd PIN ou bay okenn lòt moun.
4. Si nou verifye plizyè moun ap itilize kont lan, n ap chanje modpas la. N ap voye nouvo kòd la ba ou apre 72 èdtan.
5. Pa itilize kont lan sou plizyè aparèy an menm tan (telefòn, televizyon, laptop, tablèt).
6. Lè w fin gade oswa telechaje yon fim offline, efase li pou lòt moun ka telechaje san pwoblèm.
7. Pa chanje modpas oswa lòt paramèt kont lan. Si w fè yon chanjman san otorizasyon, n ap retire w sou kont lan san ranbousman.

Nòt enpòtan : lè FOCUS_TOPUP mete yon nouvo modpas lè abònman yon kliyan fini, kliyan an ap resevwa nouvo modpas la imedyatman.

Mèsi pou konpreyansyon w.`,
    price: null,
    conditions: "Ne jamais demander ni communiquer un code PIN ou un mot de passe dans la conversation avec l'agent.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide WhatsApp Business fournie le 2026-12-09"
  },
  {
    id: "topup-crunchyroll-payment",
    domain: "focus-topup",
    kind: "condition",
    title: "Abonnement Crunchyroll — instructions de paiement",
    keywords: ["crunchyroll", "paypal", "abonnement", "paiement", "code"],
    intents: ["abonnement", "paiement", "streaming"],
    content: "Pour les abonnements Crunchyroll, le paiement se fait par PayPal. Après vérification du paiement, le code Crunchyroll est transmis au client dans les meilleurs délais.",
    price: null,
    conditions: "L'adresse PayPal n'est pas intégrée à la bibliothèque publique de l'agent. Toute demande d'adresse ou de confirmation de paiement est transférée à un humain.",
    requires_human: true,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide WhatsApp Business fournie le 2026-12-09"
  },
  {
    id: "topup-payment-request",
    domain: "focus-topup",
    kind: "condition",
    title: "Demande d'informations ou confirmation de paiement",
    keywords: ["paiement", "payer", "paypal", "adresse", "transaction", "preuve", "code", "reçu"],
    intents: ["paiement", "coordonnees", "transaction"],
    content: "Un membre de l'équipe doit communiquer les instructions de paiement et vérifier toute preuve de transaction.",
    price: null,
    conditions: "Transfert humain obligatoire. Ne jamais révéler de coordonnées de paiement, de codes, de mots de passe ou de PIN.",
    requires_human: true,
    status: "validated",
    version: "1.0",
    source: "Politique de sécurité dérivée des instructions du propriétaire"
  },
  {
    id: "topup-trust-objection",
    domain: "focus-topup",
    kind: "faq",
    title: "Réponse à un client méfiant — validation humaine requise",
    keywords: ["arnaque", "escroquerie", "confiance", "méfiant", "preuve", "paiement avant compte"],
    intents: ["objection", "confiance", "plainte"],
    content: "Le texte source est un message personnel de réassurance de FOCUS_TOPUP qui évoque des références clients, des preuves de transactions et un engagement d'envoi après vérification du paiement.",
    price: null,
    conditions: "Ne pas envoyer automatiquement : certaines affirmations (références, preuves et engagements) nécessitent validation humaine et preuves disponibles.",
    requires_human: true,
    status: "needs_review",
    version: "1.0",
    source: "Réponse rapide WhatsApp Business fournie le 2026-12-09"
  }
];
