
import { supabaseAdmin } from './supabase';
import type { Product, ProductVariant } from '../domain/types';

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
}

interface ProductRow {
  id: string;
  product_code: string;
  category_id: string;
  collection_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  base_price: number;
  original_price: number | null;
  main_image_url: string | null;
  gallery_images_urls: string[] | null;
  is_active: boolean;
}

interface ProductSkuRow {
  id: string;
  product_id: string;
  sku: string;
  variant_name: string | null;
  color: string | null;
  color_hex: string | null;
  variant_label: string | null;
  stock: number;
  base_price: number;
  is_active: boolean;
}

const CATEGORY_SLUGS = [
  'son-mai',
  'ruong-go',
  'yen-sam',
  'ruou-vang',
  'truyen-thong',
] as const;

type CategorySlug = (typeof CATEGORY_SLUGS)[number];

function normalizeNumber(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function splitStock(total: number, count: number): number[] {
  const safeTotal = Math.max(0, Math.floor(total));
  const safeCount = Math.max(1, count);

  const base = Math.floor(safeTotal / safeCount);
  const remainder = safeTotal % safeCount;

  return Array.from(
    { length: safeCount },
    (_, index) => base + (index < remainder ? 1 : 0)
  );
}

function normalizeSku(value: string): string {
  return value.trim().toUpperCase();
}

function makeVariantSku(
  productSku: string,
  variant: ProductVariant
): string {
  const suffix = variant.id
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toUpperCase();

  return `${normalizeSku(productSku)}-${suffix}`;
}

async function getCategoryBySlug(
  slug: string
): Promise<CategoryRow> {
  if (!CATEGORY_SLUGS.includes(slug as CategorySlug)) {
    throw new Error('Danh mục sản phẩm không hợp lệ.');
  }

  const { data, error } = await supabaseAdmin
    .from('categories')
    .select('id, name, slug')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error('Không tìm thấy danh mục sản phẩm.');

  return data as CategoryRow;
}

function mapProduct(
  row: ProductRow,
  category: CategoryRow | undefined,
  skuRows: ProductSkuRow[]
): Product {
  const activeSkus = skuRows.filter(
    (sku) => sku.is_active
  );

  const stockCount = activeSkus.reduce(
    (total, sku) => total + normalizeNumber(sku.stock),
    0
  );

  const variants: ProductVariant[] = activeSkus
    .filter((sku) => Boolean(sku.variant_name))
    .map((sku) => ({
      id: sku.sku,
      name: sku.variant_name || '',
      colorHex: sku.color_hex || '#999999',
      label: sku.variant_label || '',
    }));

  return {
    id: row.slug,
    sku: row.product_code,
    name: row.name,
    subtitle: '',
    category: (category?.slug || 'truyen-thong') as Product['category'],
    categoryLabel: category?.name || '',
    price: normalizeNumber(row.base_price),
    ...(row.original_price !== null
      ? { originalPrice: normalizeNumber(row.original_price) }
      : {}),
    rating: 0,
    reviewsCount: 0,
    inStock: stockCount > 0,
    stockCount,
    imageUrl: row.main_image_url || '',
    gallery: Array.isArray(row.gallery_images_urls)
      ? row.gallery_images_urls
      : [],
    description: row.description || '',
    ...(variants.length > 0 ? { variants } : {}),
  };
}

async function getProductRows(
  includeInactive = false
): Promise<Product[]> {
  let productQuery = supabaseAdmin
    .from('products')
    .select('*')
    .order('created_at', { ascending: false });

  if (!includeInactive) {
    productQuery = productQuery.eq('is_active', true);
  }

  const { data: products, error: productError } =
    await productQuery;

  if (productError) throw productError;
  if (!products || products.length === 0) return [];

  const productIds = products.map((item) => item.id);
  const categoryIds = [
    ...new Set(products.map((item) => item.category_id)),
  ];

  const [
    { data: categories, error: categoryError },
    { data: skus, error: skuError },
  ] = await Promise.all([
    supabaseAdmin
      .from('categories')
      .select('id, name, slug')
      .in('id', categoryIds),

    supabaseAdmin
      .from('product_skus')
      .select('*')
      .in('product_id', productIds),
  ]);

  if (categoryError) throw categoryError;
  if (skuError) throw skuError;

  const categoryMap = new Map(
    ((categories || []) as CategoryRow[]).map((item) => [
      item.id,
      item,
    ])
  );

  const skuMap = new Map<string, ProductSkuRow[]>();

  for (const sku of (skus || []) as ProductSkuRow[]) {
    const current = skuMap.get(sku.product_id) || [];
    current.push(sku);
    skuMap.set(sku.product_id, current);
  }

  return (products as ProductRow[]).map((product) =>
    mapProduct(
      product,
      categoryMap.get(product.category_id),
      skuMap.get(product.id) || []
    )
  );
}

/**
 * Lấy danh sách sản phẩm đang kinh doanh.
 */
export async function getAllProducts(): Promise<Product[]> {
  return getProductRows(false);
}

/**
 * Lấy danh sách sản phẩm, bao gồm sản phẩm đã ngừng kinh doanh.
 * Chỉ sử dụng trong khu vực Admin.
 */
export async function getAllProductsForAdmin(): Promise<Product[]> {
  return getProductRows(true);
}

/**
 * Tìm sản phẩm theo slug.
 */
export async function getProductById(
  id: string
): Promise<Product | undefined> {
  const { data: product, error } = await supabaseAdmin
    .from('products')
    .select('*')
    .eq('slug', id)
    .eq('is_active', true)
    .maybeSingle();

  if (error) throw error;
  if (!product) return undefined;

  const [
    { data: category, error: categoryError },
    { data: skus, error: skuError },
  ] = await Promise.all([
    supabaseAdmin
      .from('categories')
      .select('id, name, slug')
      .eq('id', product.category_id)
      .maybeSingle(),

    supabaseAdmin
      .from('product_skus')
      .select('*')
      .eq('product_id', product.id),
  ]);

  if (categoryError) throw categoryError;
  if (skuError) throw skuError;

  return mapProduct(
    product as ProductRow,
    category as CategoryRow | undefined,
    (skus || []) as ProductSkuRow[]
  );
}

/**
 * Kiểm tra SKU sản phẩm có bị trùng không.
 */
async function checkDuplicateSku(
  sku: string,
  excludeProductId?: string
): Promise<void> {
  const normalized = normalizeSku(sku);

  const { data, error } = await supabaseAdmin
    .from('products')
    .select('id')
    .ilike('product_code', normalized);

  if (error) throw error;

  const duplicate = (data || []).some(
    (item) => item.id !== excludeProductId
  );

  if (duplicate) {
    throw new Error('Mã SKU sản phẩm đã tồn tại.');
  }
}

/**
 * Tạo danh sách SKU cần lưu.
 */
function buildSkuPayload(
  product: Product,
  productUuid: string
) {
  const variants = product.variants || [];
  const stocks = splitStock(
    product.stockCount,
    Math.max(1, variants.length)
  );

  if (variants.length === 0) {
    return [
      {
        product_id: productUuid,
        sku: normalizeSku(product.sku),
        variant_name: null,
        color: null,
        color_hex: null,
        variant_label: null,
        stock: Math.max(0, Math.floor(product.stockCount)),
        base_price: product.price,
        is_active: true,
      },
    ];
  }

  return variants.map((variant, index) => ({
    product_id: productUuid,
    sku: makeVariantSku(product.sku, variant),
    variant_name: variant.name,
    color: variant.name,
    color_hex: variant.colorHex,
    variant_label: variant.label,
    stock: stocks[index],
    base_price: product.price,
    is_active: true,
  }));
}

/**
 * Thêm sản phẩm.
 */
export async function createProduct(
  product: Product
): Promise<Product> {
  if (!product.id?.trim() || !product.name?.trim()) {
    throw new Error('Tên và ID sản phẩm không được để trống.');
  }

  if (!product.sku?.trim()) {
    throw new Error('Mã SKU không được để trống.');
  }

  if (!Number.isFinite(product.price) || product.price < 0) {
    throw new Error('Giá sản phẩm không hợp lệ.');
  }

  if (
    !Number.isFinite(product.stockCount) ||
    product.stockCount < 0
  ) {
    throw new Error('Số lượng tồn kho không hợp lệ.');
  }

  const category = await getCategoryBySlug(product.category);

  await checkDuplicateSku(product.sku);

  const { data: existing, error: existingError } =
    await supabaseAdmin
      .from('products')
      .select('id')
      .eq('slug', product.id)
      .maybeSingle();

  if (existingError) throw existingError;

  if (existing) {
    throw new Error('ID sản phẩm đã tồn tại.');
  }

  const { data: inserted, error: insertError } =
    await supabaseAdmin
      .from('products')
      .insert({
        product_code: normalizeSku(product.sku),
        category_id: category.id,
        name: product.name.trim(),
        slug: product.id.trim(),
        description: product.description || null,
        base_price: product.price,
        original_price: product.originalPrice ?? null,
        main_image_url: product.imageUrl || null,
        gallery_images_urls: product.gallery || [],
        is_active: true,
      })
      .select('*')
      .single();

  if (insertError) throw insertError;

  const skuPayload = buildSkuPayload(product, inserted.id);

  const { error: skuError } = await supabaseAdmin
    .from('product_skus')
    .insert(skuPayload);

  if (skuError) {
    // Không xóa sản phẩm nếu thao tác tạo SKU thất bại.
    // Chuyển sản phẩm sang trạng thái không hoạt động.
    await supabaseAdmin
      .from('products')
      .update({ is_active: false })
      .eq('id', inserted.id);

    throw skuError;
  }

  const created = await getProductById(product.id);

  if (!created) {
    throw new Error('Đã tạo sản phẩm nhưng không thể đọc lại dữ liệu.');
  }

  return created;
}

/**
 * Cập nhật sản phẩm.
 *
 * SKU cũ không bị xóa vật lý vì có thể được tham chiếu
 * bởi giỏ hàng, báo giá hoặc đơn hàng.
 */
export async function updateProduct(
  id: string,
  updates: Partial<Product>
): Promise<Product | undefined> {
  const { data: current, error: currentError } =
    await supabaseAdmin
      .from('products')
      .select('*')
      .eq('slug', id)
      .maybeSingle();

  if (currentError) throw currentError;
  if (!current) return undefined;

  const currentProduct = current as ProductRow;

  const nextSku = updates.sku?.trim() || currentProduct.product_code;
  const nextName = updates.name?.trim() || currentProduct.name;

  if (!nextSku || !nextName) {
    throw new Error('Tên và SKU sản phẩm không được để trống.');
  }

  const nextCategory = updates.category
    ? await getCategoryBySlug(updates.category)
    : null;

  await checkDuplicateSku(nextSku, currentProduct.id);

  const nextPrice = updates.price ?? normalizeNumber(currentProduct.base_price);
  const nextStock = updates.stockCount ?? 0;

  if (!Number.isFinite(nextPrice) || nextPrice < 0) {
    throw new Error('Giá sản phẩm không hợp lệ.');
  }

  if (!Number.isFinite(nextStock) || nextStock < 0) {
    throw new Error('Số lượng tồn kho không hợp lệ.');
  }

  const productUpdates: Record<string, unknown> = {
    product_code: normalizeSku(nextSku),
    name: nextName,
    base_price: nextPrice,
    updated_at: new Date().toISOString(),
  };

  if (nextCategory) {
    productUpdates.category_id = nextCategory.id;
  }

  if (updates.description !== undefined) {
    productUpdates.description = updates.description;
  }

  if (updates.originalPrice !== undefined) {
    productUpdates.original_price = updates.originalPrice ?? null;
  }

  if (updates.imageUrl !== undefined) {
    productUpdates.main_image_url = updates.imageUrl || null;
  }

  if (updates.gallery !== undefined) {
    productUpdates.gallery_images_urls = updates.gallery;
  }

  const { error: updateError } = await supabaseAdmin
    .from('products')
    .update(productUpdates)
    .eq('id', currentProduct.id);

  if (updateError) throw updateError;

  // Chỉ cập nhật SKU khi người gọi gửi biến thể hoặc tồn kho.
  if (
    updates.variants !== undefined ||
    updates.stockCount !== undefined ||
    updates.sku !== undefined ||
    updates.price !== undefined
  ) {
    const { data: oldSkus, error: oldSkuError } =
      await supabaseAdmin
        .from('product_skus')
        .select('*')
        .eq('product_id', currentProduct.id);

    if (oldSkuError) throw oldSkuError;

    const existingSkus = (oldSkus || []) as ProductSkuRow[];

    const nextProduct: Product = {
      id,
      sku: nextSku,
      name: nextName,
      subtitle: '',
      category:
        updates.category || 'truyen-thong',
      categoryLabel: '',
      price: nextPrice,
      rating: 0,
      reviewsCount: 0,
      inStock: nextStock > 0,
      stockCount: nextStock,
      imageUrl: updates.imageUrl ?? currentProduct.main_image_url ?? '',
      gallery: updates.gallery ?? currentProduct.gallery_images_urls ?? [],
      description:
        updates.description ?? currentProduct.description ?? '',
      variants:
        updates.variants ??
        existingSkus
          .filter((item) => item.is_active && item.variant_name)
          .map((item) => ({
            id: item.sku,
            name: item.variant_name || '',
            colorHex: item.color_hex || '#999999',
            label: item.variant_label || '',
          })),
    };

    const desiredSkus = buildSkuPayload(
      nextProduct,
      currentProduct.id
    );

    const desiredSkuSet = new Set(
      desiredSkus.map((item) => normalizeSku(item.sku))
    );

    // Vô hiệu hóa SKU không còn được sử dụng.
    for (const oldSku of existingSkus) {
      if (
        oldSku.is_active &&
        !desiredSkuSet.has(normalizeSku(oldSku.sku))
      ) {
        const { error } = await supabaseAdmin
          .from('product_skus')
          .update({
            is_active: false,
            updated_at: new Date().toISOString(),
          })
          .eq('id', oldSku.id);

        if (error) throw error;
      }
    }

    // Cập nhật SKU cũ theo SKU, hoặc thêm SKU mới.
    for (const desired of desiredSkus) {
      const oldSku = existingSkus.find(
        (item) =>
          normalizeSku(item.sku) === normalizeSku(desired.sku)
      );

      if (oldSku) {
        const { error } = await supabaseAdmin
          .from('product_skus')
          .update({
            ...desired,
            updated_at: new Date().toISOString(),
          })
          .eq('id', oldSku.id);

        if (error) throw error;
      } else {
        const { error } = await supabaseAdmin
          .from('product_skus')
          .insert(desired);

        if (error) throw error;
      }
    }
  }

  return getProductById(id);
}

/**
 * Ngừng kinh doanh sản phẩm.
 * Không xóa vật lý để bảo toàn dữ liệu lịch sử.
 */
export async function deleteProduct(
  id: string
): Promise<boolean> {
  const { data: product, error: findError } =
    await supabaseAdmin
      .from('products')
      .select('id')
      .eq('slug', id)
      .maybeSingle();

  if (findError) throw findError;
  if (!product) return false;

  const now = new Date().toISOString();

  const { error: skuError } = await supabaseAdmin
    .from('product_skus')
    .update({
      is_active: false,
      updated_at: now,
    })
    .eq('product_id', product.id);

  if (skuError) throw skuError;

  const { error: productError } = await supabaseAdmin
    .from('products')
    .update({
      is_active: false,
      updated_at: now,
    })
    .eq('id', product.id);

  if (productError) throw productError;

  return true;
}
