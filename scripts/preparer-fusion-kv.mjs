#!/usr/bin/env node
/**
 * Proposition de fusion KV — outil DRY-RUN, sans réseau, sans secret, sans écriture KV.
 *
 * Entrées (exports en lecture seule des clés de production) :
 *   --overrides <fichier>   valeur JSON de la clé KV « admin:offer-overrides »
 *   --campagne  <fichier>   valeur JSON de la clé KV « admin:boosted-campaign »
 * Sortie (dossier dédié, jamais data/ ni le KV) :
 *   proposition-fusion.json, resume-proposition.md
 *
 * Règles :
 *  - les conditions, primes partenaires, liens, codes, descriptions, dates et
 *    la sélection de campagne de production sont conservés tels quels ;
 *  - seuls les libellés de reversement des offres pilotées par la commission
 *    (mode « commission » de data/reversal-config.json) sont alignés sur la
 *    politique centrale : 15 % en standard, « Jusqu'à 30 % » en boost ;
 *  - les montants fixes (mode « fixed ») et les offres sans reversement
 *    (mode « none ») ne sont jamais modifiés automatiquement ;
 *  - les 9 écarts de production sont signalés pour arbitrage utilisateur ;
 *  - aucune écriture n'est faite dans le KV ni dans le dépôt : seul le dossier
 *    de sortie reçoit la proposition.
 *
 * Usage :
 *   node --experimental-strip-types --no-warnings scripts/preparer-fusion-kv.mjs \
 *     --overrides exports-kv/offer-overrides.json \
 *     --campagne exports-kv/boosted-campaign.json \
 *     --sortie docs/audits/proposition-fusion-kv-2026-12-22
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  REVERSAL_COPY,
  REVERSAL_POLICY,
  assertReversalLabelWithinPolicy,
  buildReversalLabel,
} from "../lib/reversalPolicy.ts";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CONFIG_PATH = path.join(ROOT, "data", "reversal-config.json");
const RECONCILIATION_PATH = path.join(ROOT, "data", "production-reconciliation.json");

/** Les 9 écarts de production documentés (phase 2B/2C/2D). */
export const GAP_SLUGS = [
  "assurancevie-com",
  "boursobank",
  "enky",
  "kast",
  "n26",
  "splint-invest",
  "totalenergies",
  "trade-republic",
  "xtb",
];

const OLD_RATE_PATTERN = /(?:^|[^\d])(?:50|60|25|40)\s?%|0,25\s?%/;

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalize(value) {
  return String(value ?? "").replace(/\u00a0/g, " ").replace(/\u202f/g, " ");
}

function sameLabel(a, b) {
  return normalize(a) === normalize(b);
}

function safeLabel(label, slug) {
  if (typeof label !== "string" || !label.trim()) {
    throw new Error(`Libellé de reversement vide ou invalide pour « ${slug} ».`);
  }
  const withoutPartnerRate = label.replace(/de la commission de 60\s?%/g, "");
  if (OLD_RATE_PATTERN.test(withoutPartnerRate)) {
    throw new Error(`Ancien taux refusé dans le libellé proposé pour « ${slug} » : ${label}`);
  }
  assertReversalLabelWithinPolicy(label);
  return label;
}

/**
 * Calcule la proposition de fusion sans modifier les entrées.
 * Retourne { proposition, stats } — aucune I/O, aucun réseau.
 */
