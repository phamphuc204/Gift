
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

type CustomerRole = 'b2b' | 'personal';
type CustomerStatus = 'active' | 'locked';

interface Customer {
  id: string;
  name: string;
  email: string;
  phone?: string;
  companyName?: string;
  role: CustomerRole;
  status: CustomerStatus;
  createdAt: string;
  updatedAt?: string;
}

interface CustomerStatistics {
  totalCustomers: number;
  activeCustomers: number;
  lockedCustomers: number;
  personalCustomers: number;
  businessCustomers: number;
}

const EMPTY_STATISTICS: CustomerStatistics = {
  totalCustomers: 0,
  activeCustomers: 0,
  lockedCustomers: 0,
  personalCustomers: 0,
  businessCustomers: 0,
};

export default function AdminCustomersPage() {
  const router = useRouter();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [statistics, setStatistics] =
    useState<CustomerStatistics>(EMPTY_STATISTICS);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Lấy danh sách khách hàng
  const fetchCustomers = useCallback(async () => {
    setLoading(true);

    try {
      const params = new URLSearchParams();

      if (search.trim()) {
        params.set('search', search.trim());
      }

      if (roleFilter !== 'all') {
        params.set('role', roleFilter);
      }

      if (statusFilter !== 'all') {
        params.set('status', statusFilter);
      }

      const response = await fetch(
        `/api/admin/customers?${params.toString()}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/?adminLogin=required');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Không thể tải danh sách khách hàng.'
        );
      }

      setCustomers(result.data.customers || []);
      setStatistics(result.data.statistics || EMPTY_STATISTICS);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Có lỗi khi tải danh sách khách hàng.'
      );
    } finally {
      setLoading(false);
    }
  }, [router, search, roleFilter, statusFilter]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  // Xem chi tiết khách hàng
  const handleViewDetail = async (customerId: string) => {
    setDetailLoading(true);
    setSelectedCustomer(null);

    try {
      const response = await fetch(
        `/api/admin/customers/${customerId}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/?adminLogin=required');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Không thể lấy thông tin khách hàng.'
        );
      }

      setSelectedCustomer(result.data);
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : 'Có lỗi khi lấy thông tin khách hàng.'
      );
    } finally {
      setDetailLoading(false);
    }
  };

  // Khóa hoặc mở khóa tài khoản
  const handleToggleStatus = async (customer: Customer) => {
    const nextStatus: CustomerStatus =
      customer.status === 'active' ? 'locked' : 'active';

    const actionText =
      nextStatus === 'locked' ? 'khóa' : 'mở khóa';

    if (
      !window.confirm(
        `Bạn có chắc muốn ${actionText} tài khoản "${customer.name}" không?`
      )
    ) {
      return;
    }

    setUpdatingId(customer.id);

    try {
      const response = await fetch(
        `/api/admin/customers/${customer.id}`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            status: nextStatus,
          }),
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/?adminLogin=required');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Không thể cập nhật trạng thái tài khoản.'
        );
      }

      alert(result.message);

      if (selectedCustomer?.id === customer.id) {
        setSelectedCustomer(result.data);
      }

      await fetchCustomers();
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : 'Có lỗi khi cập nhật tài khoản.'
      );
    } finally {
      setUpdatingId(null);
    }
  };
    // Xóa tài khoản khách hàng
    const handleDeleteCustomer = async (customer: Customer) => {
    const confirmed = window.confirm(
        `Bạn có chắc chắn muốn xóa tài khoản "${customer.name}" không?\n\n` +
        'Toàn bộ thông tin tài khoản, mật khẩu liên kết và sổ địa chỉ sẽ bị xóa. Thao tác này không thể hoàn tác.'
    );

    if (!confirmed) return;

    setDeletingId(customer.id);

    try {
        const response = await fetch(
        `/api/admin/customers/${customer.id}`,
        {
            method: 'DELETE',
            credentials: 'include',
            cache: 'no-store',
        }
        );

        const result = await response.json();

        if (response.status === 401) {
        router.replace('/?adminLogin=required');
        return;
        }

        if (!response.ok || !result.success) {
        throw new Error(
            result.message || 'Không thể xóa tài khoản khách hàng.'
        );
        }

        // Đóng modal nếu đang xem khách hàng vừa bị xóa
        if (selectedCustomer?.id === customer.id) {
        setSelectedCustomer(null);
        }

        alert(result.message || 'Đã xóa tài khoản thành công.');

        // Tải lại danh sách và thống kê
        await fetchCustomers();
    } catch (err) {
        alert(
        err instanceof Error
            ? err.message
            : 'Có lỗi khi xóa tài khoản khách hàng.'
        );
    } finally {
        setDeletingId(null);
    }
    };

  const formatDate = (value?: string) => {
    if (!value) return 'Chưa cập nhật';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Không xác định';
    }

    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  const getRoleLabel = (role: CustomerRole) => {
    return role === 'b2b' ? 'Doanh nghiệp' : 'Cá nhân';
  };

  const getStatusLabel = (status: CustomerStatus) => {
    return status === 'active' ? 'Đang hoạt động' : 'Đã khóa';
  };

  return (
    <div className="min-h-screen bg-[#160608] text-stone-100 md:flex">
      {/* SIDEBAR */}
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

          <button
            onClick={() => router.push('/admin/orders')}
            className="w-full rounded-lg px-4 py-3 text-left text-sm text-stone-400 transition hover:bg-amber-500/10 hover:text-amber-300"
          >
            ▤ Quản lý đơn hàng
          </button>

          <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-400">
            ▧ Quản lý tài khoản
          </div>
        </nav>

        <div className="border-t border-amber-900/30 p-5">
          <div className="rounded-lg bg-[#160608] p-4">
            <p className="text-xs text-stone-500">
              Tài khoản quản trị
            </p>
            <p className="mt-2 break-all text-sm text-amber-300">
              admin@elegift.vn
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Administrator
            </p>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-900/30 bg-[#1c080b] px-6 py-5 md:px-10">
          <div>
            <h2 className="text-xl font-semibold">
              Quản lý tài khoản khách hàng
            </h2>
            <p className="mt-1 text-sm text-stone-400">
              Theo dõi thông tin và trạng thái tài khoản khách hàng
            </p>
          </div>

          <button
            onClick={fetchCustomers}
            disabled={loading}
            className="rounded-lg border border-amber-500/30 px-4 py-2.5 text-sm text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-50"
          >
            ↻ Làm mới
          </button>
        </header>

        <div className="p-6 md:p-10">
          {/* STATISTICS */}
          <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
              <p className="text-sm text-stone-400">
                Tổng tài khoản
              </p>
              <p className="mt-3 text-2xl font-bold text-amber-300">
                {statistics.totalCustomers}
              </p>
            </div>

            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
              <p className="text-sm text-stone-400">
                Đang hoạt động
              </p>
              <p className="mt-3 text-2xl font-bold text-green-300">
                {statistics.activeCustomers}
              </p>
            </div>

            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
              <p className="text-sm text-stone-400">
                Đã khóa
              </p>
              <p className="mt-3 text-2xl font-bold text-red-300">
                {statistics.lockedCustomers}
              </p>
            </div>

            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
              <p className="text-sm text-stone-400">
                Khách hàng cá nhân
              </p>
              <p className="mt-3 text-2xl font-bold text-sky-300">
                {statistics.personalCustomers}
              </p>
            </div>

            <div className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
              <p className="text-sm text-stone-400">
                Khách hàng doanh nghiệp
              </p>
              <p className="mt-3 text-2xl font-bold text-purple-300">
                {statistics.businessCustomers}
              </p>
            </div>
          </section>

          {/* SEARCH AND FILTER */}
          <section className="mb-6 rounded-xl border border-amber-900/30 bg-[#21090c] p-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-2 block text-sm text-stone-400">
                  Tìm kiếm khách hàng
                </label>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tên, email, số điện thoại, công ty..."
                  className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm text-stone-100 outline-none placeholder:text-stone-600 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-stone-400">
                  Loại tài khoản
                </label>
                <select
                  value={roleFilter}
                  onChange={(event) => setRoleFilter(event.target.value)}
                  className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm text-stone-100 outline-none focus:border-amber-500"
                >
                  <option value="all">Tất cả loại tài khoản</option>
                  <option value="personal">Khách hàng cá nhân</option>
                  <option value="b2b">Khách hàng doanh nghiệp</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-stone-400">
                  Trạng thái tài khoản
                </label>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="w-full rounded-lg border border-amber-900/40 bg-[#160608] px-4 py-3 text-sm text-stone-100 outline-none focus:border-amber-500"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="active">Đang hoạt động</option>
                  <option value="locked">Đã khóa</option>
                </select>
              </div>
            </div>
          </section>

          {/* CUSTOMER TABLE */}
          <section className="overflow-hidden rounded-xl border border-amber-900/30 bg-[#21090c]">
            <div className="border-b border-amber-900/30 px-6 py-5">
              <h3 className="font-semibold">
                Danh sách tài khoản
              </h3>
              <p className="mt-1 text-sm text-stone-400">
                Tìm thấy {customers.length} tài khoản
              </p>
            </div>

            {loading ? (
              <p className="p-8 text-center text-amber-300">
                Đang tải danh sách khách hàng...
              </p>
            ) : error ? (
              <div className="p-8 text-center">
                <p className="text-red-400">{error}</p>
                <button
                  onClick={fetchCustomers}
                  className="mt-4 text-sm text-amber-300 hover:underline"
                >
                  Thử lại
                </button>
              </div>
            ) : customers.length === 0 ? (
              <div className="p-10 text-center text-stone-400">
                Không tìm thấy tài khoản khách hàng.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-[#160608] text-stone-400">
                    <tr>
                      <th className="px-5 py-4">Khách hàng</th>
                      <th className="px-4 py-4">Loại tài khoản</th>
                      <th className="px-4 py-4">Ngày đăng ký</th>
                      <th className="px-4 py-4 text-center">Trạng thái</th>
                      <th className="px-4 py-4 text-center">Thao tác</th>
                    </tr>
                  </thead>

                  <tbody>
                    {customers.map((customer) => (
                      <tr
                        key={customer.id}
                        className="border-t border-amber-900/20 transition hover:bg-amber-500/[0.03]"
                      >
                        <td className="px-5 py-4">
                          <p className="font-medium text-stone-100">
                            {customer.name}
                          </p>
                          <p className="mt-1 text-xs text-stone-400">
                            {customer.email}
                          </p>
                          <p className="mt-1 text-xs text-stone-500">
                            {customer.phone || 'Chưa có số điện thoại'}
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          {customer.role === 'b2b' ? (
                            <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs text-purple-300">
                              Doanh nghiệp
                            </span>
                          ) : (
                            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs text-sky-300">
                              Cá nhân
                            </span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-4 text-xs text-stone-300">
                          {formatDate(customer.createdAt)}
                        </td>

                        <td className="px-4 py-4 text-center">
                          {customer.status === 'active' ? (
                            <span className="whitespace-nowrap rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-xs text-green-300">
                              Đang hoạt động
                            </span>
                          ) : (
                            <span className="whitespace-nowrap rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs text-red-300">
                              Đã khóa
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => handleViewDetail(customer.id)}
                              className="rounded-lg border border-amber-500/30 px-3 py-2 text-xs text-amber-300 transition hover:bg-amber-500/10"
                            >
                              Chi tiết
                            </button>

                            <button
                              onClick={() => handleToggleStatus(customer)}
                              disabled={updatingId === customer.id}
                              className={`rounded-lg border px-3 py-2 text-xs transition disabled:opacity-50 ${
                                customer.status === 'active'
                                  ? 'border-red-500/30 text-red-300 hover:bg-red-500/10'
                                  : 'border-green-500/30 text-green-300 hover:bg-green-500/10'
                              }`}
                            >
                              {updatingId === customer.id
                                ? 'Đang xử lý...'
                                : customer.status === 'active'
                                  ? 'Khóa'
                                  : 'Mở khóa'}
                            </button>
                            <button
                                onClick={() => handleDeleteCustomer(customer)}
                                disabled={
                                    deletingId === customer.id ||
                                    updatingId === customer.id
                                }
                                className="rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                            >
                                {deletingId === customer.id ? 'Đang xóa...' : 'Xóa'}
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

      {/* CUSTOMER DETAIL MODAL */}
      {(detailLoading || selectedCustomer) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl border border-amber-500/20 bg-[#21090c] shadow-2xl">
            <div className="flex items-center justify-between border-b border-amber-900/30 px-6 py-5">
              <div>
                <h3 className="text-lg font-semibold text-amber-300">
                  Chi tiết tài khoản khách hàng
                </h3>
                <p className="mt-1 text-xs text-stone-500">
                  Thông tin hồ sơ khách hàng EleGift
                </p>
              </div>

              <button
                onClick={() => setSelectedCustomer(null)}
                className="text-2xl text-stone-400 hover:text-white"
              >
                ×
              </button>
            </div>

            {detailLoading ? (
              <p className="p-10 text-center text-amber-300">
                Đang tải thông tin khách hàng...
              </p>
            ) : selectedCustomer ? (
              <div className="space-y-5 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xl font-semibold text-stone-100">
                      {selectedCustomer.name}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                      ID: {selectedCustomer.id}
                    </p>
                  </div>

                  {selectedCustomer.status === 'active' ? (
                    <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1.5 text-xs text-green-300">
                      Đang hoạt động
                    </span>
                  ) : (
                    <span className="rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
                      Đã khóa
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg bg-[#160608] p-4">
                    <p className="text-xs text-stone-500">Email</p>
                    <p className="mt-2 break-all text-sm text-stone-200">
                      {selectedCustomer.email}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#160608] p-4">
                    <p className="text-xs text-stone-500">Số điện thoại</p>
                    <p className="mt-2 text-sm text-stone-200">
                      {selectedCustomer.phone || 'Chưa cập nhật'}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#160608] p-4">
                    <p className="text-xs text-stone-500">Loại tài khoản</p>
                    <p className="mt-2 text-sm text-stone-200">
                      {getRoleLabel(selectedCustomer.role)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#160608] p-4">
                    <p className="text-xs text-stone-500">
                      Tên doanh nghiệp
                    </p>
                    <p className="mt-2 text-sm text-stone-200">
                      {selectedCustomer.companyName || 'Không áp dụng'}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#160608] p-4">
                    <p className="text-xs text-stone-500">Ngày đăng ký</p>
                    <p className="mt-2 text-sm text-stone-200">
                      {formatDate(selectedCustomer.createdAt)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#160608] p-4">
                    <p className="text-xs text-stone-500">Cập nhật gần nhất</p>
                    <p className="mt-2 text-sm text-stone-200">
                      {formatDate(selectedCustomer.updatedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-3 border-t border-amber-900/30 pt-5">
                  <button
                    onClick={() => setSelectedCustomer(null)}
                    className="rounded-lg border border-stone-700 px-5 py-2.5 text-sm text-stone-300 transition hover:bg-white/5"
                  >
                    Đóng
                  </button>

                  <button
                    onClick={() =>
                      handleToggleStatus(selectedCustomer)
                    }
                    disabled={updatingId === selectedCustomer.id}
                    className={`rounded-lg px-5 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                      selectedCustomer.status === 'active'
                        ? 'bg-red-500/15 text-red-300 hover:bg-red-500/25'
                        : 'bg-green-500/15 text-green-300 hover:bg-green-500/25'
                    }`}
                  >
                    {selectedCustomer.status === 'active'
                      ? 'Khóa tài khoản'
                      : 'Mở khóa tài khoản'}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
