/**
 * The booking link for the 15-minute call.
 *
 * A cold prospect does not register an account to talk to somebody; they book a slot. The URL is
 * external (Cal.com, Calendly, whatever the founder is using this month) so it lives in an env var
 * and can be swapped without a code change. When it is unset, the buttons fall back to email
 * instead of rendering a page that goes nowhere — a dead booking link is worse than no booking
 * button, because the prospect has already decided to talk by the time they click it.
 */
export const BOOKING_URL = (process.env.NEXT_PUBLIC_BOOKING_URL || '').trim();

export const BOOKING_HREF =
  BOOKING_URL ||
  `mailto:destek@shadowsurface.app?subject=${encodeURIComponent('15-minute call')}&body=${encodeURIComponent(
    'Company:\nWebsite(s) you manage:\nWhat you want to check:\n'
  )}`;

/** True when a real scheduler is configured, so the UI can say "opens in a new tab" honestly. */
export const BOOKING_IS_EXTERNAL = BOOKING_URL.length > 0;
