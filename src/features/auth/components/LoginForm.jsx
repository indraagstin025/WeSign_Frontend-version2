import React from 'react';
import { Mail, Lock, Eye, EyeOff, KeyRound, Loader2, ArrowRight, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { API_BASE_URL } from '../../../config/env';
import { useLogin } from '../hooks/useLogin';
import { useCapsLockDetect } from '../hooks/useCapsLockDetect';

/**
 * @component LoginForm
 * @description Formulir login pengguna dengan validasi dan sanitasi terintegrasi.
 * Refaktorisasi: Logika autentikasi & form state dipisahkan ke useLogin hook.
 */
const LoginForm = () => {
  const { state, actions } = useLogin();
  const { capsLockOn, handleKeyEvent } = useCapsLockDetect();

  return (
    <form onSubmit={actions.handleLogin} className="flex flex-col gap-3">
      
      {/* Error Banner - More Compact */}
      <div className={`transition-all duration-300 overflow-hidden ${state.error ? 'max-h-24 opacity-100' : 'max-h-0 opacity-0'}`}>
        <div className="bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-800/50 text-red-600 dark:text-red-400 rounded-2xl px-4 py-2.5 text-[13px] font-medium flex items-start gap-2.5 mb-1">
          <span className="shrink-0 text-sm">⚠️</span>
          <span className="leading-relaxed">{state.error}</span>
        </div>
      </div>

      {/* Input Email Group */}
      <div className="flex flex-col gap-1.5 text-left">
        <label className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 ml-1 uppercase tracking-wider">Alamat Email</label>
        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400 group-focus-within:text-primary transition-colors">
            <Mail size={16} />
          </div>
          <input 
            type="email" 
            placeholder="nama@perusahaan.com"
            value={state.email}
            onChange={(e) => actions.setEmail(e.target.value)}
            required
            disabled={state.loading}
            autoComplete="email"
            className="w-full pl-10 pr-4 py-2.5 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 disabled:opacity-50 font-medium text-[13px]"
          />
        </div>
      </div>

      {/* Input Password Group */}
      <div className="flex flex-col gap-1.5 text-left">
        <div className="flex justify-between items-center px-1">
          <label className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Kata Sandi</label>
          <Link to="/forgot-password" className="text-[11px] font-bold text-primary hover:text-primary-dark transition-colors" tabIndex="-1">Lupa sandi?</Link>
        </div>
        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400 group-focus-within:text-primary transition-colors">
            <Lock size={16} />
          </div>
          <input 
            type={state.showPassword ? "text" : "password"} 
            placeholder="••••••••"
            value={state.password}
            onChange={(e) => actions.setPassword(e.target.value)}
            onKeyUp={handleKeyEvent}
            onKeyDown={handleKeyEvent}
            required
            disabled={state.loading}
            autoComplete="current-password"
            className="w-full pl-10 pr-12 py-2.5 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all text-zinc-900 dark:text-white tracking-widest placeholder:tracking-normal placeholder-zinc-400 disabled:opacity-50 font-medium text-[13px]"
          />
          <button
            type="button"
            onClick={actions.togglePasswordVisibility}
            className="absolute inset-y-0 right-0 pr-4 flex items-center text-zinc-400 hover:text-primary transition-colors cursor-pointer bg-transparent border-none"
            aria-label={state.showPassword ? "Sembunyikan sandi" : "Tampilkan sandi"}
            aria-pressed={state.showPassword}
          >
            {state.showPassword ? <EyeOff size={18} strokeWidth={1.5} /> : <Eye size={18} strokeWidth={1.5} />}
          </button>
        </div>
        {/* [L-7] Caps Lock warning — hanya tampil saat focus di password
            input dan Caps Lock aktif. role=alert agar screen reader announce. */}
        {capsLockOn && (
          <p
            role="alert"
            aria-live="polite"
            className="flex items-center gap-1.5 mt-1 ml-1 text-[11px] font-medium text-amber-600 dark:text-amber-400"
          >
            <AlertTriangle size={12} /> Caps Lock aktif
          </p>
        )}
      </div>
      <div className="flex items-center ml-1 cursor-pointer group">
        <input 
          type="checkbox" 
          id="remember" 
          checked={state.rememberMe}
          onChange={(e) => actions.setRememberMe(e.target.checked)}
          className="w-3.5 h-3.5 text-primary bg-zinc-100 border-zinc-300 rounded focus:ring-primary focus:ring-offset-0 dark:bg-zinc-700 dark:border-zinc-600 accent-primary cursor-pointer"
        />
        <label htmlFor="remember" className="ml-2.5 text-[11px] font-bold text-zinc-500 dark:text-zinc-400 cursor-pointer group-hover:text-zinc-700 dark:group-hover:text-zinc-300 transition-colors">
          Ingat perangkat ini
        </label>
      </div>

      {/* Submit Button */}
      <button 
        type="submit" 
        disabled={state.loading}
        className="w-full h-12 bg-primary hover:bg-primary-dark text-white rounded-full text-[15px] font-bold transition-all shadow-lg shadow-primary/20 mt-1 flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed border-none group focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40"
      >
        {state.loading ? (
          <><Loader2 size={18} className="animate-spin" /> Memproses...</>
        ) : (
          <>
            <KeyRound size={18} className="group-hover:rotate-12 transition-transform" /> 
            Masuk ke Dashboard
          </>
        )}
      </button>

      {/* Google SSO - full-page redirect ke backend, cookie HttpOnly diset
          oleh callback lalu frontend bootstrap lewat /auth/me. */}
      <div className="flex items-center gap-3 mt-1">
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">atau</span>
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
      </div>
      <a
        href={`${API_BASE_URL}/auth/google`}
        className="w-full h-11 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-full text-[13px] font-bold transition-all hover:bg-zinc-50 dark:hover:bg-zinc-700/60 flex items-center justify-center gap-2.5 no-underline"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.31v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.09Z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
          <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.6 10.6 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38Z" />
        </svg>
        Masuk dengan Google
      </a>

      {/* Footer / Switcher */}
      <div className="mt-2 text-center text-[13px] text-zinc-500 font-medium">
        Belum punya akun?
        <Link to="/register" className="font-bold text-primary hover:text-primary-dark ml-2 transition-colors inline-flex items-center gap-1">
          Daftar Gratis <ArrowRight size={12} />
        </Link>
      </div>
    </form>
  );
};

export default LoginForm;
