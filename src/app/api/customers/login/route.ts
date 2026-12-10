
import { NextRequest, NextResponse } from 'next/server';
import { compare } from 'bcryptjs';
import { supabaseAdmin } from '../../../../lib/supabase';
import { createCustomerSession } from '../../../../lib/customer-session';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const identifier = String(body.identifier ?? '').trim();
    const password = String(body.password ?? '');

    if (!identifier || !password) {
      return NextResponse.json(
        {
          success: false,
          message: 'Vui lòng nhập email hoặc số điện thoại và mật khẩu.',
        },
        { status: 400 }
      );
    }

    const isEmail = identifier.includes('@');

    let query = supabaseAdmin
      .from('users')
      .select(`
        id,
        username,
        email,
        password_hash,
        full_name,
        phone_number,
        status,
        role,
        company_name,
        tax_code,
        position,
        address,
        city,
        tier,
        accumulated_boxes
      `);

    query = isEmail
      ? query.eq('email', identifier.toLowerCase())
      : query.eq('phone_number', identifier);

    const { data: customer, error } = await query.maybeSingle();

    if (error) {
      console.error('Customer lookup error:', error);
      throw new Error('Không thể tìm kiếm tài khoản.');
    }

    if (!customer || !customer.password_hash) {
      return NextResponse.json(
        {
          success: false,
          message: 'Tài khoản hoặc mật khẩu không chính xác.',
        },
        { status: 401 }
      );
    }

    if (customer.status !== 'active') {
      return NextResponse.json(
        {
          success: false,
          message: 'Tài khoản của bạn đã bị khóa.',
        },
        { status: 403 }
      );
    }

    const isPasswordValid = await compare(
      password,
      customer.password_hash
    );

    if (!isPasswordValid) {
      return NextResponse.json(
        {
          success: false,
          message: 'Tài khoản hoặc mật khẩu không chính xác.',
        },
        { status: 401 }
      );
    }

    if (
      customer.role !== 'personal' &&
      customer.role !== 'b2b'
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Loại tài khoản không hợp lệ.',
        },
        { status: 403 }
      );
    }

    await createCustomerSession(
      {
        customerId: customer.id,
        email: customer.email,
        role: customer.role,
      },
      body.rememberMe === true
    );

    return NextResponse.json({
      success: true,
      message: 'Đăng nhập thành công.',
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
    });
  } catch (error) {
    console.error('Customer login error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Đã xảy ra lỗi khi đăng nhập.',
      },
      { status: 500 }
    );
  }
}
