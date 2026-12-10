
import { NextRequest, NextResponse } from 'next/server';
import { getCustomerSession, createCustomerSession } from '../../../../lib/customer-session';
import { supabaseAdmin } from '../../../../lib/supabase';
import { auth } from '../../../../../auth';

export const runtime = 'nodejs';

const CUSTOMER_COLUMNS = `
  id,
  username,
  email,
  full_name,
  phone_number,
  status,
  role,
  company_name,
  tax_code,
  company_address,
  invoice_email,
  position,
  address,
  city,
  tier,
  accumulated_boxes,
  created_at,
  updated_at
`;

function mapCustomer(customer: any) {
  return {
    id: customer.id,
    customerCode: customer.username,
    name: customer.full_name || '',
    email: customer.email,
    phone: customer.phone_number || '',
    role: customer.role,
    status: customer.status,
    companyName: customer.company_name || '',
    taxCode: customer.tax_code || '',
    companyAddress: customer.company_address || '',
    invoiceEmail: customer.invoice_email || '',
    position: customer.position || '',
    address: customer.address || '',
    city: customer.city || '',
    tier: customer.tier || 'Gold',
    accumulatedBoxes: customer.accumulated_boxes ?? 0,
    createdAt: customer.created_at,
    updatedAt: customer.updated_at,
  };
}

// ============================================
// GET: LẤY THÔNG TIN KHÁCH HÀNG
// ============================================

export async function GET() {
  try {
    let session = await getCustomerSession();

    // Nếu chưa có customer session, kiểm tra Google Auth
    if (!session) {
      const googleSession = await auth();

      const email = googleSession?.user?.email
        ?.trim()
        .toLowerCase();

      if (!email) {
        return NextResponse.json(
          { success: false, message: 'Chưa đăng nhập.' },
          { status: 401 }
        );
      }

      const { data: googleCustomer, error } = await supabaseAdmin
        .from('users')
        .select(CUSTOMER_COLUMNS)
        .eq('email', email)
        .maybeSingle();

      if (error) {
        console.error('Google customer lookup error:', error);
        throw new Error('Không thể tìm tài khoản Google.');
      }

      if (
        !googleCustomer ||
        googleCustomer.status !== 'active' ||
        !['personal', 'b2b'].includes(googleCustomer.role)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: 'Tài khoản không hợp lệ hoặc đã bị khóa.',
          },
          { status: 401 }
        );
      }

      await createCustomerSession({
        customerId: googleCustomer.id,
        email: googleCustomer.email,
        role: googleCustomer.role,
      });

      session = {
        customerId: googleCustomer.id,
        email: googleCustomer.email,
        role: googleCustomer.role,
      };
    }

    // Lấy tài khoản theo UUID trong JWT
    const { data: customer, error } = await supabaseAdmin
      .from('users')
      .select(CUSTOMER_COLUMNS)
      .eq('id', session.customerId)
      .maybeSingle();

    if (error) {
      console.error('Get customer from Supabase error:', error);
      throw new Error('Không thể lấy thông tin khách hàng.');
    }

    if (
      !customer ||
      customer.status !== 'active' ||
      !['personal', 'b2b'].includes(customer.role)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Tài khoản không hợp lệ hoặc đã bị khóa.',
        },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      customer: mapCustomer(customer),
    });
  } catch (error) {
    console.error('Get customer session error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể xác minh phiên đăng nhập.',
      },
      { status: 500 }
    );
  }
}

// ============================================
// PATCH: CẬP NHẬT HỒ SƠ KHÁCH HÀNG
// ============================================

export async function PATCH(request: NextRequest) {
  try {
    const session = await getCustomerSession();

    if (!session) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng đăng nhập lại.' },
        { status: 401 }
      );
    }

    const { data: customer, error: customerError } = await supabaseAdmin
      .from('users')
      .select(CUSTOMER_COLUMNS)
      .eq('id', session.customerId)
      .maybeSingle();

    if (customerError) {
      console.error('Get customer before update error:', customerError);
      throw new Error('Không thể lấy thông tin tài khoản.');
    }

    if (!customer) {
      return NextResponse.json(
        { success: false, message: 'Không tìm thấy tài khoản.' },
        { status: 404 }
      );
    }

    if (customer.status !== 'active') {
      return NextResponse.json(
        { success: false, message: 'Tài khoản đã bị khóa.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const updates: Record<string, unknown> = {};

    // Họ tên
    if (body.name !== undefined) {
      const name = String(body.name).trim();

      if (!name) {
        return NextResponse.json(
          { success: false, message: 'Họ tên không được để trống.' },
          { status: 400 }
        );
      }

      updates.full_name = name;
    }

    // Số điện thoại
    if (body.phone !== undefined) {
      const phone = String(body.phone).trim();

      if (!/^0\d{9}$/.test(phone)) {
        return NextResponse.json(
          { success: false, message: 'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.' },
          { status: 400 }
        );
      }

      updates.phone_number = phone;
    }

    // Email
    if (body.email !== undefined) {
      const email = String(body.email).trim().toLowerCase();

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { success: false, message: 'Email không hợp lệ.' },
          { status: 400 }
        );
      }

      if (email !== customer.email.toLowerCase()) {
        const { data: existing, error: emailError } = await supabaseAdmin
          .from('users')
          .select('id')
          .eq('email', email)
          .maybeSingle();

        if (emailError) {
          console.error('Check email error:', emailError);
          throw new Error('Không thể kiểm tra email.');
        }

        if (existing && existing.id !== customer.id) {
          return NextResponse.json(
            {
              success: false,
              message: 'Email đã được sử dụng bởi tài khoản khác.',
            },
            { status: 409 }
          );
        }
      }

      updates.email = email;
    }

    // Thông tin doanh nghiệp
    if (customer.role === 'b2b') {
      if (body.position !== undefined) {
        updates.position = String(body.position).trim();
      }

      if (body.address !== undefined) {
        updates.address = String(body.address).trim();
      }

      if (body.city !== undefined) {
        updates.city = String(body.city).trim();
      }
    }

    // Thông tin xuất hóa đơn VAT
    if (body.companyName !== undefined) {
      updates.company_name = String(body.companyName).trim();
    }

    if (body.taxCode !== undefined) {
      updates.tax_code = String(body.taxCode).trim();
    }

    if (body.companyAddress !== undefined) {
      updates.company_address = String(body.companyAddress).trim();
    }

    if (body.invoiceEmail !== undefined) {
      const invoiceEmail = String(body.invoiceEmail).trim().toLowerCase();

      if (
        invoiceEmail &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invoiceEmail)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: 'Email nhận hóa đơn không hợp lệ.',
          },
          { status: 400 }
        );
      }

      updates.invoice_email = invoiceEmail || null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { success: false, message: 'Không có thông tin cần cập nhật.' },
        { status: 400 }
      );
    }

    updates.updated_at = new Date().toISOString();

    const { data: updatedCustomer, error: updateError } =
      await supabaseAdmin
        .from('users')
        .update(updates)
        .eq('id', customer.id)
        .select(CUSTOMER_COLUMNS)
        .single();

    if (updateError || !updatedCustomer) {
      console.error('Update customer Supabase error:', updateError);

      return NextResponse.json(
        {
          success: false,
          message: 'Không thể cập nhật hồ sơ.',
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Cập nhật hồ sơ thành công.',
      customer: mapCustomer(updatedCustomer),
    });
  } catch (error) {
    console.error('Update customer profile error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Lỗi máy chủ khi cập nhật hồ sơ.',
      },
      { status: 500 }
    );
  }
}
