
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

const COOKIE_NAME = 'elegift_customer_session';

function getSecret() {
  const secret = process.env.CUSTOMER_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      'CUSTOMER_SESSION_SECRET phải có ít nhất 32 ký tự.'
    );
  }

  return new TextEncoder().encode(secret);
}

// Kiểm tra ID có đúng định dạng UUID hay không
function isUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export interface CustomerSession {
  customerId: string;
  email: string;
  role: 'b2b' | 'personal';
}

export async function createCustomerSession(
  session: CustomerSession,
  rememberMe = false
) {
  if (!isUUID(session.customerId)) {
    throw new Error(
      'ID khách hàng không hợp lệ. Customer ID phải là UUID của Supabase.'
    );
  }

  const expiresIn = rememberMe ? '30d' : '1d';

  const token = await new SignJWT({
    customerId: session.customerId,
    email: session.email,
    role: session.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getSecret());

  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: rememberMe
      ? 30 * 24 * 60 * 60
      : 24 * 60 * 60,
  });
}

export async function getCustomerSession(): Promise<CustomerSession | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;

    if (!token) return null;

    const { payload } = await jwtVerify(token, getSecret());

    if (
      typeof payload.customerId !== 'string' ||
      !isUUID(payload.customerId) ||
      typeof payload.email !== 'string' ||
      (payload.role !== 'b2b' && payload.role !== 'personal')
    ) {
      return null;
    }

    return {
      customerId: payload.customerId,
      email: payload.email,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export async function deleteCustomerSession() {
  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}
