/**
 * @file GuestRoute.jsx
 * @description Rute untuk halaman publik (Login/Register/Home).
 *              Jika user sudah terautentikasi:
 *              - Jika ada pending join token -> redirect ke /groups/join?token=...
 *              - Selain itu -> redirect ke /dashboard
 *
 * Selama sesi masih divalidasi, tampilkan layar loading agar tidak ada
 * flash halaman login/home sebelum status sesi diketahui.
 */
import React from 'react';
import { Navigate } from 'react-router-dom';
import { Loader2, ShieldCheck } from 'lucide-react';
import { useUser } from '../../context/UserContext';
import { PENDING_GROUP_JOIN_KEY } from '../../config/sessionKeys';

const GuestRoute = ({ children }) => {
  const { user, loading } = useUser();

  if (loading) {
    return (
      <div className="fixed inset-0 bg-zinc-50 dark:bg-[#0B1120] flex flex-col items-center justify-center z-[9999]">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <ShieldCheck size={48} className="text-primary animate-pulse" />
            <div className="absolute -bottom-1 -right-1">
              <Loader2 size={20} className="text-primary animate-spin" />
            </div>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Memeriksa sesi keamanan...
          </p>
        </div>
      </div>
    );
  }

  if (user) {
    const pendingToken = sessionStorage.getItem(PENDING_GROUP_JOIN_KEY);
    if (pendingToken) {
      // Jangan hapus token di sini - JoinGroupPage yang akan hapus setelah berhasil join.
      return (
        <Navigate
          to={`/groups/join?token=${encodeURIComponent(pendingToken)}`}
          replace
        />
      );
    }
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

export default GuestRoute;
