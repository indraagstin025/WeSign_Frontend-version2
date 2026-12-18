import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2, ArrowRight, MailCheck, Send } from 'lucide-react';
import AuthLayout from '../../../components/Layout/AuthLayout';
import { verifyEmail, resendVerification } from '../../auth/api/authService';
import { readTokenFromUrl, stripTokenFromUrl } from '../../../utils/urlToken';

/**
 * Verifikasi baru dijalankan setelah user menekan tombol agar link scanner
 * email tidak menghabiskan token sekali pakai.
 */
const VerifyEmailPage = () => {
  const [searchParams] = useSearchParams();
  const [token] = useState(() => readTokenFromUrl(searchParams));
  const [status, setStatus] = useState(token ? 'ready' : 'error'); // ready | loading | success | error
  const [message, setMessage] = useState(
    token
      ? 'Klik tombol di bawah untuk memverifikasi email Anda.'
      : 'Token verifikasi tidak ditemukan di URL.'
  );
  const [resendEmail, setResendEmail] = useState('');
  const [resendError, setResendError] = useState('');
  const [resendSuccess, setResendSuccess] = useState('');
  const [isResending, setIsResending] = useState(false);
  const resendInputRef = useRef(null);

  useEffect(() => {
    if (token) stripTokenFromUrl();
  }, [token]);

  const handleResendVerification = async (e) => {
    e.preventDefault();
    const cleaned = resendEmail.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setResendError('Masukkan alamat email yang valid.');
      resendInputRef.current?.focus();
      return;
    }

    setIsResending(true);
    setResendError('');
    setResendSuccess('');
    try {
      const res = await resendVerification(cleaned);
      setResendSuccess(
        res?.message || 'Jika email terdaftar dan belum terverifikasi, tautan verifikasi baru telah dikirim.'
      );
    } catch (err) {
      setResendError(err?.message || 'Gagal mengirim ulang email verifikasi.');
    } finally {
      setIsResending(false);
    }
  };

  const handleVerify = async () => {
    if (!token) return;

    setStatus('loading');
    setMessage('Memverifikasi email Anda...');

    try {
      const response = await verifyEmail(token);
      setStatus('success');
      setMessage(response?.message || 'Email Anda berhasil diverifikasi!');
    } catch (err) {
      setStatus('error');
      setMessage(err.message || 'Verifikasi gagal. Link mungkin sudah kedaluwarsa.');
    }
  };

  return (
    <AuthLayout
      title="Verifikasi Keamanan"
      subtitle="Konfirmasi alamat email Anda untuk mengaktifkan akun WeSign."
      maxWidth="max-w-xl"
    >
      <div className="flex flex-col items-center justify-center py-8 px-4 text-center space-y-5">

        {status === 'ready' && (
          <>
            <div className="w-16 h-16 bg-blue-50 dark:bg-blue-500/10 text-blue-500 rounded-full flex items-center justify-center mb-2 shadow-inner">
              <MailCheck size={32} />
            </div>
            <h3 className="text-xl font-bold text-zinc-900 dark:text-white">Siap Diverifikasi</h3>
            <p className="text-[14px] text-zinc-600 dark:text-zinc-400 max-w-sm leading-relaxed">
              {message}
            </p>
            <div className="pt-4 w-full">
              <button
                type="button"
                onClick={handleVerify}
                className="w-full flex items-center justify-center gap-2 bg-primary text-white py-3 px-6 rounded-xl font-bold hover:bg-primary-dark transition-all text-[14px] shadow-lg shadow-primary/20 border-none cursor-pointer"
              >
                Verifikasi Email <ArrowRight size={16} />
              </button>
            </div>
          </>
        )}

        {status === 'loading' && (
          <>
            <div className="w-16 h-16 bg-blue-50 dark:bg-blue-500/10 text-blue-500 rounded-full flex items-center justify-center mb-2 shadow-inner">
              <Loader2 size={32} className="animate-spin" />
            </div>
            <h3 className="text-xl font-bold text-zinc-900 dark:text-white">Memproses...</h3>
            <p className="text-[14px] text-zinc-600 dark:text-zinc-400 max-w-sm leading-relaxed">
              {message}
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mb-2 shadow-inner">
              <CheckCircle2 size={32} />
            </div>
            <h3 className="text-xl font-bold text-zinc-900 dark:text-white">Verifikasi Berhasil!</h3>
            <p className="text-[14px] text-zinc-600 dark:text-zinc-400 max-w-sm leading-relaxed">
              {message}
            </p>
            <div className="pt-4 w-full">
              <Link to="/login" className="flex items-center justify-center gap-2 bg-primary text-white py-3 px-6 rounded-xl font-bold hover:bg-primary-dark transition-all text-[14px] shadow-lg shadow-primary/20">
                Lanjutkan ke Login <ArrowRight size={16} />
              </Link>
            </div>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-16 h-16 bg-rose-50 dark:bg-rose-500/10 text-rose-500 rounded-full flex items-center justify-center mb-2 shadow-inner">
              <XCircle size={32} />
            </div>
            <h3 className="text-xl font-bold text-zinc-900 dark:text-white">Verifikasi Gagal</h3>
            <p className="text-[14px] text-zinc-600 dark:text-zinc-400 max-w-sm leading-relaxed">
              {message}
            </p>
            <form onSubmit={handleResendVerification} noValidate className="pt-4 w-full text-left space-y-3 border-t border-zinc-200 dark:border-zinc-800">
              <label htmlFor="resend-verification-email" className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                Kirim Ulang Tautan Verifikasi
              </label>
              <input
                ref={resendInputRef}
                id="resend-verification-email"
                name="email"
                type="email"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={resendEmail}
                onChange={(e) => {
                  setResendEmail(e.target.value);
                  if (resendError) setResendError('');
                }}
                aria-invalid={resendError ? 'true' : 'false'}
                aria-describedby={resendError ? 'resend-email-error' : undefined}
                placeholder="nama@email.com"
                className="w-full px-4 py-3 text-base rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white"
              />
              {resendError && (
                <p id="resend-email-error" role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {resendError}
                </p>
              )}
              {resendSuccess && (
                <p role="status" className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {resendSuccess}
                </p>
              )}
              <button
                type="submit"
                disabled={isResending}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 py-2.5 px-4 rounded-xl font-bold text-sm border-none cursor-pointer disabled:opacity-60"
              >
                {isResending ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
                {isResending ? 'Mengirim...' : 'Kirim Ulang Email Verifikasi'}
              </button>
            </form>
            <div className="pt-2 w-full flex flex-col gap-3">
              <Link to="/login" className="flex items-center justify-center gap-2 bg-primary text-white py-3 px-6 rounded-xl font-bold hover:bg-primary-dark transition-all text-[14px] shadow-lg shadow-primary/20">
                Kembali ke Login
              </Link>
            </div>
          </>
        )}

      </div>
    </AuthLayout>
  );
};

export default VerifyEmailPage;
