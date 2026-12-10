
import { NextResponse } from 'next/server';
import { deleteCustomerSession } from '../../../../lib/customer-session';

export async function POST() {
  try {
    await deleteCustomerSession();

    return NextResponse.json({
      success: true,
      message: 'Đăng xuất thành công.',
    });
  } catch (error) {
    console.error('Customer logout error:', error);

    return NextResponse.json(
      { success: false, message: 'Không thể đăng xuất.' },
      { status: 500 }
    );
  }
}
