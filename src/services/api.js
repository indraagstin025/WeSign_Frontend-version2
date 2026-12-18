/**
 * @file api.js
 * @description Wrapper Fetch API dengan dukungan Timeout dan Penanganan Jaringan.
 *
 * Autentikasi memakai cookie HttpOnly (`credentials: "include"`). Token akses,
 * token refresh, dan CSRF tidak disimpan di localStorage. CSRF token hidup di
 * memori melalui `sessionManager`.
 */

import { API_BASE_URL } from "@/config/env";
import { DEFAULT_REQUEST_TIMEOUT_MS } from "@/config/timeouts";
import { createLogger } from "@/utils/logger";
import sessionManager from "@/services/sessionManager";

const DEFAULT_TIMEOUT = DEFAULT_REQUEST_TIMEOUT_MS;
const log = createLogger("api");

const PUBLIC_AUTH_ENDPOINTS = Object.freeze([
  "/auth/login",
  "/auth/register",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/verify-email",
  "/auth/resend-verification",
  "/auth/refresh-token",
  "/signatures/verify",
]);

const isPublicAuthEndpoint = (endpoint) =>
  PUBLIC_AUTH_ENDPOINTS.some((path) => endpoint.startsWith(path));

/**
 * Wrapper fetch yang menangani JSON, cookie sesi, CSRF, timeout, dan error jaringan.
 *
 * @param {string} endpoint - API endpoint relative ke API_BASE_URL (e.g., '/auth/login')
 * @param {object} [options={}] - Fetch options + WeSign-specific options
 * @param {string} [options.method='GET'] - HTTP method
 * @param {object|FormData} [options.body] - Request body (auto-serialize JSON)
 * @param {object} [options.headers] - Additional headers (CSRF auto-handled)
 * @param {string} [options.idempotencyKey] - Optional key for safe retry of POST/create/upload requests
 * @param {number} [options.timeout=DEFAULT_TIMEOUT] - Custom timeout dalam ms
 * @param {AbortSignal} [options.signal] - External abort signal (untuk cancel/coalesce)
 * @param {boolean} [options._retry] - Internal: marker bahwa ini adalah retry attempt
 * @returns {Promise<object>} Parsed JSON response dari backend
 * @throws {Error} Network error, timeout, atau backend error (dengan friendly message)
 */
export async function apiFetch(endpoint, options = {}) {
  const {
    method = "GET",
    body,
    headers: extraHeaders = {},
    timeout = DEFAULT_TIMEOUT,
    signal,
    idempotencyKey,
    _retry = false,
  } = options;

  const upperMethod = method.toUpperCase();
  const isModifyingRequest = ["POST", "PUT", "DELETE", "PATCH"].includes(upperMethod);
  const isPublicAuth = isPublicAuthEndpoint(endpoint);

  // CSRF hanya untuk request mutasi non-publik. Jika token belum ada di
  // memori (mis. setelah reload), ambil ulang lewat /auth/me.
  const csrfToken =
    isModifyingRequest && !isPublicAuth
      ? await sessionManager.ensureCsrfToken()
      : sessionManager.getCsrfToken();

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  const defaultHeaders = {
    Accept: "application/json",
  };

  const isFormData = body instanceof FormData;
  if (body && !isFormData) {
    defaultHeaders["Content-Type"] = "application/json";
  }
  if (isModifyingRequest && csrfToken) {
    defaultHeaders["X-CSRF-Token"] = csrfToken;
  }
  if (idempotencyKey) {
    defaultHeaders["Idempotency-Key"] = idempotencyKey;
  }

  const config = {
    method: upperMethod,
    signal: controller.signal,
    credentials: "include",
    headers: {
      ...defaultHeaders,
      ...extraHeaders,
    },
    cache: "no-store",
  };

  if (body !== undefined && body !== null) {
    config.body = isFormData ? body : JSON.stringify(body);
  }

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
    clearTimeout(timeoutId);

    // --- INTERCEPTOR 401 (UNAUTHORIZED) ---
    if (response.status === 401 && !_retry && !isPublicAuth) {
      try {
        await sessionManager.refreshSession();

        return apiFetch(endpoint, {
          ...options,
          _retry: true,
        });
      } catch (refreshError) {
        const status = refreshError?.status;

        if (status === 401 || status === 403 || status === 409) {
          sessionManager.handleAuthFailure("session-expired");
          throw new Error("Sesi berakhir. Silakan login kembali.");
        }

        log.warn(`Refresh sesi gagal untuk ${upperMethod} ${endpoint}:`, refreshError.message);
        throw new Error(
          "Gagal memperbarui sesi. Periksa koneksi Anda lalu coba lagi.",
        );
      }
    }

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error("Server mengirimkan respons yang tidak dapat dibaca.");
    }

    if (!response.ok) {
      if (response.status === 401 && !isPublicAuth) {
        sessionManager.handleAuthFailure("session-expired");
      }

      const errorCode = data?.code;
      const friendlyMessage = getFriendlyErrorMessage(
        errorCode,
        response.status,
        data?.message,
      );

      const error = new Error(friendlyMessage);
      error.status = response.status;
      error.code = errorCode;
      error.data = data;
      throw error;
    }

    // Simpan CSRF dan metadata sesi dari response mana pun yang membawanya.
    if (data?.data?.csrfToken) {
      sessionManager.setCsrfToken(data.data.csrfToken, { broadcastUpdate: true });
    }
    if (data?.data?.session_expires_at || data?.data?.idle_expires_at) {
      sessionManager.updateSessionMetadata(data.data);
    }

    return data;
  } catch (err) {
    clearTimeout(timeoutId);

    // AbortError dari coalesce/cancel adalah expected - tidak perlu log spam.
    const isCallerAbort = err.name === "AbortError" && signal?.aborted;
    if (!isCallerAbort && err.status !== 401) {
      log.warn(`${upperMethod} ${endpoint} gagal:`, err.message);
    }

    if (err.name === "AbortError") {
      if (signal?.aborted) throw err;
      throw new Error("Permintaan gagal: Waktu tunggu habis. Coba lagi dalam beberapa saat.");
    }
    if (
      err.message === "Failed to fetch" ||
      err.message?.includes("fetch failed") ||
      (typeof navigator !== "undefined" && !navigator.onLine)
    ) {
      throw new Error(
        "Koneksi internet terputus atau tidak stabil. Periksa koneksi Anda dan coba lagi.",
      );
    }
    throw err;
  }
}