export function buildMergeProposal({
  productionOverrides,
  productionCampaign,
  reversalConfig,
  reconciliation = null,
  generatedAt = new Date().toISOString(),
}) {
  if (!isPlainObject(productionOverrides)) {
    throw new Error("L'export admin:offer-overrides doit être un objet JSON (map slug → override).");
  }
  if (!isPlainObject(productionCampaign)) {
    throw new Error("L'export admin:boosted-campaign doit être un objet JSON.");
  }
  if (!isPlainObject(reversalConfig?.offers)) {
    throw new Error("data/reversal-config.json invalide : clé « offers » manquante.");
  }
  if (!Array.isArray(productionCampaign.offerSlugs)) {
    throw new Error("L'export admin:boosted-campaign ne contient pas de liste offerSlugs.");
  }

  const offersConfig = reversalConfig.offers;
  const proposedOverrides = clone(productionOverrides);
  const changes = [];
  const unchanged = [];
  const warnings = [];
  const preserved = [];

  // ── 1. Overrides des offres ────────────────────────────────────────────────
  for (const [slug, config] of Object.entries(offersConfig)) {
    const production = productionOverrides[slug];
    if (config.mode === "commission") {
      const standardLabel = safeLabel(buildReversalLabel(config, { boosted: false }), slug);
      if (!isPlainObject(production)) {
        unchanged.push({
          slug,
          raison: "Aucun override de production : le libellé standard est appliqué à la lecture par le code (lib/reversal.ts). Aucune écriture KV nécessaire.",
        });
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(production, "parrainioReward")) {
        unchanged.push({
          slug,
          raison: "Override de production sans parrainioReward : le libellé standard est appliqué à la lecture par le code. Aucune écriture KV nécessaire.",
        });
        continue;
      }
      if (sameLabel(production.parrainioReward, standardLabel)) {
        unchanged.push({ slug, raison: "Libellé déjà conforme à la politique." });
        continue;
      }
      proposedOverrides[slug] = { ...production, parrainioReward: standardLabel };
      changes.push({
        cible: "admin:offer-overrides",
        slug,
        nom: production.name ?? slug,
        champ: "parrainioReward",
        avant: production.parrainioReward,
        apres: standardLabel,
        motif: `Libellé standard dérivé de la politique ${REVERSAL_POLICY.version} (${REVERSAL_COPY.main}).`,
        autresChamps: "inchangés (conditions, partenaire, liens, codes, descriptions, dates, statut de revue)",
      });
    } else if (config.mode === "fixed") {
      if (isPlainObject(production) && typeof production.parrainioReward === "string") {
        if (OLD_RATE_PATTERN.test(production.parrainioReward.replace(/de la commission de 60\s?%/g, ""))) {
          warnings.push({
            slug,
            niveau: "arbitrage-utilisateur",
            message: `Montant fixe de production « ${production.parrainioReward} » contenant un ancien taux : non modifié automatiquement, validation financière requise.`,
          });
        }
        preserved.push({
          slug,
          nom: production.name ?? slug,
          champ: "parrainioReward",
          valeurConservee: production.parrainioReward,
          raison: "Montant fixe (mode fixed, legacy-fixed) : conservé tel quel tant que l'utilisateur ne l'a pas validé.",
        });
      }
    } else if (config.mode === "none") {
      if (isPlainObject(production) && typeof production.parrainioReward === "string" && production.parrainioReward.trim() !== "") {
        warnings.push({
          slug,
          niveau: "a-verifier",
          message: `Offre sans reversement en politique mais override de production avec parrainioReward « ${production.parrainioReward} » : non modifié automatiquement.`,
        });
      }
    }
  }

  // ── 2. Campagne boostée ────────────────────────────────────────────────────
  const proposedCampaign = clone(productionCampaign);
  const campaignChanges = [];

  if (!sameLabel(productionCampaign.headline, REVERSAL_COPY.campaignHeadline)) {
    proposedCampaign.headline = REVERSAL_COPY.campaignHeadline;
    campaignChanges.push({
      cible: "admin:boosted-campaign",
      champ: "headline",
      avant: productionCampaign.headline,
      apres: REVERSAL_COPY.campaignHeadline,
      motif: "Titre de campagne dérivé de la politique (plafond 30 %).",
    });
  }

  if (!isPlainObject(proposedCampaign.offers)) proposedCampaign.offers = {};
  productionCampaign.offerSlugs.forEach((slug) => {
    const config = offersConfig[slug];
    const productionOffer = productionCampaign.offers?.[slug];
    if (!isPlainObject(productionOffer)) {
      warnings.push({
        slug,
        niveau: "a-corriger-manuellement",
        message: "Offre de la campagne absente de l'export admin:boosted-campaign.offers : aucun montant inventé, à compléter depuis l'admin.",
      });
      return;
    }
    if (config?.mode === "commission") {
      const boostedLabel = safeLabel(buildReversalLabel(config, { boosted: true }), slug);
      if (!sameLabel(productionOffer.parrainioReward, boostedLabel)) {
        proposedCampaign.offers[slug] = { ...productionOffer, parrainioReward: boostedLabel };
        campaignChanges.push({
          cible: "admin:boosted-campaign",
          slug,
          champ: `offers.${slug}.parrainioReward`,
          avant: productionOffer.parrainioReward,
          apres: boostedLabel,
          motif: "Libellé boosté dérivé de la politique (plafond 30 %).",
          autresChamps: "inchangés (partnerReward de production conservé)",
        });
      }
    } else if (typeof productionOffer.parrainioReward === "string" && OLD_RATE_PATTERN.test(productionOffer.parrainioReward)) {
      warnings.push({
        slug,
        niveau: "arbitrage-utilisateur",
        message: `Campagne : libellé « ${productionOffer.parrainioReward} » hors politique pour une offre non pilotée par la commission : non modifié automatiquement.`,
      });
    }
  });

  // regularRewards : instantané des reversements habituels utilisé à la désactivation.
  if (isPlainObject(productionCampaign.regularRewards)) {
    const regular = clone(productionCampaign.regularRewards);
    for (const [slug, entry] of Object.entries(regular)) {
      const config = offersConfig[slug];
      if (config?.mode === "commission" && isPlainObject(entry)) {
        const standardLabel = safeLabel(buildReversalLabel(config, { boosted: false }), slug);
        if (!sameLabel(entry.parrainioReward, standardLabel)) {
          regular[slug] = { ...entry, parrainioReward: standardLabel };
          campaignChanges.push({
            cible: "admin:boosted-campaign",
            slug,
            champ: `regularRewards.${slug}.parrainioReward`,
            avant: entry.parrainioReward,
            apres: standardLabel,
            motif: "Instantané habituel aligné sur le libellé standard 15 % (utilisé à la désactivation de la campagne).",
            autresChamps: "inchangés (partnerReward de production conservé)",
          });
        }
      }
    }
    proposedCampaign.regularRewards = regular;
  } else {
    warnings.push({
      slug: null,
      niveau: "a-corriger-manuellement",
      champ: "regularRewards",
      message:
        "admin:boosted-campaign ne contient pas regularRewards : la campagne ne s'affiche pas tant que cet instantané est absent (getActiveBoostedCampaign). Aucun instantané inventé par cet outil ; le recréer depuis l'admin après validation.",
    });
  }

  // ── 3. Les 9 écarts documentés ─────────────────────────────────────────────
  const reconciliationBySlug = new Map(
    (reconciliation?.ecarts ?? []).map((ecart) => [ecart.slug, ecart]),
  );
  const gaps = GAP_SLUGS.map((slug) => {
    const config = offersConfig[slug];
    const production = productionOverrides[slug];
    const change = changes.find((item) => item.slug === slug);
    const reconciled = reconciliationBySlug.get(slug);
    let action;
    if (!config) {
      action = "Offre introuvable dans data/reversal-config.json : à vérifier manuellement.";
    } else if (config.mode === "commission") {
      action =
        "Remplacer uniquement le libellé de reversement par la valeur proposée (sans montant en euros) ; conserver la prime partenaire et les conditions de production ; arbitrage utilisateur requis sur les montants et primes divergents.";
    } else if (config.mode === "fixed") {
      action =
        "Ne pas modifier automatiquement : montant fixe de production conservé ; validation financière utilisateur requise avant tout changement.";
    } else {
      action = "Offre sans reversement : aucun changement de reversement.";
    }
    return {
      slug,
      nom: production?.name ?? config?.name ?? reconciled?.nom ?? slug,
      mode: config?.mode ?? "inconnu",
      statutPolitique: config?.status ?? "inconnu",
      valeurProduction: {
        parrainioReward: production?.parrainioReward ?? reconciled?.production?.parrainioReward ?? null,
        partnerReward: production?.partnerReward ?? reconciled?.production?.partnerReward ?? null,
        presentDansExportOverrides: isPlainObject(production),
      },
      changementPropose: change ? { champ: change.champ, avant: change.avant, apres: change.apres } : null,
      action,
    };
  });

  const stats = {
    offresConfig: Object.keys(offersConfig).length,
    overridesProduction: Object.keys(productionOverrides).length,
    overridesModifies: new Set(changes.filter((c) => c.cible === "admin:offer-overrides").map((c) => c.slug)).size,
    campagneModifiee: campaignChanges.length > 0,
    champsCampagneModifies: campaignChanges.length,
    montantsFixesConserves: new Set(preserved.map((p) => p.slug)).size,
    avertissements: warnings.length,
    ecarts9: gaps.length,
    aucuneEcritureKv: true,
  };

  const proposition = {
    schemaVersion: 1,
    outil: "scripts/preparer-fusion-kv.mjs",
    mode: "DRY-RUN — proposition uniquement, aucune écriture KV, aucun réseau",
    genereeLe: generatedAt,
    politique: {
      version: REVERSAL_POLICY.version,
      standardRate: REVERSAL_POLICY.standardRate,
      boostedMaxRate: REVERSAL_POLICY.boostedMaxRate,
      standardLabel: "15 % de la commission Parrainio",
      boostedLabel: "Jusqu'à 30 % de la commission Parrainio",
    },
    principe:
      "Conserver intégralement les données de production (conditions, primes partenaires, liens, codes, descriptions, dates, sélection de campagne) ; n'aligner que les libellés de reversement des offres pilotées par la commission ; ne jamais modifier automatiquement les montants fixes ni les offres sans reversement ; aucune écriture en production.",
    statistiques: stats,
    changementsOverrides: changes,
    changementsCampagne: campaignChanges,
    montantsFixesConserves: preserved,
    sansChangement: unchanged,
    avertissements: warnings,
    ecarts9: gaps,
    propositionOverrides: proposedOverrides,
    propositionCampagne: proposedCampaign,
  };

  return { proposition, stats };
}

