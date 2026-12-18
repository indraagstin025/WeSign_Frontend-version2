/**
 * @file sessionManager.js
 * @description Pusat siklus sesi berbasis HttpOnly cookie.
 *
 * Tanggung jawab:
 * - Menyimpan CSRF token di memori (tidak pernah di localStorage).
 * - Refresh token single-flight per tab, dikoordinasikan antar-tab dengan
 *   Web Locks API bila tersedia.
 * - Menyimpan metadata batas sesi dari server (absolut 10 jam, idle 1 jam).
 * - Membersihkan state lokal dan menyiarkan logout/expiry ke tab lain.
 *
 * Token akses dan refresh tidak pernah disentuh JavaScript; browser
 * mengirimkannya otomatis lewat cookie pada request dengan
 * `credentials: "include"`.
 */

import { API_BASE_URL } from "@/config/env";
import {
  AUTH_CHANNEL_NAME,
  LEGACY_AUTH_STORAGE_KEYS,
  SESSION_HINT_KEY,
} from "@/config/sessionKeys";
import { createLogger } from "@/utils/logger";

const log = createLogger("Session");

const REFRESH_TIMEOUT_MS = 10_000;
const LOGOUT_TIMEOUT_MS = 10_000;
const REFRESH_LOCK_NAME = "wesign:session-refresh";

let csrfToken = null;
let sessionMetadata = null;
let refreshPromise = null;
let refreshAbortController = null;
let csrfPromise = null;
let authChannel = null;
let sessionEpoch = 0;
let logoutInProgress = false;

const hasWindow = () => typeof window !== "undefined";

const getStorage = () => {
  if (!hasWindow()) return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const clearLegacyAuthStorage = () => {
  const storage = getStorage();
  if (!storage) return;
  LEGACY_AUTH_STORAGE_KEYS.forEach((key) => {
    try {
      storage.removeItem(key);
    } catch {
      // Storage bisa diblokir (mode privat/kebijakan browser).
    }
  });
};

const markSessionActive = () => {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(SESSION_HINT_KEY, "1");
  } catch {
    // Hint hanya optimasi; cookie HttpOnly tetap sumber kebenaran.
  }
};

const clearSessionHint = () => {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(SESSION_HINT_KEY);
  } catch {
    // Abaikan kegagalan storage; state in-memory tetap dibersihkan.
  }
};

/**
 * @returns {boolean} True bila browser ini pernah memiliki sesi aktif.
 */
export const hasSessionHint = () => {
  const storage = getStorage();
  return Boolean(sessionMetadata || storage?.getItem(SESSION_HINT_KEY) === "1");
};

export const getCsrfToken = () => csrfToken;

export const setCsrfToken = (token, { broadcastUpdate = false } = {}) => {
  if (typeof token === "string" && token.length > 0) {
    const changed = csrfToken !== token;
    csrfToken = token;
    if (broadcastUpdate && changed) {
      broadcast({ type: "csrf-updated", csrfToken: token });
    }
    return;
  }
  if (token === null || token === undefined) {
    csrfToken = null;
  }
};

export const getSessionMetadata = () => sessionMetadata;

const normalizeSessionMetadata = (data) => {
  if (!data || typeof data !== "object") return null;

  const sessionExpiresAt = Number(data.session_expires_at);
  const idleExpiresAt = Number(data.idle_expires_at);
  const serverTime = Number(data.server_time);

  if (!Number.isFinite(sessionExpiresAt) && !Number.isFinite(idleExpiresAt)) {
    return null;
  }

  return {
    session_expires_at: Number.isFinite(sessionExpiresAt) ? sessionExpiresAt : null,
    idle_expires_at: Number.isFinite(idleExpiresAt) ? idleExpiresAt : null,
    server_time: Number.isFinite(serverTime) ? serverTime : Date.now(),
    received_at: Date.now(),
    remember_me: data.remember_me === true,
  };
};

