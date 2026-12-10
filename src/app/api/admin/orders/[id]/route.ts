
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSession } from '../../../../../lib/admin-auth';
import { supabaseAdmin } from '../../../../../lib/supabase';
import type { Order, OrderItemSummary } from '../../../../../domain/types';

export const runtime = 'nodejs';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const VALID_STATUSES = [
  'packaging',
  'shipping',
  'delivered',
  'cancelled',
] as const;

type OrderStatusValue = (typeof VALID_STATUSES)[number];

async function checkAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get('elegift_admin_session')?.value;

  return verifyAdminSession(token);
}

// Lấy đơn hàng và chi tiết sản phẩm
async function getOrderById(id: string): Promise<Order | null> {
  const { data: order, error: orderError } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (orderError) throw orderError;
  if (!order) return null;

  const { data: items, error: itemsError } = await supabaseAdmin
    .from('order_items')
    .select('*')
    .eq('order_id', id);

  if (itemsError) throw itemsError;

  const productIds = [
    ...new Set(
      (items ?? [])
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

  const orderItems: OrderItemSummary[] = (items ?? []).map((item) => ({
    productId:
      productMap.get(item.product_id) ?? item.product_id,
    title: item.product_name_snapshot,
    subtitle: item.variant_label_snapshot || item.sku_snapshot || '',
    quantity: item.quantity,
    unitPrice: Number(item.unit_price),
    totalPrice: Number(item.subtotal),
    imageUrl: item.image_url_snapshot || '',
  }));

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

    items: orderItems,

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

// GET: Xem chi tiết đơn hàng
export async function GET(
  _request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await checkAdmin();

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          message: 'Bạn không có quyền truy cập.',
        },
        { status: 401 }
      );
    }

    const { id } = await params;
    const order = await getOrderById(id);

    if (!order) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy đơn hàng.',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Lấy chi tiết đơn hàng thành công.',
      data: order,
    });
  } catch (error) {
    console.error('Admin Get Order Error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể lấy chi tiết đơn hàng.',
      },
      { status: 500 }
    );
  }
}

// PATCH: Cập nhật trạng thái đơn hàng
export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await checkAdmin();

    if (!admin) {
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

    const status = body.status as OrderStatusValue;

    if (!VALID_STATUSES.includes(status)) {
      return NextResponse.json(
        {
          success: false,
          message: 'Trạng thái đơn hàng không hợp lệ.',
        },
        { status: 400 }
      );
    }

    // Kiểm tra đơn hàng tồn tại
    const { data: existingOrder, error: findError } =
      await supabaseAdmin
        .from('orders')
        .select('id')
        .eq('id', id)
        .maybeSingle();

    if (findError) throw findError;

    if (!existingOrder) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy đơn hàng.',
        },
        { status: 404 }
      );
    }

    // Cập nhật trạng thái trong Supabase
    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (updateError) throw updateError;

    // Lấy lại đơn hàng đầy đủ sau khi cập nhật
    const updatedOrder = await getOrderById(id);

    if (!updatedOrder) {
      throw new Error('Không thể lấy đơn hàng sau khi cập nhật.');
    }

    return NextResponse.json({
      success: true,
      message: 'Cập nhật trạng thái đơn hàng thành công.',
      data: updatedOrder,
    });
  } catch (error) {
    console.error('Admin Update Order Error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể cập nhật trạng thái đơn hàng.',
      },
      { status: 500 }
    );
  }
}
