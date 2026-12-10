
import { NextRequest, NextResponse } from 'next/server';
import { getCustomerSession } from '../../../../../lib/customer-session';
import { supabaseAdmin } from '../../../../../lib/supabase';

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

// PATCH: Cập nhật địa chỉ hoặc đặt làm mặc định
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ addressId: string }> }
) {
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

    const { addressId } = await params;

    // Luôn kiểm tra địa chỉ thuộc về khách hàng đang đăng nhập
    const { data: existingAddress, error: findError } = await supabaseAdmin
      .from('customer_addresses')
      .select('*')
      .eq('id', addressId)
      .eq('user_id', customer.id)
      .maybeSingle();

    if (findError) throw findError;

    if (!existingAddress) {
      return NextResponse.json(
        { success: false, message: 'Không tìm thấy địa chỉ.' },
        { status: 404 }
      );
    }

    const body = await request.json();

    // Đặt địa chỉ làm mặc định
    if (body.action === 'set-default') {
      const { error: resetError } = await supabaseAdmin
        .from('customer_addresses')
        .update({ is_default: false })
        .eq('user_id', customer.id);

      if (resetError) throw resetError;

      const { data, error } = await supabaseAdmin
        .from('customer_addresses')
        .update({ is_default: true })
        .eq('id', addressId)
        .eq('user_id', customer.id)
        .select('*')
        .single();

      if (error) throw error;

      return NextResponse.json({
        success: true,
        message: 'Đã đặt địa chỉ mặc định.',
        address: mapAddress(data),
      });
    }

    const updates: Record<string, unknown> = {};

    const stringFields = [
      'recipientName',
      'phone',
      'province',
      'district',
      'ward',
      'detailAddress',
      'note',
    ] as const;

    for (const field of stringFields) {
      if (body[field] !== undefined) {
        if (typeof body[field] !== 'string') {
          return NextResponse.json(
            { success: false, message: 'Dữ liệu địa chỉ không hợp lệ.' },
            { status: 400 }
          );
        }

        updates[field] = body[field].trim();
      }
    }

    if (body.isDefault !== undefined) {
      if (typeof body.isDefault !== 'boolean') {
        return NextResponse.json(
          { success: false, message: 'Trạng thái mặc định không hợp lệ.' },
          { status: 400 }
        );
      }

      updates.isDefault = body.isDefault;
    }

    const merged = {
      recipientName: updates.recipientName ?? existingAddress.recipient_name,
      phone: updates.phone ?? existingAddress.phone,
      province: updates.province ?? existingAddress.province,
      district: updates.district ?? existingAddress.district ?? '',
      ward: updates.ward ?? existingAddress.ward ?? '',
      detailAddress: updates.detailAddress ?? existingAddress.detail_address,
      note: updates.note ?? existingAddress.note ?? '',
      isDefault: updates.isDefault ?? existingAddress.is_default,
    };

    if (
      !merged.recipientName ||
      !merged.phone ||
      !merged.province ||
      !merged.district ||
      !merged.ward ||
      !merged.detailAddress
    ) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng nhập đầy đủ thông tin địa chỉ.' },
        { status: 400 }
      );
    }

    if (!/^0\d{9}$/.test(String(merged.phone))) {
      return NextResponse.json(
        {
          success: false,
          message: 'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.',
        },
        { status: 400 }
      );
    }

    if (
      String(merged.recipientName).length > 150 ||
      String(merged.phone).length > 20 ||
      String(merged.province).length > 100 ||
      String(merged.district).length > 100 ||
      String(merged.ward).length > 100 ||
      String(merged.note).length > 500
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Thông tin địa chỉ vượt quá độ dài cho phép.',
        },
        { status: 400 }
      );
    }

    // Đổi sang tên cột database
    const dbUpdates: Record<string, unknown> = {};

    if (updates.recipientName !== undefined) {
      dbUpdates.recipient_name = updates.recipientName;
    }

    if (updates.phone !== undefined) {
      dbUpdates.phone = updates.phone;
    }

    if (updates.province !== undefined) {
      dbUpdates.province = updates.province;
    }

    if (updates.district !== undefined) {
      dbUpdates.district = updates.district || null;
    }

    if (updates.ward !== undefined) {
      dbUpdates.ward = updates.ward || null;
    }

    if (updates.detailAddress !== undefined) {
      dbUpdates.detail_address = updates.detailAddress;
    }

    if (updates.note !== undefined) {
      dbUpdates.note = updates.note || null;
    }

    // Nếu đặt làm mặc định, bỏ mặc định của các địa chỉ khác trước
    if (updates.isDefault === true) {
      const { error: resetError } = await supabaseAdmin
        .from('customer_addresses')
        .update({ is_default: false })
        .eq('user_id', customer.id);

      if (resetError) throw resetError;
    }

    if (updates.isDefault !== undefined) {
      dbUpdates.is_default = updates.isDefault;
    }

    if (Object.keys(dbUpdates).length === 0) {
      return NextResponse.json(
        { success: false, message: 'Không có thông tin nào cần cập nhật.' },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from('customer_addresses')
      .update(dbUpdates)
      .eq('id', addressId)
      .eq('user_id', customer.id)
      .select('*')
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      message: 'Cập nhật địa chỉ thành công.',
      address: mapAddress(data),
    });
  } catch (error) {
    console.error('PATCH customer address error:', error);

    return NextResponse.json(
      { success: false, message: 'Không thể cập nhật địa chỉ.' },
      { status: 500 }
    );
  }
}

// DELETE: Xóa địa chỉ
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ addressId: string }> }
) {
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

    const { addressId } = await params;

    const { data, error } = await supabaseAdmin
      .from('customer_addresses')
      .delete()
      .eq('id', addressId)
      .eq('user_id', customer.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return NextResponse.json(
        { success: false, message: 'Không tìm thấy địa chỉ.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Xóa địa chỉ thành công.',
    });
  } catch (error) {
    console.error('DELETE customer address error:', error);

    return NextResponse.json(
      { success: false, message: 'Không thể xóa địa chỉ.' },
      { status: 500 }
    );
  }
}
