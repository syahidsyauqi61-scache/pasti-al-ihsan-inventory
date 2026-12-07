import React, { useEffect, useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Edit3,
  Trash2,
  ShoppingCart,
  Minus,
  X,
  CheckCircle2,
  AlertCircle,
  Package,
  Filter,
  ArrowUpDown,
  Image as ImageIcon,
  Trash
} from 'lucide-react';
import { supabase, formatRM } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export default function Inventory() {
  const { isAdmin, isTeacher } = useAuth();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState({ type: '', text: '' });

  // Carian, Penapis & Susunan
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [sortBy, setSortBy] = useState('name_asc');

  // State Modal Tambah / Edit Item (Admin Sahaja)
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [savingItem, setSavingItem] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    category_id: '',
    price: '',
    initial_stock: '0',
    min_stock_alert: '5',
    is_active: true,
    image_url: '',
  });

  // State Troli Guru
  const [cart, setCart] = useState([]);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [processingSale, setProcessingSale] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');

  const fetchInventoryAndCategories = async () => {
    setLoading(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        supabase
          .from('products')
          .select('*, categories(id, name)')
          .order('name', { ascending: true }),
        supabase.from('categories').select('*').order('name', { ascending: true }),
      ]);

      if (prodRes.error) throw prodRes.error;
      if (catRes.error) throw catRes.error;

      setProducts(prodRes.data || []);
      setCategories(catRes.data || []);
    } catch (err) {
      console.error('Ralat memuatkan inventori:', err);
      setBannerMsg({
        type: 'error',
        text: 'Gagal memuatkan senarai inventori. Sila cuba sebentar lagi.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInventoryAndCategories();
  }, []);

  // Penapisan dan Susunan Item
  const filteredProducts = useMemo(() => {
    return products
      .filter((item) => {
        const matchesSearch =
          item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.item_code.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesCat =
          selectedCategory === 'ALL' || item.category_id === selectedCategory;
        return matchesSearch && matchesCat;
      })
      .sort((a, b) => {
        if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
        if (sortBy === 'name_desc') return b.name.localeCompare(a.name);
        if (sortBy === 'price_asc') return Number(a.price) - Number(b.price);
        if (sortBy === 'price_desc') return Number(b.price) - Number(a.price);
        return 0;
      });
  }, [products, searchQuery, selectedCategory, sortBy]);

  // =========================================================================
  // FUNGSI ADMIN: TAMBAH, EDIT & PADAM ITEM
  // =========================================================================
  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      name: '',
      category_id: categories[0]?.id || '',
      price: '',
      initial_stock: '0',
      min_stock_alert: '5',
      is_active: true,
      image_url: '',
    });
    setItemModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      category_id: item.category_id || categories[0]?.id || '',
      price: String(item.price),
      initial_stock: String(item.stock_quantity),
      min_stock_alert: String(item.min_stock_alert ?? 5),
      is_active: item.is_active,
      image_url: item.image_url || '',
    });
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;

    const priceNum = parseFloat(formData.price);
    if (!formData.name.trim() || isNaN(priceNum) || priceNum < 0) {
      alert('Sila masukkan nama item dan harga jualan yang sah.');
      return;
    }

    setSavingItem(true);
    try {
      if (editingItem) {
        // Kemaskini butiran item (Stok diurus melalui menu Pengurusan Stok untuk audit)
        const { error } = await supabase
          .from('products')
          .update({
            name: formData.name.trim(),
            category_id: formData.category_id || null,
            price: priceNum,
            min_stock_alert: parseInt(formData.min_stock_alert || '5', 10),
            is_active: formData.is_active,
            image_url: formData.image_url.trim() || null,
          })
          .eq('id', editingItem.id);

        if (error) throw error;
        setBannerMsg({ type: 'success', text: `Item "${formData.name}" berjaya dikemas kini.` });
      } else {
        // Cipta item baharu bersama stok awal melalui RPC selamat
        const { error } = await supabase.rpc('create_product_with_initial_stock', {
          p_name: formData.name.trim(),
          p_category_id: formData.category_id || null,
          p_price: priceNum,
          p_initial_stock: parseInt(formData.initial_stock || '0', 10),
          p_min_stock_alert: parseInt(formData.min_stock_alert || '5', 10),
          p_is_active: formData.is_active,
          p_image_url: formData.image_url.trim() || null,
        });

        if (error) throw error;
        setBannerMsg({ type: 'success', text: `Item baharu "${formData.name}" berjaya ditambah.` });
      }

      setItemModalOpen(false);
      await fetchInventoryAndCategories();
    } catch (err) {
      alert(err.message || 'Gagal menyimpan maklumat item.');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async (item) => {
    if (!isAdmin) return;
    const confirmed = window.confirm(
      `Adakah anda pasti mahu memadam item "${item.name}" (${item.item_code})?\n\nNota: Item yang sudah mempunyai rekod transaksi belian tidak boleh dipadam demi integriti audit (anda boleh nyahaktifkannya sahaja).`
    );
    if (!confirmed) return;

    try {
      const { error } = await supabase.from('products').delete().eq('id', item.id);
      if (error) {
        if (error.code === '23503') {
          throw new Error(
            'Item ini mempunyai rekod belian terdahulu dan tidak boleh dipadam. Sila tukar statusnya kepada "Tidak Aktif" melalui butang Edit.'
          );
        }
        throw error;
      }
      setBannerMsg({ type: 'success', text: `Item "${item.name}" telah dipadam.` });
      await fetchInventoryAndCategories();
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message });
    }
  };

  // =========================================================================
  // FUNGSI GURU: TROLI BELIAN & PENGESAHAN ATOMIK
  // =========================================================================
  const addToCart = (product) => {
    if (product.stock_quantity <= 0) return;

    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_quantity) {
          alert(`Kuantiti maksimum bagi "${product.name}" ialah ${product.stock_quantity} unit mengikut baki stok.`);
          return prev;
        }
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.product.stock_quantity) {
            alert(`Baki stok hanya tinggal ${item.product.stock_quantity} unit.`);
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter(Boolean)
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => {
    if (window.confirm('Kosongkan semua item di dalam troli?')) {
      setCart([]);
    }
  };

  const cartTotals = useMemo(() => {
    const totalTypes = cart.length;
    const totalQty = cart.reduce((sum, item) => sum + item.quantity, 0);
    const totalPrice = cart.reduce(
      (sum, item) => sum + Number(item.product.price) * item.quantity,
      0
    );
    return { totalTypes, totalQty, totalPrice };
  }, [cart]);

  const openConfirmPurchase = () => {
    if (cart.length === 0) return;
    // Jana kunci unik (idempotency key) untuk elak klik berganda
    setIdempotencyKey(`${Date.now()}-${Math.random().toString(36).substring(2, 10)}`);
    setConfirmModalOpen(true);
  };

  const handleConfirmPurchase = async () => {
    if (processingSale || cart.length === 0) return;
    setProcessingSale(true);

    try {
      const payload = cart.map((c) => ({
        product_id: c.product.id,
        quantity: c.quantity,
      }));

      const { data, error } = await supabase.rpc('process_teacher_purchase', {
        p_items: payload,
        p_idempotency_key: idempotencyKey,
      });

      if (error) throw error;

      setCart([]);
      setConfirmModalOpen(false);
      setCartDrawerOpen(false);
      setBannerMsg({
        type: 'success',
        text: `Belian berjaya direkodkan! No. Transaksi: ${data.transaction_no} (${formatRM(data.total_amount)}). Stok telah dikemas kini secara automatik.`,
      });

      await fetchInventoryAndCategories();
    } catch (err) {
      alert(err.message || 'Gagal mengesahkan belian. Sila semak baki stok.');
    } finally {
      setProcessingSale(false);
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-6">
      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Inventori Barangan
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isAdmin
              ? 'Urus senarai barangan, harga jualan dan status paparan PASTI Al-Ihsan.'
              : 'Pilih barangan keperluan dan masukkan ke dalam troli untuk pengesahan belian.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin && (
            <button
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-pasti-green hover:bg-pasti-darkGreen text-white text-sm font-bold shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Item</span>
            </button>
          )}

          {isTeacher && (
            <button
              onClick={() => setCartDrawerOpen(true)}
              className="relative inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold shadow-md transition"
            >
              <ShoppingCart className="w-4 h-4 text-emerald-400" />
              <span>Troli Belian</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-pasti-green text-white">
                {cartTotals.totalQty}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Mesej Status (Berjaya / Ralat) */}
      {bannerMsg.text && (
        <div
          className={`p-4 rounded-xl border flex items-start justify-between gap-3 text-sm font-medium ${
            bannerMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {bannerMsg.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-pasti-green shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span>{bannerMsg.text}</span>
          </div>
          <button
            onClick={() => setBannerMsg({ type: '', text: '' })}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bar Carian, Penapis Kategori & Susunan */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama item atau kod (cth: PST-0001)..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-pasti-green"
          />
        </div>

        <div className="md:col-span-4 relative">
          <Filter className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-pasti-green"
          >
            <option value="ALL">Semua Kategori</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 relative">
          <ArrowUpDown className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-pasti-green"
          >
            <option value="name_asc">Nama: A - Z</option>
            <option value="name_desc">Nama: Z - A</option>
            <option value="price_asc">Harga: Rendah ke Tinggi</option>
            <option value="price_desc">Harga: Tinggi ke Rendah</option>
          </select>
        </div>
      </div>

      {/* Susun Atur Utama: Senarai Item + Panel Troli Sisi (untuk Guru di skrin besar) */}
      <div className={`grid grid-cols-1 ${isTeacher ? 'xl:grid-cols-12' : ''} gap-6 items-start`}>
        {/* SENARAI ITEM */}
        <div className={isTeacher ? 'xl:col-span-8' : ''}>
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <div className="w-8 h-8 border-4 border-pasti-green border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm text-slate-500">Memuatkan senarai item...</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-700">Tiada Item Dijumpai</h3>
              <p className="text-sm text-slate-400 mt-1">
                Cuba ubah kata kunci carian atau penapis kategori anda.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProducts.map((item) => {
                const inCart = cart.find((c) => c.product.id === item.id);
                const outOfStock = item.stock_quantity <= 0;

                return (
                  <div
                    key={item.id}
                    className={`bg-white rounded-2xl border transition-all flex flex-col overflow-hidden ${
                      !item.is_active
                        ? 'border-slate-200 opacity-70'
                        : 'border-slate-200/90 hover:border-pasti-green/50 shadow-2xs'
                    }`}
                  >
                    {/* Gambar atau Placeholder Kemas */}
                    <div className="h-36 bg-slate-100 relative flex items-center justify-center overflow-hidden border-b border-slate-100">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center text-slate-300">
                          <ImageIcon className="w-10 h-10 mb-1" />
                          <span className="text-[10px] font-semibold uppercase tracking-wider">
                            {item.categories?.name || 'PASTI'}
                          </span>
                        </div>
                      )}

                      {/* Lencana Kod & Status */}
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-900/80 text-white font-mono text-[11px] font-semibold">
                        {item.item_code}
                      </span>

                      {isAdmin && (
                        <span
                          className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.is_active
                              ? 'bg-emerald-500 text-white'
                              : 'bg-slate-600 text-white'
                          }`}
                        >
                          {item.is_active ? 'Aktif' : 'Tidak Aktif'}
                        </span>
                      )}
                    </div>

                    {/* Maklumat Item */}
                    <div className="p-4 flex-1 flex flex-col">
                      <span className="text-[11px] font-semibold text-pasti-green uppercase tracking-wide">
                        {item.categories?.name || 'Lain-lain'}
                      </span>
                      <h3 className="font-bold text-slate-900 text-base mt-0.5 line-clamp-2">
                        {item.name}
                      </h3>

                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                        <div>
                          <p className="text-[11px] text-slate-400">Harga</p>
                          <p className="text-lg font-extrabold text-slate-900">
                            {formatRM(item.price)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] text-slate-400">Baki Stok</p>
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-lg text-xs font-extrabold ${
                              outOfStock
                                ? 'bg-rose-100 text-rose-700'
                                : item.stock_quantity <= item.min_stock_alert
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {outOfStock ? 'Habis Stok' : `${item.stock_quantity} unit`}
                          </span>
                        </div>
                      </div>

                      {/* Butang Tindakan mengikut Peranan */}
                      <div className="mt-4 pt-2">
                        {isAdmin ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => openEditModal(item)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              onClick={() => handleDeleteItem(item)}
                              className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                              title="Padam item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => addToCart(item)}
                            disabled={outOfStock}
                            className={`w-full py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                              outOfStock
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-pasti-green hover:bg-pasti-darkGreen text-white shadow-xs'
                            }`}
                          >
                            <Plus className="w-4 h-4" />
                            <span>
                              {outOfStock
                                ? 'STOK HABIS'
                                : inCart
                                ? `TAMBAH LAGI (${inCart.quantity} dlm troli)`
                                : 'TAMBAH KE TROLI'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* PANEL TROLI TETAP DI SEBELAH KANAN (Desktop - Guru Sahaja) */}
        {isTeacher && (
          <div className="hidden xl:block xl:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sticky top-24">
            <CartPanelContent
              cart={cart}
              cartTotals={cartTotals}
              updateCartQty={updateCartQty}
              removeFromCart={removeFromCart}
              clearCart={clearCart}
              openConfirmPurchase={openConfirmPurchase}
            />
          </div>
        )}
      </div>

      {/* DRAWER TROLI MOBILE/TABLET (Guru Sahaja) */}
      {isTeacher && cartDrawerOpen && (
        <div className="fixed inset-0 z-50 xl:hidden flex justify-end bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full p-5 flex flex-col shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-3">
              <span className="font-extrabold text-slate-900">Troli Belian Anda</span>
              <button
                onClick={() => setCartDrawerOpen(false)}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <CartPanelContent
                cart={cart}
                cartTotals={cartTotals}
                updateCartQty={updateCartQty}
                removeFromCart={removeFromCart}
                clearCart={clearCart}
                openConfirmPurchase={openConfirmPurchase}
              />
            </div>
          </div>
        </div>
      )}

      {/* BAR TROLI TERAPUNG BAWAH UNTUK TELEFON (Guru Sahaja) */}
      {isTeacher && cart.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 xl:hidden bg-slate-900 text-white px-4 py-3 flex items-center justify-between shadow-lg">
          <div>
            <p className="text-xs text-slate-300">
              {cartTotals.totalTypes} jenis ({cartTotals.totalQty} unit)
            </p>
            <p className="text-base font-extrabold text-emerald-400">
              {formatRM(cartTotals.totalPrice)}
            </p>
          </div>
          <button
            onClick={() => setCartDrawerOpen(true)}
            className="px-4 py-2 rounded-xl bg-pasti-green text-white text-xs font-extrabold"
          >
            SEMAK TROLI
          </button>
        </div>
      )}

      {/* MODAL SEMAKAN & PENGESAHAN BELIAN (Guru Sahaja) */}
      {isTeacher && confirmModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-lg font-extrabold text-slate-900">
                Pengesahan Belian
              </h3>
              <button
                onClick={() => !processingSale && setConfirmModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mt-3">
              Sila semak senarai barangan di bawah sebelum mengesahkan transaksi. Stok akan ditolak secara automatik.
            </p>

            <div className="mt-4 max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {cart.map((item) => (
                <div key={item.product.id} className="p-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-bold text-slate-800">{item.product.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatRM(item.product.price)} x {item.quantity} unit
                    </p>
                  </div>
                  <p className="font-extrabold text-slate-900">
                    {formatRM(Number(item.product.price) * item.quantity)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-emerald-800">
                  Jumlah Kuantiti: {cartTotals.totalQty} unit
                </p>
                <p className="text-sm font-bold text-slate-900">Jumlah Keseluruhan</p>
              </div>
              <p className="text-2xl font-extrabold text-pasti-green">
                {formatRM(cartTotals.totalPrice)}
              </p>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                disabled={processingSale}
                onClick={() => setConfirmModalOpen(false)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processingSale}
                onClick={handleConfirmPurchase}
                className="flex-1 py-2.5 px-4 rounded-xl bg-pasti-green hover:bg-pasti-darkGreen text-white text-sm font-extrabold shadow-md disabled:opacity-50"
              >
                {processingSale ? 'Merekodkan...' : 'SAHKAN BELIAN'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT ITEM (Admin Sahaja) */}
      {isAdmin && itemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editingItem ? `Edit Item (${editingItem.item_code})` : 'Tambah Item Baharu'}
              </h3>
              <button
                onClick={() => setItemModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Nama Item *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Contoh: Buku Latihan Matematik 5 Tahun"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-pasti-green focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Kategori *
                  </label>
                  <select
                    value={formData.category_id}
                    onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-pasti-green focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Harga Jualan (RM) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-pasti-green focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {!editingItem ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Stok Awal *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={formData.initial_stock}
                      onChange={(e) => setFormData({ ...formData, initial_stock: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-pasti-green focus:outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                      Baki Stok Semasa
                    </label>
                    <input
                      type="text"
                      disabled
                      value={`${editingItem.stock_quantity} unit (Ubah di Pengurusan Stok)`}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-500 text-xs"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Amaran Stok Minimum
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.min_stock_alert}
                    onChange={(e) => setFormData({ ...formData, min_stock_alert: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-pasti-green focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Pautan Gambar Item (URL - Pilihan)
                </label>
                <input
                  type="url"
                  value={formData.image_url}
                  onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-pasti-green focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Status Jualan
                </label>
                <select
                  value={formData.is_active ? 'true' : 'false'}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.value === 'true' })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-pasti-green focus:outline-none"
                >
                  <option value="true">Aktif (Dipaparkan kepada Guru)</option>
                  <option value="false">Tidak Aktif (Disembunyikan)</option>
                </select>
              </div>

              <div className="pt-3 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-pasti-green hover:bg-pasti-darkGreen text-white text-sm font-extrabold shadow-sm disabled:opacity-50"
                >
                  {savingItem ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Tambah Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// Komponen Dalaman Panel Troli
function CartPanelContent({
  cart,
  cartTotals,
  updateCartQty,
  removeFromCart,
  clearCart,
  openConfirmPurchase,
}) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <ShoppingCart className="w-5 h-5 text-pasti-green" />
          <h3 className="font-extrabold text-slate-900">Troli Belian</h3>
        </div>
        {cart.length > 0 && (
          <button
            onClick={clearCart}
            className="text-xs font-bold text-rose-600 hover:underline flex items-center gap-1"
          >
            <Trash className="w-3.5 h-3.5" />
            KOSONGKAN TROLI
          </button>
        )}
      </div>

      {cart.length === 0 ? (
        <div className="py-12 text-center">
          <ShoppingCart className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-600">Troli anda masih kosong</p>
          <p className="text-xs text-slate-400 mt-1">
            Klik "+ TAMBAH KE TROLI" pada item di sebelah kiri.
          </p>
        </div>
      ) : (
        <>
          <div className="my-4 space-y-3 max-h-80 overflow-y-auto pr-1">
            {cart.map(({ product, quantity }) => (
              <div
                key={product.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-800 leading-snug">
                      {product.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      Harga: {formatRM(product.price)}
                    </p>
                  </div>
                  <button
                    onClick={() => removeFromCart(product.id)}
                    className="text-slate-400 hover:text-rose-600 p-1"
                    title="Buang item"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg p-1">
                    <button
                      onClick={() => updateCartQty(product.id, -1)}
                      className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center text-xs font-extrabold text-slate-900">
                      {quantity}
                    </span>
                    <button
                      onClick={() => updateCartQty(product.id, 1)}
                      disabled={quantity >= product.stock_quantity}
                      className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-sm font-extrabold text-pasti-green">
                    {formatRM(Number(product.price) * quantity)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Jumlah Jenis Item:</span>
              <span className="font-bold">{cartTotals.totalTypes} jenis</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Jumlah Kuantiti:</span>
              <span className="font-bold">{cartTotals.totalQty} unit</span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-slate-200">
              <span className="font-bold text-slate-900">Jumlah Keseluruhan:</span>
              <span className="text-xl font-extrabold text-pasti-green">
                {formatRM(cartTotals.totalPrice)}
              </span>
            </div>
          </div>

          <button
            onClick={openConfirmPurchase}
            className="mt-4 w-full py-3 px-4 rounded-xl bg-pasti-green hover:bg-pasti-darkGreen text-white font-extrabold text-sm shadow-md transition"
          >
            SAHKAN BELIAN
          </button>
        </>
      )}
    </div>
  );
}