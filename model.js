// User-facing strings live in _locales/<lang>/messages.json.
export const t = (key, ...substitutions) => chrome.i18n.getMessage(key, substitutions.map(String));
export const lang = chrome.i18n.getUILanguage();

const typeIcons = {
  cookies: 'cookie', localStorage: 'box', sessionStorage: 'timer', cache: 'drive',
  cacheStorage: 'layers', indexedDB: 'database', serviceWorkers: 'cpu', fileSystems: 'folder'
};

export const dataTypes = Object.entries(typeIcons).map(([key, icon]) => ({
  key, icon, name: t('type_' + key), detail: t('typeDetail_' + key)
}));

export const presets = [
  { id: 'logout', icon: 'logout', keys: ['cookies', 'localStorage', 'sessionStorage', 'indexedDB'] },
  { id: 'cache', icon: 'refresh', keys: ['cache', 'cacheStorage', 'serviceWorkers'] },
  { id: 'full', icon: 'flame', keys: dataTypes.map(({ key }) => key) }
].map(preset => ({ ...preset, name: t('preset_' + preset.id), detail: t('presetDetail_' + preset.id) }));

export const defaults = {
  selected: ['cookies', 'localStorage', 'sessionStorage'],
  reload: true,
  close: false,
  auto: false,
  protectedWeb: false,
  subdomains: false,
  backup: true,
  showIp: true,
  theme: 'system',
  widgets: [],
  whitelist: [],
  closeClean: []
};

export function webUrl(value) {
  const url = URL.parse(value ?? '');
  return url && ['http:', 'https:'].includes(url.protocol) ? url : null;
}

export function widgetPattern(url) {
  return url.protocol + '//' + url.hostname + '/*';
}

export async function readSettings() {
  return chrome.storage.local.get(defaults);
}

export function keysOf(value) {
  const known = new Set(dataTypes.map(({ key }) => key));
  return Array.isArray(value) ? value.filter(key => known.has(key)) : null;
}
