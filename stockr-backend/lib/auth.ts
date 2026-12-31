import { cookies } from 'next/headers';
import { prisma } from './prisma';
import { NextRequest } from 'next/server';
import { SESSION_DAYS, signToken, verifyToken } from './sessionToken';

const SESSION_COOKIE = 'stockr_session';

export async function createSession(userId: string): Promise<string> {
  const token = signToken(userId);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * SESSION_DAYS,
    path: '/',
  });
  return token;
}

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<{ userId: string } | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyToken(token);
}

export async function requireAuth(req?: NextRequest): Promise<string> {
  // Mobile: Bearer token in Authorization header
  if (req) {
    const auth = req.headers.get('Authorization');
    if (auth?.startsWith('Bearer ')) {
      const token = auth.slice(7);
      const parsed = verifyToken(token);
      if (!parsed) throw new Error('Unauthorized');
      const user = await prisma.user.findUnique({ where: { id: parsed.userId } });
      if (!user) throw new Error('Unauthorized');
      return parsed.userId;
    }
  }
  // Cookie session
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) throw new Error('Unauthorized');
  return session.userId;
}
