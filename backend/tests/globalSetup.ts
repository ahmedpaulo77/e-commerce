import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const backendRoot = path.resolve(__dirname, '..');
const prismaDir = path.join(backendRoot, 'prisma');

/**
 * Recreates a throwaway SQLite database (backend/prisma/test.db), pushes the
 * SQLite schema and loads the seeded demo dataset. The developer's dev.db is
 * never touched.
 */
export default function setup() {
  for (const file of ['test.db', 'test.db-journal', 'test.db-wal', 'test.db-shm']) {
    fs.rmSync(path.join(prismaDir, file), { force: true });
  }
  const env = { ...process.env, DATABASE_URL: 'file:./test.db', NODE_ENV: 'test' };
  execSync('npx prisma db push --schema prisma/schema.sqlite.prisma --skip-generate', {
    cwd: backendRoot,
    env,
    stdio: 'inherit',
  });
  execSync('npx tsx prisma/seed.ts', { cwd: backendRoot, env, stdio: 'inherit' });
}
