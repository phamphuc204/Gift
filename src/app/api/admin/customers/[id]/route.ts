
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSession } from '../../../../../lib/admin-auth';
import { supabaseAdmin } from '../../../../../lib/supabase';

export const runtime = 'nodejs';

interface RouteContext {
  params: Promise<{ id: string }>;
}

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

async function checkAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get('elegift_admin_session')?.value;

  return Boolean(verifyAdminSession(token));
}

// ============================================
// GET: CHI TIẾT KHÁCH HÀNG
// ============================================

export async function GET(
  request: Request,
  { params }: RouteContext
) {
  try {
    if (!(await checkAdmin())) {
      return NextResponse.json(
        {
          success: false,
          message: 'Bạn không có quyền truy cập.',
        },
        { status: 401 }
      );
    }

    const { id } = await params;

    const { data: customer, error } = await supabaseAdmin
      .from('users')
      .select(CUSTOMER_COLUMNS)
      .eq('id', id)
      .in('role', ['personal', 'b2b'])
      .maybeSingle();

    if (error) {
      console.error('Get customer detail error:', error);
      throw new Error('Không thể truy vấn khách hàng.');
    }

    if (!customer) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy khách hàng.',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Lấy thông tin khách hàng thành công.',
      data: mapCustomer(customer),
    });
  } catch (error) {
    console.error('Admin Get Customer Detail Error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể lấy thông tin khách hàng.',
      },
      { status: 500 }
    );
  }
}

// ============================================
// PATCH: KHÓA / MỞ KHÓA TÀI KHOẢN
// ============================================

export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  try {
    if (!(await checkAdmin())) {
      return NextResponse.json(
        {
          success: false,
          message: 'Bạn không có quyền truy cập.',
        },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await request.json();
    const status = body.status;

    if (status !== 'active' && status !== 'locked') {
      return NextResponse.json(
        {
          success: false,
          message: 'Trạng thái tài khoản không hợp lệ.',
        },
        { status: 400 }
      );
    }

    const { data: customer, error } = await supabaseAdmin
      .from('users')
      .update({
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .in('role', ['personal', 'b2b'])
      .select(CUSTOMER_COLUMNS)
      .maybeSingle();

    if (error) {
      console.error('Update customer status error:', error);
      throw new Error('Không thể cập nhật trạng thái.');
    }

    if (!customer) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy khách hàng.',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        status === 'locked'
          ? 'Đã khóa tài khoản khách hàng.'
          : 'Đã mở khóa tài khoản khách hàng.',
      data: mapCustomer(customer),
    });
  } catch (error) {
    console.error('Admin Update Customer Status Error:', error);

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        {
          success: false,
          message: 'Dữ liệu JSON không hợp lệ.',
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể cập nhật trạng thái khách hàng.',
      },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE: XÓA TÀI KHOẢN
// ============================================

export async function DELETE(
  request: Request,
  { params }: RouteContext
) {
  try {
    if (!(await checkAdmin())) {
      return NextResponse.json(
        {
          success: false,
          message: 'Bạn không có quyền truy cập.',
        },
        { status: 401 }
      );
    }

    const { id } = await params;

    const { data: customer, error: findError } = await supabaseAdmin
      .from('users')
      .select('id, full_name, role')
      .eq('id', id)
      .in('role', ['personal', 'b2b'])
      .maybeSingle();

    if (findError) {
      console.error('Find customer before delete error:', findError);
      throw new Error('Không thể tìm khách hàng.');
    }

    if (!customer) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy khách hàng.',
        },
        { status: 404 }
      );
    }

    // Không xóa cứng vì đơn hàng có thể đang tham chiếu users.id.
    // Chuyển tài khoản sang trạng thái locked để giữ lịch sử.
    const { error: updateError } = await supabaseAdmin
      .from('users')
      .update({
        status: 'locked',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (updateError) {
      console.error('Lock customer error:', updateError);
      throw new Error('Không thể khóa tài khoản.');
    }

    return NextResponse.json({
      success: true,
      message: `Đã khóa tài khoản khách hàng "${customer.full_name || customer.id}". Dữ liệu và lịch sử đơn hàng được giữ lại.`,
    });
  } catch (error) {
    console.error('Admin Delete Customer Error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Có lỗi xảy ra khi xử lý tài khoản khách hàng.',
      },
      { status: 500 }
    );
  }
}
