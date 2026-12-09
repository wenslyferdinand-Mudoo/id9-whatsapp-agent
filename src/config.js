// À ADAPTER : horaires, services et ton de l'agence.
export const config = {
  agencyName: "Impact Digital 9 (ID9 Agency)",
  about: {
    founder: "Wensly Ferdinand",
    founded: 2018,
    motto: "Be impactful",
    activity: "agence de création et de services digitaux",
  },
  displayNumber: "50931634848", // numéro WhatsApp de l'agence (sert à retrouver son phone_number_id)
  timezone: "America/Port-au-Prince",
  slotMinutes: 30,       // durée de chaque rendez-vous
  horizonDays: 21,       // réservation possible jusqu'à N jours à l'avance
  minNoticeHours: 2,     // délai minimum avant un rendez-vous
  maxUpcomingPerPhone: 2,
  handoffMuteHours: 12,  // après un passage de relais, le bot se tait N heures pour ce client
  rateLimit: { max: 20, windowMinutes: 10 }, // anti-abus (coût Claude)
  reminder: { hoursBefore: 24, minLeadHours: 2 }, // rappel actif si REMINDER_TEMPLATE est défini
  // 1 = lundi ... 7 = dimanche ; absent = fermé
  hours: {
    1: [["09:00", "17:00"]],
    2: [["09:00", "17:00"]],
    3: [["09:00", "17:00"]],
    4: [["09:00", "17:00"]],
    5: [["09:00", "17:00"]],
    6: [["09:00", "17:00"]],
  },
  services: [
    { id: "consultation", label: "Consultation stratégique et découverte de projet" },
    { id: "shooting", label: "Shooting et photographie professionnelle" },
    { id: "content", label: "Création de contenu digital" },
    { id: "social_media", label: "Gestion de plateformes et réseaux sociaux" },
    { id: "branding", label: "Identité visuelle et branding" },
    { id: "design", label: "Design graphique et supports publicitaires" },
    { id: "packaging", label: "Packaging et design d'emballage" },
    { id: "motion_3d", label: "Motion design et création 3D" },
    { id: "web", label: "Création web et solutions digitales" },
    { id: "suivi", label: "Réunion de suivi de projet" },
  ],
};
