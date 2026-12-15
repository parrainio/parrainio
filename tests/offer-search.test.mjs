import test from "node:test";
import assert from "node:assert/strict";

import { filterOffers } from "../lib/offerFilters.ts";

function makeOffer(overrides = {}) {
  return {
    slug: "offre-test",
    name: "Offre test",
    categoryGroup: "Autres bons plans",
    category: "Divers",
    description: "",
    bonus: "",
    partnerReward: "",
    partnerBonusLabel: "",
    parrainioReward: "",
    steps: [],
    conditions: [],
    ...overrides,
  };
}

function search(offers, query) {
  return filterOffers(offers, { search: query, primeThreshold: null, condition: null });
}

function names(offers, query) {
  return search(offers, query).map((offer) => offer.name);
}

const fakeCatalog = [
  makeOffer({
    slug: "la-bourse-aux-livres",
    name: "La Bourse aux Livres",
    categoryGroup: "Shopping & Courses",
    category: "Livres",
    description: "Achat et revente de livres d'occasion en ligne.",
  }),
  makeOffer({
    slug: "shopmium",
    name: "Shopmium",
    categoryGroup: "Shopping & Courses",
    category: "Courses",
    description: "Application de réductions et de cashback sur les courses.",
    conditions: ["Un compte bancaire est nécessaire pour recevoir le remboursement."],
  }),
  makeOffer({
    slug: "vinci-immobilier",
    name: "Vinci Immobilier",
    categoryGroup: "Immobilier",
    category: "Immobilier",
    description: "Promoteur immobilier proposant des logements neufs.",
    steps: [{ title: "Contact", description: "Échanger avec un conseiller promotion." }],
  }),
  makeOffer({
    slug: "fdj",
    name: "FDJ",
    categoryGroup: "Jeux & Paris",
    category: "Jeux & paris",
    description: "Jeux de tirage et paris sportifs, avec une offre promotionnelle.",
  }),
  makeOffer({
    slug: "bemyeye",
    name: "BeMyEye",
    categoryGroup: "Récompenses & Applications",
    category: "Missions rémunérées",
    description: "Missions mystère rémunérées à réaliser en magasin.",
    conditions: ["Se rendre dans un magasin partenaire."],
  }),
  makeOffer({
    slug: "sumup",
    name: "SumUp",
    categoryGroup: "Banque & Finance",
    category: "Pro & finance",
    description: "Terminal de paiement pour les commerçants.",
    conditions: ["Achat en magasin ou paiement en magasin accepté."],
  }),
  makeOffer({
    slug: "ecoflow",
    name: "EcoFlow",
    categoryGroup: "Shopping & Courses",
    category: "Maison & shopping",
    description: "Stations d'énergie portables et panneaux solaires.",
    conditions: ["Cashback versé après validation de la commande."],
  }),
  makeOffer({
    slug: "boutique-utile",
    name: "Boutique Utile",
    categoryGroup: "Shopping & Courses",
    category: "Mode & shopping",
    description: "Boutique de vêtements en ligne.",
  }),
  makeOffer({
    slug: "code-promo-utile",
    name: "CodePromo Utile",
    categoryGroup: "Autres bons plans",
    category: "Bons plans",
    description: "Obtenir un code promo et une réduction sur la première commande.",
  }),
  makeOffer({
    slug: "remise-utile",
    name: "Remise Utile",
    categoryGroup: "Autres bons plans",
    category: "Bons plans",
    description: "Le parrainage offre une remise de 20 € au filleul.",
    bonus: "20 € de réduction",
  }),
  makeOffer({
    slug: "parrainage-piece",
    name: "Programme Parrainage",
    categoryGroup: "Banque & Finance",
    category: "Banque",
    description: "Programme de parrainage simple.",
    steps: [{ title: "Parrainage", description: "Partager son lien de parrainage." }],
  }),
  makeOffer({
    slug: "waterair",
    name: "Waterair",
    categoryGroup: "Autres bons plans",
    category: "Divers",
    description:
      "Programme de parrainage Waterair (Autres bons plans). Pour le filleul : un chèque cadeau de 50 €.",
    partnerReward: "Un chèque cadeau de 50 €",
  }),
  makeOffer({
    slug: "offre-sans-avantage",
    name: "Compte Zéro",
    categoryGroup: "Banque & Finance",
    category: "Banque",
    description: "Service financier pour particuliers.",
    partnerReward: "Aucun avantage filleul",
    bonus: "Aucun avantage filleul",
    partnerBonusLabel: "Aucun avantage filleul",
    parrainioReward: "40 €",
  }),
];

test("les faux positifs identifiés par l'audit sont écartés", () => {
  assert.equal(names(fakeCatalog, "investissement").includes("La Bourse aux Livres"), false);
  assert.equal(names(fakeCatalog, "banque").includes("Shopmium"), false);
  assert.equal(names(fakeCatalog, "réduction").includes("Vinci Immobilier"), false);
  assert.equal(names(fakeCatalog, "réduction").includes("FDJ"), false);
  assert.equal(names(fakeCatalog, "promo").includes("Vinci Immobilier"), false);
  assert.equal(names(fakeCatalog, "promotion").includes("FDJ"), false);
  assert.equal(names(fakeCatalog, "shopping").includes("BeMyEye"), false);
  assert.equal(names(fakeCatalog, "shopping").includes("SumUp"), false);
  assert.equal(names(fakeCatalog, "cashback").includes("EcoFlow"), false);
  assert.equal(names(fakeCatalog, "réduction").includes("Waterair"), false);
  assert.equal(names(fakeCatalog, "prime").includes("Compte Zéro"), false);
});

