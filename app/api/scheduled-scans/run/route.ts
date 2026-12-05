import { NextResponse } from 'next/server';
import { runDueScheduledScans } from '@/lib/scheduledScans';

export const dynamic = 'force-dynamic';

/**
 * Manual trigger for due scheduled scans.
 *
 * The app also runs these from an in-process loop at boot, so this endpoint is
 * for external schedulers and operators. Jobs are claimed atomically, so
 * calling this concurrently with the loop cannot start a scan twice.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const incoming = req.headers.get('x-cron-secret') || new URL(req.url).searchParams.get('secret');
  // Fail closed. Without CRON_SECRET the old condition disabled the check entirely, so the
  // endpoint was a public way to run the scheduler. The in-process loop already covers
  // scheduled work, so an unconfigured manual trigger simply stays off.
  if (!secret) {
    // 403 rather than 503: App Platform replaces an upstream 503 with its own error page, so
    // a disabled-but-healthy endpoint would look like an outage to monitoring.
    return NextResponse.json(
      { error: 'Manual scheduler trigger is disabled (CRON_SECRET is not configured).' },
      { status: 403 }
    );
  }
  if (incoming !== secret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const jobs = await runDueScheduledScans();
    return NextResponse.json({ executed: jobs.filter((j) => j.status === 'started').length, jobs });
  } catch (e: any) {
    console.error('[API]', e?.message || e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
