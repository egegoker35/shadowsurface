import { redirect } from 'next/navigation';

/**
 * /monitoring was an orphan page: no navigation or footer linked to it, and it duplicated the
 * scan history that now lives in the workspace. Old links keep working through this redirect.
 */
export default function MonitoringPage() {
  redirect('/dashboard/scans');
}
