
import 'server-only';

import { supabaseAdmin } from './supabase';
import { getProductById } from './product-store';
import type { Product } from '../domain/types';

export interface CartItemRecord {
  id: string;
  cartId: string;
  productId: string;
  productSkuId: string;
  quantity: number;
  unitPrice: number;
  createdAt: string;
  updatedAt: string;
}

export interface CartRecord {
  id: string;
  userId: string | null;
  sessionId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CartItemRow {
  id: string;
  cart_id: string;
  product_id: string;
  product_sku_id: string;
  quantity: number;
  unit_price: number | string;
  created_at: string;
  updated_at: string;
}

interface ProductRow {
  id: string;
  slug: string;
  is_active: boolean;
}

interface ProductSkuRow {
  id: string;
  product_id: string;
  sku: string;
  variant_name: string | null;
  variant_label: string | null;
  stock: number;
  base_price: number | string;
  is_active: boolean;
}

const toCartRecord = (row: any): CartRecord => ({
  id: row.id,
  userId: row.user_id ?? null,
  sessionId: row.session_id ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toCartItemRecord = (row: CartItemRow): CartItemRecord => ({
  id: row.id,
  cartId: row.cart_id,
  productId: row.product_id,
  productSkuId: row.product_sku_id,
  quantity: Number(row.quantity),
  unitPrice: Number(row.unit_price),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/**
 * Lấy hoặc tạo giỏ hàng theo tài khoản hoặc session khách.
 */
export async function getOrCreateCart(
  sessionId: string | null,
  userId: string | null = null
): Promise<CartRecord> {
  if (!userId && !sessionId?.trim()) {
    throw new Error('Thiếu thông tin phiên giỏ hàng.');
  }

  const ownerColumn = userId ? 'user_id' : 'session_id';
  const ownerValue = userId || sessionId!.trim();

  const { data: existing, error: findError } = await supabaseAdmin
    .from('carts')
    .select('*')
    .eq(ownerColumn, ownerValue)
    .maybeSingle();

  if (findError) throw findError;
  if (existing) return toCartRecord(existing);

  const now = new Date().toISOString();

  const payload = userId
    ? {
        user_id: userId,
        session_id: null,
        created_at: now,
        updated_at: now,
      }
    : {
        user_id: null,
        session_id: sessionId!.trim(),
        created_at: now,
        updated_at: now,
      };

  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('carts')
    .insert(payload)
    .select('*')
    .single();

  // Nếu hai request tạo giỏ hàng cùng lúc, lấy lại bản ghi đã được tạo.
  if (insertError?.code === '23505') {
    const { data: racedCart, error: racedError } = await supabaseAdmin
      .from('carts')
      .select('*')
      .eq(ownerColumn, ownerValue)
      .maybeSingle();

    if (racedError) throw racedError;
    if (racedCart) return toCartRecord(racedCart);
  }

  if (insertError) throw insertError;
  if (!inserted) throw new Error('Không thể tạo giỏ hàng.');

  return toCartRecord(inserted);
}

/**
 * Tìm sản phẩm theo slug frontend.
 */
export async function findProduct(
  productId: string
): Promise<Product | undefined> {
  return getProductById(productId);
}

/**
 * Thêm sản phẩm hoặc tăng số lượng sản phẩm trong giỏ.
 * productSkuId là mã SKU dạng chuỗi từ frontend, không phải UUID.
 */
export async function addCartItem(
  cart: CartRecord,
  productId: string,
  productSkuId: string | undefined,
  quantity: number
): Promise<void> {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error('Số lượng sản phẩm không hợp lệ.');
  }

  const { data: product, error: productError } = await supabaseAdmin
    .from('products')
    .select('id, slug, product_code, is_active')
    .eq('slug', productId)
    .eq('is_active', true)
    .maybeSingle();

  if (productError) throw productError;
  if (!product) throw new Error('Không tìm thấy sản phẩm.');

  const requestedSku = (productSkuId || product.product_code)
    .trim()
    .toUpperCase();

  const { data: sku, error: skuError } = await supabaseAdmin
    .from('product_skus')
    .select('*')
    .eq('product_id', product.id)
    .eq('sku', requestedSku)
    .eq('is_active', true)
    .maybeSingle();

  if (skuError) throw skuError;

  if (!sku) {
    throw new Error('Phiên bản sản phẩm không hợp lệ hoặc đã ngừng kinh doanh.');
  }

  const skuRow = sku as ProductSkuRow;

  const { data: existingItem, error: existingError } = await supabaseAdmin
    .from('cart_items')
    .select('*')
    .eq('cart_id', cart.id)
    .eq('product_sku_id', skuRow.id)
    .maybeSingle();

  if (existingError) throw existingError;

  const currentQuantity = existingItem
    ? Number(existingItem.quantity)
    : 0;

  const nextQuantity = currentQuantity + quantity;
  const availableStock = Number(skuRow.stock);

  if (nextQuantity > availableStock) {
    throw new Error(
      `Số lượng tồn kho không đủ. Hiện chỉ còn ${availableStock} sản phẩm.`
    );
  }

  const now = new Date().toISOString();
  const unitPrice = Number(skuRow.base_price);

  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new Error('Giá sản phẩm không hợp lệ.');
  }

  if (existingItem) {
    const { error } = await supabaseAdmin
      .from('cart_items')
      .update({
        quantity: nextQuantity,
        unit_price: unitPrice,
        updated_at: now,
      })
      .eq('id', existingItem.id);

    if (error) throw error;
  } else {
    const { error } = await supabaseAdmin
      .from('cart_items')
      .insert({
        cart_id: cart.id,
        product_id: product.id,
        product_sku_id: skuRow.id,
        quantity,
        unit_price: unitPrice,
        created_at: now,
        updated_at: now,
      });

    if (error) throw error;
  }

  const { error: cartUpdateError } = await supabaseAdmin
    .from('carts')
    .update({ updated_at: now })
    .eq('id', cart.id);

  if (cartUpdateError) throw cartUpdateError;
}

/**
 * Lấy một dòng sản phẩm trong giỏ theo ID dòng.
 */
export async function findCartItem(
  cart: CartRecord,
  itemId: string
): Promise<CartItemRecord | undefined> {
  const { data, error } = await supabaseAdmin
    .from('cart_items')
    .select('*')
    .eq('cart_id', cart.id)
    .eq('id', itemId)
    .maybeSingle();

  if (error) throw error;
  return data ? toCartItemRecord(data as CartItemRow) : undefined;
}

/**
 * Lấy thông tin giỏ hàng để trả về frontend.
 */
export async function getCartSummary(cart: CartRecord) {
  const { data: rows, error } = await supabaseAdmin
    .from('cart_items')
    .select('*')
    .eq('cart_id', cart.id)
    .order('created_at', { ascending: true });

  if (error) throw error;

  const cartRows = (rows || []) as CartItemRow[];

  if (cartRows.length === 0) {
    return {
      id: cart.id,
      items: [],
      totalItems: 0,
      subtotal: 0,
    };
  }

  const productIds = [...new Set(cartRows.map((item) => item.product_id))];
  const skuIds = [...new Set(cartRows.map((item) => item.product_sku_id))];

  const [
    { data: products, error: productsError },
    { data: skus, error: skusError },
  ] = await Promise.all([
    supabaseAdmin
      .from('products')
      .select('id, slug, is_active')
      .in('id', productIds),

    supabaseAdmin
      .from('product_skus')
      .select('id, sku, variant_name, variant_label')
      .in('id', skuIds),
  ]);

  if (productsError) throw productsError;
  if (skusError) throw skusError;

  const productRows = (products || []) as ProductRow[];
  const skuRows = (skus || []) as Pick<
    ProductSkuRow,
    'id' | 'sku' | 'variant_name' | 'variant_label'
  >[];

  const productMap = new Map<string, ProductRow>(
    productRows.map((item) => [item.id, item])
  );

  const skuMap = new Map(
    skuRows.map((item) => [item.id, item])
  );

  const productCache = new Map<string, Product | undefined>();

  const items = await Promise.all(
    cartRows.map(async (item) => {
      const productRow = productMap.get(item.product_id);
      const skuRow = skuMap.get(item.product_sku_id);

      if (!productRow || !productRow.is_active) {
        return null;
      }

      let product = productCache.get(productRow.slug);

      if (!productCache.has(productRow.slug)) {
        product = await getProductById(productRow.slug);
        productCache.set(productRow.slug, product);
      }

      if (!product) return null;

      return {
        id: item.id,
        productId: productRow.slug,
        product,
        quantity: Number(item.quantity),
        selectedVariant: skuRow?.sku || '',
        selectedVariantLabel:
          skuRow?.variant_name || skuRow?.variant_label || '',
        unitPrice: Number(item.unit_price),
      };
    })
  );

  const validItems = items.filter(
    (item): item is NonNullable<typeof item> => item !== null
  );

  return {
    id: cart.id,
    items: validItems,
    totalItems: validItems.reduce(
      (total, item) => total + item.quantity,
      0
    ),
    subtotal: validItems.reduce(
      (total, item) => total + item.unitPrice * item.quantity,
      0
    ),
  };
}

/**
 * Xóa toàn bộ sản phẩm trong giỏ.
 */
export async function clearCart(cart: CartRecord): Promise<void> {
  const { error } = await supabaseAdmin
    .from('cart_items')
    .delete()
    .eq('cart_id', cart.id);

  if (error) throw error;

  const { error: updateError } = await supabaseAdmin
    .from('carts')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', cart.id);

  if (updateError) throw updateError;
}

/**
 * Cập nhật số lượng một sản phẩm trong giỏ.
 */
export async function updateCartItemQuantity(
  cart: CartRecord,
  itemId: string,
  quantity: number
): Promise<boolean> {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error('Số lượng sản phẩm không hợp lệ.');
  }

  const { data: item, error: itemError } = await supabaseAdmin
    .from('cart_items')
    .select('id, product_sku_id')
    .eq('cart_id', cart.id)
    .eq('id', itemId)
    .maybeSingle();

  if (itemError) throw itemError;
  if (!item) return false;

  const { data: sku, error: skuError } = await supabaseAdmin
    .from('product_skus')
    .select('stock, is_active')
    .eq('id', item.product_sku_id)
    .maybeSingle();

  if (skuError) throw skuError;

  if (!sku || !sku.is_active) {
    throw new Error('Phiên bản sản phẩm không còn kinh doanh.');
  }

  if (quantity > Number(sku.stock)) {
    throw new Error(
      `Số lượng tồn kho không đủ. Hiện chỉ còn ${sku.stock} sản phẩm.`
    );
  }

  const now = new Date().toISOString();

  const { error } = await supabaseAdmin
    .from('cart_items')
    .update({
      quantity,
      updated_at: now,
    })
    .eq('id', itemId)
    .eq('cart_id', cart.id);

  if (error) throw error;

  const { error: cartError } = await supabaseAdmin
    .from('carts')
    .update({ updated_at: now })
    .eq('id', cart.id);

  if (cartError) throw cartError;

  return true;
}

/**
 * Xóa một sản phẩm khỏi giỏ hàng.
 */
export async function removeCartItem(
  cart: CartRecord,
  itemId: string
): Promise<boolean> {
  const { data, error: findError } = await supabaseAdmin
    .from('cart_items')
    .select('id')
    .eq('cart_id', cart.id)
    .eq('id', itemId)
    .maybeSingle();

  if (findError) throw findError;
  if (!data) return false;

  const { error } = await supabaseAdmin
    .from('cart_items')
    .delete()
    .eq('id', itemId)
    .eq('cart_id', cart.id);

  if (error) throw error;

  const { error: cartError } = await supabaseAdmin
    .from('carts')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', cart.id);

  if (cartError) throw cartError;

  return true;
}
