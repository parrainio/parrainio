/**
 * Fenêtres des promotions du duel BoursoBank / Fortuneo.
 *
 * Les dates sont fixes et documentées. La page est régénérée par ISR : après
 * la fin d'une fenêtre, les montants habituels reprennent automatiquement.
 */
const PARIS_OFFSET = "+01:00";

export const BOURSO_REFERRAL_START = new Date(
  `2026-12-11T15:00:00${PARIS_OFFSET}`,
);
export const BOURSO_REFERRAL_END = new Date(
  `2026-12-15T14:00:00${PARIS_OFFSET}`,
);
export const FORTUNEO_REFERRAL_START = new Date(
  `2026-12-01T00:00:00${PARIS_OFFSET}`,
);
export const FORTUNEO_REFERRAL_END = new Date(
  `2027-01-01T00:00:00${PARIS_OFFSET}`,
);
export const FORTUNEO_BOOST_START = new Date(
  `2026-11-02T00:00:00${PARIS_OFFSET}`,
);
// La campagne est annoncée jusqu'au 20/12/2026 inclus.
export const FORTUNEO_BOOST_END = new Date(
  `2026-12-21T00:00:00${PARIS_OFFSET}`,
);

export type CampaignState = {
  boursoReferralActive: boolean;
  fortuneoReferralActive: boolean;
  fortuneoBoostActive: boolean;
};

function isWithin(now: Date, start: Date, end: Date): boolean {
  const time = now.getTime();
  return time >= start.getTime() && time < end.getTime();
}

export function getCampaignState(now: Date = new Date()): CampaignState {
  return {
    boursoReferralActive: isWithin(now, BOURSO_REFERRAL_START, BOURSO_REFERRAL_END),
    fortuneoReferralActive: isWithin(
      now,
      FORTUNEO_REFERRAL_START,
      FORTUNEO_REFERRAL_END,
    ),
    fortuneoBoostActive: isWithin(now, FORTUNEO_BOOST_START, FORTUNEO_BOOST_END),
  };
}
