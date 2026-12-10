
import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';

import { supabaseAdmin } from '../../../lib/supabase';
import {
  getOrCreateCart,
  getCartSummary,
  clearCart,
} from '../../../lib/cart-store';

import { calculateCartTotals } from '../../../domain/pricing';
import type {
  CartItem,
  Order,
  OrderItemSummary,
} from '../../../domain/types';

import { getCustomerSession } from '../../../lib/customer-session';

export const runtime = 'nodejs';

const VALID_PAYMENT_METHODS = [
  'vietqr',
  'cod',
  'b2b-contract',
] as const;

type PaymentMethod = (typeof VALID_PAYMENT_METHODS)[number];

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Đã xảy ra lỗi khi tạo đơn hàng.';
}

// ============================================
// ORDERS API - GET ORDERS
// ============================================

export async function GET() {
  try {
    // 1. Kiểm tra đăng nhập
    const session = await getCustomerSession();

    if (!session) {
      return NextResponse.json(
        {
          success: false,
          message: 'Vui lòng đăng nhập để xem lịch sử đơn hàng.',
        },
        { status: 401 }
      );
    }

    // 2. Kiểm tra tài khoản còn hoạt động
    const { data: customer, error: customerError } =
      await supabaseAdmin
        .from('users')
        .select('id, status')
        .eq('id', session.customerId)
        .maybeSingle();

    if (customerError) throw customerError;

    if (!customer || customer.status !== 'active') {
      return NextResponse.json(
        {
          success: false,
          message: 'Tài khoản không hợp lệ hoặc đã bị khóa.',
        },
        { status: 401 }
      );
    }

    // 3. Lấy đơn hàng của chính khách hàng
    const { data: orders, error: ordersError } =
      await supabaseAdmin
        .from('orders')
        .select('*')
        .eq('user_id', customer.id)
        .order('created_at', { ascending: false });

    if (ordersError) throw ordersError;

    const orderRows = orders ?? [];

    // Không có đơn hàng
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

    // 4. Lấy chi tiết sản phẩm của các đơn hàng
    const orderIds = orderRows.map((order) => order.id);

    const { data: orderItems, error: itemsError } =
      await supabaseAdmin
        .from('order_items')
        .select('*')
        .in('order_id', orderIds);

    if (itemsError) throw itemsError;

    // 5. Lấy slug sản phẩm để tương thích frontend cũ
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

    // 6. Nhóm sản phẩm theo đơn hàng
    const itemsByOrder = new Map<string, OrderItemSummary[]>();

    for (const item of orderItems ?? []) {
      const currentItems = itemsByOrder.get(item.order_id) ?? [];

      currentItems.push({
        productId:
          productMap.get(item.product_id) ?? item.product_id,
        title: item.product_name_snapshot,
        subtitle: item.variant_label_snapshot || item.sku_snapshot || '',
        quantity: item.quantity,
        unitPrice: Number(item.unit_price),
        totalPrice: Number(item.subtotal),
        imageUrl: item.image_url_snapshot || '',
      });

      itemsByOrder.set(item.order_id, currentItems);
    }

    // 7. Chuyển trạng thái thành nội dung hiển thị
    const statusTextMap: Record<string, string> = {
      packaging: 'Đang chuẩn bị hàng',
      shipping: 'Đang giao hàng',
      delivered: 'Đã giao hàng',
      cancelled: 'Đã hủy',
    };

    // 8. Chuyển dữ liệu database sang Order
    const formattedOrders: Order[] = orderRows.map((order) => ({
      id: order.id,
      orderCode: order.order_code,
      createdAt: order.created_at,

      status: order.status as Order['status'],
      statusText:
        statusTextMap[order.status] ?? 'Đang xử lý',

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

      paymentMethod: order.payment_method as Order['paymentMethod'],

      signedProtocolDate: order.signed_protocol_date || undefined,
    }));

    return NextResponse.json({
      success: true,
      message: 'Lấy danh sách đơn hàng thành công.',
      data: {
        total: formattedOrders.length,
        orders: formattedOrders,
      },
    });
  } catch (error) {
    console.error('GET orders error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể tải danh sách đơn hàng.',
      },
      { status: 500 }
    );
  }
}


