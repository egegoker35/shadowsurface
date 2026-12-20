export async function register() {
  // Next compiles instrumentation for every runtime; the scheduler is Node-only.
  // The runtime check is replaced at build time, so the edge bundle drops the import.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startScheduler } = await import('./lib/scheduler');
    startScheduler();
    // Scans run inside this process, so a deploy that swaps the instance orphans any scan in
    // flight. The sweeper turns those rows from a never-ending `running` into `failed`.
    const { startScanSweeper } = await import('./lib/scanRecovery');
    startScanSweeper();
  }
}
