import { createHmac, timingSafeEqual } from 'crypto';

// Jeton de session : base64url(charge).base64url(HMAC-SHA256(charge)).
// Sans le secret du serveur, impossible d'en fabriquer un.

export const SESSION_DAYS = 90;
const MAX_AGE_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;
const DEV_SECRET = 'dev-seulement-jamais-en-production-0123456789';

/** Raison pour laquelle le secret est refusé, null s'il convient. */
export function sessionSecretProblem(secret = process.env.SESSION_SECRET): string | null {
  if (!secret) return 'SESSION_SECRET est absent';
  if (/^changez[_-]moi/i.test(secret)) return "SESSION_SECRET a encore sa valeur d'exemple (publique)";
  if (secret.length < 32) return 'SESSION_SECRET est trop court (32 caractères minimum)';
  return null;
}

function sessionSecret(): string {
  const problem = sessionSecretProblem();
  if (!problem) return process.env.SESSION_SECRET!;
  if (process.env.NODE_ENV === 'production') throw new Error(problem);
  return DEV_SECRET;
}

const sign = (payload: string) => createHmac('sha256', sessionSecret()).update(payload).digest();

export function signToken(userId: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ userId, ts: now })).toString('base64url');
  return `${payload}.${sign(payload).toString('base64url')}`;
}

export function verifyToken(token: string, now = Date.now()): { userId: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  const expected = sign(payload);
  const received = Buffer.from(signature, 'base64url');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  try {
    const { userId, ts } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (typeof userId !== 'string' || !userId || typeof ts !== 'number') return null;
    if (now - ts > MAX_AGE_MS || ts - now > CLOCK_SKEW_MS) return null;
    return { userId };
  } catch {
    return null;
  }
}
