export default [
  {
    id: "id9-services-fr",
    domain: "impact-digital-9",
    kind: "service",
    title: "Présentation des services ID9 — français",
    keywords: ["services", "agence", "design", "logo", "web", "packaging", "shooting", "formation", "3d", "motion", "cadeaux"],
    intents: ["services", "presentation", "offre"],
    content: `Merci d'avoir contacté l'agence Impact Digital 9. Nous sommes heureux de vous aider avec nos différents services :

Services offerts :
• Shooting (tous les événements)
• Séance photo (portrait, extérieur)
• Photo d'identité
• Photo événementielle
• Création de contenu
• Gestion des pages
• Services 3D
• Identité de marque (logo)
• Emballage / packaging
• Services de mouvement / motion
• Site Web et services Web
• Cartes digitales

Services de conception :
• Panneau d'affichage
• Roll-up
• Bannière
• Dépliant / flyer
• Couverture
• Revue / magazine
• Calendrier
• Badge
• Carte de visite
• Logo
• Factures / reçus
• Certificat
• Autocollants / stickers

Cadeaux et articles personnalisés :
• Panier cadeau
• Tasses
• Bidon
• Canettes
• Bourses (hommes et femmes)
• Plaque d'honneur
• Tableau PVC / toile
• Porte-clés
• Autres articles personnalisés.`,
    price: null,
    conditions: null,
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponses rapides WhatsApp Business fournies le 2026-12-09"
  },
  {
    id: "id9-services-ht",
    domain: "impact-digital-9",
    kind: "service",
    title: "Présentation des services ID9 — créole haïtien",
    keywords: ["sèvis", "kreyòl", "ajans", "design", "logo", "web", "packaging"],
    intents: ["services", "presentation"],
    content: `Mèsi dèske ou kontakte Impact Digital 9 Agency. Se avèk anpil plezi n ap kontan sèvi w nan diferan sèvis nou yo :

Services offerts :
• Shooting (toutes les événements)
• Photoshoot (portrait, outdoor)
• Photo ID
• Photo Event
• Content creation
• Page management
• 3D services
• Brand identity (logo)
• Packaging
• Motion services
• Website / Web services
• Cartes digitales

Design services :
• Billboard
• Roll-up
• Banner
• Flyer
• Cover
• Magazine
• Calendar
• Badge
• Business Card
• Logo
• Factures / reçus
• Certificat
• Stickers

Cadeaux et objets personnalisés :
• Panier de cadeaux
• Tasses
• Bidon
• Bourse (homme et femme)
• Plaque d'honneur
• Tableau PVC / Canva
• Porte-clé
• Etc.

Service Streaming :
• Netflix
• Disney Plus
• Prime Video
• Crunchyroll.`,
    price: null,
    conditions: null,
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponses rapides WhatsApp Business fournies le 2026-12-09"
  },
  {
    id: "id9-order-process",
    domain: "impact-digital-9",
    kind: "faq",
    title: "Processus de commande et livraison",
    keywords: ["commande", "proforma", "devis", "acompte", "dépôt", "maquette", "validation", "livraison", "adresse"],
    intents: ["commande", "devis", "processus", "livraison"],
    content: `Pou kòmand ou mande a, men kijan n ap travay ansanm :

• Di nou kilè ou bezwen yo.
• N ap voye pou ou yon proforma selon sa ou di nou ou bezwen an.
• Si ou dakò fè travay la, w ap fè depo a epi voye prèv peman an.
• Apre sa, w ap voye tout enfòmasyon ou bezwen pou travay la.
• N ap prepare modèl konsepsyon yo epi voye ba ou pou validasyon.
• Si ou konfime yo, n ap finalize travay la.
• N ap mete yo nan anbalaj epi pare pou livrezon.
• W ap voye l'adresse la pou livrezon oswa le kote n ap rankontre.
• Yon ajan ap vin livre l.

Mèsi pou bon konprann ou.`,
    price: null,
    conditions: "Le montant final est communiqué sur proforma après clarification du besoin. Le client valide la maquette avant finalisation.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide WhatsApp Business fournie le 2026-12-09"
  },
  {
    id: "id9-pvc-prices",
    domain: "impact-digital-9",
    kind: "tarif",
    title: "Tarifs des tableaux PVC",
    keywords: ["tableau", "tableaux", "pvc", "11x17", "18x24", "24x36", "prix", "tarif"],
    intents: ["tarif", "prix", "tableau"],
    content: `Pour les tableaux, nous avons plusieurs prix selon la taille dont vous avez besoin :
• 11x17 PVC : 3 500 GDS
• 18x24 PVC : 4 550 GDS
• 24x36 PVC : 8 000 GDS.`,
    price: { currency: "HTG", unit: "format" },
    conditions: "Les prix dépendent du format demandé.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide WhatsApp Business fournie le 2026-12-09"
  },
  {
    id: "id9-mug-prices",
    domain: "impact-digital-9",
    kind: "tarif",
    title: "Tarifs des tasses personnalisées",
    keywords: ["tasse", "tasses", "mug", "couple", "magique", "cuillère", "coloré", "prix"],
    intents: ["tarif", "prix", "tasse", "mug"],
    content: `Men pri nou fè tasse yo :
• Tasse Couple (2 tasses) : 2 800 GDS
• Tasse Magique : 1 950 GDS
• Tasse à Cuillère : 1 800 GDS
• Tasse Fond Coloré : 1 750 GDS
• Tasse Simple : 1 500 GDS.`,
    price: { currency: "HTG", unit: "modèle" },
    conditions: null,
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide WhatsApp Business fournie le 2026-12-09"
  },
  {
    id: "id9-badge-intake",
    domain: "impact-digital-9",
    kind: "faq",
    title: "Informations à recueillir pour une commande de badges",
    keywords: ["badge", "badges", "quantité", "dimension", "rond", "carré", "oval", "texte", "délai"],
    intents: ["commande", "badge", "devis"],
    content: `Enfòmasyon n ap gen bezwen pou prepare yon proforma pou badge :

1. Kantite badge yo — konbyen badge w ap bezwen an total ?
2. Gwosè badge yo — egzanp 5,8 cm, 7,5 cm, elatriye.
3. Fòma badge yo — won, kare, oval, elatriye.
4. Design — èske w gen yon modèl deja oswa se nou k ap kreye l ? Voye logo, foto ak lòt eleman grafik si genyen.
5. Tèks sou badge yo — non, tit, logo, evènman, elatriye.
6. Koulè — èske badge yo dwe gen yon koulè espesifik ?
7. Dat limit livrezon — tan pwodiksyon an te endike kòm 3 a 4 jou.
8. Livrezon — èske w ap vin chèche yo oswa nou dwe livre yo ?
9. Peman — peman total oswa fakti ak akont ?

Lè nou gen tout detay sa yo, n ap kapab prepare yon proforma avèk pri total, detay sèvis la ak kondisyon peman an.`,
    price: null,
    conditions: "Le délai de 3 à 4 jours figure dans le contenu source ; confirmer le délai réel selon la commande avant engagement.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide WhatsApp Business fournie le 2026-12-09"
  },
  {
    id: "id9-logo-brief",
    domain: "impact-digital-9",
    kind: "faq",
    title: "Questionnaire de brief pour création de logo",
    keywords: ["logo", "identité visuelle", "brief", "marque", "couleur", "typographie", "branding"],
    intents: ["logo", "brief", "identite-visuelle"],
    content: `Merci pour votre intérêt concernant la création de votre logo. Afin de concevoir une identité visuelle cohérente, professionnelle et alignée à votre marque, voici les informations nécessaires :

1. Informations générales : nom exact à afficher ; slogan et souhait de l'intégrer ; description de l'activité.
2. Identité et objectifs : trois mots définissant la marque ; message ou émotion à transmettre ; raison de créer ou refaire le logo.
3. Public cible : client idéal ou audience principale ; marché local, national ou international.
4. Inspirations et style : exemples de logos appréciés et raisons ; styles à éviter ; style souhaité (minimaliste, premium, moderne, typographique, géométrique, etc.).
5. Couleurs et typographie : couleurs à privilégier et à éviter ; préférence typographique.
6. Concurrence : principaux concurrents ; souhait de se rapprocher ou de se différencier de leur style.
7. Utilisation : supports où le logo sera utilisé ; versions spécifiques nécessaires (transparent, monochrome, horizontal, vertical).
8. Contraintes et ressources : ancien logo et éléments à conserver ; contraintes techniques.
9. Logistique : délai souhaité ; budget prévu ; moyen de communication préféré.
10. Informations supplémentaires : marque à long terme ou court terme ; mission de l'entreprise ; projection de la marque dans 5 à 10 ans.

Une fois ces informations reçues, nous proposons une direction créative claire avant de commencer la conception.`,
    price: null,
    conditions: "Le questionnaire collecte le brief ; le prix et le délai nécessitent une proposition commerciale validée.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide WhatsApp Business fournie le 2026-12-09"
  },
  {
    id: "id9-payment-request",
    domain: "impact-digital-9",
    kind: "condition",
    title: "Demande d'informations de paiement",
    keywords: ["paiement", "payer", "banque", "capital bank", "natcash", "moncash", "western union", "dépôt", "preuve"],
    intents: ["paiement", "coordonnees", "transaction"],
    content: "Les instructions de paiement sont communiquées par un membre de l'équipe après confirmation du service et du montant.",
    price: null,
    conditions: "Ne pas communiquer automatiquement les coordonnées bancaires ou de portefeuille mobile. Transfert humain obligatoire.",
    requires_human: true,
    status: "validated",
    version: "1.0",
    source: "Politique de sécurité dérivée des instructions du propriétaire"
  }
];
