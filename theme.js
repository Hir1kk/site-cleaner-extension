// Classic script: applies the theme before first paint to avoid a flash.
(() => {
  const media = matchMedia('(prefers-color-scheme: dark)');
  globalThis.applyTheme = preference => {
    const value = preference === 'light' || preference === 'dark' ? preference : 'system';
    try { localStorage.setItem('theme', value); } catch {}
    document.documentElement.dataset.theme = value === 'system' ? (media.matches ? 'dark' : 'light') : value;
    document.documentElement.dataset.themePreference = value;
  };
  let saved = 'system';
  try { saved = localStorage.getItem('theme') ?? 'system'; } catch {}
  applyTheme(saved);
  media.addEventListener('change', () => applyTheme(document.documentElement.dataset.themePreference));
})();
