import { NextRequest, NextResponse } from 'next/server';
import {
  verifyAdminCredentials,
  createAdminSession,
} from '../../../../../lib/admin-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const email =
      typeof body.email === 'string' ? body.email.trim() : '';

    const password =
      typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json(
        {
          success: false,
          message: 'Vui lòng nhập email và mật khẩu.',
        },
        { status: 400 }
      );
    }

    const isValid = verifyAdminCredentials(email, password);

    if (!isValid) {
      return NextResponse.json(
        {
          success: false,
          message: 'Email hoặc mật khẩu không chính xác.',
        },
        { status: 401 }
      );
    }

    const token = createAdminSession(email);

    const response = NextResponse.json({
      success: true,
      message: 'Đăng nhập Admin thành công.',
      data: {
        email,
        role: 'admin',
      },
    });

    response.cookies.set('elegift_admin_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 8,
    });

    return response;
  } catch (error) {
    console.error('Admin login error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Có lỗi xảy ra khi đăng nhập Admin.',
      },
      { status: 500 }
    );
  }
}