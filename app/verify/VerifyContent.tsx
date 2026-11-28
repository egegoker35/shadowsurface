'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

export default function VerifyContent() {
  const token = useSearchParams().get('token');
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) { setStatus('error'); setMessage('Missing token'); return; }
    fetch(`/api/verify?token=${encodeURIComponent(token)}`).then(async (res) => {
      const data = await res.json();
      if (res.ok) { setStatus('success'); setMessage(data.message); }
      else { setStatus('error'); setMessage(data.error || 'Verification failed'); }
    }).catch(() => { setStatus('error'); setMessage('Network error'); });
  }, [token]);

  return (
    <div className="bg-panel border border-line rounded-xl p-8 shadow-xl">
      {status === 'loading' && <p className="text-muted">Verifying your email...</p>}
      {status === 'success' && (
        <>
          <h1 className="text-2xl font-bold text-brand mb-2">Verified!</h1>
          <p className="text-body mb-6">{message}</p>
          <Link href="/dashboard" className="inline-block px-5 py-2.5 rounded-lg bg-brand hover:bg-[#3EE0A6] text-[#04140C] font-semibold">Go to Dashboard</Link>
        </>
      )}
      {status === 'error' && (
        <>
          <h1 className="text-2xl font-bold text-danger mb-2">Failed</h1>
          <p className="text-body">{message}</p>
        </>
      )}
    </div>
  );
}
