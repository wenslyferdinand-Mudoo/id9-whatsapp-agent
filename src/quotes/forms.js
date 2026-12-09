// Formulaires de qualification commerciale — un parcours par prestation.
// Convention : required:true uniquement pour ce qui est indispensable à l'étude du projet.
// Le nom du client et l'e-mail sont exigés à la soumission (gérés par quotes/index.js).

const f = (key, label, extra = {}) => ({ key, label, required: false, ...extra });

export const FORMS = {
  logo: {
    service: "logo",
    label: "Création de logo et identité visuelle",
    fields: [
      f("nom_marque", "Nom exact de l'entreprise ou de la marque"),
      f("slogan", "Slogan éventuel"),
      f("activite", "Secteur d'activité / description de l'entreprise"),
      f("objectif", "Objectif du projet et message à transmettre"),
      f("public_cible", "Public cible"),
      f("valeurs", "Valeurs et personnalité de la marque"),
      f("style", "Style graphique souhaité (ex. minimaliste, premium, moderne)"),
      f("couleurs", "Couleurs souhaitées ou à éviter"),
      f("references", "Inspirations et références visuelles"),
      f("typographies", "Typographies préférées, si connues"),
      f("concurrents", "Principaux concurrents"),
      f("supports", "Supports d'utilisation du logo"),
      f("variantes", "Variantes ou déclinaisons nécessaires"),
      f("logo_existant", "Logo existant à refondre, le cas échéant"),
      f("contraintes", "Contraintes particulières"),
      f("delai", "Délai souhaité"),
      f("budget", "Budget indicatif, si le client accepte de le communiquer"),
    ],
  },
  packaging: {
    service: "packaging",
    label: "Packaging et design d'emballage",
    fields: [
      f("produit", "Type de produit à emballer"),
      f("type_emballage", "Type d'emballage recherché"),
      f("dimensions", "Dimensions"),
      f("materiaux", "Matériaux souhaités, si connus"),
      f("quantite", "Quantité nécessaire"),
      f("identite", "Identité visuelle existante"),
      f("mentions", "Informations obligatoires à afficher"),
      f("references", "Références ou inspirations"),
      f("date", "Date souhaitée"),
    ],
  },
  photo: {
    service: "photo",
    label: "Shooting et photographie",
    fields: [
      f("type_shooting", "Type de shooting"),
      f("evenement", "Nature de l'événement ou du projet"),
      f("date_heure", "Date et heure souhaitées"),
      f("lieu", "Lieu"),
      f("participants", "Nombre de personnes"),
      f("nb_photos", "Nombre de photos souhaitées, si pertinent"),
      f("style", "Style photographique recherché"),
      f("besoins", "Besoins supplémentaires"),
    ],
  },
  web: {
    service: "web",
    label: "Création de site web",
    fields: [
      f("type_site", "Type de site souhaité"),
      f("activite", "Présentation de l'activité"),
      f("objectif", "Objectif du site"),
      f("public_cible", "Public cible"),
      f("fonctionnalites", "Fonctionnalités nécessaires"),
      f("nb_pages", "Nombre approximatif de pages"),
      f("boutique", "Besoin d'une boutique en ligne (oui/non)"),
      f("reservation_paiement", "Besoin d'un système de réservation ou de paiement"),
      f("domaine", "Nom de domaine et hébergement, si disponibles"),
      f("references", "Références de sites appréciés"),
      f("identite", "Identité visuelle existante"),
      f("delai", "Délai souhaité"),
    ],
  },
  motion: {
    service: "motion",
    label: "Motion design et création 3D",
    fields: [
      f("type_video", "Type de vidéo souhaitée"),
      f("objectif", "Objectif de la vidéo"),
      f("duree", "Durée approximative"),
      f("format", "Format et plateformes de diffusion"),
      f("style", "Style d'animation"),
      f("script", "Script ou scénario disponible (oui/non)"),
      f("voix_musique", "Voix off ou musique souhaitée"),
      f("elements", "Éléments graphiques disponibles"),
      f("date_livraison", "Date de livraison souhaitée"),
    ],
  },
};

// Mapping service de réservation (config.services) → formulaire de devis.
// Les prestations non listées n'ont PAS de parcours de devis : l'agent propose
// une prise en charge humaine plutôt qu'une qualification générique.
export const SERVICE_FORMS = {
  branding: "logo",      // identité visuelle = logo
  packaging: "packaging",
  shooting: "photo",
  web: "web",
  motion_3d: "motion",
  // consultation, content, social_media, design, suivi : pas de formulaire
  // dédié -> le client est orienté vers une prise en charge humaine.
};

// Garde-fous données sensibles : clés ET valeurs contrôlées à chaque écriture.
export const SENSITIVE_KEY = /rib|compte|card|carte|cvv|pin|mot.?de.?passe|password|bank|banque|natcash|moncash|paypal|western.?union|numero.?de.?compte/i;
// Valeurs : mots-clés de paiement avec contexte + motifs ciblés.
// Volontairement contextuels pour ne pas rejeter les téléphones pro ni les
// nombres métier (dates, quantités, budgets) sans rapport avec un paiement.
// Limite connue : le filtrage par regex ne couvre pas toutes les formes
// (IBAN sans libellé, numéro de compte sans mot-clé, etc.).
export const SENSITIVE_VALUE = new RegExp(
  [
    String.raw`\brib\b`,
    String.raw`code\s*(?:pin|de\s+v[ée]rification)`,
    String.raw`num[ée]ro\s+de\s+carte`,
    String.raw`card\s+number`,
    String.raw`mot\s+de\s+passe`,
    String.raw`password`,
    String.raw`coordonn[ée]es\s+bancaires`,
    String.raw`account\s+number`,
    // CVV / CVC / PIN : mot-clé suivi de 3-4 chiffres (ex. « cvv: 123 », « pin 4321 »)
    String.raw`(?:\bcvv\b|\bcvc\b|cryptogramme|\bpin\b)[^0-9]{0,20}\d{3,4}\b`,
    // Cartes bancaires : 4 groupes de 4 chiffres ou 13-19 chiffres consécutifs
    String.raw`\b\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4}\b`,
    String.raw`\b\d{13,19}\b`,
    // MonCash / NatCash / PayPal / Western Union / Airtm : nom du service
    // suivi (ou précédé) d'un numéro d'au moins 7 chiffres à proximité.
    String.raw`(?:moncash|natcash|paypal|western\s*union|airtm)\b[\s\S]{0,40}?\d(?:[\s-]?\d){6,}`,
    String.raw`\d(?:[\s-]?\d){6,}[\s\S]{0,40}?\b(?:moncash|natcash|paypal|western\s*union|airtm)\b`,
  ].join("|"),
  "i"
);

export const formForService = (serviceId) => {
  const formKey = SERVICE_FORMS[serviceId];
  return formKey ? FORMS[formKey] : null;
};

export const knownFieldKeys = (formKey) => new Set((FORMS[formKey]?.fields ?? []).map((x) => x.key));
