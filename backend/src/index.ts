import 'dotenv/config';
import { prisma } from './lib/prisma';
import { seedDatabase } from './seed';
import { assertProductionSecrets } from './lib/tokens';
import app from './app';

const PORT = Number(process.env.PORT || 4000);

async function start() {
  assertProductionSecrets();
  await prisma.$connect();
  const categoryCount = await prisma.category.count();
  if (categoryCount === 0) {
    console.log('[seed] Empty database detected — loading the HeliData Tech demo dataset...');
    await seedDatabase();
  }
  const server = app.listen(PORT, () => {
    console.log(`\nHeliData Tech API ready → http://localhost:${PORT}/api/health`);
    console.log(`Demo mode: ${String(process.env.DEMO_MODE).toLowerCase() === 'true' ? 'ON (destructive deletes guarded)' : 'OFF'}\n`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch(async (error) => {
  console.error('[api] Failed to start:', error);
  await prisma.$disconnect();
  process.exit(1);
});

export { app };