test("les correspondances utiles restent présentes", () => {
  assert.ok(names(fakeCatalog, "bourse").includes("La Bourse aux Livres"));
  assert.ok(names(fakeCatalog, "banque").includes("SumUp"));
  assert.ok(names(fakeCatalog, "shopping").includes("Shopmium"));
  assert.ok(names(fakeCatalog, "shopping").includes("Boutique Utile"));
  assert.ok(names(fakeCatalog, "réduction").includes("CodePromo Utile"));
  assert.ok(names(fakeCatalog, "promo").includes("CodePromo Utile"));
  assert.ok(names(fakeCatalog, "code promo").includes("CodePromo Utile"));
  assert.equal(names(fakeCatalog, "code promotionnel").includes("CodePromo Utile"), true);
  assert.equal(names(fakeCatalog, "code promotionnel").includes("FDJ"), false);
  assert.ok(names(fakeCatalog, "réduction").includes("Remise Utile"));
  assert.ok(names(fakeCatalog, "cashback").includes("Shopmium"));
});

test("les conditions et les étapes seules ne qualifient jamais une offre", () => {
  const weakOffer = makeOffer({
    slug: "offre-faible",
    name: "Offre sans rapport",
    categoryGroup: "Services numériques",
    category: "Services",
    description: "Un service sans rapport avec la requête.",
    steps: [{ title: "Étape", description: "Mention de cashback et de parrainage." }],
    conditions: ["Condition évoquant un cashback, une prime ou un parrainage."],
  });
  for (const query of ["cashback", "prime", "parrainage", "argent"]) {
    assert.deepEqual(names([weakOffer], query), [], `requête « ${query} »`);
  }
  const weakMultiWord = makeOffer({
    slug: "offre-faible-multi-mots",
    name: "Offre sans rapport",
    categoryGroup: "Services numériques",
    category: "Services",
    description: "Un service sans rapport avec la requête.",
    steps: [{ title: "Étape", description: "Saisir un code et profiter d'une promo." }],
    conditions: ["Code promo obligatoire lors de l'inscription."],
  });
  assert.deepEqual(names([weakMultiWord], "code promo"), []);
});

test("un champ fort est obligatoire et les champs forts passent avant les étapes et conditions", () => {
  const strongDescription = makeOffer({
    slug: "description-forte",
    name: "Offre A",
    description: "Un programme de parrainage.",
  });
  const descriptionAndSteps = makeOffer({
    slug: "description-etape",
    name: "Offre B",
    description: "Un programme de parrainage.",
    steps: [{ title: "Étape", description: "Partager le parrainage." }],
  });
  const descriptionAndConditions = makeOffer({
    slug: "description-condition",
    name: "Offre C",
    description: "Un programme de parrainage.",
    conditions: ["Le parrainage est réservé aux nouveaux clients."],
  });
  const ordered = names(
    [strongDescription, descriptionAndSteps, descriptionAndConditions],
    "parrainage",
  );
  assert.deepEqual(ordered, ["Offre B", "Offre C", "Offre A"]);
});

test("nom exact puis catégorie puis description avant les champs faibles", () => {
  const catalog = [
    makeOffer({
      slug: "nom-exact",
      name: "Banque",
      categoryGroup: "Autres bons plans",
      category: "Divers",
      description: "Une offre sans autre mention.",
    }),
    makeOffer({
      slug: "categorie-banque",
      name: "Offre categorie",
      categoryGroup: "Banque & Finance",
      category: "Banque",
      description: "Une offre bancaire.",
    }),
    makeOffer({
      slug: "description-banque",
      name: "Offre description",
      categoryGroup: "Services numériques",
      category: "Services",
      description: "Une banque en ligne pour les particuliers.",
    }),
  ];
  assert.deepEqual(names(catalog, "banque"), [
    "Banque",
    "Offre categorie",
    "Offre description",
  ]);
});

test("la correspondance mot entier gère le pluriel simple sans préfixe arbitraire", () => {
  const catalog = [
    makeOffer({
      slug: "energie",
      name: "Fournisseur",
      categoryGroup: "Énergie",
      category: "Énergie",
    }),
    makeOffer({
      slug: "prefixe",
      name: "Énergétique Plus",
      description: "Service énergétique.",
      categoryGroup: "Services numériques",
      category: "Services",
    }),
  ];
  assert.deepEqual(names(catalog, "énergies"), ["Fournisseur"]);
  const primeCatalog = [
    makeOffer({
      slug: "prime-offre",
      name: "Prime Offre",
      description: "Une prime de bienvenue est versée.",
    }),
    makeOffer({
      slug: "primeur",
      name: "Primeur Market",
      description: "Vente de fruits et légumes.",
      categoryGroup: "Shopping & Courses",
      category: "Alimentation",
    }),
  ];
  assert.deepEqual(names(primeCatalog, "primes"), ["Prime Offre"]);
});

test("les étapes fournies en chaîne de caractères restent prises en compte", () => {
  const offer = makeOffer({
    slug: "etapes-chaine",
    name: "Offre étapes",
    description: "Une remise de 20 € sur la commande.",
    steps: ["Utiliser le code REMISE20 lors de la commande."],
  });
  assert.deepEqual(names([offer], "code remise"), ["Offre étapes"]);
});

test("une requête inconnue ne renvoie aucun résultat", () => {
  assert.deepEqual(names(fakeCatalog, "zzz"), []);
});
