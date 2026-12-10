import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSession } from '../../../../lib/admin-auth';
import { supabaseAdmin } from '../../../../lib/supabase';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    // Kiểm tra quyền Admin
    const cookieStore = await cookies();
    const token = cookieStore.get('elegift_admin_session')?.value;
    const admin = verifyAdminSession(token);

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          message: 'Bạn không có quyền truy cập.',
        },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);

    const search = searchParams.get('search')?.trim().toLowerCase();
    const role = searchParams.get('role');
    const status = searchParams.get('status');

    // Lấy khách hàng trực tiếp từ Supabase
    const { data, error } = await supabaseAdmin
      .from('users')
      .select(`
        id,
        username,
        email,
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
        accumulated_boxes,
        created_at,
        updated_at
      `)
      .in('role', ['personal', 'b2b'])
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase get customers error:', error);
      throw new Error('Không thể truy vấn danh sách khách hàng.');
    }

    const allCustomers = (data || []).map((customer) => ({
      id: customer.id,
      customerCode: customer.username,
      name: customer.full_name || '',
      email: customer.email,
      phone: customer.phone_number || '',
      role: customer.role,
      companyName: customer.company_name || '',
      taxCode: customer.tax_code || '',
      position: customer.position || '',
      address: customer.address || '',
      city: customer.city || '',
      tier: customer.tier || 'Gold',
      accumulatedBoxes: customer.accumulated_boxes ?? 0,
      status: customer.status,
      createdAt: customer.created_at,
      updatedAt: customer.updated_at,
    }));

    // Tìm kiếm
    let customers = allCustomers;

    if (search) {
      customers = customers.filter((customer) =>
        [
          customer.name,
          customer.email,
          customer.phone,
          customer.companyName,
          customer.taxCode,
          customer.customerCode,
        ].some((value) =>
          String(value || '').toLowerCase().includes(search)
        )
      );
    }

    // Lọc loại tài khoản
    if (role === 'b2b' || role === 'personal') {
      customers = customers.filter(
        (customer) => customer.role === role
      );
    }

    // Lọc trạng thái
    if (status === 'active' || status === 'locked') {
      customers = customers.filter(
        (customer) => customer.status === status
      );
    }

    // Thống kê trên toàn bộ khách hàng, không phụ thuộc bộ lọc
    const statistics = {
      totalCustomers: allCustomers.length,

      activeCustomers: allCustomers.filter(
        (customer) => customer.status === 'active'
      ).length,

      lockedCustomers: allCustomers.filter(
        (customer) => customer.status === 'locked'
      ).length,

      personalCustomers: allCustomers.filter(
        (customer) => customer.role === 'personal'
      ).length,

      businessCustomers: allCustomers.filter(
        (customer) => customer.role === 'b2b'
      ).length,
    };

    return NextResponse.json({
      success: true,
      message: 'Lấy danh sách khách hàng thành công.',
      data: {
        total: customers.length,
        statistics,
        customers,
      },
    });
  } catch (error) {
    console.error('Admin Get Customers Error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể lấy danh sách khách hàng.',
      },
      { status: 500 }
    );
  }
}