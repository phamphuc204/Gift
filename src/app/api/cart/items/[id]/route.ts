
import { NextRequest, NextResponse } from 'next/server';

import {
  getOrCreateCart,
  getCartSummary,
  updateCartItemQuantity,
  removeCartItem,
} from '../../../../../lib/cart-store';

import { getCustomerSession } from '../../../../../lib/customer-session';

export const runtime = 'nodejs';

type RouteContext = {
  params: Promise<{ id: string }>;
};

// ============================================
// PATCH: CẬP NHẬT SỐ LƯỢNG
// ============================================

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const { sessionId, quantity } = body;

    const customerSession = await getCustomerSession();

    if (
      !customerSession &&
      (typeof sessionId !== 'string' || !sessionId.trim())
    ) {
      return NextResponse.json(
        { success: false, message: 'Thiếu sessionId.' },
        { status: 400 }
      );
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'Số lượng phải là số nguyên lớn hơn 0.',
        },
        { status: 400 }
      );
    }

    const cart = await getOrCreateCart(
      typeof sessionId === 'string' ? sessionId.trim() : null,
      customerSession?.customerId ?? null
    );

    const updated = await updateCartItemQuantity(
      cart,
      id,
      quantity
    );

    if (!updated) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy sản phẩm trong giỏ.',
        },
        { status: 404 }
      );
    }

    const summary = await getCartSummary(cart);

    return NextResponse.json({
      success: true,
      message: 'Đã cập nhật số lượng.',
      data: summary,
    });
  } catch (error) {
    console.error('PATCH /api/cart/items/[id]:', error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : 'Không thể cập nhật giỏ hàng.',
      },
      { status: 400 }
    );
  }
}

// ============================================
// DELETE: XÓA SẢN PHẨM KHỎI GIỎ
// ============================================

export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);

    const sessionId = searchParams.get('sessionId');
    const customerSession = await getCustomerSession();

    if (
      !customerSession &&
      (!sessionId || !sessionId.trim())
    ) {
      return NextResponse.json(
        { success: false, message: 'Thiếu sessionId.' },
        { status: 400 }
      );
    }

    const cart = await getOrCreateCart(
      sessionId?.trim() || null,
      customerSession?.customerId ?? null
    );

    const removed = await removeCartItem(cart, id);

    if (!removed) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy sản phẩm trong giỏ.',
        },
        { status: 404 }
      );
    }

    const summary = await getCartSummary(cart);

    return NextResponse.json({
      success: true,
      message: 'Đã xóa sản phẩm khỏi giỏ hàng.',
      data: summary,
    });
  } catch (error) {
    console.error('DELETE /api/cart/items/[id]:', error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : 'Không thể xóa sản phẩm.',
      },
      { status: 400 }
    );
  }
}
