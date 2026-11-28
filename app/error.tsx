'use client';

import { useEffect } from 'react';

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[App Error]', error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas text-heading">
      <div className="text-center max-w-md px-6">
        <h1 className="text-4xl font-bold text-danger mb-4">Something went wrong</h1>
        <p className="text-muted mb-6">
          {error.message || 'An unexpected error occurred. Our team has been notified.'}
        </p>
        <button
          onClick={reset}
          className="px-6 py-3 rounded-lg bg-white hover:bg-[#E4E4E7] text-[#09090B] font-semibold"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}
