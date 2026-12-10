
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

import {
  getProductById,
  updateProduct,
  deleteProduct,
} from '../../../../lib/product-store';

import { verifyAdminSession } from '../../../../lib/admin-auth';
import type { Product } from '../../../../domain/types';

export const runtime = 'nodejs';

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function isAdmin(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get('elegift_admin_session')?.value;

  return Boolean(verifyAdminSession(token));
}

// GET: LẤY CHI TIẾT SẢN PHẨM
export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const product = await getProductById(id);

    if (!product) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy sản phẩm.',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: product,
    });
  } catch (error) {
    console.error('GET /api/products/[id] error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể lấy thông tin sản phẩm.',
      },
      { status: 500 }
    );
  }
}

// PUT: CẬP NHẬT SẢN PHẨM (CHỈ ADMIN)
export async function PUT(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json(
        {
          success: false,
          message: 'Bạn không có quyền thực hiện thao tác này.',
        },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body: unknown = await request.json();

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: 'Dữ liệu cập nhật không hợp lệ.' },
        { status: 400 }
      );
    }

    const updates = body as Partial<Product>;

    if (
      updates.price !== undefined &&
      (typeof updates.price !== 'number' ||
        !Number.isFinite(updates.price) ||
        updates.price < 0)
    ) {
      return NextResponse.json(
        { success: false, message: 'Giá sản phẩm không hợp lệ.' },
        { status: 400 }
      );
    }

    if (
      updates.stockCount !== undefined &&
      (typeof updates.stockCount !== 'number' ||
        !Number.isFinite(updates.stockCount) ||
        updates.stockCount < 0)
    ) {
      return NextResponse.json(
        { success: false, message: 'Số lượng tồn kho không hợp lệ.' },
        { status: 400 }
      );
    }

    const updated = await updateProduct(id, updates);

    if (!updated) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy sản phẩm.',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Cập nhật sản phẩm thành công.',
      data: updated,
    });
  } catch (error) {
    console.error('PUT /api/products/[id] error:', error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : 'Không thể cập nhật sản phẩm.',
      },
      { status: 400 }
    );
  }
}

// DELETE: NGỪNG KINH DOANH SẢN PHẨM (CHỈ ADMIN)
export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json(
        {
          success: false,
          message: 'Bạn không có quyền thực hiện thao tác này.',
        },
        { status: 401 }
      );
    }

    const { id } = await params;
    const deleted = await deleteProduct(id);

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy sản phẩm.',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Đã ngừng kinh doanh sản phẩm.',
    });
  } catch (error) {
    console.error('DELETE /api/products/[id] error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể ngừng kinh doanh sản phẩm.',
      },
      { status: 500 }
    );
  }
}
