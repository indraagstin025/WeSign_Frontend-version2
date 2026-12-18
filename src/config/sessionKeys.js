/**
 * @file sessionKeys.js
 * @description Centralized session storage keys.
 *
 * Konvensi: prefix `wesign_` agar tidak bentrok dengan key dari library lain.
 * Pakai constant untuk hindari typo + memudahkan refactor lintas-feature.
 */

/**
 * Penanda non-sensitif bahwa browser ini pernah memiliki sesi aktif.
 * Dipakai untuk membedakan "belum pernah login" dari "sesi baru saja
 * kedaluwarsa". Cookie sesi sendiri tetap HttpOnly dan tidak bisa dibaca JS.
 */
export const SESSION_HINT_KEY = 'wesign_session_active';

/**
 * Key autentikasi versi lama yang dulu menyimpan token di localStorage.
 * Dipertahankan hanya agar bisa dibersihkan saat migrasi ke cookie HttpOnly.
 */
export const LEGACY_AUTH_STORAGE_KEYS = Object.freeze([
  'wesign_token',
  'wesign_refresh_token',
  'wesign_csrf_token',
  'wesign_login_at',
  'wesign_user',
]);

/**
 * Nama BroadcastChannel untuk sinkronisasi logout/refresh antar-tab.
 */
export const AUTH_CHANNEL_NAME = 'wesign:auth';
