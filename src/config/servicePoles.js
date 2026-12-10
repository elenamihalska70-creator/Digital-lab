// DL-HOMEPAGE-LOT-01 — the homepage groups the existing services into three poles.
// Source of truth for titles, descriptions and membership: Design Lab audit
// homepage-2026-12-09/DECISIONS.md, « Services — proposition B ». Services are matched by their
// stable `icon` key, which the English list inherits from the French one.

export const SERVICE_POLES = [
  {
    id: "web",
    icons: ["site", "repair", "seo"],
    title: { fr: "Sites web & SEO", en: "Websites & SEO" },
    description: {
      fr: "Un site professionnel, rapide et visible sur Google.",
      en: "A professional, fast website that people find on Google.",
    },
  },
  {
    id: "marketing",
    icons: ["social"],
    title: { fr: "Marketing & réseaux sociaux", en: "Marketing & social media" },
    description: {
      fr: "Des contenus qui attirent l’attention et donnent envie de vous contacter.",
      en: "Content that catches attention and makes people want to contact you.",
    },
  },
  {
    id: "ai",
    icons: ["connect", "feature", "mvp"],
    title: { fr: "IA & automatisation", en: "AI & automation" },
    description: {
      fr: "Des outils intelligents pour gagner du temps et simplifier votre travail.",
      en: "Smart tools that save you time and simplify your work.",
    },
  },
];

// Returns the poles in display order with their services in the order of `services`.
// A service that belongs to no pole is returned in `unassigned` so that it is still rendered:
// regrouping must never hide a service.
export function groupServicesByPole(services, poles = SERVICE_POLES) {
  const grouped = poles.map((pole) => ({
    ...pole,
    services: services.filter((service) => pole.icons.includes(service.icon)),
  }));
  const assigned = new Set(grouped.flatMap((pole) => pole.services));
  return {
    poles: grouped.filter((pole) => pole.services.length > 0),
    unassigned: services.filter((service) => !assigned.has(service)),
  };
}
