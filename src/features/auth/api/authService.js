/**
 * @file authService.js
 * @description Layanan API untuk operasi autentikasi (Login, Register, Me, Logout).
 *              Berkomunikasi dengan Backend-DigiSign endpoint /api/auth/*
 *
 * Sesi memakai cookie HttpOnly. File ini tidak pernah membaca atau menyimpan
 * access/refresh token di JavaScript.
 */

import { apiFetch } from "../../../services/api";
import sessionManager from "../../../services/sessionManager";
import { createLogger } from "../../../utils/logger";

const log = createLogger("AuthService");

/**
 * Registrasi akun baru.
 * @param {{ name: string, email: string, password: string, isCompany?: boolean }} payload
 * @returns {Promise<object>} Data user yang baru dibuat
 */
export async function registerUser({ name, email, password, isCompany }) {
  const data = await apiFetch("/auth/register", {
    method: "POST",
    body: { name, email, password, isCompany },
  });
  return data;
}

/**
 * Memverifikasi email pengguna menggunakan token.
 * @param {string} token
 * @returns {Promise<object>}
 */
export async function verifyEmail(token) {
  return await apiFetch("/auth/verify-email", {
    method: "POST",
    body: { token },
  });
}

/**
 * Mengirim ulang tautan verifikasi email.
 * @param {string} email
 * @returns {Promise<object>}
 */
export async function resendVerification(email) {
  return await apiFetch("/auth/resend-verification", {
    method: "POST",
    body: { email },
  });
}

/**
 * Login pengguna. Backend menetapkan cookie HttpOnly dan mengembalikan
 * data user + metadata sesi. Token tidak pernah masuk ke body yang dibaca
 * frontend.
 *
 * @param {{ email: string, password: string, rememberMe?: boolean }} payload
 * @returns {Promise<object>} Data user + metadata sesi
 */
export async function loginUser({ email, password, rememberMe }) {
  return apiFetch("/auth/login", {
    method: "POST",
    body: { email, password, rememberMe: Boolean(rememberMe) },
  });
}

/**
 * Ambil data profil pengguna yang sedang login.
 * @returns {Promise<object>} Data user dari cookie sesi aktif
 */
export async function getMe() {
  return apiFetch("/auth/me", { method: "GET" });
}

/**
 * Ambil CSRF token dari memori, atau minta ulang lewat /auth/me.
 * @returns {Promise<string|null>}
 */
export async function getCsrfToken() {
  try {
    return await sessionManager.ensureCsrfToken();
  } catch (err) {
    log.warn("Gagal mengambil CSRF token:", err.message);
    return null;
  }
}

/**
 * Logout pengguna: cabut refresh token di server dan bersihkan state lokal.
 * Navigasi ke /login dilakukan oleh pemanggil.
 * @returns {Promise<boolean>}
 */
export async function logoutUser() {
  return sessionManager.logoutSession();
}

/**
 * Meminta link reset password melalui email.
 * @param {string} email
 * @returns {Promise<object>} Pesan sukses dari server
 */
export async function forgotPassword(email) {
  return await apiFetch("/auth/forgot-password", {
    method: "POST",
    body: { email },
  });
}

/**
 * Mereset password menggunakan secure token.
 * @param {string} token
 * @param {string} newPassword
 * @returns {Promise<object>} Pesan sukses
 */
export async function resetPassword(token, newPassword) {
  return await apiFetch("/auth/reset-password", {
    method: "POST",
    body: { token, newPassword },
  });
}
