
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

type Category =
  | 'son-mai'
  | 'ruong-go'
  | 'yen-sam'
  | 'ruou-vang'
  | 'truyen-thong';

interface Product {
  id: string;
  sku: string;
  name: string;
  subtitle: string;
  category: Category;
  categoryLabel: string;
  price: number;
  originalPrice?: number;
  badge?: string;
  badgeType?: 'bestseller' | 'vip' | 'limited' | 'special' | 'bestprice';
  rating: number;
  reviewsCount: number;
  inStock: boolean;
  stockCount: number;
  imageUrl: string;
  gallery: string[];
  description: string;
  craftSteps?: number;
  isFeatured?: boolean;
}

const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'son-mai', label: 'Sơn mài' },
  { value: 'ruong-go', label: 'Rương gỗ' },
  { value: 'yen-sam', label: 'Yến sâm' },
  { value: 'ruou-vang', label: 'Rượu vang' },
  { value: 'truyen-thong', label: 'Truyền thống' },
];

const EMPTY_FORM = {
  id: '',
  sku: '',
  name: '',
  subtitle: '',
  category: 'son-mai' as Category,
  categoryLabel: 'Sơn mài',
  price: '',
  originalPrice: '',
  stockCount: '0',
  imageUrl: '',
  description: '',
  badge: '',
  isFeatured: false,
};

