
import 'server-only';

import { createHmac, timingSafeEqual } from 'crypto';

const SESSION_DURATION = 60 * 60 * 8; // 8 giờ

interface AdminSession {
  email: string;
  role: 'admin';
  expiresAt: number;
}

function getSecret(): string {
  const secret = process.env.ADMIN_AUTH_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error('ADMIN_AUTH_SECRET chưa được cấu hình hoặc quá ngắn.');
  }

  return secret;
}

function sign(payload: string): string {
  return createHmac('sha256', getSecret())
    .update(payload)
    .digest('base64url');
}

export function verifyAdminCredentials(
  email: string,
  password: string
): boolean {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    throw new Error('Chưa cấu hình tài khoản Admin.');
  }

  return (
    email.trim().toLowerCase() === adminEmail.trim().toLowerCase() &&
    password === adminPassword
  );
}

export function createAdminSession(email: string): string {
  const session: AdminSession = {
    email,
    role: 'admin',
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_DURATION,
  };

  const payload = Buffer.from(JSON.stringify(session)).toString('base64url');
  const signature = sign(payload);

  return `${payload}.${signature}`;
}

export function verifyAdminSession(
  token: string | undefined
): AdminSession | null {
  if (!token) return null;

  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [payload, signature] = parts;
    const expectedSignature = sign(payload);

    const actualBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);

    if (
      actualBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(actualBuffer, expectedBuffer)
    ) {
      return null;
    }

    const session = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as AdminSession;

    if (
      session.role !== 'admin' ||
      !session.email ||
      typeof session.expiresAt !== 'number' ||
      session.expiresAt <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return session;
  } catch {
    return null;
  }
}
