/**
 * Context rules for body-text technology signatures.
 *
 * Many entries in the signature table are a single product word (/trac/i, /Jenkins/i,
 * /gitea/i …). Matching those against the raw page body turns any page that merely *mentions*
 * the product into a detection: a live scan of a Next.js marketing site that names Jenkins in
 * an illustration and contains "trace" dozens of times was fingerprinted as running Jenkins
 * and Trac.
 *
 * A structure-free pattern is therefore only allowed to match markup that a real deployment
 * emits — tag attributes and <title> — never prose, inline JSON or script payloads. A running
 * Jenkins or Trac still carries the name in its title or asset paths; a page talking about it
 * does not. Weak matches are also word-bounded, so "tracking" cannot satisfy /trac/i.
 *
 * Pure module (no engine or database imports) so the rules can be tested on their own.
 */

// Underscored identifiers such as __NEXT_DATA__ are code markers, not prose words.
const WEAK_SOURCE = /^[A-Za-z0-9 .-]+$/;

/** True when the pattern is just a word, i.e. carries no regex structure of its own. */
export function isWeakBodyPattern(re: RegExp): boolean {
  return WEAK_SOURCE.test(re.source);
}

const weakRegexCache = new Map<string, RegExp>();

/** Word-bounded, case-preserving form of a weak pattern. */
export function weakBodyRegex(re: RegExp): RegExp {
  const key = `${re.source}/${re.flags}`;
  let out = weakRegexCache.get(key);
  if (!out) {
    const escaped = re.source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = new RegExp(`\\b${escaped}\\b`, re.flags.includes('i') ? 'i' : '');
    weakRegexCache.set(key, out);
  }
  return out;
}

/** Tags with their attributes plus <title> text; prose, scripts and styles are dropped. */
export function structuralMarkup(body: string): string {
  const titles: string[] = [];
  const withoutTitles = body.replace(/<title[^>]*>([\s\S]*?)<\/title>/gi, (_m, t: string) => {
    titles.push(t);
    return ' ';
  });
  const withoutBlocks = withoutTitles.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const tags = withoutBlocks.match(/<[^>]*>/g) || [];
  return `${tags.join(' ')} ${titles.join(' ')}`;
}

/** Single decision point the engine uses for every body pattern. */
export function bodyPatternMatches(re: RegExp, body: string, markup: string): boolean {
  return isWeakBodyPattern(re) ? weakBodyRegex(re).test(markup) : re.test(body);
}
