const { PrismaClient } = require('@prisma/client');
(async () => {
  const p = new PrismaClient();
  const scans = await p.scan.findMany({ where: { status: 'completed' }, select: { id: true, target: true, orgId: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 200 });
  const byKey = new Map();
  for (const s of scans) {
    const k = s.orgId + '|' + s.target;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(s);
  }
  const pairs = [...byKey.entries()].filter(([, v]) => v.length >= 2).map(([k, v]) => ({ k, n: v.length, latest: v[0].id, prev: v[1].id, at: v[0].createdAt }));
  console.log(JSON.stringify(pairs.slice(0, 8), null, 1));
  await p.$disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
