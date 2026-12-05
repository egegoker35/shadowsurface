/**
 * The brand mark, in one place.
 *
 * Four tiles are the surface — an inventoried set of internet-facing assets — and one is lit,
 * because the job of a scan is to tell you which single asset is the exposed one. Solid fills
 * rather than strokes so the mark still reads at 16px, and no gradients so it survives print,
 * a light background and a favicon at the same time.
 *
 * The three dim tiles are #44524A rather than the #2E3830 used for panels: at navbar size three
 * tiles that sit a shade off the background stop reading as tiles at all, and the mark collapses
 * into one floating green square. The mark has to stay legible before it can be subtle.
 *
 * Inline SVG instead of an <img>: the navbar renders on every page, and this keeps it out of the
 * critical request chain with no layout shift.
 */

export function LogoMark({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      <rect x="2" y="2" width="12" height="12" rx="2" fill="#44524A" />
      <rect x="18" y="2" width="12" height="12" rx="2" fill="#34D399" />
      <rect x="2" y="18" width="12" height="12" rx="2" fill="#44524A" />
      <rect x="18" y="18" width="12" height="12" rx="2" fill="#44524A" />
    </svg>
  );
}

/**
 * Mark plus wordmark. "Surface" carries the product green because the name is the idea: the
 * shadow half is what you already see, the lit half is what a scan reveals.
 */
export function LogoLockup({
  size = 15,
  textClass = 'text-[14px]',
  className = '',
}: {
  size?: number;
  textClass?: string;
  className?: string;
}) {
  return (
    <span className={`flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      <span className={`font-semibold tracking-[-0.015em] text-heading ${textClass}`}>
        Shadow<span className="text-brand">Surface</span>
      </span>
    </span>
  );
}
