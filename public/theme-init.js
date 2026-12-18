/**
 * Terapkan tema sebelum React mount untuk mencegah flash tema terang.
 * Dipisah dari index.html agar Content-Security-Policy bisa memakai
 * script-src 'self' tanpa 'unsafe-inline'.
 */
(function applyInitialTheme() {
  try {
    var theme = localStorage.getItem('wesign-theme');
    var supportDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;

    if (theme === 'dark' || (!theme && supportDarkMode)) {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', 'light');
    }
  } catch {
    // localStorage bisa diblokir; abaikan dan pakai tema default.
  }
})();
