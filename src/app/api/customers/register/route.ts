
import { NextRequest, NextResponse } from 'next/server';
import { hash } from 'bcryptjs';
import { supabaseAdmin } from '../../../../lib/supabase';
import { createCustomerSession } from '../../../../lib/customer-session';
import { randomUUID } from 'crypto';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const {
      name,
      email,
      phone,
      password,
      confirmPassword,
      role,
      companyName,
      taxCode,
      position,
      address,
      city,
    } = body;

    const normalizedEmail =
      typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (
      typeof name !== 'string' || !name.trim() ||
      !normalizedEmail ||
      typeof phone !== 'string' || !phone.trim()
    ) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng nhập đầy đủ họ tên, email và số điện thoại.' },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return NextResponse.json(
        { success: false, message: 'Email không hợp lệ.' },
        { status: 400 }
      );
    }

    if (!/^0\d{9}$/.test(phone)) {
      return NextResponse.json(
        { success: false, message: 'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.' },
        { status: 400 }
      );
    }

    if (typeof password !== 'string' || password.length < 6) {
      return NextResponse.json(
        { success: false, message: 'Mật khẩu phải có ít nhất 6 ký tự.' },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { success: false, message: 'Mật khẩu xác nhận không khớp.' },
        { status: 400 }
      );
    }

    if (role !== 'personal' && role !== 'b2b') {
      return NextResponse.json(
        { success: false, message: 'Loại tài khoản không hợp lệ.' },
        { status: 400 }
      );
    }

    if (
      role === 'b2b' &&
      (
        typeof companyName !== 'string' || !companyName.trim() ||
        typeof taxCode !== 'string' || !taxCode.trim()
      )
    ) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng nhập tên công ty và mã số thuế.' },
        { status: 400 }
      );
    }

    const { data: existing } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { success: false, message: 'Email này đã được đăng ký.' },
        { status: 409 }
      );
    }

    const passwordHash = await hash(password, 12);
    const customerCode = randomUUID();

    const { data: customer, error } = await supabaseAdmin
      .from('users')
      .insert({
        username: customerCode,
        email: normalizedEmail,
        password_hash: passwordHash,
        full_name: name.trim(),
        phone_number: phone.trim(),
        status: 'active',
        role,
        company_name: companyName?.trim() || null,
        tax_code: taxCode?.trim() || null,
        position: position?.trim() || null,
        address: address?.trim() || null,
        city: city?.trim() || null,
        tier: 'Gold',
        accumulated_boxes: 0,
      })
      .select()
      .single();

    if (error || !customer) {
      console.error('Supabase register error:', error);
      throw new Error('Không thể tạo tài khoản khách hàng.');
    }

    // Lưu UUID Supabase vào JWT, tuyệt đối không dùng customerCode.
    await createCustomerSession({
      customerId: customer.id,
      email: customer.email,
      role: customer.role,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Đăng ký tài khoản thành công.',
        customer: {
          id: customer.id,
          customerCode: customer.username,
          name: customer.full_name,
          email: customer.email,
          phone: customer.phone_number,
          role: customer.role,
          companyName: customer.company_name,
          taxCode: customer.tax_code,
          position: customer.position,
          address: customer.address,
          city: customer.city,
          tier: customer.tier,
          accumulatedBoxes: customer.accumulated_boxes,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Register customer API error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Đã xảy ra lỗi khi đăng ký tài khoản.',
      },
      { status: 500 }
    );
  }
}
