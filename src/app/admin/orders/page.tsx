
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

interface Order {
  id: string;
  orderCode: string;
  recipientName: string;
  phone: string;
  email?: string;
  address?: string;
  city?: string;
  district?: string;
  createdAt: string;
  updatedAt?: string;
  grandTotal: number;
  status: string;
  statusText?: string;
  paymentMethod?: string;
  items?: Array<{
    productName?: string;
    name?: string;
    quantity: number;
    unitPrice?: number;
    subtotal?: number;
    selectedVariantLabel?: string;
  }>;
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'packaging', label: 'Chờ xử lý' },
  { value: 'shipping', label: 'Đang giao hàng' },
  { value: 'delivered', label: 'Đã giao hàng' },
  { value: 'cancelled', label: 'Đã hủy' },
];

const STATUS_STYLES: Record<string, string> = {
  packaging: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  shipping: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  delivered: 'border-green-500/30 bg-green-500/10 text-green-300',
  cancelled: 'border-red-500/30 bg-red-500/10 text-red-300',
};

const STATUS_LABELS: Record<string, string> = {
  packaging: 'Chờ xử lý',
  shipping: 'Đang giao hàng',
  delivered: 'Đã giao hàng',
  cancelled: 'Đã hủy',
};

const PAYMENT_LABELS: Record<string, string> = {
  vietqr: 'Chuyển khoản VietQR',
  cod: 'Thanh toán khi nhận hàng',
  'b2b-contract': 'Hợp đồng doanh nghiệp',
};

