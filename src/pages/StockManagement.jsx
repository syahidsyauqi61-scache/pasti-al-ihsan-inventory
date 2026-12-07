import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  PlusCircle,
  MinusCircle,
  History,
  CheckCircle2,
  AlertCircle,
  Search,
  PackageCheck
} from 'lucide-react';
import { supabase, formatDateTime } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export default function StockManagement() {
  const { isAdmin } = useAuth();

  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [bannerMsg, setBannerMsg] = useState({ type: '', text: '' });

  // Borang pelarasan stok
  const [selectedProductId, setSelectedProductId] = useState('');
  const [adjustmentType, setAdjustmentType] = useState('IN'); // 'IN', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT'
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [searchHistory, setSearchHistory] = useState('');

  const loadStockData = async () => {
    setLoading(true);
    try {
      const [prodRes, movRes] = await Promise.all([
        supabase
          .from('products')
          .select('id, item_code, name, stock_quantity, min_stock_alert, categories(name)')
          .order('name', { ascending: true }),
        supabase
          .from('stock_movements')
          .select(`
            *,
            products (item_code, name),
            profiles (full_name)
          `)
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (prodRes.error) throw prodRes.error;
      if (movRes.error) throw movRes.error;

      setProducts(prodRes.data || []);
      setMovements(movRes.data || []);

      if (!selectedProductId && prodRes.data?.length > 0) {
        setSelectedProductId(prodRes.data[0].id);
      }
    } catch (err) {
      console.error('Ralat memuatkan data stok:', err);
      setBannerMsg({
        type: 'error',
        text: 'Gagal memuatkan rekod pergerakan stok. Sila cuba sebentar lagi.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStockData();
  }, []);

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  const handleAdjustStock = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;

    const qtyNum = parseInt(quantity, 10);
    if (!selectedProductId || isNaN(qtyNum) || qtyNum <= 0) {
      setBannerMsg({ type: 'error', text: 'Sila pilih item dan masukkan kuantiti yang sah (> 0).' });
      return;
    }

    if (!reason.trim()) {
      setBannerMsg({ type: 'error', text: 'Sila masukkan catatan sebab pelarasan stok.' });
      return;
    }

    setSubmitting(true);
    setBannerMsg({ type: '', text: '' });

    try {
      const { data, error } = await supabase.rpc('adjust_product_stock', {
        p_product_id: selectedProductId,
        p_adjustment_type: adjustmentType,
        p_quantity: qtyNum,
        p_reason: reason.trim(),
      });

      if (error) throw error;

      setBannerMsg({
        type: 'success',
        text: `Stok "${selectedProduct?.name}" berjaya dikemas kini (${data.previous_stock} → ${data.new_stock} unit).`,
      });
      setQuantity('');
      setReason('');
      await loadStockData();
    } catch (err) {
      setBannerMsg({
        type: 'error',
        text: err.message || 'Gagal melaksanakan pelarasan stok.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getMovementBadge = (type) => {
    switch (type) {
      case 'INITIAL':
        return { label: 'Stok Awal', cls: 'bg-indigo-100 text-indigo-700' };
      case 'IN':
        return { label: 'Stok Masuk', cls: 'bg-emerald-100 text-emerald-800' };
      case 'OUT_SALE':
        return { label: 'Jualan Guru', cls: 'bg-sky-100 text-sky-800' };
      case 'ADJUSTMENT_IN':
        return { label: 'Pelarasan (+)', cls: 'bg-teal-100 text-teal-800' };
      case 'ADJUSTMENT_OUT':
        return { label: 'Pelarasan (-)', cls: 'bg-rose-100 text-rose-700' };
      default:
        return { label: type, cls: 'bg-slate-100 text-slate-700' };
    }
  };

  const filteredMovements = movements.filter((m) => {
    if (!searchHistory.trim()) return true;
    const q = searchHistory.toLowerCase();
    return (
      m.products?.name?.toLowerCase().includes(q) ||
      m.products?.item_code?.toLowerCase().includes(q) ||
      m.reason?.toLowerCase().includes(q) ||
      m.profiles?.full_name?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header Halaman */}
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Pengurusan Stok</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Rekod stok masuk baharu, pelarasan inventori dan semak jejak audit pergerakan stok.
        </p>
      </div>

      {/* Mesej Status */}
      {bannerMsg.text && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-2.5 text-sm font-medium ${
            bannerMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {bannerMsg.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-pasti-green shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span>{bannerMsg.text}</span>
        </div>
      )}

      {/* Borang Stok Masuk & Pelarasan */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-6">
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-pasti-green flex items-center justify-center">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900 text-base">
              Tambah Stok Masuk / Pelarasan Stok
            </h2>
            <p className="text-xs text-slate-500">
              Setiap perubahan direkodkan secara kekal bersama nama Admin dan tarikh transaksi.
            </p>
          </div>
        </div>

        <form onSubmit={handleAdjustStock} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5">
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
              Pilih Item Inventori *
            </label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-pasti-green focus:outline-none"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.item_code}] {p.name} (Baki: {p.stock_quantity})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
              Jenis Transaksi Stok *
            </label>
            <select
              value={adjustmentType}
              onChange={(e) => setAdjustmentType(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-pasti-green focus:outline-none"
            >
              <option value="IN">+ Stok Masuk (Bekalan Baharu)</option>
              <option value="ADJUSTMENT_IN">+ Pelarasan Tambah Stok (Audit)</option>
              <option value="ADJUSTMENT_OUT">- Pelarasan Keluar / Rosak / Hilang</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
              Kuantiti (Unit) *
            </label>
            <input
              type="number"
              min="1"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="Contoh: 20"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-pasti-green focus:outline-none"
            />
          </div>

          <div className="md:col-span-9">
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
              Catatan Sebab Pelarasan *
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Terima bekalan dari pembekal PASTI Negeri / Kiraan semula stok fizikal"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-pasti-green focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={submitting || products.length === 0}
              className="w-full py-2.5 px-4 rounded-xl bg-pasti-green hover:bg-pasti-darkGreen text-white font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {adjustmentType === 'ADJUSTMENT_OUT' ? (
                <MinusCircle className="w-4 h-4" />
              ) : (
                <PlusCircle className="w-4 h-4" />
              )}
              <span>{submitting ? 'Memproses...' : 'Kemaskini Stok'}</span>
            </button>
          </div>
        </form>

        {selectedProduct && (
          <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs text-slate-600">
            <span className="flex items-center gap-1.5 font-semibold">
              <PackageCheck className="w-4 h-4 text-pasti-green" />
              Baki stok semasa bagi <strong className="text-slate-900">{selectedProduct.name}</strong>:
            </span>
            <span className="font-extrabold text-sm text-pasti-green">
              {selectedProduct.stock_quantity} unit
            </span>
          </div>
        )}
      </div>

      {/* Jadual Rekod Pergerakan Stok */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-pasti-green" />
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Rekod Pergerakan Stok (100 Terkini)
              </h3>
              <p className="text-xs text-slate-500">
                Log lengkap stok awal, stok masuk, jualan keluar dan pelarasan
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchHistory}
              onChange={(e) => setSearchHistory(e.target.value)}
              placeholder="Cari item, sebab atau nama..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-pasti-green focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Tarikh & Masa</th>
                <th className="py-3.5 px-4">Item</th>
                <th className="py-3.5 px-4">Jenis</th>
                <th className="py-3.5 px-4 text-center">Stok Awal</th>
                <th className="py-3.5 px-4 text-center">Perubahan</th>
                <th className="py-3.5 px-4 text-center">Baki Terkini</th>
                <th className="py-3.5 px-4">Catatan / Rujukan</th>
                <th className="py-3.5 px-4">Direkod Oleh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Memuatkan rekod pergerakan stok...
                  </td>
                </tr>
              ) : filteredMovements.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Tiada rekod pergerakan stok ditemui.
                  </td>
                </tr>
              ) : (
                filteredMovements.map((mov) => {
                  const badge = getMovementBadge(mov.movement_type);
                  const isPositive = mov.quantity_change > 0;
                  return (
                    <tr key={mov.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(mov.created_at)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800">{mov.products?.name}</p>
                        <p className="text-[11px] font-mono text-slate-400">
                          {mov.products?.item_code}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center text-slate-600 font-medium">
                        {mov.previous_stock}
                      </td>
                      <td
                        className={`py-3 px-4 text-center font-extrabold ${
                          isPositive ? 'text-pasti-green' : 'text-rose-600'
                        }`}
                      >
                        {isPositive ? `+${mov.quantity_change}` : mov.quantity_change}
                      </td>
                      <td className="py-3 px-4 text-center font-extrabold text-slate-900">
                        {mov.new_stock}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                        {mov.reason}
                        {mov.reference_id && (
                          <span className="block font-mono text-[11px] text-pasti-green mt-0.5">
                            Ruj: {mov.reference_id}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {mov.profiles?.full_name || '-'}
                      </td>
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