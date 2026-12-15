"use client";

import Link from "next/link";
import { FormEvent, useRef, useState } from "react";
import styles from "./page.module.css";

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
  const [paymentMethod, setPaymentMethod] = useState("RIB");
  const submitting = useRef(false);
  const delayVerifiedLabel = formatDate(reverseDelayVerifiedAt);
  const verifiedLabel = formatDate(verifiedAt);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");
    submitting.current = true;
    setSending(true);
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/reverse-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: offerSlug,
          firstName: form.get("firstName"),
          lastName: form.get("lastName"),
          email: form.get("email"),
          reference: form.get("reference"),
          paymentMethod: form.get("paymentMethod"),
          paymentCoordinate: form.get("paymentCoordinate"),
          message: form.get("message"),
          website: form.get("website"),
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
      <p className={styles.intro}>
        Inscription chez {offerName} finalisée ? Demandez votre reversement Parrainio.
      </p>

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
            <span>Conditions principales</span>
            <ul>
              {conditions.map((condition) => <li key={condition}>{condition}</li>)}
            </ul>
            <Link href={`/offres/${offerSlug}#${offerSlug}-essential`} className={styles.summaryMore}>
              Voir toutes les conditions →
            </Link>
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
        <details className={styles.optionalFields}>
          <summary>
            Informations complémentaires
            <span>RIB par défaut</span>
          </summary>
          <div className={styles.optionalFieldsBody}>
            <label>
              Numéro de contrat / référence (optionnel)
              <input name="reference" autoComplete="off" />
            </label>
            <fieldset>
              <legend>Mode de paiement</legend>
              <label className={styles.choice}><input type="radio" name="paymentMethod" value="RIB" checked={paymentMethod === "RIB"} onChange={() => setPaymentMethod("RIB")} />RIB</label>
              <label className={styles.choice}><input type="radio" name="paymentMethod" value="PayPal" checked={paymentMethod === "PayPal"} onChange={() => setPaymentMethod("PayPal")} />PayPal</label>
              <label className={styles.choice}><input type="radio" name="paymentMethod" value="Autre" checked={paymentMethod === "Autre"} onChange={() => setPaymentMethod("Autre")} />Autre</label>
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
