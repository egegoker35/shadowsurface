/**
 * Who operates this service, in one place.
 *
 * A payment provider reads the site before it agrees to process money for it, and the first thing
 * it looks for is a named business with a reachable address: an anonymous site selling a paid
 * product is the profile of a merchant that is about to generate chargebacks. The same details are
 * required by the EU e-commerce rules that apply to any site selling into the EU, and by the
 * Turkish distance-selling rules.
 *
 * They live here rather than inline in the pages because they appear in three places — the privacy
 * policy's controller section, the about page, and the footer — and a half-updated copy of a tax
 * number is worse than none. The values come from the environment so the site can ship before the
 * registration details are finalised, and so a change does not require a code edit.
 */
import { FOUNDER } from './founder';
export const LEGAL_ENTITY = {
  /** Registered trade name, exactly as it appears on the tax certificate. */
  name: (process.env.LEGAL_ENTITY_NAME || '').trim(),
  /** Registered address. A postal address that a courier could find, not a PO box in another country. */
  address: (process.env.LEGAL_ENTITY_ADDRESS || '').trim(),
  /** Turkish tax number (VKN) or the equivalent registration number. */
  taxId: (process.env.LEGAL_ENTITY_TAX_ID || '').trim(),
  /** Reachable phone number for the seller, shown once the business has one. */
  phone: (process.env.LEGAL_ENTITY_PHONE || '').trim(),
  country: (process.env.LEGAL_ENTITY_COUNTRY || 'Türkiye').trim(),
};

/**
 * True only when the identifying fields are present. Pages use this to render the block or omit
 * it entirely: printing "Registered name: " with nothing after it looks worse than the block being
 * absent, and a placeholder shipped to production tends to stay there.
 */
export const legalEntityConfigured = !!(LEGAL_ENTITY.name && LEGAL_ENTITY.address);

/** The entity name, or the product name when the registration details are not configured yet. */
export function operatorName(): string {
  return LEGAL_ENTITY.name || 'ShadowSurface';
}

/**
 * One sentence answering "who am I paying?", for the page that asks for money.
 *
 * There are two states and the unconfigured one must not borrow the authority of the configured
 * one. Before a tax registration exists the site may say who runs the service and where they are —
 * both true — but it may not describe a legal form the business does not yet have. The previous
 * fallback read "a sole proprietorship registered in Türkiye", and it rendered on every deployment
 * so far because LEGAL_ENTITY_* has never been set: the site was asserting a registration that had
 * not happened. A payment provider reads exactly this sentence, and so does a customer deciding
 * whether to trust a stranger with a card.
 */
export function operatorDisclosure(): string {
  if (legalEntityConfigured) {
    const phone = LEGAL_ENTITY.phone ? ` Phone: ${LEGAL_ENTITY.phone}.` : '';
    return `ShadowSurface is operated by ${LEGAL_ENTITY.name}, ${LEGAL_ENTITY.address}.${phone} Every invoice is issued under that name and tax number.`;
  }
  return `ShadowSurface is run by ${FOUNDER.name}, an individual based in ${FOUNDER.location}. Every invoice carries the seller's full legal name and tax number, so the entity you paid is always on paper — if you need those details before you pay, ask billing@shadowsurface.app.`;
}