export async function POST(request: NextRequest) {
  let createdOrderId: string | null = null;

  try {
    const body = await request.json();

    const {
      sessionId,
      recipientName,
      phone,
      email,
      city,
      district,
      address,
      deliveryTime,
      paymentMethod,
      requireVat,
      companyName,
      taxCode,
      companyAddress,
      invoiceEmail,
      giftCard,
      laserLogo,
      customNotes,
      couponCode,
    } = body;

    // 1. Xác thực khách hàng
    const customerSession = await getCustomerSession();

    if (!customerSession && !sessionId) {
      return NextResponse.json(
        {
          success: false,
          message: 'Phiên giỏ hàng không hợp lệ.',
        },
        { status: 400 }
      );
    }

    if (
      !recipientName?.trim() ||
      !phone?.trim() ||
      !city?.trim() ||
      !district?.trim() ||
      !address?.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Vui lòng nhập đầy đủ thông tin người nhận và địa chỉ.',
        },
        { status: 400 }
      );
    }

    if (!VALID_PAYMENT_METHODS.includes(paymentMethod)) {
      return NextResponse.json(
        {
          success: false,
          message: 'Phương thức thanh toán không hợp lệ.',
        },
        { status: 400 }
      );
    }

    if (
      requireVat &&
      (!companyName?.trim() ||
        !taxCode?.trim() ||
        !companyAddress?.trim() ||
        !invoiceEmail?.trim())
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Vui lòng nhập đầy đủ thông tin xuất hóa đơn VAT.',
        },
        { status: 400 }
      );
    }

    // 2. Lấy giỏ hàng từ Supabase
    const cart = await getOrCreateCart(
      sessionId,
      customerSession?.customerId ?? null
    );

    const cartSummary = await getCartSummary(cart);

    if (!cartSummary.items.length) {
      return NextResponse.json(
        {
          success: false,
          message: 'Giỏ hàng đang trống.',
        },
        { status: 400 }
      );
    }

    // 3. Tính lại giá ở server, không tin tổng tiền từ client
    const cartItems: CartItem[] = cartSummary.items;

    const normalizedCoupon = ['TET2027', 'B2BVIP'].includes(
      String(couponCode ?? '').trim().toUpperCase()
    )
      ? String(couponCode).trim().toUpperCase()
      : undefined;

    const totals = calculateCartTotals(
      cartItems,
      normalizedCoupon
    );

    // 4. Tra cứu UUID sản phẩm và SKU
    const productSlugs = [
      ...new Set(cartItems.map((item) => item.productId)),
    ];

    const { data: products, error: productsError } =
      await supabaseAdmin
        .from('products')
        .select('id, slug, name, main_image_url')
        .in('slug', productSlugs);

    if (productsError) throw productsError;

    const productMap = new Map(
      (products ?? []).map((product) => [product.slug, product])
    );

    const orderItemRows = [];

    for (const item of cartItems) {
      const product = productMap.get(item.productId);

      if (!product) {
        throw new Error(
          `Không tìm thấy sản phẩm ${item.productId}.`
        );
      }

      const skuCode = item.selectedVariant;

      if (!skuCode) {
        throw new Error(
          `Sản phẩm ${product.name} chưa có mã SKU được chọn.`
        );
      }

      const { data: sku, error: skuError } =
        await supabaseAdmin
          .from('product_skus')
          .select('id, sku, variant_name, variant_label, stock, is_active')
          .eq('product_id', product.id)
          .eq('sku', skuCode)
          .eq('is_active', true)
          .maybeSingle();

      if (skuError) throw skuError;

      if (!sku) {
        throw new Error(
          `Không tìm thấy phiên bản ${skuCode} của sản phẩm ${product.name}.`
        );
      }

      if (sku.stock < item.quantity) {
        throw new Error(
          `Sản phẩm ${product.name} không đủ số lượng tồn kho.`
        );
      }

      const variantLabel =
        item.selectedVariantLabel ||
        sku.variant_label ||
        sku.variant_name ||
        sku.sku;

      orderItemRows.push({
        product_id: product.id,
        product_sku_id: sku.id,
        product_name_snapshot: product.name,
        sku_snapshot: sku.sku,
        variant_label_snapshot: variantLabel,
        image_url_snapshot: product.main_image_url,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        subtotal: item.unitPrice * item.quantity,
      });
    }

    // 5. Chuẩn bị thông tin đơn hàng
    const orderId = randomUUID();
    const year = new Date().getFullYear();
    const orderCode = `EG-${year}-${orderId
      .replace(/-/g, '')
      .slice(0, 8)
      .toUpperCase()}`;

    const shippingAddress = [
      address.trim(),
      district.trim(),
      city.trim(),
    ].join(', ');

    const totalAmount = totals.subtotal + totals.shippingFee;
    const finalAmount =
      totalAmount - totals.discountAmount + totals.vatAmount;

    const orderRow = {
      id: orderId,
      order_code: orderCode,
      user_id: customerSession?.customerId ?? null,

      guest_name: customerSession
        ? null
        : recipientName.trim(),
      guest_email: customerSession
        ? null
        : email?.trim() || null,
      guest_phone: customerSession
        ? null
        : phone.trim(),

      recipient_name: recipientName.trim(),
      recipient_phone: phone.trim(),
      recipient_email: email?.trim() || null,

      shipping_address: shippingAddress,
      delivery_city: city.trim(),
      delivery_district: district.trim(),
      estimated_delivery: deliveryTime || null,
      shipping_note: customNotes?.trim() || null,

      subtotal_amount: totals.subtotal,
      total_boxes: totals.totalBoxes,
      shipping_fee: totals.shippingFee,
      total_amount: totalAmount,

      discount_percentage: totals.discountPercentage,
      discount_amount: totals.discountAmount,

      vat_invoice: Boolean(requireVat),
      vat_rate: totals.vatRate * 100,
      vat_amount: totals.vatAmount,

      final_amount: finalAmount,

      invoice_company_name: requireVat
        ? companyName.trim()
        : null,
      invoice_tax_code: requireVat
        ? taxCode.trim()
        : null,
      invoice_company_address: requireVat
        ? companyAddress.trim()
        : null,
      invoice_email: requireVat
        ? invoiceEmail.trim()
        : null,

      status: 'packaging',
      shipping_status: 'pending',
      payment_method: paymentMethod as PaymentMethod,

      gift_card_requested: Boolean(giftCard),
      laser_logo_requested: Boolean(laserLogo),
      custom_notes: customNotes?.trim() || null,

      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // 6. Lưu đơn hàng
    const { error: orderError } = await supabaseAdmin
      .from('orders')
      .insert(orderRow);

    if (orderError) throw orderError;

    createdOrderId = orderId;

    // 7. Lưu chi tiết đơn hàng
    const rowsWithOrderId = orderItemRows.map((item) => ({
      ...item,
      order_id: orderId,
    }));

    const { error: itemsError } = await supabaseAdmin
      .from('order_items')
      .insert(rowsWithOrderId);

    if (itemsError) throw itemsError;

    // 8. Xóa giỏ hàng sau khi lưu đơn thành công
    await clearCart(cart);

    // 9. Trả dữ liệu tương thích frontend cũ
    const orderItems: OrderItemSummary[] = cartItems.map((item) => ({
      productId: item.productId,
      title: item.product.name,
      subtitle: item.selectedVariantLabel,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.unitPrice * item.quantity,
      imageUrl: item.product.imageUrl || '',
    }));

    const order: Order = {
      id: orderId,
      orderCode,
      createdAt: orderRow.created_at,
      status: 'packaging',
      statusText: 'Đang chuẩn bị hàng',
      recipientName: recipientName.trim(),
      phone: phone.trim(),
      email: email?.trim() || '',
      shippingAddress,
      deliveryCity: city.trim(),
      estimatedDelivery: deliveryTime || '',
      items: orderItems,
      totalBoxes: totals.totalBoxes,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      discountPercentage: totals.discountPercentage,
      vatAmount: totals.vatAmount,
      grandTotal: finalAmount,
      hasVatInvoice: Boolean(requireVat),
      companyName: requireVat ? companyName.trim() : undefined,
      taxCode: requireVat ? taxCode.trim() : undefined,
      companyAddress: requireVat
        ? companyAddress.trim()
        : undefined,
      invoiceEmail: requireVat
        ? invoiceEmail.trim()
        : undefined,
      laserLogoRequested: Boolean(laserLogo),
      giftCardRequested: Boolean(giftCard),
      paymentMethod: paymentMethod as PaymentMethod,
    };

    return NextResponse.json({
      success: true,
      message: 'Đặt hàng thành công.',
      data: order,
    });
  } catch (error) {
    console.error('Create order error:', error);

    // Nếu đã tạo đơn nhưng lưu chi tiết thất bại,
    // xóa đơn để tránh đơn hàng thiếu sản phẩm.
    if (createdOrderId) {
      await supabaseAdmin
        .from('order_items')
        .delete()
        .eq('order_id', createdOrderId);

      await supabaseAdmin
        .from('orders')
        .delete()
        .eq('id', createdOrderId);
    }

    return NextResponse.json(
      {
        success: false,
        message: getErrorMessage(error),
      },
      { status: 400 }
    );
  }
}
