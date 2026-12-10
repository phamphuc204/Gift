
import { NextRequest, NextResponse } from 'next/server';
import { getCustomerSession } from '../../../../lib/customer-session';
import { supabaseAdmin } from '../../../../lib/supabase';

export const runtime = 'nodejs';

async function getActiveCustomer(customerId: string) {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('id, status')
    .eq('id', customerId)
    .maybeSingle();

  if (error) throw error;

  if (!data || data.status !== 'active') {
    return null;
  }

  return data;
}

// Chuyển dữ liệu database sang cấu trúc camelCase cho frontend
function mapAddress(address: Record<string, any>) {
  return {
    id: address.id,
    customerId: address.user_id,
    recipientName: address.recipient_name,
    phone: address.phone,
    province: address.province,
    district: address.district ?? '',
    ward: address.ward ?? '',
    detailAddress: address.detail_address,
    note: address.note ?? '',
    isDefault: address.is_default,
    createdAt: address.created_at,
    updatedAt: address.updated_at,
  };
}

// GET: Lấy danh sách địa chỉ
export async function GET() {
  try {
    const session = await getCustomerSession();

    if (!session) {
      return NextResponse.json(
        { success: false, message: 'Chưa đăng nhập.' },
        { status: 401 }
      );
    }

    const customer = await getActiveCustomer(session.customerId);

    if (!customer) {
      return NextResponse.json(
        { success: false, message: 'Tài khoản không hợp lệ hoặc đã bị khóa.' },
        { status: 401 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from('customer_addresses')
      .select('*')
      .eq('user_id', customer.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      addresses: (data ?? []).map(mapAddress),
    });
  } catch (error) {
    console.error('GET customer addresses error:', error);

    return NextResponse.json(
      { success: false, message: 'Không thể tải sổ địa chỉ.' },
      { status: 500 }
    );
  }
}

// POST: Thêm địa chỉ mới
export async function POST(request: NextRequest) {
  try {
    const session = await getCustomerSession();

    if (!session) {
      return NextResponse.json(
        { success: false, message: 'Chưa đăng nhập.' },
        { status: 401 }
      );
    }

    const customer = await getActiveCustomer(session.customerId);

    if (!customer) {
      return NextResponse.json(
        { success: false, message: 'Tài khoản không hợp lệ hoặc đã bị khóa.' },
        { status: 401 }
      );
    }

    const body = await request.json();

    const recipientName =
      typeof body.recipientName === 'string'
        ? body.recipientName.trim()
        : '';

    const phone =
      typeof body.phone === 'string'
        ? body.phone.trim()
        : '';

    const province =
      typeof body.province === 'string'
        ? body.province.trim()
        : '';

    const district =
      typeof body.district === 'string'
        ? body.district.trim()
        : '';

    const ward =
      typeof body.ward === 'string'
        ? body.ward.trim()
        : '';

    const detailAddress =
      typeof body.detailAddress === 'string'
        ? body.detailAddress.trim()
        : '';

    const note =
      typeof body.note === 'string'
        ? body.note.trim()
        : '';

    const isDefault = body.isDefault === true;

    if (
      !recipientName ||
      !phone ||
      !province ||
      !district ||
      !ward ||
      !detailAddress
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Vui lòng nhập đầy đủ thông tin địa chỉ.',
        },
        { status: 400 }
      );
    }

    if (!/^0\d{9}$/.test(phone)) {
      return NextResponse.json(
        {
          success: false,
          message: 'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.',
        },
        { status: 400 }
      );
    }

    if (
      recipientName.length > 150 ||
      phone.length > 20 ||
      province.length > 100 ||
      district.length > 100 ||
      ward.length > 100 ||
      note.length > 500
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Một hoặc nhiều thông tin vượt quá độ dài cho phép.',
        },
        { status: 400 }
      );
    }

    // Nếu địa chỉ mới là mặc định, bỏ mặc định của địa chỉ cũ
    if (isDefault) {
      const { error: resetError } = await supabaseAdmin
        .from('customer_addresses')
        .update({ is_default: false })
        .eq('user_id', customer.id);

      if (resetError) throw resetError;
    }

    const { data, error } = await supabaseAdmin
      .from('customer_addresses')
      .insert({
        user_id: customer.id,
        recipient_name: recipientName,
        phone,
        province,
        district,
        ward,
        detail_address: detailAddress,
        note: note || null,
        is_default: isDefault,
      })
      .select('*')
      .single();

    if (error) throw error;

    return NextResponse.json(
      {
        success: true,
        message: 'Thêm địa chỉ nhận quà thành công.',
        address: mapAddress(data),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST customer address error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể thêm địa chỉ nhận quà.',
      },
      { status: 500 }
    );
  }
}
