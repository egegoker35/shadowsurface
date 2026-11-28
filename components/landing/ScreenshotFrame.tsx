/* eslint-disable @next/next/no-img-element */

/**
 * A captured frame of the real product. The site previously drew fake consoles in JSX; those
 * always read as a mock because the spacing, the fonts and the data were invented. These are
 * screenshots of the running app, so what a visitor sees here is what they get after signing up.
 */
export default function ScreenshotFrame({
  src,
  alt,
  path,
  priority = false, // retained for call-site clarity; all three frames load eagerly
  width = 2880,
  height = 1800,
}: {
  src: string;
  alt: string;
  path: string;
  priority?: boolean;
  width?: number;
  height?: number;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel shadow-frame">
      <div className="flex h-10 items-center gap-3 border-b border-line bg-panelAlt px-3.5">
        <span aria-hidden className="flex gap-1.5">
          <span className="h-2 w-2 rounded-full bg-lineStrong" />
          <span className="h-2 w-2 rounded-full bg-lineStrong" />
          <span className="h-2 w-2 rounded-full bg-lineStrong" />
        </span>
        <span className="mx-auto flex max-w-[60%] items-center gap-2 rounded-md border border-line bg-canvas px-2.5 py-1 font-mono text-[10.5px] text-subtle">
          <svg viewBox="0 0 12 12" aria-hidden className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="1.4">
            <rect x="2.5" y="5.2" width="7" height="5" rx="1" />
            <path d="M4.2 5.2V3.9a1.8 1.8 0 0 1 3.6 0v1.3" />
          </svg>
          <span className="truncate">{path}</span>
        </span>
        <span aria-hidden className="w-9" />
      </div>
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading="eager"
        decoding="async"
        className="block h-auto w-full"
      />
    </div>
  );
}
