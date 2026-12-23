export type ParcoursStep = {
  number: number;
  name: string;
  subtitle?: string;
  offerSlug: string | null;
  deposit: string;
  delay: string;
};

export type ParrainioParcours = {
  key: "a" | "b";
  title: string;
  shortTitle: string;
  href: "/parcours-a" | "/parcours-b";
  summary: string;
  totalDelay: string;
  steps: ParcoursStep[];
};

export const PARCOURS_A: ParrainioParcours = {
  key: "a",
  title: "Parcours A – Le parcours classique",
  shortTitle: "Parcours A",
  href: "/parcours-a",
  summary:
    "Un parcours en 11 étapes qui commence avec Hello bank! et alterne banques en ligne, courtiers et applications ; les montants applicables sont ceux publiés sur chaque fiche d’offre.",
  totalDelay: "≈ 267 jours (environ 9 mois)",
  steps: [
    { number: 1, name: "Hello bank!", offerSlug: "hello-bank", deposit: "0 €", delay: "10 jours" },
    { number: 2, name: "eToro", offerSlug: "etoro", deposit: "100 €", delay: "7 jours" },
    { number: 3, name: "Coinbase", offerSlug: "coinbase", deposit: "20 €", delay: "48 heures" },
    { number: 4, name: "N26", offerSlug: "n26", deposit: "0 €", delay: "10 jours" },
    { number: 5, name: "Kraken", offerSlug: "kraken", deposit: "200 €", delay: "7 jours" },
    { number: 6, name: "LCL", offerSlug: null, deposit: "0 €", delay: "14 jours" },
    { number: 7, name: "Fortuneo", offerSlug: "fortuneo", deposit: "300 €", delay: "7 jours" },
    { number: 8, name: "Monabanq", offerSlug: "monabanq", deposit: "0 €", delay: "1 mois" },
    { number: 9, name: "BoursoBank", offerSlug: "boursobank", deposit: "300 €", delay: "15 minutes" },
    { number: 10, name: "L by LCL", subtitle: "Livret +", offerSlug: "l-by-lcl", deposit: "50 €", delay: "3 mois" },
    { number: 11, name: "assurancevie.com", offerSlug: "assurancevie-com", deposit: "100 €", delay: "3 mois" },
  ],
};

export const PARCOURS_B: ParrainioParcours = {
  key: "b",
  title: "Parcours B – Le parcours alternatif",
  shortTitle: "Parcours B",
  href: "/parcours-b",
  summary:
    "Un parcours en 12 étapes avec BNP Paribas, XTB et Revolut ; les montants applicables sont ceux publiés sur chaque fiche d’offre.",
  totalDelay: "≈ 277 jours (environ 9 mois)",
  steps: [
    { number: 1, name: "BNP Paribas", offerSlug: "bnp", deposit: "0 €", delay: "21 jours" },
    { number: 2, name: "eToro", offerSlug: "etoro", deposit: "100 €", delay: "7 jours" },
    { number: 3, name: "Coinbase", offerSlug: "coinbase", deposit: "20 €", delay: "48 heures" },
    { number: 4, name: "XTB", offerSlug: "xtb", deposit: "1 €", delay: "3 jours" },
    { number: 5, name: "Revolut", offerSlug: "revolut", deposit: "7,99 €", delay: "7 jours" },
    { number: 6, name: "Kraken", offerSlug: "kraken", deposit: "200 €", delay: "7 jours" },
    { number: 7, name: "LCL", offerSlug: null, deposit: "0 €", delay: "14 jours" },
    { number: 8, name: "Fortuneo", offerSlug: "fortuneo", deposit: "300 €", delay: "7 jours" },
    { number: 9, name: "Monabanq", offerSlug: "monabanq", deposit: "0 €", delay: "1 mois" },
    { number: 10, name: "BoursoBank", offerSlug: "boursobank", deposit: "300 €", delay: "15 minutes" },
    { number: 11, name: "L by LCL", subtitle: "Livret +", offerSlug: "l-by-lcl", deposit: "50 €", delay: "3 mois" },
    { number: 12, name: "assurancevie.com", offerSlug: "assurancevie-com", deposit: "100 €", delay: "3 mois" },
  ],
};

export const PARCOURS_LIST = [PARCOURS_A, PARCOURS_B] as const;
