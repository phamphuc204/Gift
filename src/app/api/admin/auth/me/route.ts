import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSession } from '../../../../../lib/admin-auth';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const cookieStore = await cookies();

    const token = cookieStore.get('elegift_admin_session')?.value;

    const admin = verifyAdminSession(token);

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          authenticated: false,
          message: 'Bạn chưa đăng nhập Admin.',
        },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      authenticated: true,
      data: {
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    console.error('Check Admin session error:', error);

    return NextResponse.json(
      {
        success: false,
        authenticated: false,
        message: 'Không thể kiểm tra phiên đăng nhập.',
      },
      { status: 500 }
    );
  }
}