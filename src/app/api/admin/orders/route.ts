
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSession } from '../../../../lib/admin-auth';
import { supabaseAdmin } from '../../../../lib/supabase';
import type { Order, OrderItemSummary } from '../../../../domain/types';

export const runtime = 'nodejs';

function mapOrder(
  order: any,
  itemsByOrder: Map<string, OrderItemSummary[]>,
  productMap: Map<string, string>
): Order {
  const statusTexts: Record<string, string> = {
    packaging: 'Đang chuẩn bị hàng',
    shipping: 'Đang giao hàng',
    delivered: 'Đã giao hàng',
    cancelled: 'Đã hủy',
  };

  return {
    id: order.id,
    orderCode: order.order_code,
    createdAt: order.created_at,
    status: order.status,
    statusText: statusTexts[order.status] ?? 'Đang xử lý',

    recipientName: order.recipient_name,
    phone: order.recipient_phone,
    email: order.recipient_email || order.guest_email || '',

    shippingAddress: order.shipping_address,
    deliveryCity: order.delivery_city || '',
    estimatedDelivery: order.estimated_delivery || '',

    items: itemsByOrder.get(order.id) ?? [],

    totalBoxes: Number(order.total_boxes),
    subtotal: Number(order.subtotal_amount),
    discountAmount: Number(order.discount_amount),
    discountPercentage: Number(order.discount_percentage),
    vatAmount: Number(order.vat_amount),
    grandTotal: Number(order.final_amount),

    hasVatInvoice: Boolean(order.vat_invoice),
    companyName: order.invoice_company_name || undefined,
    taxCode: order.invoice_tax_code || undefined,
    companyAddress: order.invoice_company_address || undefined,
    invoiceEmail: order.invoice_email || undefined,

    laserLogoRequested: Boolean(order.laser_logo_requested),
    giftCardRequested: Boolean(order.gift_card_requested),
    paymentMethod: order.payment_method,

    signedProtocolDate: order.signed_protocol_date || undefined,
  };
}

export async function GET() {
  try {
    // 1. Xác thực Admin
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

    // 2. Lấy tất cả đơn hàng
    const { data: orders, error: ordersError } =
      await supabaseAdmin
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });

    if (ordersError) throw ordersError;

    const orderRows = orders ?? [];

    if (orderRows.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'Lấy danh sách đơn hàng thành công.',
        data: {
          total: 0,
          orders: [],
        },
      });
    }

    // 3. Lấy chi tiết sản phẩm
    const orderIds = orderRows.map((order) => order.id);

    const { data: orderItems, error: itemsError } =
      await supabaseAdmin
        .from('order_items')
        .select('*')
        .in('order_id', orderIds);

    if (itemsError) throw itemsError;

    // 4. Lấy slug sản phẩm
    const productIds = [
      ...new Set(
        (orderItems ?? [])
          .map((item) => item.product_id)
          .filter(Boolean)
      ),
    ];

    const productMap = new Map<string, string>();

    if (productIds.length > 0) {
      const { data: products, error: productsError } =
        await supabaseAdmin
          .from('products')
          .select('id, slug')
          .in('id', productIds);

      if (productsError) throw productsError;

      for (const product of products ?? []) {
        productMap.set(product.id, product.slug);
      }
    }

    // 5. Nhóm sản phẩm theo đơn hàng
    const itemsByOrder = new Map<string, OrderItemSummary[]>();

    for (const item of orderItems ?? []) {
      const currentItems = itemsByOrder.get(item.order_id) ?? [];

      currentItems.push({
        productId:
          productMap.get(item.product_id) ?? item.product_id,
        title: item.product_name_snapshot,
        subtitle:
          item.variant_label_snapshot || item.sku_snapshot || '',
        quantity: item.quantity,
        unitPrice: Number(item.unit_price),
        totalPrice: Number(item.subtotal),
        imageUrl: item.image_url_snapshot || '',
      });

      itemsByOrder.set(item.order_id, currentItems);
    }

    // 6. Chuyển dữ liệu sang cấu trúc frontend
    const formattedOrders = orderRows.map((order) =>
      mapOrder(order, itemsByOrder, productMap)
    );

    return NextResponse.json({
      success: true,
      message: 'Lấy danh sách đơn hàng thành công.',
      data: {
        total: formattedOrders.length,
        orders: formattedOrders,
      },
    });
  } catch (error) {
    console.error('Admin Get Orders Error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể lấy danh sách đơn hàng.',
      },
      { status: 500 }
    );
  }
}
