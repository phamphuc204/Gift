
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

import {
  getAllProducts,
  createProduct,
} from '../../../lib/product-store';

import { verifyAdminSession } from '../../../lib/admin-auth';
import type { Product } from '../../../domain/types';

export const runtime = 'nodejs';

async function isAdmin(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get('elegift_admin_session')?.value;

  return Boolean(verifyAdminSession(token));
}

// GET: LẤY DANH SÁCH SẢN PHẨM
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const search = searchParams.get('search')?.trim().toLowerCase();
    const category = searchParams.get('category');
    const minPrice = Number(searchParams.get('minPrice') ?? 0);
    const maxPriceParam = searchParams.get('maxPrice');
    const maxPrice = maxPriceParam
      ? Number(maxPriceParam)
      : Infinity;
    const inStock = searchParams.get('inStock');
    const sort = searchParams.get('sort');

    if (
      !Number.isFinite(minPrice) ||
      minPrice < 0 ||
      (maxPriceParam !== null &&
        (!Number.isFinite(maxPrice) || maxPrice < 0)) ||
      minPrice > maxPrice
    ) {
      return NextResponse.json(
        { success: false, message: 'Khoảng giá không hợp lệ.' },
        { status: 400 }
      );
    }

    let products = await getAllProducts();

    if (search) {
      products = products.filter((product) =>
        [
          product.name,
          product.sku,
          product.subtitle,
          product.description,
          product.categoryLabel,
        ].some((value) => value?.toLowerCase().includes(search))
      );
    }

    if (category) {
      products = products.filter(
        (product) => product.category === category
      );
    }

    products = products.filter(
      (product) =>
        product.price >= minPrice &&
        product.price <= maxPrice
    );

    if (inStock === 'true') {
      products = products.filter(
        (product) => product.inStock && product.stockCount > 0
      );
    }

    if (inStock === 'false') {
      products = products.filter(
        (product) => !product.inStock || product.stockCount <= 0
      );
    }

    switch (sort) {
      case 'price_asc':
        products.sort((a, b) => a.price - b.price);
        break;
      case 'price_desc':
        products.sort((a, b) => b.price - a.price);
        break;
      case 'rating':
        products.sort((a, b) => b.rating - a.rating);
        break;
    }

    return NextResponse.json({
      success: true,
      total: products.length,
      data: products,
    });
  } catch (error) {
    console.error('GET /api/products error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể lấy danh sách sản phẩm.',
      },
      { status: 500 }
    );
  }
}

// POST: TẠO SẢN PHẨM (CHỈ ADMIN)
export async function POST(request: NextRequest) {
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

    const body: unknown = await request.json();

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: 'Dữ liệu sản phẩm không hợp lệ.' },
        { status: 400 }
      );
    }

    const product = body as Product;

    if (
      typeof product.id !== 'string' ||
      typeof product.name !== 'string' ||
      typeof product.sku !== 'string' ||
      typeof product.category !== 'string' ||
      typeof product.price !== 'number' ||
      typeof product.stockCount !== 'number'
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Thiếu hoặc sai kiểu dữ liệu sản phẩm bắt buộc.',
        },
        { status: 400 }
      );
    }

    const created = await createProduct(product);

    return NextResponse.json(
      {
        success: true,
        message: 'Tạo sản phẩm thành công.',
        data: created,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/products error:', error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : 'Không thể tạo sản phẩm.',
      },
      { status: 400 }
    );
  }
}
