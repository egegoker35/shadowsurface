/**
 * The booking link for the 15-minute call.
 *
 * Read at request time from a server-side env var, not `NEXT_PUBLIC_*`. A public var is inlined
 * into the HTML at build time, so pasting a scheduler URL into the hosting dashboard would have
 * changed nothing until the next rebuild — and the person who pasted it would have concluded the
 * link was broken. The two pages that use this are rendered per request so the value takes effect
 * as soon as the environment does.
 *
 * The fallback matters as much as the happy path. A cold prospect who clicks "Book a call" has
 * already decided to talk; sending them to a dead scheduler is worse than never offering the
 * button. When no URL is configured the label says what the button actually does — email — instead
 * of promising a calendar that is not there.
 */

const RAW = (process.env.BOOKING_URL || '').trim();

/** Only absolute http(s) URLs are accepted; a half-pasted string falls back rather than 404s. */
export const BOOKING_URL = /^https?:\/\/[^\s]+$/i.test(RAW) ? RAW : '';

export const BOOKING_IS_EXTERNAL = BOOKING_URL.length > 0;

const MAILTO = `mailto:destek@shadowsurface.app?subject=${encodeURIComponent(
  '15-minute call'
)}&body=${encodeURIComponent('Company:\nWebsite(s) you manage:\nWhat you want to check:\n')}`;

export const BOOKING_HREF = BOOKING_IS_EXTERNAL ? BOOKING_URL : MAILTO;

/** The button label must match where it goes. */
export const BOOKING_LABEL = BOOKING_IS_EXTERNAL ? 'Book a 15-minute call' : 'Email for a 15-minute call';

/** Shown under the button only while no scheduler is connected. */
export const BOOKING_NOTE = BOOKING_IS_EXTERNAL
  ? 'Opens a calendar in a new tab. No card on the call.'
  : 'Opens your mail client. Reply with two or three times that suit you and you get a confirmation the same day.';
