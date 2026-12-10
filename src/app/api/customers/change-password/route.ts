
import { NextRequest, NextResponse } from 'next/server';
import { compare, hash } from 'bcryptjs';
import {
  getCustomerById,
  getCustomerPasswordHash,
  setCustomerPasswordHash,
} from '../../../../lib/customer-store';
import { getCustomerSession } from '../../../../lib/customer-session';

export async function POST(request: NextRequest) {
  try {
    // 1. Kiểm tra phiên đăng nhập
    const session = await getCustomerSession();

    if (!session) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng đăng nhập lại.' },
        { status: 401 }
      );
    }

    // 2. Lấy đúng tài khoản đang đăng nhập
    const customer = getCustomerById(session.customerId);

    if (!customer) {
      return NextResponse.json(
        { success: false, message: 'Không tìm thấy tài khoản.' },
        { status: 404 }
      );
    }

    if (customer.status === 'locked') {
      return NextResponse.json(
        { success: false, message: 'Tài khoản đã bị khóa.' },
        { status: 403 }
      );
    }

    // 3. Nhận dữ liệu
    const body = await request.json();
    const { currentPassword, newPassword, confirmPassword } = body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng nhập đầy đủ thông tin.' },
        { status: 400 }
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { success: false, message: 'Mật khẩu mới phải có ít nhất 6 ký tự.' },
        { status: 400 }
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { success: false, message: 'Mật khẩu xác nhận không khớp.' },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { success: false, message: 'Mật khẩu mới phải khác mật khẩu hiện tại.' },
        { status: 400 }
      );
    }

    // 4. Kiểm tra mật khẩu hiện tại
    const passwordHash = getCustomerPasswordHash(customer.id);

    if (!passwordHash) {
      return NextResponse.json(
        { success: false, message: 'Không tìm thấy mật khẩu tài khoản.' },
        { status: 400 }
      );
    }

    const isValid = await compare(currentPassword, passwordHash);

    if (!isValid) {
      return NextResponse.json(
        { success: false, message: 'Mật khẩu hiện tại không chính xác.' },
        { status: 400 }
      );
    }

    // 5. Mã hóa và cập nhật mật khẩu mới
    const newPasswordHash = await hash(newPassword, 12);

    setCustomerPasswordHash(customer.id, newPasswordHash);

    return NextResponse.json({
      success: true,
      message: 'Đổi mật khẩu thành công.',
    });
  } catch (error) {
    console.error('Change password error:', error);

    return NextResponse.json(
      { success: false, message: 'Lỗi máy chủ khi đổi mật khẩu.' },
      { status: 500 }
    );
  }
}
