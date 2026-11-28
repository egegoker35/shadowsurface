const jwt = require('jsonwebtoken');
const fs = require('fs');
const t = jwt.sign({ role: 'admin', email: 'admin@shadowsurface.app' }, 'preview-only-secret-key-0123456789abcdef', { expiresIn: '1d' });
fs.writeFileSync('/tmp/admin_token.txt', t);
console.log('ok', t.length);
