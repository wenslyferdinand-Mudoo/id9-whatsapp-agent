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
    price: { currency: "GDS", unit: "format" },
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
    price: { currency: "GDS", unit: "modèle" },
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
    content: `📄 Enfòmasyon n ap gen bezwen

Pou nou ka prepare yon proforma pou ou kliyan, si w konte fè plizyè badge, men enfòmasyon ou dwe voye ba nou:

1. Kantite badge yo – Konbyen badge w ap bezwen an total?
2. Gwosè badge yo – (Egzanp: 5.8cm, 7.5cm, elatriye)
3. Fòma badge yo – (Rond, kare, oval, elatriye)
4. Design – Èske nou gen yon modèl pa nou deja, oswa se nou ki pral kreye l pou ou? (Voye logo, foto chak grenn moun, oswa tout eleman siplemantè grafik si nou gen pa nou)
5. Tekst sou badge yo – Ki sa ki ekri sou chak badge? (Non, tit, logo, evènman, elatriye)
6. Koulè – Eske badge yo pral gen yon koulè spesifik?
7. Dat limit livrezon – Pou ki dat n ap bezwen badge yo? Paske nou remèt yo sou 3 a 4 jou.
8. Livrezon – Eske nou ki pral vin chèche yo oswa nou dwe livre yo pou nou? (Si wi, voye adrès la)
9. Peman – Nou ka peye tout anvan oswa nou vle yon fakti ak yon akont?

Lè nou gen tout detay sa yo, n ap kapab prepare yon bon proforma avèk pri total, detay sou sèvis w ap bezwen an, ak tout kondisyon peman an.

Mèsi pou bon konprann ou kliyan.`,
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
    content: `Merci pour votre intérêt concernant la création de votre logo.

Afin de concevoir une identité visuelle cohérente, professionnelle et parfaitement alignée à votre marque, j’ai besoin de quelques informations essentielles.

1. Informations générales
1. Nom exact à afficher sur le logo :
2. Slogan (si oui, souhaitez-vous l’intégrer au logo ?) :
3. Décrivez brièvement votre activité :

2. Identité & objectifs
4. Trois mots qui définissent votre marque :
5. Message ou émotion que le logo doit transmettre :
6. Pourquoi souhaitez-vous créer / refaire votre logo maintenant ?

3. Public cible
7. Qui est votre client idéal ou votre audience principale ?
8. Marché ciblé (local, national, international) :

4. Inspirations & style
9. Avez-vous des exemples de logos que vous aimez ? Pourquoi ?
10. Y a-t-il des styles que vous n’aimez pas ?
11. Style souhaité (minimaliste, premium, moderne, typographique, géométrique, etc.) :

5. Couleurs & typographie
12. Couleurs à privilégier :
13. Couleurs à éviter :
14. Préférence typographique (moderne, serif, manuscrite, futuriste…) :

6. Concurrence
15. Vos principaux concurrents :
16. Souhaitez-vous vous rapprocher ou vous différencier de leur style ?

7. Utilisation du logo
17. Où sera utilisé le logo (site web, packaging, vêtements, réseaux sociaux…) ?
18. Besoin de versions spécifiques (fond transparent, monochrome, horizontal, vertical…) ?

8. Contraintes & ressources
19. Avez-vous un ancien logo ? Souhaitez-vous garder certains éléments ?
20. Contraintes techniques particulières ?

9. Logistique
21. Délai souhaité :
22. Budget prévu :
23. Mode de communication préféré (WhatsApp, email, téléphone) :

10. Informations supplémentaires
24. Voulez-vous une marque à long terme ou à court terme ?
25. Quelle est la mission de votre entreprise ?
26. Voyez-vous votre entreprise dans 5 à 10 ans avec ce même logo que vous souhaitez créer ?

Une fois ces informations reçues, je vous propose une direction créative claire avant de commencer la phase de conception.`,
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
