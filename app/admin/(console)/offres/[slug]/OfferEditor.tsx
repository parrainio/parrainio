"use client";

import Link from "@/components/AppLink";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import OfferLogo from "@/components/OfferLogo";
import { saveOfferAction, uploadOfferLogoAction } from "@/app/admin/actions";
import styles from "../../../admin.module.css";

type ReversalMode = "auto" | "commission" | "fixed" | "range" | "none";

type EditorOffer = {
  slug: string;
  name: string;
  category: string;
  description: string;
  partnerReward: string;
  parrainioReward: string;
  reversalMode: ReversalMode;
  reversalFixedAmount: string;
  reversalMinAmount: string;
  reversalMaxAmount: string;
  reversalRate: string;
  preview: {
    label: string | null;
    kind: string;
    source: string;
    boosted: boolean;
    mode: string;
  } | null;
  referralCode: string;
  referralLink: string;
  officialWebsiteUrl: string;
  conditions: string[];
  steps: { title: string; description: string }[];
  publicationDate: string;
  sourceUrl: string;
  logo: string | null;
  logoVerified: boolean;
  color: string;
  logoLetter: string;
  manualReview: boolean;
  contactNote: string;
};

function moveItem<T>(list: T[], index: number, direction: -1 | 1) {
  const next = [...list];
  const target = index + direction;
  if (target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

const PREVIEW_SOURCE_LABELS: Record<string, string> = {
  admin: "Valeur enregistrée dans l'administration",
  policy: "Politique Parrainio (15 % / 30 % max)",
  local: "Données locales / configuration",
};

const PREVIEW_MODE_LABELS: Record<string, string> = {
  fixed: "Montant fixe",
  range: "Fourchette de reversement",
  percentage: "Pourcentage de commission",
  none: "Aucun reversement",
};

export default function OfferEditor({ offer }: { offer: EditorOffer }) {
  const router = useRouter();
  const [name, setName] = useState(offer.name);
  const [category, setCategory] = useState(offer.category);
  const [description, setDescription] = useState(offer.description);
  const [partnerReward, setPartnerReward] = useState(offer.partnerReward);
  const [parrainioReward, setParrainioReward] = useState(offer.parrainioReward);
  const [reversalMode, setReversalMode] = useState<ReversalMode>(offer.reversalMode);
  const [reversalFixedAmount, setReversalFixedAmount] = useState(offer.reversalFixedAmount);
  const [reversalMinAmount, setReversalMinAmount] = useState(offer.reversalMinAmount);
  const [reversalMaxAmount, setReversalMaxAmount] = useState(offer.reversalMaxAmount);
  const [reversalRate, setReversalRate] = useState(offer.reversalRate);
  const [referralCode, setReferralCode] = useState(offer.referralCode);
  const [referralLink, setReferralLink] = useState(offer.referralLink);
  const [officialWebsiteUrl, setOfficialWebsiteUrl] = useState(offer.officialWebsiteUrl || "");
  const [conditions, setConditions] = useState(offer.conditions.length ? offer.conditions : [""]);
  const [steps, setSteps] = useState(
    offer.steps.length ? offer.steps : [{ title: "", description: "" }],
  );
  const [publicationDate, setPublicationDate] = useState(offer.publicationDate);
  const [sourceUrl, setSourceUrl] = useState(offer.sourceUrl);
  const [manualReview, setManualReview] = useState(offer.manualReview);
  const [contactNote, setContactNote] = useState(offer.contactNote || "");
  const [logo, setLogo] = useState(offer.logo);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const result = await saveOfferAction(offer.slug, {
        name,
        category,
        description,
        partnerReward,
        parrainioReward,
        reversalMode,
        reversalFixedAmount: reversalMode === "fixed" ? reversalFixedAmount : null,
        reversalMinAmount: reversalMode === "range" ? reversalMinAmount : null,
        reversalMaxAmount: reversalMode === "range" ? reversalMaxAmount : null,
        reversalRate: reversalMode === "commission" ? reversalRate : null,
        referralCode,
        referralLink,
        officialWebsiteUrl,
        conditions,
        steps,
        publicationDate,
        sourceUrl,
        manualReview,
        contactNote,
      });
      if (!result || result.ok !== true) {
        setError(
          result && result.ok === false && result.error
            ? result.error
            : "Enregistrement non confirmé : la modification n'a pas été sauvegardée.",
        );
        return;
      }
      setMessage("Modifications enregistrées. Les affichages publics sont actualisés.");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const result = await uploadOfferLogoAction(offer.slug, formData);
    setLogo(result.logo);
    setMessage("Logo mis à jour.");
  }

  return (
    <main id="main" className={styles.editorPage}>
      <div className={styles.editorHeader}>
        <div>
          <Link href="/admin/offres" className={styles.muted}>
            ← Toutes les offres
          </Link>
          <h1 style={{ margin: "8px 0 0", color: "#075846", fontFamily: "var(--font-manrope), Arial, sans-serif" }}>
            {offer.name}
          </h1>
        </div>
        <div className={styles.actions}>
          <Link className={styles.ghost} href={`/offres/${offer.slug}`} target="_blank">
            Prévisualiser l&apos;offre
          </Link>
          <button className={styles.primary} form="offer-editor" type="submit">
            {saving ? "Enregistrement…" : "Enregistrer les modifications"}
          </button>
        </div>
      </div>

      <section className={`${styles.section} ${styles.card}`}>
        <h2>Aperçu public effectif (valeur de référence)</h2>
        <p style={{ margin: "0 0 6px", fontSize: 20, fontWeight: 700, color: "#075846" }}>
          {offer.preview?.label ?? "Aucun reversement"}
        </p>
        {offer.preview ? (
          <p className={styles.muted} style={{ margin: 0 }}>
            {PREVIEW_MODE_LABELS[offer.preview.kind] ?? offer.preview.kind} ·{" "}
            {PREVIEW_SOURCE_LABELS[offer.preview.source] ?? offer.preview.source}
            {offer.preview.boosted ? " · offre boostée (campagne active)" : ""}
          </p>
        ) : null}
        <p className={styles.muted} style={{ marginTop: 8 }}>
          Cette valeur est celle utilisée par tous les affichages publics (catalogue, fiche,
          accueil, catégories, recherche, comparateurs, pages éditoriales, SEO). L&apos;aperçu
          se met à jour après enregistrement.
        </p>
      </section>

      <section className={`${styles.section} ${styles.card}`}>
        <h2>Logo</h2>
        <div className={styles.logoRow}>
          <OfferLogo
            color={offer.color}
            logo={logo}
            logoLetter={offer.logoLetter}
            name={name}
            size={64}
          />
          <div>
            <p className={styles.muted}>
              {logo ? (offer.logoVerified ? "Logo ✓" : "Logo à vérifier") : "Aucun logo — initiales utilisées"}
            </p>
            <form onSubmit={handleLogo} style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <input accept="image/png,image/jpeg,image/webp,image/svg+xml" name="logo" type="file" />
              <button className={styles.secondary} type="submit">
                Remplacer le logo
              </button>
            </form>
          </div>
        </div>
      </section>

      <form id="offer-editor" onSubmit={handleSave}>
        <section className={`${styles.section} ${styles.card}`}>
          <h2>Informations générales</h2>
          <div className={styles.grid}>
            <label className={styles.field}>
              Nom de l&apos;entreprise
              <input onChange={(event) => setName(event.target.value)} value={name} />
            </label>
            <label className={styles.field}>
              Slug
              <input readOnly value={offer.slug} />
            </label>
            <label className={styles.field}>
              Catégorie
              <input onChange={(event) => setCategory(event.target.value)} value={category} />
            </label>
            <label className={styles.field}>
              Date de publication
              <input onChange={(event) => setPublicationDate(event.target.value)} value={publicationDate} />
            </label>
          </div>
          <label className={styles.field}>
            Description courte
            <textarea onChange={(event) => setDescription(event.target.value)} value={description} />
          </label>
        </section>

        <section className={`${styles.section} ${styles.card}`}>
          <h2>Récompenses</h2>
          <div className={styles.grid}>
            <label className={styles.field}>
              Bonus officiel du partenaire
              <input onChange={(event) => setPartnerReward(event.target.value)} value={partnerReward} />
            </label>
            <label className={styles.field}>
              Mode de reversement Parrainio
              <select
                onChange={(event) => setReversalMode(event.target.value as ReversalMode)}
                value={reversalMode}
              >
                <option value="auto">Automatique (texte ci-dessous ou politique Parrainio)</option>
                <option value="fixed">Montant fixe en euros</option>
                <option value="range">Fourchette de reversement (minimum à maximum)</option>
                <option value="commission">Pourcentage de la commission (0 à 30 %)</option>
                <option value="none">Aucun reversement</option>
              </select>
            </label>
          </div>

          {reversalMode === "fixed" ? (
            <label className={styles.field}>
              Montant fixe du reversement (€)
              <input
                inputMode="decimal"
                min="0"
                onChange={(event) => setReversalFixedAmount(event.target.value)}
                placeholder="Ex. : 24"
                step="0.01"
                type="number"
                value={reversalFixedAmount}
              />
              <span className={styles.muted}>
                Montant prioritaire : il reste affiché tel quel partout, même si l&apos;offre
                figure dans la campagne boostée. 0 € est accepté.
              </span>
            </label>
          ) : null}

          {reversalMode === "range" ? (
            <>
              <div className={styles.grid}>
                <label className={styles.field}>
                  Montant minimum de la fourchette (€)
                  <input
                    inputMode="decimal"
                    min="0"
                    onChange={(event) => setReversalMinAmount(event.target.value)}
                    placeholder="Ex. : 2"
                    step="0.01"
                    type="number"
                    value={reversalMinAmount}
                  />
                </label>
                <label className={styles.field}>
                  Montant maximum de la fourchette (€)
                  <input
                    inputMode="decimal"
                    min="0"
                    onChange={(event) => setReversalMaxAmount(event.target.value)}
                    placeholder="Ex. : 20"
                    step="0.01"
                    type="number"
                    value={reversalMaxAmount}
                  />
                </label>
              </div>
              <label className={styles.field}>
                Libellé public de la fourchette
                <input
                  onChange={(event) => setParrainioReward(event.target.value)}
                  placeholder="Ex. : Entre 2 € et 20 € selon la valeur de l'action gratuite reçue"
                  value={parrainioReward}
                />
                <span className={styles.muted}>
                  Le libellé doit commencer par « Entre X € et Y € » ; les bornes sont réécrites
                  depuis les montants enregistrés et le texte qui suit est conservé. Une fourchette
                  n&apos;est jamais convertie en montant fixe et n&apos;est jamais boostée.
                </span>
              </label>
            </>
          ) : null}

          {reversalMode === "commission" ? (
            <label className={styles.field}>
              Taux de reversement (% de la commission)
              <input
                inputMode="decimal"
                max="30"
                min="0"
                onChange={(event) => setReversalRate(event.target.value)}
                placeholder="15"
                step="0.1"
                type="number"
                value={reversalRate}
              />
              <span className={styles.muted}>
                Laissez vide pour le taux standard de 15 %. Plafond : 30 % (offre boostée).
              </span>
            </label>
          ) : null}

          {reversalMode === "auto" ? (
            <label className={styles.field}>
              Récompense Parrainio (libellé affiché)
              <input
                onChange={(event) => setParrainioReward(event.target.value)}
                placeholder="Ex. : 24 € ou 20 % de la commission"
                value={parrainioReward}
              />
              <span className={styles.muted}>
                Un montant en euros (ex. « 24 € ») est enregistré comme montant fixe prioritaire.
                Une fourchette (ex. « Entre 2 € et 20 € selon les conditions ») est enregistrée
                comme fourchette structurée (minimum et maximum), jamais comme montant fixe.
                Un taux seul (ex. « 20 % ») est enregistré comme pourcentage (30 % maximum).
                Un champ vide signifie « aucun reversement ».
              </span>
            </label>
          ) : null}
        </section>

        <section className={`${styles.section} ${styles.card}`}>
          <h2>Parrainage</h2>
          <div className={styles.grid}>
            <label className={styles.field}>
              Code de parrainage
              <input onChange={(event) => setReferralCode(event.target.value)} value={referralCode} />
            </label>
            <label className={styles.field}>
              Lien de parrainage
              <input onChange={(event) => setReferralLink(event.target.value)} value={referralLink} />
            </label>
          </div>
          <label className={styles.field}>
            Site internet officiel
            <input
              onChange={(event) => setOfficialWebsiteUrl(event.target.value)}
              value={officialWebsiteUrl}
              placeholder="https://example.com"
              type="url"
            />
          </label>
          <label className={styles.field}>
            Note de contact affichée sur la fiche (ex. : nombre de liens disponibles)
            <textarea
              onChange={(event) => setContactNote(event.target.value)}
              placeholder="Ex. : Il reste 6 liens de parrainage disponibles à ce jour. Laisse vide pour ne rien afficher."
              value={contactNote}
            />
          </label>
          <label className={styles.field}>
            Source
            <input onChange={(event) => setSourceUrl(event.target.value)} value={sourceUrl} />
          </label>
          <label className={styles.field} style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              checked={manualReview}
              onChange={(event) => setManualReview(event.target.checked)}
              type="checkbox"
            />
            Marquer comme à vérifier
          </label>
        </section>

        <section className={`${styles.section} ${styles.card}`}>
          <h2>Conditions</h2>
          {conditions.map((condition, index) => (
            <div className={styles.listItem} key={`condition-${index}`}>
              <input
                onChange={(event) =>
                  setConditions((current) =>
                    current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)),
                  )
                }
                value={condition}
              />
              <div className={styles.itemActions}>
                <button onClick={() => setConditions((current) => moveItem(current, index, -1))} type="button">
                  ↑
                </button>
                <button onClick={() => setConditions((current) => moveItem(current, index, 1))} type="button">
                  ↓
                </button>
                <button
                  onClick={() => setConditions((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  type="button"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
          <button className={styles.ghost} onClick={() => setConditions((current) => [...current, ""])} type="button">
            Ajouter une condition
          </button>
        </section>

        <section className={`${styles.section} ${styles.card}`}>
          <h2>Étapes</h2>
          {steps.map((step, index) => (
            <div className={styles.listItem} key={`step-${index}`}>
              <div>
                <input
                  onChange={(event) =>
                    setSteps((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, title: event.target.value } : item,
                      ),
                    )
                  }
                  placeholder={`Étape ${index + 1}`}
                  value={step.title}
                />
                <textarea
                  onChange={(event) =>
                    setSteps((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, description: event.target.value } : item,
                      ),
                    )
                  }
                  placeholder="Description"
                  style={{ marginTop: 8 }}
                  value={step.description}
                />
              </div>
              <div className={styles.itemActions}>
                <button onClick={() => setSteps((current) => moveItem(current, index, -1))} type="button">
                  ↑
                </button>
                <button onClick={() => setSteps((current) => moveItem(current, index, 1))} type="button">
                  ↓
                </button>
                <button
                  onClick={() => setSteps((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  type="button"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
          <button
            className={styles.ghost}
            onClick={() => setSteps((current) => [...current, { title: "", description: "" }])}
            type="button"
          >
            Ajouter une étape
          </button>
        </section>

        {message ? <p className={styles.success}>{message}</p> : null}
        {error ? (
          <p role="alert" style={{ color: "#b42318", fontWeight: 600 }}>
            {error}
          </p>
        ) : null}
        <button className={styles.primary} disabled={saving} type="submit">
          {saving ? "Enregistrement…" : "Enregistrer les modifications"}
        </button>
      </form>
    </main>
  );
}
