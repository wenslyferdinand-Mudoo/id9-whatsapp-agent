export default [
  {
    id: "focus-graduation-bronze",
    domain: "focus-photographie",
    kind: "package",
    title: "BRONZE Graduation Package",
    keywords: ["graduation", "gradué", "graduée", "bronze", "cérémonie", "album", "usb", "250", "shooting", "photo"],
    intents: ["package", "graduation", "prix", "tarif"],
    content: `BRONZE Graduation Package — 250 $ USD
• Photos pendant la cérémonie de graduation.
• 30 photos imprimées dans un bel album souvenir.
• 1 photo agrandie format 8x10 pouces.
• Toutes les photos livrées sur clé USB personnalisée.`,
    price: { amount: 250, currency: "USD", unit: "package" },
    conditions: "Réservation et paiement à l'avance obligatoires, ou acompte de 70 % pour réserver. Fichiers livrés par téléchargement rapide ou clé USB.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide Graduation fournie le 2026-12-09"
  },
  {
    id: "focus-graduation-silver",
    domain: "focus-photographie",
    kind: "package",
    title: "SILVER Graduation Package",
    keywords: ["graduation", "silver", "préparation", "cérémonie", "album", "tasse", "350", "shooting", "photo"],
    intents: ["package", "graduation", "prix", "tarif"],
    content: `SILVER Graduation Package — 350 $ USD
• Photos de la préparation (tenue, cap & gown, etc.).
• Photos pendant la cérémonie.
• 50 photos imprimées dans un album professionnel.
• 1 photo agrandie format 8x10 pouces.
• 1 tasse personnalisée « Gradué(e) ».
• Toutes les photos livrées sur clé USB.`,
    price: { amount: 350, currency: "USD", unit: "package" },
    conditions: "Réservation et paiement à l'avance obligatoires, ou acompte de 70 % pour réserver. Fichiers livrés par téléchargement rapide ou clé USB.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide Graduation fournie le 2026-12-09"
  },
  {
    id: "focus-graduation-gold",
    domain: "focus-photographie",
    kind: "package",
    title: "GOLD Graduation Package",
    keywords: ["graduation", "gold", "préparation", "cérémonie", "bannière", "pvc", "450", "shooting", "photo"],
    intents: ["package", "graduation", "prix", "tarif"],
    content: `GOLD Graduation Package — 450 $ USD
• Séance photo complète : préparation + cérémonie.
• Bannière personnalisée pour l'événement.
• 60 photos imprimées format 4x6 pouces dans un album haut de gamme.
• 1 photo encadrée 8x10 pouces.
• 1 tableau PVC « Félicitations Gradué(e) ».
• Toutes les photos livrées sur clé USB de qualité supérieure.`,
    price: { amount: 450, currency: "USD", unit: "package" },
    conditions: "Réservation et paiement à l'avance obligatoires, ou acompte de 70 % pour réserver. Fichiers livrés par téléchargement rapide ou clé USB.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide Graduation fournie le 2026-12-09"
  },
  {
    id: "focus-graduation-mini",
    domain: "focus-photographie",
    kind: "package",
    title: "Mini Session Graduation",
    keywords: ["graduation", "mini session", "mini", "20 photos", "200", "shooting", "photo"],
    intents: ["package", "graduation", "prix", "tarif"],
    content: `Mini Session Graduation — 200 $ USD
• Environ 20 photos professionnelles.
• Retouches numériques incluses.
• Fichiers livrés par téléchargement rapide ou clé USB.`,
    price: { amount: 200, currency: "USD", unit: "session" },
    conditions: "Réservation et paiement à l'avance obligatoires, ou acompte de 70 % pour réserver.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide Graduation fournie le 2026-12-09"
  },
  {
    id: "focus-wedding-tan",
    domain: "focus-photographie",
    kind: "package",
    title: "TAN Wedding Package",
    keywords: ["mariage", "tan", "célébration", "album", "250", "shooting", "photo"],
    intents: ["package", "mariage", "prix", "tarif"],
    content: `TAN Package — 250 $ USD
• Photos à la célébration.
• 30 photos dans un album.
• 1 photo 8x10.
• Toutes les photos sur une clé USB.`,
    price: { amount: 250, currency: "USD", unit: "package" },
    conditions: "Réservation et paiement à l'avance obligatoires, ou acompte de 70 % pour réserver. Fichiers livrés par téléchargement rapide ou clé USB.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide Mariage fournie le 2026-12-09"
  },
  {
    id: "focus-wedding-silver",
    domain: "focus-photographie",
    kind: "package",
    title: "SILVER Wedding Package",
    keywords: ["mariage", "silver", "préparation", "célébration", "tasse couple", "350", "shooting", "photo"],
    intents: ["package", "mariage", "prix", "tarif"],
    content: `SILVER Package — 350 $ USD
• Photos à la préparation.
• Photos à la célébration.
• 50 photos dans un album.
• 1 photo 8x10.
• Tasse couple personnalisée.
• Toutes les photos sur une clé USB.`,
    price: { amount: 350, currency: "USD", unit: "package" },
    conditions: "Réservation et paiement à l'avance obligatoires, ou acompte de 70 % pour réserver. Fichiers livrés par téléchargement rapide ou clé USB.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide Mariage fournie le 2026-12-09"
  },
  {
    id: "focus-wedding-gold",
    domain: "focus-photographie",
    kind: "package",
    title: "GOLD Wedding Package",
    keywords: ["mariage", "gold", "préparation", "célébration", "bannière", "tableau pvc", "450", "shooting", "photo"],
    intents: ["package", "mariage", "prix", "tarif"],
    content: `GOLD Package — 450 $ USD
• Photos à la préparation.
• Photos à la célébration.
• Bannière à la célébration.
• 60 photos 4x6 pouces dans un album.
• 1 photo encadrée 8x10 pouces + un tableau PVC du couple.
• Toutes les photos sur une clé USB.`,
    price: { amount: 450, currency: "USD", unit: "package" },
    conditions: "Réservation et paiement à l'avance obligatoires, ou acompte de 70 % pour réserver. Fichiers livrés par téléchargement rapide ou clé USB.",
    requires_human: false,
    status: "validated",
    version: "1.0",
    source: "Réponse rapide Mariage fournie le 2026-12-09"
  },
  {
    id: "focus-civil-wedding",
    domain: "focus-photographie",
    kind: "package",
    title: "Mariage civil — version à confirmer",
    keywords: ["mariage civil", "civil", "20 photos", "200", "retouche", "jump"],
    intents: ["package", "mariage", "prix", "tarif"],
    content: `Mariage Civil — 200 $ USD
• Environ 20 photos professionnelles.
• Retouches sur ordinateur.
• Livraison : formulation originale « Donner par jump », à clarifier.`,
    price: { amount: 200, currency: "USD", unit: "package" },
    conditions: "La formulation de livraison « Donner par jump » est ambiguë. Faire confirmer le mode de livraison avant de présenter l'offre comme complète.",
    requires_human: true,
    status: "needs_review",
    version: "1.0",
    source: "Réponse rapide Mariage fournie le 2026-12-09"
  }
];
