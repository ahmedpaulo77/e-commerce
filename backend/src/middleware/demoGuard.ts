import { AppError } from '../lib/http';

export function isDemoMode(): boolean {
  return String(process.env.DEMO_MODE).toLowerCase() === 'true';
}

/**
 * In a public demo, visitors can explore every create/update workflow, but
 * destructive deletes would let one visitor break the shared experience.
 */
export function assertDeleteAllowed(entityLabel: string): void {
  if (isDemoMode()) {
    throw new AppError(
      403,
      `${entityLabel} deletion is disabled while DEMO_MODE is enabled. Set DEMO_MODE=false to enable destructive deletes.`,
      'DEMO_MODE_GUARDED'
    );
  }
}
