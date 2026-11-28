const { PrismaClient } = require('@prisma/client');
(async () => {
  const p = new PrismaClient();
  const s = await p.scan.findUnique({ where: { id: '74791f5c-da94-41a3-89cb-7df293d35aac' }, select: { status: true, target: true, createdAt: true, durationSeconds: true, _count: { select: { assets: true } } } });
  console.log(JSON.stringify(s));
  await p.$disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
