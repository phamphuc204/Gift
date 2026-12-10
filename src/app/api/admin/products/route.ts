
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSession } from '../../../../lib/admin-auth';
import { getAllProducts } from '../../../../lib/product-store';

export const runtime = 'nodejs';

export async function GET() {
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

    // Lấy danh sách sản phẩm
    const products = (await getAllProducts()).sort((a, b) =>
      a.name.localeCompare(b.name, 'vi')
    );

    return NextResponse.json({
      success: true,
      message: 'Lấy danh sách sản phẩm thành công.',
      data: {
        total: products.length,
        products,
      },
    });
  } catch (error) {
    console.error('Admin Get Products Error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể lấy danh sách sản phẩm.',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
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

    // Đọc dữ liệu gửi lên
    const body = await request.json();

    const {
      id,
      sku,
      name,
      subtitle,
      category,
      categoryLabel,
      price,
      originalPrice,
      badge,
      badgeType,
      rating,
      reviewsCount,
      inStock,
      stockCount,
      imageUrl,
      gallery,
      description,
      craftSteps,
      variants,
      delicacies,
      isFeatured,
    } = body;

    // Kiểm tra trường bắt buộc
    if (
      !id ||
      !sku ||
      !name ||
      !subtitle ||
      !category ||
      !categoryLabel ||
      price === undefined ||
      !imageUrl ||
      !description
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Vui lòng nhập đầy đủ thông tin sản phẩm bắt buộc.',
        },
        { status: 400 }
      );
    }

    // Kiểm tra kiểu dữ liệu cơ bản
    if (
      typeof id !== 'string' ||
      typeof sku !== 'string' ||
      typeof name !== 'string' ||
      typeof price !== 'number' ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Thông tin sản phẩm không hợp lệ.',
        },
        { status: 400 }
      );
    }

    if (
      !['son-mai', 'ruong-go', 'yen-sam', 'ruou-vang', 'truyen-thong'].includes(category)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Danh mục sản phẩm không hợp lệ.',
        },
        { status: 400 }
      );
    }

    const finalStockCount = stockCount ?? 0;

    if (
      typeof finalStockCount !== 'number' ||
      !Number.isInteger(finalStockCount) ||
      finalStockCount < 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Số lượng tồn kho không hợp lệ.',
        },
        { status: 400 }
      );
    }

    // Tạo sản phẩm
    const newProduct = {
      id: id.trim(),
      sku: sku.trim(),
      name: name.trim(),
      subtitle,
      category,
      categoryLabel,
      price,
      originalPrice,
      badge,
      badgeType,
      rating: rating ?? 5,
      reviewsCount: reviewsCount ?? 0,
      inStock: inStock ?? finalStockCount > 0,
      stockCount: finalStockCount,
      imageUrl,
      gallery: gallery ?? [],
      description,
      craftSteps,
      variants,
      delicacies,
      isFeatured: isFeatured ?? false,
    };

    const { createProduct } = await import('../../../../lib/product-store');

    const createdProduct = await createProduct(newProduct);

    return NextResponse.json(
      {
        success: true,
        message: 'Thêm sản phẩm thành công.',
        data: createdProduct,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Admin Create Product Error:', error);

    if (
      error instanceof Error &&
      (error.message.includes('đã tồn tại'))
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
        message: 'Không thể thêm sản phẩm.',
      },
      { status: 500 }
    );
  }
}