export default function AdminOrdersPage() {
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [updating, setUpdating] = useState(false);

  const fetchOrders = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/orders', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/?adminLogin=required');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Không thể tải đơn hàng.');
      }

      setOrders(result.data.orders || []);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Có lỗi khi tải đơn hàng.'
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchOrders();

    const intervalId = window.setInterval(fetchOrders, 5000);

    return () => window.clearInterval(intervalId);
  }, [fetchOrders]);

  const filteredOrders = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch =
        !keyword ||
        order.orderCode?.toLowerCase().includes(keyword) ||
        order.recipientName?.toLowerCase().includes(keyword) ||
        order.phone?.toLowerCase().includes(keyword);

      const matchesStatus =
        statusFilter === 'all' || order.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [orders, search, statusFilter]);

  const formatVND = (value: number) =>
    new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(value || 0);

  const formatDate = (value: string) => {
    if (!value) return '—';

    return new Date(value).toLocaleString('vi-VN');
  };

  const openOrderDetail = async (id: string) => {
    setDetailLoading(true);
    setSelectedOrder(null);

    try {
      const response = await fetch(`/api/admin/orders/${id}`, {
        credentials: 'include',
        cache: 'no-store',
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/?adminLogin=required');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Không thể tải chi tiết đơn hàng.');
      }

      setSelectedOrder(result.data);
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : 'Không thể tải chi tiết đơn hàng.'
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const updateOrderStatus = async (id: string, status: string) => {
    const label = STATUS_LABELS[status];

    if (!window.confirm(`Bạn có chắc muốn cập nhật đơn hàng thành "${label}"?`)) {
      return;
    }

    setUpdating(true);

    try {
      const response = await fetch(`/api/admin/orders/${id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/?adminLogin=required');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Cập nhật trạng thái thất bại.');
      }

      setSelectedOrder(result.data);
      await fetchOrders();

      alert('Cập nhật trạng thái đơn hàng thành công.');
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật trạng thái.'
      );
    } finally {
      setUpdating(false);
    }
  };

  const statusBadge = (status: string, statusText?: string) => (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium ${
        STATUS_STYLES[status] || 'border-stone-500/30 text-stone-300'
      }`}
    >
      {statusText || STATUS_LABELS[status] || status}
    </span>
  );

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

          <button
            onClick={() => router.push('/admin/products')}
            className="w-full rounded-lg px-4 py-3 text-left text-sm text-stone-400 transition hover:bg-amber-500/10 hover:text-amber-300"
          >
            ▣ Quản lý sản phẩm
          </button>

          <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-400">
            ▤ Quản lý đơn hàng
          </div>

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
            <h2 className="text-xl font-semibold">Quản lý đơn hàng</h2>
            <p className="mt-1 text-sm text-stone-400">
              Theo dõi và xử lý đơn hàng của khách hàng
            </p>
          </div>

          <button
            onClick={fetchOrders}
            className="rounded-lg border border-amber-500/30 px-4 py-2.5 text-sm text-amber-300 transition hover:bg-amber-500/10"
          >
            ↻ Làm mới
          </button>
        </header>

        <div className="p-6 md:p-10">

            <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
                <p className="text-sm text-stone-400">Tổng đơn hàng</p>
                <p className="mt-3 text-2xl font-bold text-amber-300">
                {orders.length}
                </p>
            </div>

            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
                <p className="text-sm text-stone-400">Chờ xử lý</p>
                <p className="mt-3 text-2xl font-bold text-amber-300">
                {orders.filter((order) => order.status === 'packaging').length}
                </p>
            </div>

            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
                <p className="text-sm text-stone-400">Đang giao hàng</p>
                <p className="mt-3 text-2xl font-bold text-blue-300">
                {orders.filter((order) => order.status === 'shipping').length}
                </p>
            </div>

            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
                <p className="text-sm text-stone-400">Đã giao hàng</p>
                <p className="mt-3 text-2xl font-bold text-green-300">
                {orders.filter((order) => order.status === 'delivered').length}
                </p>
            </div>

            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5 sm:col-span-2 xl:col-span-4">
                <p className="text-sm text-stone-400">Đã hủy</p>
                <p className="mt-3 text-2xl font-bold text-red-300">
                {orders.filter((order) => order.status === 'cancelled').length}
                </p>
            </div>
            </section>


          <section className="mb-6 rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="md:col-span-2">
                <label className="mb-2 block text-sm text-stone-400">
                  Tìm kiếm đơn hàng
                </label>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nhập mã đơn, tên khách hàng hoặc số điện thoại..."
                  className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm text-stone-100 outline-none placeholder:text-stone-600 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-stone-400">
                  Lọc theo trạng thái
                </label>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm text-stone-100 outline-none focus:border-amber-500"
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-amber-900/30 bg-[#21090c]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-900/30 px-6 py-5">
              <div>
                <h3 className="font-semibold">Danh sách đơn hàng</h3>
                <p className="mt-1 text-sm text-stone-400">
                  Tìm thấy {filteredOrders.length} đơn hàng
                </p>
              </div>
              <span className="text-xs text-stone-500">
                Tự động cập nhật mỗi 5 giây
              </span>
            </div>

            {loading ? (
              <p className="p-8 text-center text-amber-300">
                Đang tải danh sách đơn hàng...
              </p>
            ) : error ? (
              <div className="p-8 text-center">
                <p className="text-red-400">{error}</p>
                <button
                  onClick={fetchOrders}
                  className="mt-4 text-sm text-amber-300 hover:underline"
                >
                  Thử lại
                </button>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="flex min-h-48 flex-col items-center justify-center px-5 text-center">
                <p className="text-3xl text-amber-500/50">▤</p>
                <p className="mt-3 text-stone-300">Không tìm thấy đơn hàng</p>
                <p className="mt-1 text-sm text-stone-500">
                  Thử thay đổi từ khóa hoặc bộ lọc.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-[#160608] text-stone-400">
                    <tr>
                      <th className="px-5 py-4">Mã đơn hàng</th>
                      <th className="px-5 py-4">Khách hàng</th>
                      <th className="px-5 py-4">Ngày đặt</th>
                      <th className="px-5 py-4">Tổng tiền</th>
                      <th className="px-5 py-4">Trạng thái</th>
                      <th className="px-5 py-4 text-center">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => (
                      <tr
                        key={order.id}
                        className="border-t border-amber-900/20 transition hover:bg-amber-500/[0.03]"
                      >
                        <td className="px-5 py-4 font-medium text-amber-300">
                          {order.orderCode}
                        </td>
                        <td className="px-5 py-4">
                          <p>{order.recipientName}</p>
                          <p className="mt-1 text-xs text-stone-500">
                            {order.phone}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-stone-400">
                          {formatDate(order.createdAt)}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-amber-200">
                          {formatVND(order.grandTotal)}
                        </td>
                        <td className="px-5 py-4">
                          {statusBadge(order.status, order.statusText)}
                        </td>
                        <td className="px-5 py-4 text-center">
                          <button
                            onClick={() => openOrderDetail(order.id)}
                            className="rounded-lg border border-amber-500/30 px-3 py-2 text-xs text-amber-300 transition hover:bg-amber-500/10"
                          >
                            Xem chi tiết
                          </button>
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

      {(detailLoading || selectedOrder) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl border border-amber-500/20 bg-[#21090c] shadow-2xl">
            <div className="flex items-center justify-between border-b border-amber-900/30 px-6 py-5">
              <div>
                <h3 className="text-lg font-semibold text-amber-300">
                  Chi tiết đơn hàng
                </h3>
                <p className="mt-1 text-xs text-stone-500">
                  Thông tin đơn hàng EleGift
                </p>
              </div>

              <button
                onClick={() => setSelectedOrder(null)}
                className="text-2xl text-stone-400 hover:text-white"
              >
                ×
              </button>
            </div>

            {detailLoading ? (
              <p className="p-10 text-center text-amber-300">
                Đang tải chi tiết...
              </p>
            ) : selectedOrder ? (
              <div className="max-h-[75vh] space-y-6 overflow-y-auto p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-stone-500">Mã đơn hàng</p>
                    <p className="mt-1 font-semibold text-amber-300">
                      {selectedOrder.orderCode}
                    </p>
                  </div>
                  {statusBadge(selectedOrder.status, selectedOrder.statusText)}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-stone-500">Người nhận</p>
                    <p className="mt-1">{selectedOrder.recipientName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-stone-500">Số điện thoại</p>
                    <p className="mt-1">{selectedOrder.phone}</p>
                  </div>
                  <div>
                    <p className="text-xs text-stone-500">Email</p>
                    <p className="mt-1 break-all">
                      {selectedOrder.email || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-stone-500">Ngày đặt</p>
                    <p className="mt-1">
                      {formatDate(selectedOrder.createdAt)}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-xs text-stone-500">Địa chỉ nhận hàng</p>
                    <p className="mt-1">
                      {[selectedOrder.address, selectedOrder.district, selectedOrder.city]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-xs text-stone-500">Phương thức thanh toán</p>
                    <p className="mt-1">
                      {PAYMENT_LABELS[selectedOrder.paymentMethod || ''] ||
                        selectedOrder.paymentMethod ||
                        '—'}
                    </p>
                  </div>
                </div>

                <div className="border-t border-amber-900/30 pt-5">
                  <h4 className="mb-3 font-semibold text-amber-300">
                    Sản phẩm trong đơn hàng
                  </h4>

                  {selectedOrder.items?.length ? (
                    <div className="space-y-3">
                      {selectedOrder.items.map((item, index) => (
                        <div
                          key={index}
                          className="flex justify-between gap-4 rounded-lg bg-[#160608] p-4"
                        >
                          <div>
                            <p className="text-sm">
                              {item.productName || item.name || 'Sản phẩm'}
                            </p>
                            {item.selectedVariantLabel && (
                              <p className="mt-1 text-xs text-stone-500">
                                Phiên bản: {item.selectedVariantLabel}
                              </p>
                            )}
                            <p className="mt-1 text-xs text-stone-500">
                              Số lượng: {item.quantity}
                            </p>
                          </div>
                          <p className="whitespace-nowrap text-sm text-amber-200">
                            {formatVND(
                              item.subtotal ??
                                (item.unitPrice || 0) * item.quantity
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-stone-500">
                      Không có thông tin sản phẩm.
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-amber-900/30 pt-5">
                  <span className="font-semibold">Tổng thanh toán</span>
                  <span className="text-xl font-bold text-amber-300">
                    {formatVND(selectedOrder.grandTotal)}
                  </span>
                </div>

                <div className="border-t border-amber-900/30 pt-5">
                  <label className="mb-2 block text-sm text-stone-400">
                    Cập nhật trạng thái đơn hàng
                  </label>

                  <select
                    value={selectedOrder.status}
                    disabled={updating}
                    onChange={(event) =>
                      updateOrderStatus(selectedOrder.id, event.target.value)
                    }
                    className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm text-stone-100 outline-none focus:border-amber-500 disabled:opacity-50"
                  >
                    {STATUS_OPTIONS.filter((option) => option.value !== 'all').map(
                      (option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      )
                    )}
                  </select>

                  {updating && (
                    <p className="mt-2 text-xs text-amber-300">
                      Đang cập nhật trạng thái...
                    </p>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
