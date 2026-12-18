/**
 * @file verificationService.js
 * @description Layanan publik untuk verifikasi keaslian tanda tangan QR,
 *              membuka kunci PIN, dan verifikasi hash file PDF.
 */

import { apiFetch } from '../../../services/api';

/**
 * Mengambil metadata/status kunci dari QR Code tanda tangan.
 * @param {string} signatureId
 * @returns {Promise<object>}
 */
export async function getSignatureVerification(signatureId) {
  return apiFetch(`/signatures/verify/${encodeURIComponent(signatureId)}`, {
    method: 'GET',
  });
}

/**
 * Membuka kunci dokumen yang dilindungi PIN (Access Code).
 * @param {string} signatureId
 * @param {string} accessCode
 * @returns {Promise<object>}
 */
export async function unlockSignatureVerification(signatureId, accessCode) {
  return apiFetch(`/signatures/verify/${encodeURIComponent(signatureId)}/unlock`, {
    method: 'POST',
    body: { accessCode },
  });
}

/**
 * Mengunggah file PDF untuk mencocokkan hash SHA-256 terhadap arsip sistem.
 * @param {string} signatureId
 * @param {File} file
 * @param {string} [accessCode]
 * @returns {Promise<object>}
 */
export async function verifyUploadedSignatureFile(signatureId, file, accessCode = '') {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('signatureId', signatureId);
  if (accessCode) {
    formData.append('accessCode', accessCode);
  }

  return apiFetch('/signatures/verify-file', {
    method: 'POST',
    body: formData,
  });
}
