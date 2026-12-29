# 07 — SMTP OVH

Statut : **préparé et testé avec le mock SMTP local**. Aucun e-mail réel envoyé.
La connexion réelle à `ssl0.ovh.net:465` n'a pas été testée.

## Variables

| Variable | Exemple | Rôle |
| --- | --- | --- |
| `SMTP_HOST` | `ssl0.ovh.net` | Serveur SMTP OVH |
| `SMTP_PORT` | `465` | Port TLS implicite obligatoire hors hôte local |
| `SMTP_USER` | `parrainage@parrainio.fr` | Identifiant ET adresse expéditrice (`From:`) |
| `SMTP_PASSWORD` | `REPLACE_ME` | Mot de passe de la boîte OVH (secret) |
| `PARRAINIO_CONTACT_EMAIL` | `parrainage@parrainio.fr` | Destinataire des demandes de parrainage/reversement |

`SMTP_HOST` doit être un nom d'hôte valide (`[A-Za-z0-9.:\[\]-]+`).
`SMTP_PORT` doit être un entier entre 1 et 65535.

## Transport et sécurité

- Port `465` : TLS implicite avec `connect(..., { secureTransport: "on" })`.
- Les autres ports sont refusés (`smtp-insecure-transport`), sauf pour `localhost`,
  `127.0.0.1`, `::1` (mock local en clair).
- Pas de STARTTLS maison. Pas de repli en clair vers OVH.
- Délai global d'envoi : 15 secondes, puis fermeture de socket.
- Aucune dépendance Nodemailer : client natif `cloudflare:sockets`.

## Authentification

1. Envoi de `EHLO parrainio.fr`.
2. Analyse des lignes `250-AUTH …` / `250 AUTH=…` (testée pour `LOGIN`, `PLAIN`, `AUTH=`).
3. Si `LOGIN` est annoncé : `AUTH LOGIN` (base64 utilisateur puis mot de passe).
4. Sinon, si `PLAIN` est annoncé : `AUTH PLAIN <base64(\0user\0password)>`.
5. Sinon : échec `smtp-auth-unsupported`, aucun identifiant envoyé.

Le mock annonce `250-AUTH PLAIN LOGIN` et valide le mot de passe de test. Les tests
d'intégration exercent les chemins complets `AUTH LOGIN` et `AUTH PLAIN` (`plain-only`),
ainsi que les pannes `no-auth`, `reject-auth`, `reject-rcpt`, `reject-domain:<suffixe>`,
`reject-greeting` et `drop`. OVH doit annoncer `AUTH LOGIN` sur le port 465 ; le chemin
réel reste à vérifier lors du premier test vers une boîte contrôlée.

Classement des erreurs dans `src/mail.ts` : `smtp-connection-failed` (timeout, fermeture,
connexion, réseau, greeting, 421), `smtp-auth-failed` (auth, y compris auth non
supportée), `smtp-recipient-rejected` (RCPT), sinon `smtp-send-failed`. Les routes
renvoient un code générique et classifié (`MAIL_AUTH_FAILED`, `MAIL_RECIPIENT_REJECTED`,
`MAIL_CONNECTION_FAILED`, `MAIL_SEND_FAILED`) sans détail SMTP brut.

## Format des messages

- RFC 5322, texte UTF-8, encodage base64, lignes de 76 caractères maximum.
- En-têtes : `From`, `To`, `Reply-To` optionnel, `Subject` encodé RFC 2047 si non ASCII,
  `Date`, `Message-ID`, `MIME-Version`, `Content-Type`, `Content-Transfer-Encoding`.
- `From` = `SMTP_USER`. `PARRAINIO_CONTACT_EMAIL` sert de destinataire interne.
- Demandes de parrainage/reversement : `To` = contact interne, `Reply-To` = demandeur.
- Confirmation d'alerte : `To` = abonné, `Reply-To` = contact interne.
- Dot-stuffing des lignes commençant par `.` avant `DATA`.
- Validation stricte des adresses (`to`, `replyTo`, expéditeur) et rejet des retours
  ligne / caractères de contrôle dans les adresses.

## Modèles d'e-mails

Les textes sont dans `poc/architecture-a/src/index.ts` :

| Modèle | Contenu | Lien |
| --- | --- | --- |
| Confirmation d'alerte | Offre concernée + lien signé | `<API_PUBLIC_URL>/api/alerts/confirm?t=…` |
| Demande de lien de parrainage | Offre + prénom/nom/e-mail du demandeur | Réponse par e-mail |
| Demande de numéro de contrat (`direct-assurance`) | Inclut `DIRECT_ASSURANCE_CONTRACT_NUMBER` si configuré | Réponse privée |
| Demande de reversement | Offre, identité, référence, mode et coordonnées de paiement | Réponse par e-mail |

Le lien de désabonnement est fourni dans les e-mails de notification de changement
(voir `alerts.ts`). `GET /api/alerts/unsubscribe?t=…` affiche seulement un formulaire ;
la mutation a lieu sur `POST`.

## Erreurs et anti-abus

- Envoi échoué → réponse générique (`500` pour parrainage/avis, `502` pour reverse),
  code d'erreur classifié, aucun détail SMTP interne renvoyé au client.
- SMTP non configuré : `503 MAIL_NOT_CONFIGURED` (parrainage/reverse) ; confirmation et
  désinscription d'alerte renvoient `503` HTML si KV ou secret absent.
- Demande de parrainage/reversement : honeypot `website`, rate limit 5/10 min.
- Abonnement alerte : honeypot, consentement obligatoire, rate limit 5/10 min, verrou anti-doublon.
- Tester d'abord avec une adresse de test. Ne jamais lancer les tests avec les vrais
  identifiants OVH dans `.dev.vars`.

## Risques à contrôler avant production

- SPF, DKIM et DMARC de `parrainio.fr` (déjà configurés ou non sur la boîte OVH).
- Réputation de la boîte `parrainage@parrainio.fr`.
- Quota d'envoi OVH réel.
- Absence de retry SMTP dans le Worker : un échec transitoire est perdu, sauf restauration
  de signature côté alertes pour le lot suivant.
