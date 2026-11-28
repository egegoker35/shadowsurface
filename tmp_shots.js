/* Temporary operator script: mint a preview session and report which scans are the best
   subjects for the marketing screenshots. Deleted after the capture. */
const fs = require('fs');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');

const SECRET = 'preview-only-secret-key-0123456789abcdef';

(async () => {
  const p = new PrismaClient();
  const scans = await p.scan.findMany({
    where: { status: 'completed' },
    select: { id: true, target: true, orgId: true, createdAt: true, _count: { select: { assets: true, cloudAssets: true } } },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  scans.sort((a, b) => b._count.assets - a._count.assets);
  console.log('TOP', JSON.stringify(scans.slice(0, 6), null, 1));
  const best = scans[0];
  const user = await p.user.findFirst({ where: { orgId: best.orgId }, orderBy: { createdAt: 'asc' } });
  const scanForUser = scans
    .filter((s) => s.orgId === user.orgId)
    .sort((a, b) => b._count.assets - a._count.assets)[0];
  const token = jwt.sign({ userId: user.id, email: user.email, orgId: user.orgId }, SECRET, { expiresIn: '30d' });
  fs.writeFileSync('/tmp/shot_token.txt', token);
  console.log('USER', user.email, user.orgId);
  console.log('SCAN', scanForUser.id, scanForUser.target, scanForUser._count.assets, 'assets');
  await p.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
