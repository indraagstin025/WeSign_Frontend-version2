import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { loginUser } from '../api/authService';
import { sanitizeEmail, isValidEmail } from '../../../utils/sanitize';
import { useUser } from '../../../context/UserContext';
import { PENDING_GROUP_JOIN_KEY } from '../../../config/sessionKeys';

/**
 * Hook to manage the logic of the Login Form.
 * Handles input sanitization, client-side validation, and navigation redirect.
 *
 * Redirect priority (highest to lowest):
 * 1. Pending group join token di sessionStorage → /groups/join?token=...
 * 2. `from` location state (origin URL sebelum di-protect-redirect ke login)
 * 3. Default → /dashboard
 *
 * @returns {{
 *   state: {
 *     email: string,
 *     password: string,
 *     rememberMe: boolean,
 *     showPassword: boolean,
 *     loading: boolean,
 *     error: string
 *   },
 *   actions: {
 *     setEmail: (value: string) => void,
 *     setPassword: (value: string) => void,
 *     setRememberMe: (value: boolean) => void,
 *     togglePasswordVisibility: () => void,
 *     handleLogin: (e: import('react').FormEvent) => Promise<void>
 *   }
 * }}
 */
export const useLogin = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshUser } = useUser();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => {
    const params = new URLSearchParams(location.search);
    const oauthError = params.get('error');
    if (oauthError) {
      if (oauthError === 'access_denied') return 'Login Google dibatalkan.';
      if (oauthError === 'csrf_detected') {
        return 'Sesi login Google tidak valid. Silakan coba lagi.';
      }
      if (oauthError === 'EMAIL_NOT_VERIFIED') {
        return 'Email akun Anda belum terverifikasi. Cek inbox untuk tautan verifikasi terlebih dahulu.';
      }
      return 'Login Google gagal. Silakan coba lagi atau masuk dengan email dan kata sandi.';
    }
    if (params.get('expired') === 'true') {
      return 'Sesi Anda telah berakhir. Silakan masuk kembali.';
    }
    const accountStatus = params.get('status');
    if (accountStatus) {
      return `Status akun Anda (${accountStatus}) tidak diizinkan mengakses sistem. Hubungi administrator.`;
    }
    return '';
  });
  // [H-3 + M-1] Resolve target path dengan priority:
  // 1. pending join token (cross-flow restore)
  // 2. location.state.from (redirect-back-after-protect)
  // 3. default /dashboard
  //
  // [M-1] Preserve full URL: pathname + search (query string) + hash.
  // Sebelumnya hanya `from.pathname` -> kalau user di "/docs?folder=x#sec"
  // dan dipaksa redirect ke /login, setelah login redirect-back hanya
  // sampai /docs (kehilangan query + scroll position via hash).
  const fromState = location.state?.from;
  const fromPath = fromState
    ? `${fromState.pathname || '/dashboard'}${fromState.search || ''}${fromState.hash || ''}`
    : '/dashboard';

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    // Sanitization
    const cleanEmail = sanitizeEmail(email);

    // Client-side Validation
    if (!isValidEmail(cleanEmail)) {
      setError('Format email tidak valid. Contoh: nama@perusahaan.com');
      return;
    }

    if (!password || password.length < 1) {
      setError('Kata sandi tidak boleh kosong.');
      return;
    }

    setLoading(true);

    try {
      const result = await loginUser({ email: cleanEmail, password, rememberMe });
      
      if (result?.success) {
        // Sinkronkan UserContext dengan sesi cookie yang baru dipasang backend.
        // GuestRoute akan otomatis redirect ke /groups/join jika ada pending join token,
        // atau ke /dashboard jika tidak ada.
        await refreshUser();

        // [H-3] Resolve redirect target dengan priority eksplisit:
        // 1. Pending group join token (cross-flow restore) — user klik link
        //    invite saat belum login, token disimpan di sessionStorage.
        // 2. location.state.from — origin URL sebelum diredirect ke /login.
        // 3. Default /dashboard.
        // Catatan: GuestRoute biasanya yang handle redirect duluan, ini fallback
        // untuk kasus user manual login dari /login langsung.
        const pendingJoinToken = sessionStorage.getItem(PENDING_GROUP_JOIN_KEY);
        if (pendingJoinToken) {
          navigate(`/groups/join?token=${encodeURIComponent(pendingJoinToken)}`, { replace: true });
        } else {
          navigate(fromPath, { replace: true });
        }
      }
    } catch (err) {
      const code = err?.code;
      const status = err?.status;

      // Pesan kredensial generik untuk anti-enumeration, kecuali akun memang suspended/nonaktif
      const isSuspendedMessage = /suspend|nonaktif|dinonaktifkan|disabled/i.test(err?.message || '');
      if (code === 'INVALID_CREDENTIALS' && isSuspendedMessage) {
        setError(err.message);
      } else if (code === 'INVALID_CREDENTIALS' || code === 'USER_NOT_FOUND') {
        setError('Email atau kata sandi salah. Periksa kembali dan coba lagi.');
      } else if (code === 'EMAIL_NOT_VERIFIED') {
        setError('Email Anda belum diverifikasi. Cek inbox untuk link verifikasi.');
      } else if (code === 'ACCOUNT_LOCKED' || status === 429) {
        setError('Terlalu banyak percobaan login. Tunggu beberapa menit lalu coba lagi.');
      } else if (status === 503 || code === 'NETWORK_ERROR') {
        setError('Server sedang sibuk atau tidak stabil. Silakan coba beberapa saat lagi.');
      } else {
        setError(err.message || 'Login gagal. Periksa kembali email dan kata sandi Anda.');
      }
    } finally {
      setLoading(false);
    }
  };

  const togglePasswordVisibility = () => setShowPassword(prev => !prev);

  return {
    state: {
      email,
      password,
      rememberMe,
      showPassword,
      loading,
      error
    },
    actions: {
      setEmail,
      setPassword,
      setRememberMe,
      togglePasswordVisibility,
      handleLogin
    }
  };
};
