
import { NextRequest, NextResponse } from 'next/server';

import {
  getOrCreateCart,
  getCartSummary,
  addCartItem,
  clearCart,
} from '../../../lib/cart-store';

import { getCustomerSession } from '../../../lib/customer-session';

export const runtime = 'nodejs';

function errorResponse(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : 'Đã xảy ra lỗi khi xử lý giỏ hàng.';

  return NextResponse.json(
    {
      success: false,
      message,
    },
    { status: 400 }
  );
}

// ============================================
// GET: LẤY GIỎ HÀNG
// ============================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');

    const customerSession = await getCustomerSession();

    if (!customerSession && !sessionId?.trim()) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy phiên giỏ hàng.',
        },
        { status: 400 }
      );
    }

    const cart = await getOrCreateCart(
      sessionId?.trim() || null,
      customerSession?.customerId ?? null
    );

    const summary = await getCartSummary(cart);

    return NextResponse.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    console.error('[GET /api/cart]', error);
    return errorResponse(error);
  }
}

// ============================================
// POST: THÊM SẢN PHẨM VÀO GIỎ HÀNG
// ============================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const {
      sessionId,
      productId,
      productSkuId,
      quantity = 1,
    } = body;

    const customerSession = await getCustomerSession();

    if (!customerSession && (
      typeof sessionId !== 'string' || !sessionId.trim()
    )) {
      return NextResponse.json(
        {
          success: false,
          message: 'Phiên giỏ hàng không hợp lệ.',
        },
        { status: 400 }
      );
    }

    if (
      typeof productId !== 'string' ||
      !productId.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Sản phẩm không hợp lệ.',
        },
        { status: 400 }
      );
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'Số lượng sản phẩm không hợp lệ.',
        },
        { status: 400 }
      );
    }

    const cart = await getOrCreateCart(
      typeof sessionId === 'string' ? sessionId.trim() : null,
      customerSession?.customerId ?? null
    );

    await addCartItem(
      cart,
      productId.trim(),
      typeof productSkuId === 'string'
        ? productSkuId
        : undefined,
      quantity
    );

    const summary = await getCartSummary(cart);

    return NextResponse.json({
      success: true,
      message: 'Đã thêm sản phẩm vào giỏ hàng.',
      data: summary,
    });
  } catch (error) {
    console.error('[POST /api/cart]', error);
    return errorResponse(error);
  }
}

// ============================================
// DELETE: XÓA TOÀN BỘ GIỎ HÀNG
// ============================================

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');

    const customerSession = await getCustomerSession();

    if (!customerSession && !sessionId?.trim()) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy phiên giỏ hàng.',
        },
        { status: 400 }
      );
    }

    const cart = await getOrCreateCart(
      sessionId?.trim() || null,
      customerSession?.customerId ?? null
    );

    await clearCart(cart);

    const summary = await getCartSummary(cart);

    return NextResponse.json({
      success: true,
      message: 'Đã xóa giỏ hàng.',
      data: summary,
    });
  } catch (error) {
    console.error('[DELETE /api/cart]', error);
    return errorResponse(error);
  }
}
