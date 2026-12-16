import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Layers,
  CheckCircle2,
  Wallet,
  TrendingUp,
  CalendarDays,
  AlertTriangle,
  Award,
  Clock,
  ArrowRight,
  RefreshCw,
  ShoppingCart
} from 'lucide-react';
import { supabase, formatRM, formatDateTime } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { isAdmin, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [products, setProducts] = useState([]);
  const [stats, setStats] = useState({
    totalItemTypes: 0,
    totalStockUnits: 0,
    activeItemsCount: 0,
    totalInventoryValue: 0,
    todaySales: 0,
    monthSales: 0,
  });
  const [topSelling, setTopSelling] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [recentSales, setRecentSales] = useState([]);

  const loadDashboardData = async () => {
    setLoading(true);
    setError('');
    try {
      // 1. Ambil senarai produk berserta kategori (RLS automatik tapis mengikut peranan)
      const { data: prodData, error: prodErr } = await supabase
        .from('products')
        .select('*, categories(name)')
        .order('name', { ascending: true });

      if (prodErr) {
      console.error('RALAT JADUAL PRODUCTS:', prodErr);
      throw prodErr;
      }
      const itemList = prodData || [];
      setProducts(itemList);

      // Kira statistik inventori daripada data sebenar
      const totalItemTypes = itemList.length;
      const totalStockUnits = itemList.reduce((acc, item) => acc + Number(item.stock_quantity || 0), 0);
      const activeItemsCount = itemList.filter((item) => item.is_active).length;
      const totalInventoryValue = itemList.reduce(
        (acc, item) => acc + Number(item.price || 0) * Number(item.stock_quantity || 0),
        0
      );

      // Item stok rendah (baki <= min_stock_alert)
      const lowStocks = itemList
        .filter((item) => item.is_active && item.stock_quantity <= item.min_stock_alert)
        .sort((a, b) => a.stock_quantity - b.stock_quantity);
      setLowStockItems(lowStocks);

      // 2. Ambil rekod jualan (RLS memastikan Admin dapat semua, Guru hanya dapat rekod sendiri)
      const { data: salesData, error: salesErr } = await supabase
        .from('sales')
        .select('*')
        .order('created_at', { ascending: false });

      if (salesErr) throw salesErr;
      const allSales = salesData || [];

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

      const todaySales = allSales
        .filter((s) => new Date(s.created_at).getTime() >= startOfToday)
        .reduce((sum, s) => sum + Number(s.total_amount || 0), 0);

      const monthSales = allSales
        .filter((s) => new Date(s.created_at).getTime() >= startOfMonth)
        .reduce((sum, s) => sum + Number(s.total_amount || 0), 0);

      setRecentSales(allSales.slice(0, 6));

      setStats({
        totalItemTypes,
        totalStockUnits,
        activeItemsCount,
        totalInventoryValue,
        todaySales,
        monthSales,
      });

      // 3. Ambil butiran jualan untuk kira item paling banyak dijual
      const { data: saleItemsData, error: siErr } = await supabase
        .from('sale_items')
        .select('product_id, product_name_snapshot, product_code_snapshot, quantity, subtotal');

      if (!siErr && saleItemsData) {
        const grouped = {};
        saleItemsData.forEach((row) => {
          const key = row.product_id;
          if (!grouped[key]) {
            grouped[key] = {
              product_id: key,
              name: row.product_name_snapshot,
              code: row.product_code_snapshot,
              totalQty: 0,
              totalRevenue: 0,
            };
          }
          grouped[key].totalQty += Number(row.quantity || 0);
          grouped[key].totalRevenue += Number(row.subtotal || 0);
        });

        const sortedTop = Object.values(grouped)
          .sort((a, b) => b.totalQty - a.totalQty)
          .slice(0, 5);
        setTopSelling(sortedTop);
      }
    } catch (err) {
      console.error('RALAT DASHBOARD SEBENAR:', err);
      setError(`Ralat Dashboard: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="w-10 h-10 border-4 border-pasti-green border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm font-medium text-slate-600">Memuatkan data sebenar sistem...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Dashboard {isAdmin ? 'Pentadbir (Admin)' : 'Guru'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Selamat datang, <span className="font-semibold text-slate-700">{profile?.full_name}</span>. Berikut ialah ringkasan terkini PASTI Al-Ihsan.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={loadDashboardData}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold shadow-2xs transition"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Segar Semula</span>
          </button>
          <Link
            to="/inventori"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-pasti-green hover:bg-pasti-darkGreen text-white text-sm font-bold shadow-sm transition"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>{isAdmin ? 'Urus Inventori' : 'Mula Belian'}</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      {/* 6 KAD STATISTIK UTAMA (Ditapis mengikut peranan Admin vs Guru) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* 1. Jumlah Jenis Item */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-pasti-green flex items-center justify-center shrink-0">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Jumlah Jenis Item
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-0.5">
              {stats.totalItemTypes} <span className="text-xs font-medium text-slate-400">jenis</span>
            </p>
          </div>
        </div>

        {/* 2. Jumlah Keseluruhan Stok */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Jumlah Keseluruhan Stok
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-0.5">
              {stats.totalStockUnits} <span className="text-xs font-medium text-slate-400">unit</span>
            </p>
          </div>
        </div>

        {/* 3. Jumlah Item Aktif Untuk Dijual */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Item Aktif Untuk Dijual
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-0.5">
              {stats.activeItemsCount} <span className="text-xs font-medium text-slate-400">item</span>
            </p>
          </div>
        </div>

        {/* Kad Kewangan Sulit - ADMIN SAHAJA */}
        {isAdmin && (
          <>
            {/* 4. Jumlah Nilai Keseluruhan Stok */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Wallet className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Nilai Keseluruhan Stok
                </p>
                <p className="text-2xl font-extrabold text-slate-900 mt-0.5">
                  {formatRM(stats.totalInventoryValue)}
                </p>
              </div>
            </div>

            {/* 5. Jumlah Jualan Hari Ini */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <TrendingUp className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Jumlah Jualan Hari Ini
                </p>
                <p className="text-2xl font-extrabold text-pasti-green mt-0.5">
                  {formatRM(stats.todaySales)}
                </p>
              </div>
            </div>

            {/* 6. Jumlah Jualan Bulan Ini */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-pasti-darkGreen flex items-center justify-center shrink-0">
                <CalendarDays className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Jumlah Jualan Bulan Ini
                </p>
                <p className="text-2xl font-extrabold text-slate-900 mt-0.5">
                  {formatRM(stats.monthSales)}
                </p>
              </div>
            </div>
          </>
        )}

        {/* Kad Ringkasan Belian Sendiri untuk GURU */}
        {!isAdmin && (
          <>
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <TrendingUp className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Belian Anda Hari Ini
                </p>
                <p className="text-2xl font-extrabold text-pasti-green mt-0.5">
                  {formatRM(stats.todaySales)}
                </p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-pasti-darkGreen flex items-center justify-center shrink-0">
                <CalendarDays className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Belian Anda Bulan Ini
                </p>
                <p className="text-2xl font-extrabold text-slate-900 mt-0.5">
                  {formatRM(stats.monthSales)}
                </p>
              </div>
            </div>
          </>
        )}
      </div>

      {/* BARIS KEDUA: ITEM LARIS, STOK RENDAH & AKTIVITI TERKINI */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Item Paling Banyak Dijual */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 flex flex-col">
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-5 h-5 text-pasti-green" />
            <h3 className="font-bold text-slate-900 text-base">
              {isAdmin ? 'Item Paling Banyak Dijual' : 'Item Paling Kerap Anda Beli'}
            </h3>
          </div>
          {topSelling.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Belum ada rekod jualan direkodkan.
            </p>
          ) : (
            <div className="space-y-3 flex-1">
              {topSelling.map((item, idx) => (
                <div
                  key={item.product_id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-pasti-green text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-400">{item.code}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <p className="text-sm font-extrabold text-pasti-green">
                      {item.totalQty} unit
                    </p>
                    {isAdmin && (
                      <p className="text-[11px] text-slate-500">
                        {formatRM(item.totalRevenue)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Amaran Item Stok Rendah */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              <h3 className="font-bold text-slate-900 text-base">Item Stok Rendah</h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
              {lowStockItems.length} item
            </span>
          </div>
          {lowStockItems.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Semua stok item berada pada paras selamat.
            </p>
          ) : (
            <div className="space-y-2.5 flex-1 max-h-72 overflow-y-auto pr-1">
              {lowStockItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-amber-50/60 border border-amber-200/70"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.item_code} • {item.categories?.name || 'Umum'}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-extrabold shrink-0 ml-2 ${
                      item.stock_quantity === 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-200/80 text-amber-900'
                    }`}
                  >
                    Baki: {item.stock_quantity}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Aktiviti Jualan Terkini */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-sky-600" />
              <h3 className="font-bold text-slate-900 text-base">
                {isAdmin ? 'Aktiviti Jualan Terkini' : 'Belian Terkini Anda'}
              </h3>
            </div>
            {isAdmin && (
              <Link
                to="/rekod-belian"
                className="text-xs font-bold text-pasti-green hover:underline flex items-center gap-1"
              >
                Semua <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
          {recentSales.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Tiada aktiviti transaksi terkini.
            </p>
          ) : (
            <div className="space-y-2.5 flex-1">
              {recentSales.map((sale) => (
                <div
                  key={sale.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-pasti-green">
                      {sale.transaction_no}
                    </p>
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {sale.teacher_name_snapshot}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatDateTime(sale.created_at)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <p className="text-sm font-extrabold text-slate-900">
                      {formatRM(sale.total_amount)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {sale.total_quantity} unit
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* PAPARAN PECAHAN INVENTORI LENGKAP */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Pecahan Inventori Semasa
            </h3>
            <p className="text-xs text-slate-500">
              Senarai baki stok dan harga seunit setiap item dalam sistem
            </p>
          </div>
          <Link
            to="/inventori"
            className="text-xs font-bold text-pasti-green hover:underline inline-flex items-center gap-1"
          >
            Lihat Halaman Inventori Penuh <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Kod</th>
                <th className="py-3.5 px-4">Nama Item</th>
                <th className="py-3.5 px-4">Kategori</th>
                <th className="py-3.5 px-4 text-right">Harga Seunit</th>
                <th className="py-3.5 px-4 text-center">Baki Stok</th>
                {isAdmin && <th className="py-3.5 px-4 text-right">Nilai Stok</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="py-8 text-center text-slate-400">
                    Tiada item direkodkan dalam inventori.
                  </td>
                </tr>
              ) : (
                products.map((item) => {
                  const stockValue = Number(item.price || 0) * Number(item.stock_quantity || 0);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-500">
                        {item.item_code}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {item.name}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-700">
                          {item.categories?.name || 'Lain-lain'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-700">
                        {formatRM(item.price)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            item.stock_quantity === 0
                              ? 'bg-rose-100 text-rose-700'
                              : item.stock_quantity <= item.min_stock_alert
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {item.stock_quantity}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {formatRM(stockValue)}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}