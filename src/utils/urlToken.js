/**
 * @file urlToken.js
 * @description Helper untuk token sekali pakai di URL (verifikasi email,
 * reset password).
 *
 * Link baru memakai fragment (`#token=...`) agar token tidak dikirim ke
 * server, tidak ikut header Referer, dan tidak tercatat di access log.
 * Query string tetap dibaca sebagai fallback untuk link lama.
 */

/**
 * @param {URLSearchParams} searchParams
 * @returns {string|null}
 */
export function readTokenFromUrl(searchParams) {
  const rawHash = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(rawHash);
  return hashParams.get('token') || searchParams.get('token');
}

/**
 * Hapus token dari address bar tanpa menambah history entry.
 */
export function stripTokenFromUrl() {
  const url = new URL(window.location.href);
  url.hash = '';
  url.searchParams.delete('token');
  window.history.replaceState(null, '', `${url.pathname}${url.search}`);
}
