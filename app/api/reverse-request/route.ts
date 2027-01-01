import { NextResponse } from "next/server";
import { publicOriginAllowed, readJsonLimited } from "@/lib/apiGuard";
import { getEffectivePublicOffer } from "@/lib/publicOffers";
import {
  classifyParrainioMailError,
  createParrainioMailer,
  getParrainioMailerMissingVars,
  PARRAINIO_CONTACT_EMAIL,
} from "@/lib/parrainioMailer";
import { canRequestReverse } from "@/lib/reverseEligibility";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PAYMENT_METHODS = ["RIB", "PayPal", "Autre"];
const clean = (value: unknown, max = 2000) => String(value ?? "").trim().replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max);

export async function POST(request: Request) {
  if (!publicOriginAllowed(request)) {
    return NextResponse.json({ error: "Origine non autorisée." }, { status: 403 });
  }
  const startedAt = performance.now();
  let offerMs = 0;
  let smtpMs = 0;
  const timedJson = (body: unknown, status: number) =>
    NextResponse.json(body, {
      status,
      headers: {
        "Server-Timing": `offer;dur=${offerMs.toFixed(1)}, smtp;dur=${smtpMs.toFixed(1)}, total;dur=${(performance.now() - startedAt).toFixed(1)}`,
      },
    });

  try {
    const guarded = await readJsonLimited(request);
    if (!guarded.ok) return timedJson({ error: guarded.error }, guarded.status);
    const body = guarded.body;
    if (clean(body.website, 200)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

    const slug = clean(body.slug, 120);
    const offerStartedAt = performance.now();
    const offer = await getEffectivePublicOffer(slug);
    offerMs = performance.now() - offerStartedAt;
    const firstName = clean(body.firstName, 100);
    const lastName = clean(body.lastName, 100);
    const email = clean(body.email, 254);
    const reference = clean(body.reference, 200);
    const paymentMethod = clean(body.paymentMethod, 30);
    const paymentCoordinate = clean(body.paymentCoordinate, 500);
    const message = clean(body.message, 2000);

    if (!offer) {
      return NextResponse.json({ error: "Veuillez vérifier les champs obligatoires." }, { status: 400 });
    }
    if (!canRequestReverse(offer)) {
      return NextResponse.json({ error: "Aucun reversement Parrainio n’est prévu pour cette offre." }, { status: 400 });
    }
    if (!firstName || !lastName || !emailPattern.test(email)) {
      return NextResponse.json({ error: "Veuillez vérifier les champs obligatoires." }, { status: 400 });
    }

    if (paymentMethod !== "" && !PAYMENT_METHODS.includes(paymentMethod)) {
      return NextResponse.json({ error: "Mode de paiement invalide." }, { status: 400 });
    }
    if (paymentCoordinate !== "" && paymentMethod === "") {
      return NextResponse.json({ error: "Choisissez un mode de paiement avant d’indiquer vos coordonnées de paiement." }, { status: 400 });
    }
    if (paymentMethod !== "" && paymentCoordinate === "") {
      return NextResponse.json({ error: "Renseignez vos coordonnées de paiement pour le mode sélectionné." }, { status: 400 });
    }

    const mailer = createParrainioMailer();
    if (!mailer) {
      console.warn(
        `[reverse-request] SMTP non configuré : variables manquantes ou invalides (${getParrainioMailerMissingVars().join(", ") || "configuration incomplète"}).`,
      );
      return timedJson({ error: "Email service is not configured.", code: "MAIL_NOT_CONFIGURED" }, 503);
    }

    const smtpStartedAt = performance.now();
    try {
      const result = await mailer.transporter.sendMail({ from: mailer.from, to: PARRAINIO_CONTACT_EMAIL, replyTo: email, subject: `Nouvelle demande de reverse Parrainio — ${offer.name}`, text: `Nouvelle demande de reverse Parrainio\n\nOffre : ${offer.name}\n\nPrénom : ${firstName}\nNom : ${lastName}\nAdresse e-mail : ${email}\nNuméro de contrat / référence : ${reference || "Non renseigné"}\nMode de paiement : ${paymentMethod || "Non renseigné"}\nCoordonnées de paiement : ${paymentCoordinate || "Non renseignées"}\nMessage : ${message || "Aucun message"}` });
      smtpMs = performance.now() - smtpStartedAt;
      const accepted = Array.isArray(result.accepted) ? result.accepted : [];
      if (!accepted.some((recipient: unknown) => String(recipient).toLowerCase() === PARRAINIO_CONTACT_EMAIL)) {
        return timedJson({ error: "Le service mail n’a pas accepté votre demande.", code: "MAIL_RECIPIENT_REJECTED" }, 502);
      }
      return timedJson({ ok: true }, 200);
    } catch (error) {
      smtpMs = performance.now() - smtpStartedAt;
      // Classification précise (connexion, authentification, destinataire,
      // envoi) sans jamais journaliser le message brut ni les identifiants
      // SMTP : seul le code court est écrit dans les logs.
      const failure = classifyParrainioMailError(error);
      console.error(`[reverse-request] Échec SMTP (${failure.code}, détail ${failure.detail}).`);
      return timedJson(
        {
          error: failure.userMessage,
          code: failure.code,
        },
        502,
      );
    }
  } catch {
    return timedJson({ error: "Impossible d’envoyer votre demande pour le moment. Veuillez réessayer dans quelques instants." }, 500);
  }
}
