
'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface Order {
  id: string;
  orderCode: string;
  recipientName: string;
  phone: string;
  createdAt: string;
  grandTotal: number;
  status: string;
  statusText?: string;
}

interface DashboardData {
  statistics: {
    totalOrders: number;
    totalRevenue: number;
    pendingOrders: number;
    totalProducts: number;
  };
  recentOrders: Order[];
}

export default function AdminPage() {
  const router = useRouter();

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let isFetching = false;

    async function fetchDashboard() {
      if (isFetching) return;

      isFetching = true;

      try {
        const response = await fetch('/api/admin/dashboard', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        });

        const result = await response.json();

        if (response.status === 401) {
          if (isMounted) {
            router.replace('/?adminLogin=required');
          }
          return;
        }

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || 'Không thể tải Dashboard.'
          );
        }

        if (isMounted) {
          setDashboard(result.data);
          setError('');
        }
      } catch (err) {
        if (isMounted && !dashboard) {
          setError(
            err instanceof Error
              ? err.message
              : 'Có lỗi khi tải dữ liệu.'
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }

        isFetching = false;
      }
    }

    fetchDashboard();

    const intervalId = window.setInterval(() => {
      fetchDashboard();
    }, 3000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchDashboard();
      }
    };

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    );

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);

      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      );
    };
  }, [router]);

  const handleLogout = async () => {
    if (loggingOut) return;

    try {
      setLoggingOut(true);

      const response = await fetch('/api/admin/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Đăng xuất thất bại.');
      }

      router.replace('/?adminLogin=required');
      router.refresh();
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : 'Không thể đăng xuất.'
      );
    } finally {
      setLoggingOut(false);
    }
  };

  const formatVND = (value: number) =>
    new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(value);

  const statistics = [
    {
      label: 'Tổng đơn hàng',
      value: dashboard?.statistics.totalOrders ?? 0,
      icon: '▤',
    },
    {
      label: 'Doanh thu',
      value: formatVND(dashboard?.statistics.totalRevenue ?? 0),
      icon: '₫',
    },
    {
      label: 'Đơn chờ xử lý',
      value: dashboard?.statistics.pendingOrders ?? 0,
      icon: '◷',
    },
    {
      label: 'Sản phẩm',
      value: dashboard?.statistics.totalProducts ?? 0,
      icon: '▣',
    },
  ];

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

          <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-400">
            ▦ Tổng quan
          </div>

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

          <button
            onClick={() => router.push('/admin/customers')}
            className="w-full rounded-lg px-4 py-3 text-left text-sm text-stone-400 transition hover:bg-amber-500/10 hover:text-amber-300"
          >
            ▤ Quản lý tài khoản
          </button>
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

      <main className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-900/30 bg-[#1c080b] px-6 py-5 md:px-10">
          <div>
            <h2 className="text-xl font-semibold">
              Trang quản trị
            </h2>
            <p className="mt-1 text-sm text-stone-400">
              Quản lý hoạt động kinh doanh EleGift
            </p>
          </div>

          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="rounded-lg border border-red-500/40 px-5 py-2.5 text-sm text-red-300 hover:bg-red-500/10 disabled:opacity-50"
          >
            {loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}
          </button>
        </header>

        <div className="p-6 md:p-10">
          <section className="mb-8 rounded-2xl border border-amber-500/20 bg-gradient-to-r from-[#3b1015] to-[#211014] p-7">
            <p className="text-sm text-amber-300">
              ELEGIFT MANAGEMENT SYSTEM
            </p>
            <h3 className="mt-3 text-2xl font-bold md:text-3xl">
              Chào mừng trở lại, Admin!
            </h3>
            <p className="mt-3 text-sm text-stone-300">
              Theo dõi và quản lý hoạt động cửa hàng tại đây.
            </p>
          </section>

          <section>
            <h3 className="text-lg font-semibold">
              Tổng quan kinh doanh
            </h3>
            <p className="mt-1 text-sm text-stone-400">
              Dữ liệu được lấy từ API quản trị
            </p>

            {loading ? (
              <p className="mt-6 text-amber-300">
                Đang tải dữ liệu...
              </p>
            ) : error ? (
              <p className="mt-6 text-red-400">{error}</p>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {statistics.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-amber-900/30 bg-[#21090c] p-5"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-stone-400">
                        {item.label}
                      </p>
                      <span className="text-2xl text-amber-400">
                        {item.icon}
                      </span>
                    </div>
                    <p className="mt-5 break-words text-xl font-semibold text-amber-200">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="mt-10 overflow-hidden rounded-xl border border-amber-900/30 bg-[#21090c]">
            <div className="border-b border-amber-900/30 px-6 py-5">
              <h3 className="font-semibold">
                Đơn hàng gần đây
              </h3>
              <p className="mt-1 text-sm text-stone-400">
                5 đơn hàng mới nhất
              </p>
            </div>

            {loading ? (
              <p className="p-6 text-sm text-stone-400">
                Đang tải...
              </p>
            ) : error ? (
              <p className="p-6 text-sm text-red-400">{error}</p>
            ) : dashboard?.recentOrders.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="bg-[#160608] text-stone-400">
                    <tr>
                      <th className="px-6 py-4">Mã đơn hàng</th>
                      <th className="px-6 py-4">Khách hàng</th>
                      <th className="px-6 py-4">Ngày đặt</th>
                      <th className="px-6 py-4">Tổng tiền</th>
                      <th className="px-6 py-4">Trạng thái</th>
                    </tr>
                  </thead>

                  <tbody>
                    {dashboard.recentOrders.map((order) => (
                      <tr
                        key={order.id}
                        className="border-t border-amber-900/20"
                      >
                        <td className="px-6 py-4 font-medium text-amber-300">
                          {order.orderCode}
                        </td>
                        <td className="px-6 py-4">
                          <div>{order.recipientName}</div>
                          <div className="mt-1 text-xs text-stone-500">
                            {order.phone}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-stone-400">
                          {new Date(order.createdAt).toLocaleDateString('vi-VN')}
                        </td>
                        <td className="px-6 py-4 text-amber-200">
                          {formatVND(order.grandTotal)}
                        </td>
                        <td className="px-6 py-4 text-stone-300">
                          {order.statusText || order.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex min-h-40 items-center justify-center text-sm text-stone-400">
                Chưa có đơn hàng nào.
              </div>
            )}
          </section>

          <p className="mt-8 text-center text-xs text-stone-600">
            © 2027 EleGift. Admin Management System.
          </p>
        </div>
      </main>
    </div>
  );
}
