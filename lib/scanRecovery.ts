import { prisma } from './prisma';
import { staleScanCutoff } from './scanRecoveryPolicy';

let started = false;

/**
 * Marks scans orphaned by a restart or a deploy as failed.
 *
 * Without this a scan caught mid-flight by an instance swap stays `running` forever: the UI
 * keeps its spinner, the dashboard counts it against nothing useful, and the customer has no
 * way to know it will never finish. Sweeping to `failed` makes the state honest and lets them
 * start again. updateMany is conditional on the status, so two instances running the sweep at
 * the same time cannot hurt a scan that is already finished.
 */
export async function sweepStaleScans(now: number = Date.now()): Promise<number> {
  const result = await prisma.scan.updateMany({
    where: { status: 'running', createdAt: { lt: staleScanCutoff(now) } },
    data: { status: 'failed' },
  });
  return result.count;
}

export function startScanSweeper(): void {
  if (started) return;
  started = true;

  const tick = async () => {
    try {
      const swept = await sweepStaleScans();
      if (swept > 0) console.warn(`[ScanSweeper] marked ${swept} interrupted scan(s) as failed`);
    } catch (e: any) {
      console.error('[ScanSweeper] tick failed:', e?.message || e);
    }
  };

  setTimeout(tick, 20_000).unref?.();
  setInterval(tick, 5 * 60 * 1000).unref?.();
}