const notifySessionUpdated = () => {
  if (!hasWindow()) return;
  window.dispatchEvent(
    new CustomEvent("wesign:session-updated", { detail: sessionMetadata }),
  );
};

export const updateSessionMetadata = (data) => {
  const normalized = normalizeSessionMetadata(data);
  if (!normalized) return sessionMetadata;

  sessionMetadata = normalized;
  markSessionActive();
  notifySessionUpdated();
  return sessionMetadata;
};

/**
 * Hitung deadline dalam waktu lokal browser, mengoreksi clock skew
 * memakai `server_time` dari response.
 *
 * @param {object|null} metadata
 * @param {"session_expires_at"|"idle_expires_at"} field
 * @returns {number|null} epoch ms lokal, atau null bila tidak tersedia
 */
export const getSessionDeadline = (metadata, field) => {
  const value = Number(metadata?.[field]);
  if (!Number.isFinite(value)) return null;

  const serverTime = Number(metadata?.server_time) || Date.now();
  const receivedAt = Number(metadata?.received_at) || Date.now();
  return receivedAt + (value - serverTime);
};

const broadcast = (message) => {
  if (!authChannel) return;
  try {
    authChannel.postMessage(message);
  } catch (err) {
    log.warn("Gagal menyiarkan perubahan sesi:", err.message);
  }
};

const dispatchAuthCleanup = () => {
  if (!hasWindow()) return;
  window.dispatchEvent(new CustomEvent("wesign:auth-cleanup"));
};

const emitAuthExpired = (reason) => {
  if (!hasWindow()) return;

  const event = new CustomEvent("wesign:auth-expired", {
    detail: { reason },
    cancelable: true,
  });
  const handled = window.dispatchEvent(event);

  if (!handled && window.location.pathname !== "/login") {
    window.location.assign("/login?expired=true");
  }
};

const abortRefresh = () => {
  if (refreshAbortController) {
    refreshAbortController.abort();
    refreshAbortController = null;
  }
  refreshPromise = null;
};

const createSessionChangedError = (message = "Sesi diubah oleh proses lain.") => {
  const error = new Error(message);
  error.status = 409;
  error.code = "SESSION_CHANGED";
  return error;
};

const clearLocalSessionState = () => {
  sessionEpoch += 1;
  abortRefresh();
  csrfToken = null;
  sessionMetadata = null;
  csrfPromise = null;
  clearSessionHint();
  clearLegacyAuthStorage();
};

const handleChannelMessage = (event) => {
  const message = event.data;
  if (!message || typeof message !== "object") return;

  if (message.type === "csrf-updated") {
    setCsrfToken(message.csrfToken);
    return;
  }

  if (message.type === "refreshed") {
    setCsrfToken(message.csrfToken);
    if (message.metadata) {
      sessionMetadata = {
        ...message.metadata,
        received_at: Date.now(),
      };
      markSessionActive();
      notifySessionUpdated();
    }
    return;
  }

  if (message.type === "logout" || message.type === "expired") {
    clearLocalSessionState();
    dispatchAuthCleanup();
    emitAuthExpired(message.reason || message.type);
  }
};

const initSessionSync = () => {
  if (!hasWindow()) return;

  if (typeof window.BroadcastChannel === "function") {
    authChannel = new window.BroadcastChannel(AUTH_CHANNEL_NAME);
    authChannel.addEventListener("message", handleChannelMessage);
  }

  // Fallback untuk browser tanpa BroadcastChannel: perubahan hint
  // (dihapus tab lain) dianggap sebagai logout.
  window.addEventListener("storage", (event) => {
    if (event.key !== SESSION_HINT_KEY || event.newValue !== null) return;
    if (sessionMetadata) {
      clearLocalSessionState();
      dispatchAuthCleanup();
      emitAuthExpired("logout");
    }
  });
};

