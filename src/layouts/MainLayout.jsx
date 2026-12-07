import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  ArrowLeftRight,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  UserCheck,
  BookOpenCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function MainLayout() {
  const { profile, isAdmin, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await signOut();
      navigate('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const navItems = [
    {
      name: 'Dashboard',
      path: '/',
      icon: LayoutDashboard,
      allowed: true,
    },
    {
      name: 'Inventori',
      path: '/inventori',
      icon: Package,
      allowed: true,
    },
    {
      name: 'Pengurusan Stok',
      path: '/pengurusan-stok',
      icon: ArrowLeftRight,
      allowed: isAdmin,
    },
    {
      name: 'Rekod Belian',
      path: '/rekod-belian',
      icon: ShoppingBag,
      allowed: isAdmin,
    },
  ].filter((item) => item.allowed);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Latar belakang gelap bila menu mobile dibuka */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden backdrop-blur-xs"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR KIRI */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-slate-900 text-white transform transition-transform duration-200 ease-in-out lg:translate-x-0 lg:static lg:inset-0 flex flex-col ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Identiti Organisasi di Sidebar */}
        <div className="h-20 px-6 flex items-center justify-between border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-pasti-green flex items-center justify-center shadow-lg shadow-pasti-green/30 shrink-0">
              <BookOpenCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-extrabold text-sm tracking-wide text-white leading-tight">
                PASTI AL-IHSAN
              </h1>
              <p className="text-[11px] font-medium text-emerald-400 tracking-wider">
                INVENTORI & JUALAN
              </p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Kad Profil Pengguna di Sidebar */}
        <div className="p-4 mx-4 mt-5 rounded-xl bg-slate-800/80 border border-slate-700/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-pasti-green/20 border border-pasti-green/40 flex items-center justify-center text-emerald-400 font-bold text-sm shrink-0">
              {profile?.full_name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">
                {profile?.full_name || 'Pengguna'}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                {isAdmin ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    <ShieldCheck className="w-3 h-3" /> ADMIN
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                    <UserCheck className="w-3 h-3" /> GURU
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Senarai Menu Navigasi */}
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Menu Utama
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-pasti-green text-white shadow-md shadow-pasti-green/25'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Butang Log Keluar di Bawah Sidebar */}
        <div className="p-4 border-t border-slate-800">
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-rose-300 bg-rose-500/10 hover:bg-rose-500 hover:text-white border border-rose-500/20 transition-all disabled:opacity-50"
          >
            <LogOut className="w-4 h-4" />
            <span>{loggingOut ? 'Sedang Keluar...' : 'Log Keluar'}</span>
          </button>
        </div>
      </aside>

      {/* KANDUNGAN UTAMA KANAN */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* HEADER ATAS */}
        <header className="h-20 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 border border-slate-200"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                JUALAN PASTI AL-IHSAN
              </h2>
              <p className="text-xs text-slate-500 hidden sm:block">
                Sistem Pengurusan Inventori & Jualan Dalaman
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <div className="text-right hidden md:block">
              <p className="text-sm font-bold text-slate-800">
                {profile?.full_name}
              </p>
              <p className="text-xs font-medium text-pasti-green">
                Peranan: {profile?.role}
              </p>
            </div>
            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-rose-50 hover:text-rose-600 border border-slate-200 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Log Keluar</span>
            </button>
          </div>
        </header>

        {/* RUANG HALAMAN DINAMIK */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}