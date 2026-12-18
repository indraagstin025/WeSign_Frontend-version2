/**
 * @file apiUpload.js
 * @description Helper untuk mengunggah file dengan dukungan pelacakan progress (XHR).
 * Sesuai untuk file besar (PDF) guna memberikan feedback visual kepada pengguna.
 *
 * Autentikasi memakai cookie HttpOnly (`xhr.withCredentials = true`), bukan
 * Bearer token dari localStorage.
 */

import { API_BASE_URL } from '@/config/env';
import sessionManager from '@/services/sessionManager';
import { createLogger } from '../utils/logger';

const log = createLogger('apiUpload');

/**
 * Map error code/status ke friendly message Bahasa Indonesia.
 * Konsisten dengan getFriendlyErrorMessage di api.js.
 */
function getUploadErrorMessage(code, status, originalMessage) {
  const codeMessages = {
    SUPABASE_ERROR: 'Gagal mengunggah berkas ke penyimpanan. Layanan penyimpanan sedang tidak tersedia, silakan coba beberapa saat lagi.',
    FILE_TOO_LARGE: originalMessage || 'Ukuran berkas terlalu besar. Periksa batas ukuran upload.',
    LIMIT_FILE_SIZE: originalMessage || 'Ukuran berkas terlalu besar. Periksa batas ukuran upload.',
    INVALID_FILE_TYPE: originalMessage || 'Format berkas tidak didukung.',
    QUOTA_EXCEEDED: originalMessage || 'Kuota upload Anda sudah penuh. Hapus dokumen lama yang tidak diperlukan.',
    VALIDATION_ERROR: originalMessage || 'Data yang dikirimkan tidak valid.',
  };
  if (code && codeMessages[code]) return codeMessages[code];

  const statusMessages = {
    400: originalMessage || 'Permintaan upload tidak valid.',
    401: 'Sesi Anda telah berakhir. Silakan login kembali.',
    403: 'Anda tidak memiliki izin untuk mengunggah.',
    413: 'Ukuran berkas melebihi batas server (413 Request Entity Too Large).',
    422: originalMessage || 'Berkas tidak dapat diproses oleh server.',
    429: 'Terlalu banyak upload. Tunggu sebentar sebelum mencoba lagi.',
    500: 'Server error saat memproses upload. Coba lagi dalam beberapa saat.',
    502: 'Layanan upload sedang tidak tersedia (Bad Gateway).',
    503: 'Server sedang dalam pemeliharaan.',
    504: 'Server tidak merespons (Gateway Timeout). Periksa koneksi Anda.',
  };
  return statusMessages[status] || originalMessage || `Gagal mengunggah (Status: ${status}).`;
}

/**
 * Mengunggah FormData dengan monitor progress.
 * @param {string} endpoint - API Endpoint (e.g., '/documents')
 * @param {FormData} formData - Data yang akan diunggah
 * @param {object} options - { onProgress, signal, idempotencyKey }
 * @param {boolean} _isRetry - Internal flag untuk mencegah infinite retry
 * @returns {Promise<object>} Response data
 */
export async function apiUpload(endpoint, formData, { onProgress, signal, idempotencyKey } = {}, _isRetry = false) {
  const csrfToken = await sessionManager.ensureCsrfToken().catch(() => null);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open('POST', `${API_BASE_URL}${endpoint}`);
    xhr.withCredentials = true;

    if (csrfToken) {
      xhr.setRequestHeader('X-CSRF-Token', csrfToken);
    }

    if (idempotencyKey) {
      xhr.setRequestHeader('Idempotency-Key', idempotencyKey);
    }

    if (onProgress && xhr.upload) {
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          const percent = Math.round((event.loaded / event.total) * 100);
          onProgress(percent);
        }
      });
    }

    if (signal) {
      if (signal.aborted) {
        xhr.abort();
        reject(new Error('Unggahan dibatalkan oleh pengguna.'));
        return;
      }
      signal.addEventListener('abort', () => {
        xhr.abort();
        reject(new Error('Unggahan dibatalkan oleh pengguna.'));
      }, { once: true });
    }

    xhr.onload = async () => {
      let responseData;
      try {
        responseData = JSON.parse(xhr.responseText);
      } catch (parseErr) {
        log.warn('Gagal membaca respons JSON:', parseErr.message);
        responseData = { message: 'Respons server tidak valid.' };
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(responseData);
        return;
      }

      if (xhr.status === 401 && !_isRetry) {
        log.warn('401 terdeteksi, mencoba memperbarui sesi...');
        try {
          await sessionManager.refreshSession();
          resolve(apiUpload(endpoint, formData, { onProgress, signal, idempotencyKey }, true));
        } catch (refreshErr) {
          const status = refreshErr?.status;
          if (status === 401 || status === 403 || status === 409) {
            sessionManager.handleAuthFailure('session-expired');
            reject(new Error('Sesi berakhir. Silakan login kembali.'));
            return;
          }
          log.error('Pembaruan sesi gagal:', refreshErr.message);
          reject(new Error('Gagal memperbarui sesi. Periksa koneksi Anda lalu coba lagi.'));
        }
        return;
      }

      if (xhr.status === 401) {
        sessionManager.handleAuthFailure('session-expired');
      }

      const friendlyMessage = getUploadErrorMessage(
        responseData?.code,
        xhr.status,
        responseData?.message || responseData?.error
      );
      const error = new Error(friendlyMessage);
      error.status = xhr.status;
      error.code = responseData?.code;
      error.data = responseData;
      reject(error);
    };

    xhr.onerror = () => {
      if (!window.navigator.onLine) {
        reject(new Error('Koneksi internet terputus. Periksa jaringan Anda dan coba lagi.'));
      } else {
        reject(new Error('Terjadi kesalahan jaringan saat mengunggah file.'));
      }
    };

    xhr.ontimeout = () => {
      reject(new Error('Waktu unggah habis (Request Timeout).'));
    };

    xhr.send(formData);
  });
}