/**
 * Membersihkan semua state sesi di tab ini lalu memberi tahu tab lain.
 * Tidak memanggil backend; dipakai saat sesi sudah dianggap tidak valid.
 */
export const expireSession = ({ reason = "session-expired", silent = false } = {}) => {
  const hadSession = hasSessionHint();
  clearLocalSessionState();
  broadcast({ type: "expired", reason });
  dispatchAuthCleanup();

  if (!silent && hadSession) {
    emitAuthExpired(reason);
  }
};

export const handleAuthFailure = (reason = "session-expired") =>
  expireSession({ reason });

const fetchCsrfFromMe = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });

    if (!response.ok) return null;

    const payload = await response.json().catch(() => null);
    const data = payload?.data;
    if (!data) return null;

    setCsrfToken(data.csrfToken, { broadcastUpdate: true });
    updateSessionMetadata(data);
    return data.csrfToken || null;
  } catch {
    return null;
  }
};

/**
 * Pastikan ada CSRF token di memori. Untuk request mutasi pertama setelah
 * reload, token diambil ulang dari `/auth/me` (cookie sesi tetap HttpOnly).
 *
 * @returns {Promise<string|null>}
 */
export const ensureCsrfToken = async () => {
  if (csrfToken) return csrfToken;
  if (!hasSessionHint()) return null;
  if (csrfPromise) return csrfPromise;

  csrfPromise = (async () => {
    const token = await fetchCsrfFromMe();
    if (token) return token;

    try {
      await refreshSession();
    } catch {
      return null;
    }

    return fetchCsrfFromMe();
  })().finally(() => {
    csrfPromise = null;
  });

  return csrfPromise;
};

