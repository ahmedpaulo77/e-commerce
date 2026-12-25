import { prisma } from '../src/lib/prisma';
import { seedDatabase } from '../src/seed';

seedDatabase({ force: process.env.SEED_FORCE === 'true' })
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error('[seed] failed', error);
    await prisma.$disconnect();
    process.exit(1);
  });
