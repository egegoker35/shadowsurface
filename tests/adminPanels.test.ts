import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAdminerLogin, isPhpMyAdminLogin } from '../lib/scanner/adminPanels';

// Real phpMyAdmin login markup (trimmed).
const PMA_LOGIN = `<!doctype html><html><head><title>phpMyAdmin</title></head><body>
<form method="post" action="index.php" name="login_form">
<input type="text" name="pma_username" id="input_username" autocomplete="username">
<input type="password" name="pma_password" id="input_password">
</form></body></html>`;

// Plesk login page that mentions phpMyAdmin in its scripts/links (what /phpmyadmin redirects to
// on mssql.itugvo.net and ns.itugvo.net). It is NOT a phpMyAdmin login form.
const PLESK_LOGIN = `<!DOCTYPE html><html lang="tr" class="sid-plesk"><head>
<title>Web Hosting Yönetim Paneli</title></head><body>
<form id="loginForm" action="/login_up.php" method="post">
<input type="text" name="login_name"><input type="password" name="passwd">
</form>
<script>var apps = ['filemanager','phpmyadmin','webmail'];</script>
</body></html>`;

test('real phpMyAdmin login form is detected', () => {
  assert.equal(isPhpMyAdminLogin(PMA_LOGIN), true);
});

test('Plesk control-panel login that mentions phpMyAdmin is not an exposed phpMyAdmin', () => {
  assert.equal(isPhpMyAdminLogin(PLESK_LOGIN), false);
});

test('bare brand word is not enough', () => {
  assert.equal(isPhpMyAdminLogin('<html><body>Download phpMyAdmin</body></html>'), false);
  assert.equal(isPhpMyAdminLogin(''), false);
});

test('Adminer login form is detected; mention of the name is not', () => {
  assert.equal(isAdminerLogin('<form method="post"><input name="auth[username]"><input type="password" name="auth[password]"></form>'), true);
  assert.equal(isAdminerLogin('<title>Adminer</title>'), true);
  assert.equal(isAdminerLogin('<p>We recommend Adminer for database access.</p>'), false);
});
