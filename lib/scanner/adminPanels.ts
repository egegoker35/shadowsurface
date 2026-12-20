/**
 * Database admin panels (/phpmyadmin, /adminer.php, ...) are reported only when the response
 * body is the panel's own login form.
 *
 * The previous check was `body.includes('phpMyAdmin')`. On Plesk hosts, /phpmyadmin redirects
 * through the control panel to its login page, and that page mentions "phpMyAdmin" somewhere
 * in its HTML — which produced "Database admin panel exposed" for a phpMyAdmin that is not
 * reachable without Plesk credentials. Matching the login form itself avoids that.
 */
export function isPhpMyAdminLogin(body: string): boolean {
  if (!body) return false;
  if (/name\s*=\s*["']pma_username["']/i.test(body)) return true;
  if (/id\s*=\s*["']pma_username["']/i.test(body)) return true;
  if (/<title[^>]*>\s*phpMyAdmin\b[^<]*<\/title>/i.test(body)) return true;
  return /name\s*=\s*["']pma_password["']/i.test(body) && /phpmyadmin/i.test(body);
}

export function isAdminerLogin(body: string): boolean {
  if (!body) return false;
  if (/name\s*=\s*["']auth\[username\]["']/i.test(body)) return true;
  return /<title[^>]*>\s*Adminer\b/i.test(body);
}