/**
 * Memetakan error code dari backend atau HTTP status ke pesan yang ramah pengguna.
 * @param {string|undefined} code - Error code dari backend (misal: 'SUPABASE_ERROR')
 * @param {number} status - HTTP status code
 * @param {string|undefined} originalMessage - Pesan asli dari backend
 * @returns {string} Pesan error yang ramah pengguna
 */
function getFriendlyErrorMessage(code, status, originalMessage) {
  const codeMessages = {
    SUPABASE_ERROR:
      "Gagal mengunggah berkas ke penyimpanan. Layanan penyimpanan sedang tidak tersedia, silakan coba beberapa saat lagi.",
    UNAUTHORIZED: "Sesi Anda telah berakhir. Silakan login kembali.",
    FORBIDDEN: "Anda tidak memiliki izin untuk melakukan aksi ini.",
    NOT_FOUND: "Data yang diminta tidak ditemukan.",
    VALIDATION_ERROR: originalMessage || "Data yang dikirimkan tidak valid.",
    FILE_TOO_LARGE: originalMessage || "Ukuran berkas melebihi batas maksimal yang diizinkan.",
    LIMIT_FILE_SIZE: originalMessage || "Ukuran berkas melebihi batas maksimal yang diizinkan.",
    INVALID_FILE_TYPE: originalMessage || "Format berkas tidak didukung.",
  };

  if (code && codeMessages[code]) {
    return codeMessages[code];
  }

  const statusMessages = {
    400: originalMessage || "Permintaan tidak valid. Periksa kembali data yang dikirimkan.",
    401: originalMessage || "Sesi Anda telah berakhir. Silakan login kembali.",
    403: "Anda tidak memiliki izin untuk melakukan aksi ini.",
    404: "Data yang diminta tidak ditemukan.",
    408: "Permintaan gagal: Waktu tunggu habis. Coba lagi dalam beberapa saat.",
    413: originalMessage || "Ukuran berkas melebihi batas maksimal yang diizinkan.",
    429: "Terlalu banyak permintaan. Tunggu sebentar sebelum mencoba lagi.",
    500: "Terjadi kesalahan pada server. Tim kami sudah diberitahu. Silakan coba lagi.",
    502: "Layanan sedang tidak tersedia (Bad Gateway). Silakan coba beberapa saat lagi.",
    503: "Server sedang dalam pemeliharaan. Silakan coba beberapa menit lagi.",
    504: "Server tidak merespons (Gateway Timeout). Periksa koneksi Anda dan coba lagi.",
  };

  return (
    statusMessages[status] ||
    originalMessage ||
    `Terjadi kesalahan yang tidak terduga (${status}).`
  );
}
