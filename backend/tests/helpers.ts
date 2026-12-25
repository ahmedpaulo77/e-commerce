import request from 'supertest';
import app from '../src/app';

export async function loginAs(email: string, password: string) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body as { accessToken: string; user: { id: string; role: string; email: string; name: string } };
}

export async function adminToken(): Promise<string> {
  const session = await loginAs('admin@helidata.tech', 'Admin123!');
  return session.accessToken;
}

export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** Extracts the `hd_refresh=<token>` cookie pair from a Supertest response. */
export function refreshCookie(res: request.Response): string | undefined {
  const header = res.headers['set-cookie'] as unknown as string[] | string | undefined;
  const cookies = Array.isArray(header) ? header : header ? [header] : [];
  const found = cookies.find((cookie) => cookie.startsWith('hd_refresh='));
  return found?.split(';')[0];
}
