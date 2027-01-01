"use client";

import Link from "@/components/AppLink";
import { FormEvent, useRef, useState } from "react";
import styles from "./page.module.css";

const PREVIEW_CONDITIONS_COUNT = 2;

type ReverseRequestFormProps = {
  offerSlug: string;
  offerName: string;
  reverseAmount: string | null;
  conditions: string[];
  reverseDelay: string | null;
  reverseDelayVerifiedAt: string | null;
  verifiedAt: string | null;
};

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function ReverseRequestForm({
  offerSlug,
  offerName,
  reverseAmount,
  conditions,
  reverseDelay,
  reverseDelayVerifiedAt,
  verifiedAt,
}: ReverseRequestFormProps) {
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [showAllConditions, setShowAllConditions] = useState(false);
  const submitting = useRef(false);
  const optionalDetailsRef = useRef<HTMLDetailsElement>(null);
  const delayVerifiedLabel = formatDate(reverseDelayVerifiedAt);
  const verifiedLabel = formatDate(verifiedAt);
  const previewConditions = conditions.slice(0, PREVIEW_CONDITIONS_COUNT);
  const visibleConditions = showAllConditions ? conditions : previewConditions;
  const hasMoreConditions = conditions.length > previewConditions.length;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");
    const form = new FormData(event.currentTarget);
    const detailsOpen = optionalDetailsRef.current?.open ?? false;
    const paymentMethodValue = detailsOpen ? String(form.get("paymentMethod") ?? "") : "";
    const paymentCoordinateValue = detailsOpen ? String(form.get("paymentCoordinate") ?? "") : "";
    if (detailsOpen && paymentCoordinateValue.trim() && !paymentMethodValue.trim()) {
      setError("Choisissez un mode de paiement avant d’indiquer vos coordonnées de paiement.");
      optionalDetailsRef.current?.querySelector<HTMLInputElement>('input[name="paymentMethod"]')?.focus();
      return;
    }
    if (detailsOpen && paymentMethodValue.trim() && !paymentCoordinateValue.trim()) {
      setError("Renseignez vos coordonnées de paiement pour le mode sélectionné.");
      optionalDetailsRef.current?.querySelector<HTMLInputElement>('input[name="paymentCoordinate"]')?.focus();
      return;
    }
    submitting.current = true;
    setSending(true);

    // Bloc facultatif fermé : aucune donnée optionnelle ni mode de paiement n'est envoyé.
    const optionalFields = detailsOpen
      ? {
          reference: form.get("reference"),
          paymentMethod: paymentMethodValue,
          paymentCoordinate: paymentCoordinateValue,
          message: form.get("message"),
        }
      : {};

    try {
      const response = await fetch("/api/reverse-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: offerSlug,
          firstName: form.get("firstName"),
          lastName: form.get("lastName"),
          email: form.get("email"),
          website: form.get("website"),
          ...optionalFields,
        }),
      });

      const result: unknown = await response.json().catch(() => null);
      if (!response.ok || !result || typeof result !== "object" || (result as { ok?: unknown }).ok !== true) {
        throw new Error();
      }
      setSubmitted(true);
    } catch {
      setError("Impossible d’envoyer votre demande pour le moment. Veuillez réessayer dans quelques instants.");
    } finally {
      submitting.current = false;
      setSending(false);
    }
  }

  if (submitted) {
    return (
      <div className={styles.confirmation} role="status" aria-live="polite">
        <h1>Demande envoyée</h1>
        <p>
          Votre demande de reversement pour <strong>{offerName}</strong> a bien été transmise à Parrainio.
        </p>
        <p>
          <strong>Prochaine étape :</strong> nous vérifions votre inscription et les conditions de l’offre.
          Si tout est conforme, nous vous contactons par e-mail pour la suite.
        </p>
        <p className={styles.confirmationNote}>
          Aucun délai de traitement n’est garanti : il dépend de la vérification du parrainage.
        </p>
        <Link href={`/offres/${offerSlug}`} className={styles.confirmationLink}>
          Retour à la fiche {offerName} →
        </Link>
      </div>
    );
  }

  return (
    <>
      <span className={styles.kicker}>Parrainio · {offerName}</span>
      <h1>Demander ma reverse Parrainio</h1>

      <section className={styles.offerSummary} aria-labelledby="reverse-offer-summary">
        <div className={styles.summaryHeading}>
          <span id="reverse-offer-summary">Votre demande concerne</span>
          <strong>{offerName}</strong>
        </div>
        {reverseAmount ? (
          <p className={styles.summaryAmountLine}>
            Reversement : <strong className={styles.summaryAmount}>{reverseAmount}</strong>
          </p>
        ) : null}
        {conditions.length > 0 ? (
          <div className={styles.summaryBlock}>
            <span>À vérifier avant de commencer</span>
            <ul id="reverse-conditions-list">
              {visibleConditions.map((condition) => <li key={condition}>{condition}</li>)}
            </ul>
            {hasMoreConditions ? (
              <button
                type="button"
                className={styles.conditionsToggle}
                aria-expanded={showAllConditions}
                aria-controls="reverse-conditions-list"
                onClick={() => setShowAllConditions((value) => !value)}
              >
                <span>{showAllConditions ? "Réduire les conditions" : "Voir toutes les conditions"}</span>
                <span className={styles.conditionsToggleIcon} aria-hidden="true">{showAllConditions ? "−" : "+"}</span>
              </button>
            ) : null}
          </div>
        ) : null}
        {reverseDelay ? (
          <div className={styles.summaryRow}>
            <span>Délai de reversement</span>
            <strong>{reverseDelay}</strong>
            <small>
              Après réception de la commission versée par le partenaire.
              {delayVerifiedLabel ? ` Information vérifiée le ${delayVerifiedLabel}.` : ""}
            </small>
          </div>
        ) : null}
        <p className={styles.summaryReminder}>
          À demander après avoir finalisé votre inscription chez le partenaire.
        </p>
        {!reverseDelay && verifiedLabel ? (
          <p className={styles.summaryVerified}>Montants et conditions vérifiés le {verifiedLabel}.</p>
        ) : null}
      </section>

      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.fields}>
          <label>Prénom<input name="firstName" required autoComplete="given-name" /></label>
          <label>Nom<input name="lastName" required autoComplete="family-name" /></label>
        </div>
        <label>Adresse e-mail<input name="email" required type="email" autoComplete="email" /></label>

        <input className={styles.honeypot} name="website" tabIndex={-1} autoComplete="off" />
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
        <button type="submit" disabled={sending}>{sending ? "Envoi en cours…" : "Envoyer ma demande →"}</button>

        <p className={styles.optionalIntro}>
          Facultatif : vous pouvez compléter ces informations avant d’envoyer, ou nous les transmettre plus tard.
        </p>
        <details ref={optionalDetailsRef} className={styles.optionalFields}>
          <summary>Informations complémentaires</summary>
          <div className={styles.optionalFieldsBody}>
            <label>
              Numéro de contrat / référence (optionnel)
              <input name="reference" autoComplete="off" />
            </label>
            <fieldset>
              <legend>Mode de paiement (optionnel)</legend>
              <label className={styles.choice}><input type="radio" name="paymentMethod" value="RIB" />RIB</label>
              <label className={styles.choice}><input type="radio" name="paymentMethod" value="PayPal" />PayPal</label>
              <label className={styles.choice}><input type="radio" name="paymentMethod" value="Autre" />Autre</label>
            </fieldset>
            <label>
              Coordonnées de paiement (optionnel)
              <input name="paymentCoordinate" autoComplete="off" />
              <small>Vous pouvez les renseigner maintenant ou nous les transmettre plus tard si nécessaire.</small>
            </label>
            <label>Message (optionnel)<textarea name="message" rows={3} /></label>
          </div>
        </details>
      </form>
      <p className={styles.privacyNote}>
        Les informations renseignées sont utilisées uniquement pour traiter votre demande de reversement.
        Les données de paiement et les échanges contenant vos données personnelles sont supprimés après
        traitement et paiement, sous réserve des obligations légales applicables.{" "}
        <Link href="/confidentialite">Consultez notre Politique de confidentialité pour en savoir plus.</Link>
      </p>
    </>
  );
}
