/**
 * @file ProtectedRoute.jsx
 * @description Auth Guard + Auto-Expiry Timer + Backend Integrity Check.
 *
 * Sesi diverifikasi lewat UserContext (GET /auth/me). Tidak ada token di
 * localStorage. Batas absolut 10 jam dan idle 1 jam mengikuti metadata dari
 * server; server tetap menjadi penegak utama.
 */
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import ConfirmModal from '../ui/ConfirmModal';
import { ShieldCheck, Loader2, Clock } from 'lucide-react';
import { useIdleTimeout } from '../../hooks/useIdleTimeout';
import { useUser } from '../../context/UserContext';
import { logoutUser } from '../../features/auth/api/authService';
import sessionManager from '../../services/sessionManager';

const SESSION_IDLE_MS = 60 * 60 * 1000; // 1 jam

const ProtectedRoute = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const timerRef = useRef(null);

  const { user, loading: isUserLoading, clearUser, session } = useUser();
  const [showExpiredModal, setShowExpiredModal] = useState(false);
  const [modalConfig, setModalConfig] = useState({
    title: "Sesi Anda Telah Berakhir",
    message: "Demi keamanan, sesi aktif Anda telah berakhir karena melewati batas waktu. Silakan login kembali."
  });

  const showExpiryModal = useCallback((reason) => {
    if (reason === 'idle') {
      setModalConfig({
        title: "Sesi Berakhir (Tidak Aktif)",
        message: "Akun Anda otomatis keluar karena tidak ada aktivitas terdeteksi selama 1 jam demi keamanan dokumen WeSign Anda."
      });
    } else {
      setModalConfig({
        title: "Sesi Berakhir (Batas Waktu)",
        message: "Sesi login Anda (10 jam) telah habis. Silakan login kembali untuk melanjutkan."
      });
    }
    setShowExpiredModal(true);
  }, []);

  const handleExpiredConfirm = useCallback(async () => {
    setShowExpiredModal(false);
    clearUser();

    // Idle/absolute expiry juga harus mencabut sesi di server, bukan hanya
    // membersihkan state lokal. Bila cookie sudah tidak valid, logoutSession
    // tetap membersihkan state dan tidak melempar error.
    await logoutUser();
    navigate('/login', { replace: true });
  }, [clearUser, navigate]);

  const handleIdle = useCallback(() => {
    if (!user) return;
    showExpiryModal('idle');
  }, [showExpiryModal, user]);

  useIdleTimeout(handleIdle, SESSION_IDLE_MS);

  // Timer batas absolut sesi (10 jam), memakai deadline dari server.
  useEffect(() => {
    if (!user || isUserLoading) return;

    const deadline = sessionManager.getSessionDeadline(session, 'session_expires_at');
    if (!deadline) return;

    const remaining = deadline - Date.now();
    timerRef.current = setTimeout(
      () => showExpiryModal('absolute'),
      Math.max(remaining, 0),
    );

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [user, isUserLoading, session, showExpiryModal]);

  if (isUserLoading) {
    return (
      <div className="fixed inset-0 bg-zinc-50 dark:bg-[#0B1120] flex flex-col items-center justify-center z-[9999]">
        <div className="flex flex-col items-center gap-4 animate-in fade-in duration-500">
          <div className="relative">
            <ShieldCheck size={48} className="text-primary animate-pulse" />
            <div className="absolute -bottom-1 -right-1">
              <Loader2 size={20} className="text-primary animate-spin" />
            </div>
          </div>
          <div className="text-center px-4">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-white font-heading tracking-tight">Menyiapkan Ruang Kerja</h3>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Verifikasi pemulihan sesi keamanan...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return (
    <>
      {children}

      <ConfirmModal
        isOpen={showExpiredModal}
        onClose={handleExpiredConfirm}
        onConfirm={handleExpiredConfirm}
        title={modalConfig.title}
        message={modalConfig.message}
        confirmText="Login Kembali"
        cancelText={null}
        variant="warning"
        loading={false}
        showClose={false}
        icon={<Clock className="text-orange-500" size={40} />}
      />
    </>
  );
};

export default ProtectedRoute;
