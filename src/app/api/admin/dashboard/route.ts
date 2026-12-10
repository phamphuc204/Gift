
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSession } from '../../../../lib/admin-auth';
import { supabaseAdmin } from '../../../../lib/supabase';

export const runtime = 'nodejs';

const STATUS_TEXT: Record<string, string> = {
  packaging: 'Đang chuẩn bị hàng',
  shipping: 'Đang giao hàng',
  delivered: 'Đã giao hàng',
  cancelled: 'Đã hủy',
};

export async function GET() {
  try {
    // 1. Kiểm tra quyền Admin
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

    // 2. Lấy dữ liệu thống kê đơn hàng
    const [
      { data: allOrders, error: ordersError },
      { count: totalProducts, error: productsError },
      { data: recentOrders, error: recentError },
    ] = await Promise.all([
      supabaseAdmin
        .from('orders')
        .select('status, final_amount'),

      supabaseAdmin
        .from('products')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true),

      supabaseAdmin
        .from('orders')
        .select(`
          id,
          order_code,
          recipient_name,
          recipient_phone,
          created_at,
          final_amount,
          status
        `)
        .order('created_at', { ascending: false })
        .limit(5),
    ]);

    if (ordersError) throw ordersError;
    if (productsError) throw productsError;
    if (recentError) throw recentError;

    const orders = allOrders ?? [];

    // 3. Tính tổng số đơn hàng
    const totalOrders = orders.length;

    // 4. Tính doanh thu
    // Không tính các đơn đã hủy
    const totalRevenue = orders.reduce((total, order) => {
      if (order.status === 'cancelled') {
        return total;
      }

      return total + Number(order.final_amount || 0);
    }, 0);

    // 5. Đếm đơn hàng đang chờ xử lý
    const pendingOrders = orders.filter(
      (order) => order.status === 'packaging'
    ).length;

    // 6. Định dạng 5 đơn hàng gần nhất
    const formattedRecentOrders = (recentOrders ?? []).map(
      (order) => ({
        id: order.id,
        orderCode: order.order_code,
        recipientName: order.recipient_name,
        phone: order.recipient_phone,
        createdAt: order.created_at,
        grandTotal: Number(order.final_amount || 0),
        status: order.status,
        statusText:
          STATUS_TEXT[order.status] ?? 'Đang xử lý',
      })
    );

    // 7. Trả dữ liệu cho Dashboard
    return NextResponse.json({
      success: true,
      message: 'Lấy dữ liệu Dashboard thành công.',
      data: {
        statistics: {
          totalOrders,
          totalRevenue,
          pendingOrders,
          totalProducts: totalProducts ?? 0,
        },
        recentOrders: formattedRecentOrders,
      },
    });
  } catch (error) {
    console.error('Admin Dashboard Error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể tải dữ liệu Dashboard.',
      },
      { status: 500 }
    );
  }
}
