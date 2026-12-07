import React, { useEffect, useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Search,
  Calendar,
  ShoppingBag,
  ReceiptText,
  FilterX,
  Package
} from 'lucide-react';
import { supabase, formatRM, formatDateTime, formatDateOnly } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export default function SalesRecords() {
  const { isAdmin } = useAuth();

  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Penapis Carian
  const [teacherSearch, setTeacherSearch] = useState('');
  const [trxSearch, setTrxSearch] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [filterDate, setFilterDate] = useState(''); // YYYY-MM-DD
  const [filterMonth, setFilterMonth] = useState(''); // YYYY-MM

  const fetchAllSales = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { data, error } = await supabase
        .from('sales')
        .select(`
          *,
          sale_items (
            id,
            product_id,
            product_code_snapshot,
            product_name_snapshot,
            unit_price,
            quantity,
            subtotal
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSales(data || []);
    } catch (err) {
      console.error('Ralat memuatkan rekod belian:', err);
      setErrorMsg('Gagal memuatkan rekod belian daripada pangkalan data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllSales();
  }, []);

  // Tapis rekod jualan
  const filteredSales = useMemo(() => {
    return sales.filter((sale) => {
      const matchTeacher =
        !teacherSearch.trim() ||
        sale.teacher_name_snapshot?.toLowerCase().includes(teacherSearch.toLowerCase());

      const matchTrx =
        !trxSearch.trim() ||
        sale.transaction_no?.toLowerCase().includes(trxSearch.toLowerCase());

      const matchItem =
        !itemSearch.trim() ||
        sale.sale_items?.some(
          (si) =>
            si.product_name_snapshot?.toLowerCase().includes(itemSearch.toLowerCase()) ||
            si.product_code_snapshot?.toLowerCase().includes(itemSearch.toLowerCase())
        );

      // Penukaran tarikh tempatan Malaysia (YYYY-MM-DD)
      const localDateObj = new Date(sale.created_at);
      const yyyy = localDateObj.getFullYear();
      const mm = String(localDateObj.getMonth() + 1).padStart(2, '0');
      const dd = String(localDateObj.getDate()).padStart(2, '0');
      const localDateStr = `${yyyy}-${mm}-${dd}`;
      const localMonthStr = `${yyyy}-${mm}`;

      const matchDate = !filterDate || localDateStr === filterDate;
      const matchMonth = !filterMonth || localMonthStr === filterMonth;

      return matchTeacher && matchTrx && matchItem && matchDate && matchMonth;
    });
  }, [sales, teacherSearch, trxSearch, itemSearch, filterDate, filterMonth]);

  // Statistik hasil penapisan
  const summaryStats = useMemo(() => {
    const totalTransactions = filteredSales.length;
    const totalRevenue = filteredSales.reduce(
      (sum, s) => sum + Number(s.total_amount || 0),
      0
    );
    const totalUnits = filteredSales.reduce(
      (sum, s) => sum + Number(s.total_quantity || 0),
      0
    );
    return { totalTransactions, totalRevenue, totalUnits };
  }, [filteredSales]);

  const resetFilters = () => {
    setTeacherSearch('');
    setTrxSearch('');
    setItemSearch('');
    setFilterDate('');
    setFilterMonth('');
  };

  // =========================================================================
  // EKSPORT KE EXCEL (SheetJS / XLSX) - 2 HELAIAN LENGKAP
  // =========================================================================
  const handleExportExcel = () => {
    if (!isAdmin || filteredSales.length === 0) return;

    // Helaian 1: Ringkasan Jualan
    const summaryRows = filteredSales.map((sale, index) => ({
      'Bil.': index + 1,
      'No. Transaksi': sale.transaction_no,
      'Tarikh & Masa': formatDateTime(sale.created_at),
      'Nama Guru': sale.teacher_name_snapshot,
      'Bil. Jenis Item': sale.total_items,
      'Jumlah Kuantiti (Unit)': sale.total_quantity,
      'Jumlah Keseluruhan (RM)': Number(sale.total_amount).toFixed(2),
    }));

    // Baris jumlah keseluruhan di bawah Helaian 1
    summaryRows.push({
      'Bil.': '',
      'No. Transaksi': '',
      'Tarikh & Masa': '',
      'Nama Guru': 'JUMLAH KESELURUHAN',
      'Bil. Jenis Item': '',
      'Jumlah Kuantiti (Unit)': summaryStats.totalUnits,
      'Jumlah Keseluruhan (RM)': summaryStats.totalRevenue.toFixed(2),
    });

    // Helaian 2: Butiran Belian (Setiap item setiap transaksi)
    const detailRows = [];
    let detailCounter = 1;
    filteredSales.forEach((sale) => {
      (sale.sale_items || []).forEach((item) => {
        detailRows.push({
          'Bil.': detailCounter++,
          'No. Transaksi': sale.transaction_no,
          'Tarikh': formatDateOnly(sale.created_at),
          'Tarikh & Masa': formatDateTime(sale.created_at),
          'Nama Guru': sale.teacher_name_snapshot,
          'Kod Item': item.product_code_snapshot,
          'Nama Item': item.product_name_snapshot,
          'Harga Seunit (RM)': Number(item.unit_price).toFixed(2),
          'Kuantiti': item.quantity,
          'Jumlah Harga Item (RM)': Number(item.subtotal).toFixed(2),
          'Jumlah Transaksi (RM)': Number(sale.total_amount).toFixed(2),
        });
      });
    });

    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    const wsDetails = XLSX.utils.json_to_sheet(detailRows);

    // Tetapkan lebar lajur supaya kemas apabila dibuka di Excel
    wsSummary['!cols'] = [
      { wch: 6 },
      { wch: 20 },
      { wch: 22 },
      { wch: 28 },
      { wch: 16 },
      { wch: 22 },
      { wch: 24 },
    ];

    wsDetails['!cols'] = [
      { wch: 6 },
      { wch: 20 },
      { wch: 14 },
      { wch: 22 },
      { wch: 26 },
      { wch: 14 },
      { wch: 32 },
      { wch: 18 },
      { wch: 12 },
      { wch: 22 },
      { wch: 22 },
    ];

    XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Jualan');
    XLSX.utils.book_append_sheet(wb, wsDetails, 'Butiran Belian');

    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Rekod_Jualan_PASTI_Al_Ihsan_${dateStamp}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header Halaman & Butang Eksport Excel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Rekod Belian Guru
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Senarai penuh transaksi belian barangan PASTI Al-Ihsan oleh semua Guru.
          </p>
        </div>

        <button
          onClick={handleExportExcel}
          disabled={filteredSales.length === 0}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-pasti-green hover:bg-pasti-darkGreen text-white text-sm font-extrabold shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>EKSPORT KE EXCEL</span>
        </button>
      </div>

      {/* Kad Ringkasan Hasil Penapisan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-pasti-green flex items-center justify-center shrink-0">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase">
              Jumlah Hasil Jualan
            </p>
            <p className="text-2xl font-extrabold text-pasti-green mt-0.5">
              {formatRM(summaryStats.totalRevenue)}
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <ReceiptText className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase">
              Jumlah Transaksi
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-0.5">
              {summaryStats.totalTransactions} <span className="text-xs font-medium text-slate-400">rekod</span>
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase">
              Jumlah Unit Terjual
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-0.5">
              {summaryStats.totalUnits} <span className="text-xs font-medium text-slate-400">unit</span>
            </p>
          </div>
        </div>
      </div>

      {/* Bahagian Carian & Penapis */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={teacherSearch}
              onChange={(e) => setTeacherSearch(e.target.value)}
              placeholder="Cari nama Guru..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-pasti-green focus:outline-none"
            />
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={trxSearch}
              onChange={(e) => setTrxSearch(e.target.value)}
              placeholder="No. transaksi (TRX-...)"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-pasti-green focus:outline-none"
            />
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Cari nama item..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-pasti-green focus:outline-none"
            />
          </div>

          <div className="relative">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="date"
              value={filterDate}
              onChange={(e) => {
                setFilterDate(e.target.value);
                if (e.target.value) setFilterMonth('');
              }}
              title="Tapis mengikut tarikh tepat"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-pasti-green focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => {
                setFilterMonth(e.target.value);
                if (e.target.value) setFilterDate('');
              }}
              title="Tapis mengikut bulan"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-pasti-green focus:outline-none"
            />
            {(teacherSearch || trxSearch || itemSearch || filterDate || filterMonth) && (
              <button
                onClick={resetFilters}
                className="p-2.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 shrink-0"
                title="Set semula penapis"
              >
                <FilterX className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {errorMsg}
        </div>
      )}

      {/* Jadual Rekod Transaksi */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">No. Transaksi</th>
                <th className="py-3.5 px-4">Tarikh & Masa</th>
                <th className="py-3.5 px-4">Nama Guru</th>
                <th className="py-3.5 px-4">Butiran Item (Kuantiti × Harga)</th>
                <th className="py-3.5 px-4 text-right">Jumlah Transaksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    Memuatkan rekod belian...
                  </td>
                </tr>
              ) : filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    Tiada rekod transaksi belian ditemui.
                  </td>
                </tr>
              ) : (
                filteredSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-4 px-4 font-mono text-xs font-extrabold text-pasti-green whitespace-nowrap">
                      {sale.transaction_no}
                    </td>
                    <td className="py-4 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(sale.created_at)}
                    </td>
                    <td className="py-4 px-4 font-bold text-slate-900">
                      {sale.teacher_name_snapshot}
                    </td>
                    <td className="py-4 px-4">
                      <div className="space-y-1.5">
                        {(sale.sale_items || []).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-4 text-xs bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100"
                          >
                            <span className="font-semibold text-slate-800">
                              {item.product_name_snapshot}{' '}
                              <span className="text-slate-400 font-normal">
                                ({item.quantity} × {formatRM(item.unit_price)})
                              </span>
                            </span>
                            <span className="font-bold text-slate-700 shrink-0">
                              {formatRM(item.subtotal)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-right whitespace-nowrap">
                      <p className="text-base font-extrabold text-slate-900">
                        {formatRM(sale.total_amount)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {sale.total_quantity} unit keseluruhan
                      </p>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}