const performRefresh = async ({ allowDuringLogout = false } = {}) => {
  // Cegah refresh yang menunggu Web Lock ikut berjalan setelah logout.
  // Tanpa guard ini, response refresh bisa menulis ulang cookie sesi
  // setelah browser menerima response logout.
  if (logoutInProgress && !allowDuringLogout) {
    throw createSessionChangedError("Logout sedang berlangsung.");
  }

  const epoch = sessionEpoch;
  const controller = new AbortController();
  refreshAbortController = controller;
  const timeoutId = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh-token`, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: "{}",
      signal: controller.signal,
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const error = new Error(
        payload?.message || "Sesi tidak dapat diperbarui. Silakan login kembali.",
      );
      error.status = response.status;
      error.code = payload?.code;
      throw error;
    }

    // Jangan terapkan hasil refresh yang sudah basi (mis. logout terjadi
    // saat request masih berjalan).
    if (epoch !== sessionEpoch) {
      throw createSessionChangedError();
    }

    const data = payload?.data || {};
    setCsrfToken(data.csrfToken, { broadcastUpdate: true });
    updateSessionMetadata(data);
    markSessionActive();

    broadcast({
      type: "refreshed",
      csrfToken: data.csrfToken,
      metadata: sessionMetadata,
    });

    log.info("Sesi diperbarui.");
    return payload;
  } catch (error) {
    if (error.name === "AbortError") {
      const timeoutError = new Error("Pembaruan sesi melewati batas waktu.");
      timeoutError.status = 408;
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    if (refreshAbortController === controller) {
      refreshAbortController = null;
    }
  }
};

const withRefreshLock = async (callback) => {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request(REFRESH_LOCK_NAME, { mode: "exclusive" }, callback);
  }
  return callback();
};

/**
 * Refresh sesi single-flight per tab, dengan lock lintas-tab bila tersedia.
 * @returns {Promise<object>} payload response backend
 */
export const refreshSession = () => {
  if (logoutInProgress) {
    return Promise.reject(
      createSessionChangedError("Logout sedang berlangsung."),
    );
  }
  if (refreshPromise) return refreshPromise;

  const promise = withRefreshLock(performRefresh).finally(() => {
    if (refreshPromise === promise) {
      refreshPromise = null;
    }
  });

  refreshPromise = promise;
  return promise;
};

const postLogout = async (token) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), LOGOUT_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { "X-CSRF-Token": token } : {}),
      },
      body: "{}",
      signal: controller.signal,
      // Biarkan request logout selesai walau tab langsung ditutup.
      keepalive: true,
    });

    if (response.ok) {
      return { ok: true, csrfInvalid: false };
    }

    const payload = await response.json().catch(() => null);
    const isCsrfFailure =
      response.status === 401 &&
      (payload?.code === "INVALID_TOKEN" ||
        payload?.code === "CSRF_INVALID" ||
        /csrf/i.test(payload?.message || ""));

    if (isCsrfFailure) {
      return { ok: false, csrfInvalid: true };
    }

    // 401 non-CSRF = sesi memang sudah tidak aktif di server.
    if (response.status === 401) {
      return { ok: true, csrfInvalid: false };
    }

    return { ok: false, csrfInvalid: false };
  } catch (error) {
    log.warn("Logout ke server gagal:", error.message);
    return { ok: false, csrfInvalid: false };
  } finally {
    clearTimeout(timeoutId);
  }
};

/**
 * Logout eksplisit. Selalu membersihkan state lokal, meskipun backend
 * tidak bisa dihubungi. Cookie HttpOnly dibersihkan oleh backend.
 */
export const logoutSession = async () => {
  // Hentikan refresh yang sedang berjalan agar rotasi token tidak
  // meninggalkan sesi baru setelah logout.
  logoutInProgress = true;
  abortRefresh();
  let ok = false;

  try {
    let token = csrfToken || (await fetchCsrfFromMe());

    if (!token) {
      try {
        // Refresh terkontrol khusus logout: tidak melalui refreshSession()
        // yang sengaja diblokir selama logoutInProgress.
        await withRefreshLock(() =>
          performRefresh({ allowDuringLogout: true }),
        );
      } catch {
        // Cookie sesi mungkin sudah kedaluwarsa; lanjutkan cleanup lokal.
      }
      token = await fetchCsrfFromMe();
    }

    let result = token ? await postLogout(token) : { ok: false, csrfInvalid: false };
    ok = result.ok;

    // CSRF token bisa saja sudah dirotasi/tidak dikenal server (mis. tab lain
    // atau Redis restart). Ambil token baru sekali lalu coba lagi agar cookie
    // HttpOnly dan sesi di server benar-benar dibersihkan.
    if (!ok && (result.csrfInvalid || token)) {
      setCsrfToken(null);
      let freshToken = await fetchCsrfFromMe();
      if (!freshToken) {
        try {
          await withRefreshLock(() =>
            performRefresh({ allowDuringLogout: true }),
          );
          freshToken = csrfToken || (await fetchCsrfFromMe());
        } catch {
          freshToken = null;
        }
      }
      if (freshToken) {
        result = await postLogout(freshToken);
        ok = result.ok;
      }
    }

    if (!ok) {
      log.warn("Backend tidak mengonfirmasi logout; state lokal tetap dibersihkan.");
    }
  } catch (error) {
    // Jangan biarkan kegagalan jaringan/storage menggagalkan navigasi logout.
    log.warn("Logout lokal gagal sebagian:", error.message);
  } finally {
    clearLocalSessionState();
    broadcast({ type: "logout" });
    dispatchAuthCleanup();
    logoutInProgress = false;
  }

  return ok;
};

// Bersihkan sisa token localStorage dari versi aplikasi sebelumnya.
clearLegacyAuthStorage();
initSessionSync();

export const sessionManager = {
  ensureCsrfToken,
  expireSession,
  getCsrfToken,
  getSessionDeadline,
  getSessionMetadata,
  handleAuthFailure,
  hasSessionHint,
  logoutSession,
  refreshSession,
  setCsrfToken,
  updateSessionMetadata,
};

export default sessionManager;