function parseArgs(argv) {
  const args = { overrides: null, campagne: null, sortie: null, reconciliation: RECONCILIATION_PATH };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === "--overrides" && value) { args.overrides = value; i += 1; }
    else if (key === "--campagne" && value) { args.campagne = value; i += 1; }
    else if (key === "--sortie" && value) { args.sortie = value; i += 1; }
    else if (key === "--reconciliation" && value) { args.reconciliation = value; i += 1; }
    else if (key === "--help" || key === "-h") args.help = true;
    else throw new Error(`Argument inconnu ou incomplet : ${key}`);
  }
  return args;
}

function renderMarkdown(proposition) {
  const lines = [];
  lines.push("# Proposition de fusion KV — sortie de l'outil dry-run", "");
  lines.push(`- **Générée le :** ${proposition.genereeLe}`);
  lines.push(`- **Mode :** ${proposition.mode}`);
  lines.push(`- **Politique :** ${proposition.politique.version} — 15 % standard, jusqu'à 30 % boosté`);
  lines.push(`- **Statistiques :** ${JSON.stringify(proposition.statistiques)}`, "");
  lines.push("## Changements proposés dans admin:offer-overrides", "");
  if (proposition.changementsOverrides.length === 0) lines.push("Aucun changement.", "");
  else {
    lines.push("| Slug | Nom | Champ | Avant | Après | Motif |", "|---|---|---|---|---|---|");
    for (const change of proposition.changementsOverrides) {
      lines.push(`| \`${change.slug}\` | ${change.nom} | \`${change.champ}\` | ${String(change.avant ?? "—").replace(/\|/g, "\\|")} | ${String(change.apres).replace(/\|/g, "\\|")} | ${change.motif.replace(/\|/g, "\\|")} |`);
    }
    lines.push("");
  }
  lines.push("## Changements proposés dans admin:boosted-campaign", "");
  if (proposition.changementsCampagne.length === 0) lines.push("Aucun changement.", "");
  else {
    lines.push("| Slug | Champ | Avant | Après | Motif |", "|---|---|---|---|---|");
    for (const change of proposition.changementsCampagne) {
      lines.push(`| ${change.slug ? `\`${change.slug}\`` : "—"} | \`${change.champ}\` | ${String(change.avant ?? "—").replace(/\|/g, "\\|")} | ${String(change.apres).replace(/\|/g, "\\|")} | ${change.motif.replace(/\|/g, "\\|")} |`);
    }
    lines.push("");
  }
  lines.push("## Montants fixes conservés tels quels", "");
  if (proposition.montantsFixesConserves.length === 0) lines.push("Aucun override de montant fixe dans l'export.", "");
  else {
    lines.push("| Slug | Valeur de production conservée |", "|---|---|");
    for (const item of proposition.montantsFixesConserves) lines.push(`| \`${item.slug}\` | ${item.valeurConservee.replace(/\|/g, "\\|")} |`);
    lines.push("");
  }
  lines.push("## Les 9 écarts de production", "");
  lines.push("| Slug | Mode | Valeur de production | Changement proposé | Action |", "|---|---|---|---|---|");
  for (const gap of proposition.ecarts9) {
    const prod = `reversement : ${gap.valeurProduction.parrainioReward ?? "—"} ; prime : ${gap.valeurProduction.partnerReward ?? "—"}`.replace(/\|/g, "\\|");
    const chg = gap.changementPropose ? `${gap.changementPropose.avant} → ${gap.changementPropose.apres}`.replace(/\|/g, "\\|") : "aucun";
    lines.push(`| \`${gap.slug}\` | ${gap.mode} / ${gap.statutPolitique} | ${prod} | ${chg} | ${gap.action.replace(/\|/g, "\\|")} |`);
  }
  lines.push("");
  lines.push("## Avertissements", "");
  if (proposition.avertissements.length === 0) lines.push("Aucun.", "");
  else for (const w of proposition.avertissements) lines.push(`- ${w.slug ? `\`${w.slug}\` — ` : ""}${w.niveau} : ${w.message}`);
  lines.push("");
  lines.push("> Cette proposition est une sortie locale. Elle ne modifie ni le KV, ni le dépôt. Toute écriture KV reste une décision manuelle de l'utilisateur.");
  return `${lines.join("\n")}\n`;
}

function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      console.log("Usage : node --experimental-strip-types --no-warnings scripts/preparer-fusion-kv.mjs --overrides <export.json> --campagne <export.json> --sortie <dossier>");
      return;
    }
    if (!args.overrides || !args.campagne || !args.sortie) {
      throw new Error("Arguments requis : --overrides <fichier> --campagne <fichier> --sortie <dossier>");
    }
    const outputDir = path.resolve(args.sortie);
    const protectedRoots = [path.join(ROOT, "data"), path.join(ROOT, ".git"), path.join(ROOT, ".next")];
    if (protectedRoots.some((root) => outputDir === root || outputDir.startsWith(`${root}${path.sep}`))) {
      throw new Error("Le dossier de sortie ne peut pas être data/, .git/ ni .next/ (aucune écriture dans les données ou le build du dépôt).");
    }
    const productionOverrides = JSON.parse(fs.readFileSync(path.resolve(args.overrides), "utf8"));
    const productionCampaign = JSON.parse(fs.readFileSync(path.resolve(args.campagne), "utf8"));
    const reversalConfig = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    let reconciliation = null;
    if (args.reconciliation && fs.existsSync(path.resolve(args.reconciliation))) {
      reconciliation = JSON.parse(fs.readFileSync(path.resolve(args.reconciliation), "utf8"));
    }
    const { proposition, stats } = buildMergeProposal({
      productionOverrides,
      productionCampaign,
      reversalConfig,
      reconciliation,
    });
    fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, "proposition-fusion.json"), `${JSON.stringify(proposition, null, 2)}\n`, "utf8");
    fs.writeFileSync(path.join(outputDir, "resume-proposition.md"), renderMarkdown(proposition), "utf8");
    console.log("Proposition de fusion générée (dry-run, aucune écriture KV).");
    console.log(JSON.stringify(stats));
    console.log(`Sortie : ${path.relative(ROOT, outputDir)}`);
    if (stats.avertissements > 0) {
      console.log(`${stats.avertissements} avertissement(s) à relire dans le résumé.`);
    }
  } catch (error) {
    console.error(`[preparer-fusion-kv] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
