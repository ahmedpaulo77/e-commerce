import type { AccessPayload } from '../lib/tokens';

declare global {
  namespace Express {
    interface Request {
      auth?: AccessPayload;
    }
  }
}

export {};
