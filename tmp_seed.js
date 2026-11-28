/* Temporary operator script: inspect and seed a QA workspace so the marketing screenshots show
   the real product instead of a drawing. Deleted after the capture. */
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function inspect() {
  const [users, orgs, scans] = await Promise.all([p.user.count(), p.organization.count(), p.scan.count()]);
  console.log('counts', { users, orgs, scans });
  const orgsList = await p.organization.findMany({ select: { id: true, name: true, plan: true, _count: { select: { scans: true, users: true } } }, orderBy: { createdAt: 'asc' }, take: 20 });
  console.log(JSON.stringify(orgsList, null, 1));
  const latest = await p.scan.findMany({ select: { id: true, target: true, status: true, createdAt: true, orgId: true, _count: { select: { assets: true } } }, orderBy: { createdAt: 'desc' }, take: 12 });
  console.log(JSON.stringify(latest, null, 1));
}

async function main() {
  const cmd = process.argv[2] || 'inspect';
  if (cmd === 'inspect') await inspect();
  await p.$disconnect();
}
main().catch(async (e) => { console.error(e); await p.$disconnect(); process.exit(1); });
