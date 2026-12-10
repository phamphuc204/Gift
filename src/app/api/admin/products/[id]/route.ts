import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSession } from '../../../../../lib/admin-auth';
import {
  getProductById,
  updateProduct,
  deleteProduct,
} from '../../../../../lib/product-store';

export const runtime = 'nodejs';

type RouteContext = {
  params: Promise<{ id: string }>;
};

const VALID_CATEGORIES = [
  'son-mai',
  'ruong-go',
  'yen-sam',
  'ruou-vang',
  'truyen-thong',
];

export async function PUT(
  request: Request,
  { params }: RouteContext
) {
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

    // 2. Lấy ID sản phẩm
    const { id } = await params;

    const existingProduct = await getProductById(id);

    if (!existingProduct) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy sản phẩm.',
        },
        { status: 404 }
      );
    }

    // 3. Đọc dữ liệu cập nhật
    const body = await request.json();

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Dữ liệu cập nhật không hợp lệ.',
        },
        { status: 400 }
      );
    }

    // Không cho phép thay đổi ID
    if (body.id !== undefined && body.id !== id) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không được thay đổi ID sản phẩm.',
        },
        { status: 400 }
      );
    }

    // 4. Kiểm tra SKU
    if (
      body.sku !== undefined &&
      (typeof body.sku !== 'string' || !body.sku.trim())
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Mã SKU không hợp lệ.',
        },
        { status: 400 }
      );
    }

    // 5. Kiểm tra tên sản phẩm
    if (
      body.name !== undefined &&
      (typeof body.name !== 'string' || !body.name.trim())
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Tên sản phẩm không hợp lệ.',
        },
        { status: 400 }
      );
    }

    // 6. Kiểm tra giá
    if (
      body.price !== undefined &&
      (
        typeof body.price !== 'number' ||
        !Number.isFinite(body.price) ||
        body.price < 0
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Giá sản phẩm không hợp lệ.',
        },
        { status: 400 }
      );
    }

    if (
      body.originalPrice !== undefined &&
      body.originalPrice !== null &&
      (
        typeof body.originalPrice !== 'number' ||
        !Number.isFinite(body.originalPrice) ||
        body.originalPrice < 0
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Giá gốc không hợp lệ.',
        },
        { status: 400 }
      );
    }

    // 7. Kiểm tra danh mục
    if (
      body.category !== undefined &&
      !VALID_CATEGORIES.includes(body.category)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Danh mục sản phẩm không hợp lệ.',
        },
        { status: 400 }
      );
    }

    // 8. Kiểm tra tồn kho
    if (
      body.stockCount !== undefined &&
      (
        typeof body.stockCount !== 'number' ||
        !Number.isInteger(body.stockCount) ||
        body.stockCount < 0
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Số lượng tồn kho không hợp lệ.',
        },
        { status: 400 }
      );
    }

    if (
      body.inStock !== undefined &&
      typeof body.inStock !== 'boolean'
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Trạng thái tồn kho không hợp lệ.',
        },
        { status: 400 }
      );
    }

    // 9. Chỉ cho phép cập nhật các trường thuộc Product
    const allowedFields = [
      'sku',
      'name',
      'subtitle',
      'category',
      'categoryLabel',
      'price',
      'originalPrice',
      'badge',
      'badgeType',
      'rating',
      'reviewsCount',
      'inStock',
      'stockCount',
      'imageUrl',
      'gallery',
      'description',
      'craftSteps',
      'variants',
      'delicacies',
      'isFeatured',
    ];

    const updates: Record<string, unknown> = {};

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updates[field] = body[field];
      }
    }

    // 10. Cập nhật dữ liệu
    const updatedProduct = await updateProduct(id, updates);

    if (!updatedProduct) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không thể cập nhật sản phẩm.',
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Cập nhật sản phẩm thành công.',
      data: updatedProduct,
    });
  } catch (error) {
    console.error('Admin Update Product Error:', error);

    if (
      error instanceof Error &&
      error.message.includes('đã tồn tại')
    ) {
      return NextResponse.json(
        {
          success: false,
          message: error.message,
        },
        { status: 409 }
      );
    }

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
        message: 'Không thể cập nhật sản phẩm.',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: RouteContext
) {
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

    // 2. Lấy ID sản phẩm
    const { id } = await params;

    const existingProduct = await getProductById(id);

    if (!existingProduct) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không tìm thấy sản phẩm.',
        },
        { status: 404 }
      );
    }

    // 3. Xóa sản phẩm
    const deleted = await deleteProduct(id);

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          message: 'Không thể xóa sản phẩm.',
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Xóa sản phẩm thành công.',
      data: {
        id,
        name: existingProduct.name,
      },
    });
  } catch (error) {
    console.error('Admin Delete Product Error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể xóa sản phẩm.',
      },
      { status: 500 }
    );
  }
}