export default function AdminProductsPage() {
  const router = useRouter();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const fetchProducts = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/products', {
        credentials: 'include',
        cache: 'no-store',
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/?adminLogin=required');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Không thể tải sản phẩm.');
      }

      setProducts(result.data.products || []);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Có lỗi khi tải sản phẩm.'
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const filteredProducts = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !keyword ||
        product.name.toLowerCase().includes(keyword) ||
        product.sku.toLowerCase().includes(keyword);

      const matchesCategory =
        categoryFilter === 'all' ||
        product.category === categoryFilter;

      const matchesStock =
        stockFilter === 'all' ||
        (stockFilter === 'available' &&
          product.inStock &&
          product.stockCount > 0) ||
        (stockFilter === 'out' &&
          (!product.inStock || product.stockCount <= 0));

      return matchesSearch && matchesCategory && matchesStock;
    });
  }, [products, search, categoryFilter, stockFilter]);

  const formatVND = (value: number) =>
    new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
      maximumFractionDigits: 0,
    }).format(value || 0);

  const availableCount = products.filter(
    (product) => product.inStock && product.stockCount > 0
  ).length;

  const outOfStockCount = products.length - availableCount;

  const openCreateForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (product: Product) => {
    setEditingId(product.id);

    setForm({
      id: product.id,
      sku: product.sku,
      name: product.name,
      subtitle: product.subtitle,
      category: product.category,
      categoryLabel: product.categoryLabel,
      price: String(product.price),
      originalPrice: product.originalPrice
        ? String(product.originalPrice)
        : '',
      stockCount: String(product.stockCount),
      imageUrl: product.imageUrl,
      description: product.description,
      badge: product.badge || '',
      isFeatured: product.isFeatured || false,
    });

    setShowForm(true);
  };

  const handleCategoryChange = (value: Category) => {
    const selected = CATEGORIES.find((item) => item.value === value);

    setForm((previous) => ({
      ...previous,
      category: value,
      categoryLabel: selected?.label || '',
    }));
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const price = Number(form.price);
    const stockCount = Number(form.stockCount);
    const originalPrice = form.originalPrice
      ? Number(form.originalPrice)
      : undefined;

    if (
      !form.name.trim() ||
      !form.id.trim() ||
      !form.sku.trim() ||
      !form.imageUrl.trim() ||
      !form.description.trim() ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(stockCount) ||
      stockCount < 0 ||
      (originalPrice !== undefined &&
        (!Number.isFinite(originalPrice) || originalPrice < 0))
    ) {
      alert('Vui lòng kiểm tra lại thông tin sản phẩm.');
      return;
    }

    const payload = {
      ...form,
      id: form.id.trim(),
      sku: form.sku.trim(),
      name: form.name.trim(),
      price,
      originalPrice,
      stockCount,
      inStock: stockCount > 0,
      rating: editingId
        ? products.find((p) => p.id === editingId)?.rating ?? 5
        : 5,
      reviewsCount: editingId
        ? products.find((p) => p.id === editingId)?.reviewsCount ?? 0
        : 0,
      gallery: editingId
        ? products.find((p) => p.id === editingId)?.gallery ?? [form.imageUrl]
        : [form.imageUrl],
    };

    setSaving(true);

    try {
      const response = await fetch(
        editingId
          ? `/api/admin/products/${editingId}`
          : '/api/admin/products',
        {
          method: editingId ? 'PUT' : 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/?adminLogin=required');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Không thể lưu sản phẩm.');
      }

      alert(
        editingId
          ? 'Cập nhật sản phẩm thành công.'
          : 'Thêm sản phẩm thành công.'
      );

      setShowForm(false);
      setForm(EMPTY_FORM);
      setEditingId(null);

      await fetchProducts();
    } catch (err) {
      alert(
        err instanceof Error ? err.message : 'Có lỗi khi lưu sản phẩm.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product: Product) => {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa sản phẩm "${product.name}" không?`
      )
    ) {
      return;
    }

    try {
      const response = await fetch(
        `/api/admin/products/${product.id}`,
        {
          method: 'DELETE',
          credentials: 'include',
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/?adminLogin=required');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Không thể xóa sản phẩm.');
      }

      alert('Xóa sản phẩm thành công.');
      await fetchProducts();
    } catch (err) {
      alert(
        err instanceof Error ? err.message : 'Có lỗi khi xóa sản phẩm.'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#160608] text-stone-100 md:flex">
      <aside className="w-full border-b border-amber-900/30 bg-[#21090c] md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <div className="border-b border-amber-900/30 px-6 py-7">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 xl:w-9 xl:h-9 rounded-full bg-gradient-to-tr from-amber-500 via-amber-300 to-amber-100 flex items-center justify-center shadow-md shadow-amber-500/30 group-hover:scale-105 transition-transform duration-300 shrink-0">
              <i className="fa-solid fa-gift text-[#69090f] text-sm xl:text-base"></i>
            </div>

            <h1 className="text-2xl font-bold text-amber-400">
              EleGift
            </h1>
          </div>
          <p className="mt-1 text-xs tracking-[0.25em] text-stone-400">
            ADMINISTRATION
          </p>
        </div>

        <nav className="space-y-2 p-5">
          <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-widest text-stone-500">
            Menu quản trị
          </p>

          <button
            onClick={() => router.push('/admin')}
            className="w-full rounded-lg px-4 py-3 text-left text-sm text-stone-400 transition hover:bg-amber-500/10 hover:text-amber-300"
          >
            ▦ Tổng quan
          </button>

          <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-400">
            ▣ Quản lý sản phẩm
          </div>

          <button
            onClick={() => router.push('/admin/orders')}
            className="w-full rounded-lg px-4 py-3 text-left text-sm text-stone-400 transition hover:bg-amber-500/10 hover:text-amber-300"
          >
            ▤ Quản lý đơn hàng
          </button>
          <button
            onClick={() => router.push('/admin/customers')}
            className="w-full rounded-lg px-4 py-3 text-left text-sm text-stone-400 transition hover:bg-amber-500/10 hover:text-amber-300"
          >
            ▤ Quản lý tài khoản
        </button>
        </nav>

        <div className="border-t border-amber-900/30 p-5">
          <div className="rounded-lg bg-[#160608] p-4">
            <p className="text-xs text-stone-500">Tài khoản quản trị</p>
            <p className="mt-2 break-all text-sm text-amber-300">
              admin@elegift.vn
            </p>
            <p className="mt-1 text-xs text-stone-500">Administrator</p>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-900/30 bg-[#1c080b] px-6 py-5 md:px-10">
          <div>
            <h2 className="text-xl font-semibold">Quản lý sản phẩm</h2>
            <p className="mt-1 text-sm text-stone-400">
              Quản lý danh mục, giá bán và tồn kho sản phẩm
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={fetchProducts}
              className="rounded-lg border border-amber-500/30 px-4 py-2.5 text-sm text-amber-300 transition hover:bg-amber-500/10"
            >
              ↻ Làm mới
            </button>

            <button
              onClick={openCreateForm}
              className="rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-[#21090c] transition hover:bg-amber-400"
            >
              + Thêm sản phẩm
            </button>
          </div>
        </header>

        <div className="p-6 md:p-10">
          <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
              <p className="text-sm text-stone-400">Tổng sản phẩm</p>
              <p className="mt-3 text-2xl font-bold text-amber-300">
                {products.length}
              </p>
            </div>

            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
              <p className="text-sm text-stone-400">Đang kinh doanh</p>
              <p className="mt-3 text-2xl font-bold text-green-300">
                {availableCount}
              </p>
            </div>

            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
              <p className="text-sm text-stone-400">Hết hàng</p>
              <p className="mt-3 text-2xl font-bold text-red-300">
                {outOfStockCount}
              </p>
            </div>
          </section>

          <section className="mb-6 rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-2 block text-sm text-stone-400">
                  Tìm kiếm sản phẩm
                </label>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nhập tên hoặc mã SKU..."
                  className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm text-stone-100 outline-none placeholder:text-stone-600 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-stone-400">
                  Danh mục
                </label>
                <select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm text-stone-100 outline-none focus:border-amber-500"
                >
                  <option value="all">Tất cả danh mục</option>
                  {CATEGORIES.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-stone-400">
                  Tình trạng tồn kho
                </label>
                <select
                  value={stockFilter}
                  onChange={(event) => setStockFilter(event.target.value)}
                  className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm text-stone-100 outline-none focus:border-amber-500"
                >
                  <option value="all">Tất cả</option>
                  <option value="available">Còn hàng</option>
                  <option value="out">Hết hàng</option>
                </select>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-amber-900/30 bg-[#21090c]">
            <div className="border-b border-amber-900/30 px-6 py-5">
              <h3 className="font-semibold">Danh sách sản phẩm</h3>
              <p className="mt-1 text-sm text-stone-400">
                Tìm thấy {filteredProducts.length} sản phẩm
              </p>
            </div>

            {loading ? (
              <p className="p-8 text-center text-amber-300">
                Đang tải danh sách sản phẩm...
              </p>
            ) : error ? (
              <div className="p-8 text-center">
                <p className="text-red-400">{error}</p>
                <button
                  onClick={fetchProducts}
                  className="mt-4 text-sm text-amber-300 hover:underline"
                >
                  Thử lại
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="p-10 text-center text-stone-400">
                Không tìm thấy sản phẩm.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full table-fixed text-left text-sm">
                  <thead className="bg-[#160608] text-stone-400">
                    <tr>
                      <th className="w-[25%] px-3 py-4">Sản phẩm</th>
                      <th className="w-[13%] px-2 py-4">Mã SKU</th>
                      <th className="w-[13%] px-2 py-4">Danh mục</th>
                      <th className="w-[16%] px-2 py-4">Giá bán</th>
                      <th className="w-[8%] px-2 py-4 text-center">Tồn kho</th>
                      <th className="w-[12%] px-2 py-4 text-center">Trạng thái</th>
                      <th className="w-[13%] px-2 py-4 text-center">Thao tác</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredProducts.map((product) => (
                      <tr
                        key={product.id}
                        className="border-t border-amber-900/20 transition hover:bg-amber-500/[0.03]"
                      >
                        <td className="px-3 py-4">
                          <div className="flex min-w-0 items-center gap-2">
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              className="h-12 w-12 shrink-0 rounded-lg border border-amber-900/30 bg-[#160608] object-cover"
                            />
                            <div className="min-w-0">
                              <p className="break-words font-medium text-stone-100">
                                {product.name}
                              </p>
                              <p className="mt-1 line-clamp-1 text-xs text-stone-500">
                                {product.subtitle}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="break-all px-2 py-4 text-xs text-amber-300">
                          {product.sku}
                        </td>

                        <td className="break-words px-2 py-4 text-xs text-stone-300">
                          {product.categoryLabel}
                        </td>

                        <td className="whitespace-nowrap px-2 py-4 text-xs text-amber-200">
                          {formatVND(product.price)}
                        </td>

                        <td className="whitespace-nowrap px-2 py-4 text-center">
                          {product.stockCount}
                        </td>

                        <td className="whitespace-nowrap px-2 py-4 text-center">
                          {product.inStock && product.stockCount > 0 ? (
                            <span className="inline-block whitespace-nowrap rounded-full border border-green-500/30 bg-green-500/10 px-2 py-1 text-xs text-green-300">
                              Còn hàng
                            </span>
                          ) : (
                            <span className="inline-block whitespace-nowrap rounded-full border border-red-500/30 bg-red-500/10 px-2 py-1 text-xs text-red-300">
                              Hết hàng
                            </span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-2 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => openEditForm(product)}
                              className="rounded-lg border border-amber-500/30 px-2.5 py-2 text-xs text-amber-300 transition hover:bg-amber-500/10"
                            >
                              Sửa
                            </button>

                            <button
                              onClick={() => handleDelete(product)}
                              className="rounded-lg border border-red-500/30 px-2.5 py-2 text-xs text-red-300 transition hover:bg-red-500/10"
                            >
                              Xóa
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="mt-8 text-center text-xs text-stone-600">
            © 2027 EleGift. Admin Management System.
          </p>
        </div>
      </main>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4">
          <div className="my-auto w-full max-w-3xl rounded-2xl border border-amber-500/20 bg-[#21090c] shadow-2xl">
            <div className="flex items-center justify-between border-b border-amber-900/30 px-6 py-5">
              <div>
                <h3 className="text-lg font-semibold text-amber-300">
                  {editingId ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm mới'}
                </h3>
                <p className="mt-1 text-xs text-stone-500">
                  Nhập thông tin sản phẩm EleGift
                </p>
              </div>

              <button
                onClick={() => setShowForm(false)}
                className="text-2xl text-stone-400 hover:text-white"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm text-stone-400">
                      ID sản phẩm *
                    </label>
                    <input
                      required
                      disabled={!!editingId}
                      value={form.id}
                      onChange={(event) =>
                        setForm({ ...form, id: event.target.value })
                      }
                      placeholder="hop-qua-thinh-vuong"
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500 disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-stone-400">
                      Mã SKU *
                    </label>
                    <input
                      required
                      value={form.sku}
                      onChange={(event) =>
                        setForm({ ...form, sku: event.target.value })
                      }
                      placeholder="EG-2027-001"
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-sm text-stone-400">
                      Tên sản phẩm *
                    </label>
                    <input
                      required
                      value={form.name}
                      onChange={(event) =>
                        setForm({ ...form, name: event.target.value })
                      }
                      placeholder="Nhập tên sản phẩm"
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-sm text-stone-400">
                      Mô tả ngắn
                    </label>
                    <input
                      value={form.subtitle}
                      onChange={(event) =>
                        setForm({ ...form, subtitle: event.target.value })
                      }
                      placeholder="Mô tả ngắn về sản phẩm"
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-stone-400">
                      Danh mục *
                    </label>
                    <select
                      value={form.category}
                      onChange={(event) =>
                        handleCategoryChange(event.target.value as Category)
                      }
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500"
                    >
                      {CATEGORIES.map((category) => (
                        <option key={category.value} value={category.value}>
                          {category.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-stone-400">
                      Giá bán (VNĐ) *
                    </label>
                    <input
                      required
                      type="number"
                      min="0"
                      value={form.price}
                      onChange={(event) =>
                        setForm({ ...form, price: event.target.value })
                      }
                      placeholder="1500000"
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-stone-400">
                      Giá gốc (VNĐ)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.originalPrice}
                      onChange={(event) =>
                        setForm({ ...form, originalPrice: event.target.value })
                      }
                      placeholder="1800000"
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-stone-400">
                      Số lượng tồn kho *
                    </label>
                    <input
                      required
                      type="number"
                      min="0"
                      step="1"
                      value={form.stockCount}
                      onChange={(event) =>
                        setForm({ ...form, stockCount: event.target.value })
                      }
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-stone-400">
                      Nhãn sản phẩm
                    </label>
                    <input
                      value={form.badge}
                      onChange={(event) =>
                        setForm({ ...form, badge: event.target.value })
                      }
                      placeholder="Bán chạy, Cao cấp..."
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-sm text-stone-400">
                      Đường dẫn hình ảnh *
                    </label>
                    <input
                      required
                      value={form.imageUrl}
                      onChange={(event) =>
                        setForm({ ...form, imageUrl: event.target.value })
                      }
                      placeholder="/images/son_mai_gold_box.jpg"
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500"
                    />
                    {form.imageUrl && (
                      <img
                        src={form.imageUrl}
                        alt="Xem trước"
                        className="mt-3 h-32 w-32 rounded-lg border border-amber-900/30 object-cover"
                      />
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-sm text-stone-400">
                      Mô tả chi tiết *
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={form.description}
                      onChange={(event) =>
                        setForm({ ...form, description: event.target.value })
                      }
                      placeholder="Nhập mô tả chi tiết sản phẩm..."
                      className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm outline-none focus:border-amber-500"
                    />
                  </div>

                  <label className="flex items-center gap-3 text-sm text-stone-300 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={form.isFeatured}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          isFeatured: event.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-amber-500"
                    />
                    Đánh dấu là sản phẩm nổi bật
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-amber-900/30 px-6 py-5">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                  className="rounded-lg border border-stone-700 px-5 py-2.5 text-sm text-stone-300 transition hover:bg-white/5"
                >
                  Hủy
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-[#21090c] transition hover:bg-amber-400 disabled:opacity-50"
                >
                  {saving
                    ? 'Đang lưu...'
                    : editingId
                      ? 'Lưu thay đổi'
                      : 'Thêm sản phẩm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
