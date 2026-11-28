'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * In-place UI primitives.
 *
 * The console used to call window.confirm() and window.alert(): the browser paints those
 * dialogs at the top of the viewport, detached from the row that triggered them. Everything
 * here keeps the feedback on the control itself — a two-step button for destructive work and
 * a spinner for in-flight work — so an action never moves the operator's eyes off the table.
 */

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <svg className={`h-3.5 w-3.5 animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function ConfirmAction({
  children,
  confirmLabel = 'Confirm',
  busy = false,
  disabled = false,
  title,
  className = '',
  armedClassName = '',
  onConfirm,
}: {
  children: React.ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  title?: string;
  className?: string;
  armedClassName?: string;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!armed) return;
    timer.current = setTimeout(() => setArmed(false), 5000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [armed]);

  const disarm = () => {
    if (timer.current) clearTimeout(timer.current);
    setArmed(false);
  };

  return (
    <button
      type="button"
      title={armed ? 'Click again to confirm — Esc cancels' : title}
      disabled={disabled || busy}
      aria-label={armed ? confirmLabel : undefined}
      onClick={() => {
        if (disabled || busy) return;
        if (!armed) {
          setArmed(true);
          return;
        }
        disarm();
        onConfirm();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && armed) {
          e.stopPropagation();
          disarm();
        }
      }}
      onBlur={disarm}
      className={`inline-flex items-center gap-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${armed ? armedClassName : className}`}
    >
      {busy && <Spinner />}
      {armed ? confirmLabel : children}
    </button>
  );
}

/** A failed action stays next to the row it belongs to instead of replacing the page. */
export function InlineError({
  children,
  onDismiss,
  className = '',
}: {
  children: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div role="alert" className={`flex items-start gap-2 text-xs text-sev-critical ${className}`}>
      <svg className="mt-0.5 h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm.75-11.5a.75.75 0 0 0-1.5 0v4a.75.75 0 0 0 1.5 0v-4ZM10 14.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
          clipRule="evenodd"
        />
      </svg>
      <span className="min-w-0 break-words">{children}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="ml-auto shrink-0 text-[11px] font-semibold text-sev-critical/80 underline underline-offset-2 hover:text-sev-critical"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
