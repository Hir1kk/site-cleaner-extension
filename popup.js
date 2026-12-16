import { dataTypes, lang, presets, readSettings, t, webUrl } from './model.js';

const byId = id => document.getElementById(id);
const svgNs = 'http://www.w3.org/2000/svg';
const run = byId('run');
const all = byId('all');
const checks = new Map();
const stats = new Map();
const presetButtons = [];
const settingKeys = ['reload', 'close', 'auto', 'protectedWeb', 'subdomains', 'backup', 'showIp'];
const themes = ['system', 'light', 'dark'];
const themeIcons = { system: 'monitor', light: 'sun', dark: 'moon' };
const themeNames = { system: t('themeSystem'), light: t('themeLight'), dark: t('themeDark') };
let settings;
let site;
let tab;
let busy = false;
let backup = null;
let pendingSettings = Promise.resolve();
let inspectVersion = 0;
let ipLoaded = false;

function icon(name) {
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svgNs, 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

function iconButton(name, title) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-btn';
  button.title = title;
  button.setAttribute('aria-label', title);
  button.append(icon(name));
  return button;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '';
  const units = [t('unitB'), t('unitKB'), t('unitMB'), t('unitGB')];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return new Intl.NumberFormat(lang, { maximumFractionDigits: value < 10 && unit ? 1 : 0 }).format(value) + ' ' + units[unit];
}

const timeFormat = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' });

// ---------- IP ----------

async function fetchJson(url, timeout = 4500) {
  const response = await fetch(url, {
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(timeout)
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

const geoProviders = [
  { name: 'IP.SB', url: 'https://api.ip.sb/geoip/', fields: ['city', 'region', 'country', 'country_code'] },
  { name: 'FreeIPAPI', url: 'https://free.freeipapi.com/api/v1/json/', fields: ['cityName', 'regionName', 'countryName', 'countryCode'] }
];

async function showIpLocation(ip, ui = { location: 'ip-location', country: 'ip-country', flag: 'ip-flag', globe: 'ip-globe' }, isCurrent = () => true) {
  let best = [];
  let bestCode = '';
  let bestScore = 0;
  const failures = [];
  const countryNames = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' });

  for (const { name, url, fields } of geoProviders) {
    try {
      // The address has already been validated. Leave IPv6 colons as shown
      // in the providers' URL examples.
      const data = await fetchJson(url + ip, 3000);
      const [city, region, country, rawCode] = fields.map(field => {
        const value = data?.[field];
        return typeof value === 'string' ? value.trim() : '';
      });
      const code = /^[a-z]{2}$/i.test(rawCode) && !/^(xx|zz)$/i.test(rawCode) ? rawCode.toUpperCase() : '';
      const countryName = code ? countryNames.of(code) || country : country;
      const score = (city ? 2 : 0) + (region ? 2 : 0) + (countryName || code ? 1 : 0);
      if (score > bestScore) {
        best = [city, region, countryName || code].filter(Boolean);
        bestCode = code;
        bestScore = score;
      }
      if (city && region && code) break;
      if (!score) failures.push(t('geoNoData', name));
    } catch (error) {
      const reason = error.name === 'TimeoutError' ? t('geoTimeout')
        : /^HTTP \d{3}$/.test(error.message) ? error.message : t('geoError');
      failures.push(name + ' — ' + reason);
    }
  }

  if (!isCurrent()) return;
  const location = byId(ui.location);
  const text = [...new Set(best)].join(', ');
  location.textContent = text || t('regionUnavailable');
  location.title = text || failures.join('\n');
  byId(ui.country).hidden = !bestCode;
  if (!bestCode) {
    byId(ui.flag).hidden = true;
    byId(ui.globe).removeAttribute('hidden');
  } else {
    byId(ui.country).textContent = bestCode;
    const flag = byId(ui.flag);
    // Flags are bundled with the extension; keep the globe if a code has no file.
    flag.addEventListener('load', () => {
      flag.hidden = false;
      byId(ui.globe).setAttribute('hidden', '');
    }, { once: true });
    flag.src = 'flags/' + bestCode.toLowerCase() + '.svg';
    flag.title = countryNames.of(bestCode) || bestCode;
  }
}

async function showPublicIp() {
  ipLoaded = true;
  const output = byId('public-ip');
  try {
    const { ip } = await fetchJson('https://api64.ipify.org/?format=json');
    if (typeof ip !== 'string' || !/^[0-9a-f:.]+$/i.test(ip)) throw new Error('Invalid IP');
    const hostname = ip.includes(':') ? '[' + ip + ']' : ip;
    const url = URL.parse('http://' + hostname);
    if (!url || (!ip.includes(':') && !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip))) throw new Error('Invalid IP');
    output.textContent = ip;
    output.title = ip;
    byId('copy-ip').disabled = false;
    await showIpLocation(ip);
  } catch {
    output.textContent = t('ipUnavailable');
    byId('ip-location').textContent = '';
  }
}

byId('copy-ip').addEventListener('click', async () => {
  const use = byId('copy-icon');
  try {
    await navigator.clipboard.writeText(byId('public-ip').textContent);
    use.setAttribute('href', '#i-check');
  } catch {
    showStatus(t('copyFailed'), 'error');
  }
  setTimeout(() => use.setAttribute('href', '#i-copy'), 1500);
});

function parseIp(text) {
  const value = text.trim().replace(/^\[|\]$/g, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) return value.split('.').every(part => +part <= 255) ? value : '';
  if (/^[0-9a-f:.]+$/i.test(value) && value.includes(':') && URL.parse('http://[' + value + ']')) return value;
  return '';
}

const lookupUi = { location: 'lookup-location', country: 'lookup-country', flag: 'lookup-flag', globe: 'lookup-globe' };

let lookupSeq = 0;
async function lookupIp(text) {
  clearTimeout(lookupTimer);
  const seq = ++lookupSeq;
  const location = byId('lookup-location');
  const ip = parseIp(text);
  byId('lookup-country').hidden = true;
  byId('lookup-flag').hidden = true;
  byId('lookup-globe').removeAttribute('hidden');
  location.classList.toggle('error', !ip);
  location.title = '';
  if (!ip) {
    location.textContent = t('lookupInvalid');
    return;
  }
  location.textContent = t('ipRegionDetecting');
  await showIpLocation(ip, lookupUi, () => seq === lookupSeq);
}

byId('ip-lookup').addEventListener('submit', event => {
  event.preventDefault();
  void lookupIp(byId('lookup-input').value);
});

// A stale result must not stay next to an edited address.
let lookupTimer = 0;
byId('lookup-input').addEventListener('input', () => {
  clearTimeout(lookupTimer);
  lookupSeq++;
  byId('lookup-location').textContent = '';
  byId('lookup-location').classList.remove('error');
  byId('lookup-country').hidden = true;
  byId('lookup-flag').hidden = true;
  byId('lookup-globe').removeAttribute('hidden');
  // Manual typing: look up as soon as the address is complete. A last octet of 3 digits
  // cannot grow, so it goes at once; otherwise wait a moment in case more digits follow.
  const text = byId('lookup-input').value.trim();
  if (!parseIp(text)) return;
  const final = /^\d+(\.\d+){2}\.\d{3}$/.test(text);
  lookupTimer = setTimeout(() => void lookupIp(text), final ? 0 : 600);
});

// Result right after pasting (Ctrl+V or context menu).
byId('lookup-input').addEventListener('paste', event => {
  const text = event.clipboardData?.getData('text') ?? '';
  if (!text.trim()) return;
  event.preventDefault();
  byId('lookup-input').value = text.trim();
  void lookupIp(text);
});

byId('lookup-paste').addEventListener('click', async () => {
  try {
    const text = (await navigator.clipboard.readText()).trim();
    byId('lookup-input').value = text;
    void lookupIp(text);
  } catch {
    showStatus(t('pasteFailed'), 'error');
  }
});

function updateIpBar() {
  byId('ip-bar').hidden = !settings?.showIp;
  byId('ip-lookup').hidden = !settings?.showIp;
  if (settings?.showIp && !ipLoaded) void showPublicIp();
}

// ---------- Theme ----------

function setTheme(value) {
  globalThis.applyTheme(value);
  byId('theme-icon').setAttribute('href', '#i-' + themeIcons[value]);
  byId('theme').title = t('themeCurrent', themeNames[value]);
  for (const button of document.querySelectorAll('[data-theme-value]')) {
    button.setAttribute('aria-checked', String(button.dataset.themeValue === value));
  }
}

function chooseTheme(value) {
  setTheme(value);
  if (settings) saveSettings({ theme: value });
}

byId('theme').addEventListener('click', () => {
  const current = document.documentElement.dataset.themePreference ?? 'system';
  chooseTheme(themes[(themes.indexOf(current) + 1) % themes.length]);
});
for (const button of document.querySelectorAll('[data-theme-value]')) {
  button.addEventListener('click', () => chooseTheme(button.dataset.themeValue));
}
setTheme(document.documentElement.dataset.themePreference ?? 'system');

// ---------- State ----------

let statusText = '';
let statusTone = '';

// The status line always occupies its space: Chrome sizes the popup from the
// first layout and does not follow later growth, which would add a scrollbar.
function showStatus(message, tone) {
  statusText = message ?? '';
  statusTone = tone ?? '';
  renderStatus();
}

function renderStatus() {
  const status = byId('status');
  status.textContent = statusText || (siteListed('whitelist') ? t('whitelistStatus') : '');
  status.dataset.tone = statusText ? statusTone : '';
}

function siteListed(list) {
  return Boolean(site && settings?.[list].includes(site.origin));
}

function refreshControls() {
  const ready = Boolean(site && settings);
  const locked = busy || !ready;
  for (const [key, input] of checks) {
    input.checked = settings?.selected.includes(key) ?? false;
    input.disabled = locked;
  }
  const count = [...checks.values()].filter(input => input.checked).length;
  all.checked = count === checks.size;
  all.indeterminate = count > 0 && count < checks.size;
  all.disabled = locked;
  byId('selection').textContent = ready ? t('selectionCount', count, checks.size) : '';
  byId('cookie-note').style.visibility = !checks.get('cookies').checked || settings?.subdomains ? 'hidden' : 'visible';
  run.disabled = locked || count === 0;
  run.setAttribute('aria-busy', String(busy));
  for (const button of presetButtons) button.disabled = locked;

  renderStatus();
  byId('site-whitelist').checked = siteListed('whitelist');
  byId('site-close-clean').checked = siteListed('closeClean');
  byId('widget').checked = siteListed('widgets');
  for (const id of ['site-whitelist', 'site-close-clean', 'widget']) byId(id).disabled = locked;

  for (const key of settingKeys) {
    byId(key).disabled = busy || !settings;
    byId(key).checked = settings?.[key] ?? false;
  }

  const restore = byId('restore');
  restore.hidden = !backup || !ready;
  restore.disabled = locked;
  if (backup) {
    const time = new Date(backup.time);
    const sameDay = time.toDateString() === new Date().toDateString();
    restore.title = sameDay ? t('restoreSameDay', timeFormat.format(time)) : t('restoreOtherDay', dateFormat.format(time));
  }
  renderWhitelist();
}

function saveSettings(changes) {
  Object.assign(settings, changes);
  refreshControls();
  pendingSettings = pendingSettings.catch(() => {}).then(() => chrome.storage.local.set(changes));
  pendingSettings.catch(error => showStatus(error.message, 'error'));
  return pendingSettings;
}

function saveSelection() {
  saveSettings({ selected: [...checks].filter(([, input]) => input.checked).map(([key]) => key) });
}

function toggleSite(list, enabled) {
  const values = new Set(settings[list]);
  if (enabled) values.add(site.origin);
  else values.delete(site.origin);
  saveSettings({ [list]: [...values] });
}

function renderWhitelist() {
  const container = byId('whitelist-list');
  const list = settings?.whitelist ?? [];
  const signature = list.join('\n');
  if (container.dataset.signature === signature && container.childElementCount) return;
  container.dataset.signature = signature;
  container.replaceChildren();
  if (!list.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-row';
    empty.textContent = t('whitelistEmpty');
    container.append(empty);
    return;
  }
  for (const origin of list) {
    const row = document.createElement('div');
    row.className = 'row site-row';
    const name = document.createElement('span');
    name.textContent = webUrl(origin)?.host ?? origin;
    name.title = origin;
    const remove = iconButton('x', t('whitelistRemove'));
    remove.addEventListener('click', () => {
      saveSettings({ whitelist: settings.whitelist.filter(value => value !== origin) });
    });
    row.append(icon('shield-check'), name, remove);
    container.append(row);
  }
}

// ---------- Categories ----------

let cookieList;
let cookieToggle;

for (const { key, name, detail, icon: iconName } of dataTypes) {
  const row = document.createElement('div');
  row.className = 'category';
  const label = document.createElement('label');
  label.title = detail;
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.className = 'check';
  input.disabled = true;
  input.addEventListener('change', saveSelection);
  checks.set(key, input);
  const text = document.createElement('span');
  text.className = 'name';
  text.textContent = name;
  const count = document.createElement('output');
  count.textContent = '—';
  count.title = t('countUnavailable');
  stats.set(key, count);
  label.append(input, icon(iconName), text, count);
  row.append(label);
  byId('categories').append(row);

  if (key === 'cookies') {
    cookieToggle = iconButton('down', t('showCookies'));
    cookieToggle.setAttribute('aria-expanded', 'false');
    cookieToggle.addEventListener('click', toggleCookies);
    row.append(cookieToggle);
    cookieList = document.createElement('div');
    cookieList.className = 'cookies';
    cookieList.hidden = true;
    byId('categories').append(cookieList);
  }
}

all.addEventListener('change', () => {
  for (const input of checks.values()) input.checked = all.checked;
  saveSelection();
});

function toggleCookies() {
  const open = cookieList.hidden;
  cookieList.hidden = !open;
  cookieToggle.setAttribute('aria-expanded', String(open));
  cookieToggle.title = open ? t('hideCookies') : t('showCookies');
  if (open) void loadCookies();
}

function cookieMeta(cookie) {
  const parts = [cookie.domain + (cookie.path === '/' ? '' : cookie.path)];
  parts.push(cookie.expires == null ? t('cookieSession') : t('cookieUntil', dateFormat.format(new Date(cookie.expires))));
  if (cookie.httpOnly) parts.push('HttpOnly');
  if (cookie.partitioned) parts.push('CHIPS');
  return parts.join(' · ');
}

async function loadCookies() {
  if (cookieList.hidden || !site) return;
  try {
    const cookies = await request('cookies');
    stats.get('cookies').textContent = cookies.length;
    cookieList.replaceChildren();
    if (!cookies.length) {
      const empty = document.createElement('p');
      empty.className = 'placeholder';
      empty.textContent = t('noCookies');
      cookieList.append(empty);
      return;
    }
    for (const cookie of cookies) {
      const row = document.createElement('div');
      row.className = 'cookie';
      const text = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = cookie.name || t('cookieUnnamed');
      name.title = cookie.name;
      const meta = document.createElement('small');
      meta.textContent = cookieMeta(cookie);
      meta.title = meta.textContent;
      text.append(name, meta);
      const remove = iconButton('trash', t('cookieDelete'));
      remove.addEventListener('click', async () => {
        remove.disabled = true;
        try {
          await request('cookie-remove', { id: cookie.id });
          await loadCookies();
        } catch (error) {
          showStatus(error.message, 'error');
          remove.disabled = false;
        }
      });
      row.append(text, remove);
      cookieList.append(row);
    }
  } catch (error) {
    const failed = document.createElement('p');
    failed.className = 'placeholder';
    failed.textContent = error.message;
    cookieList.replaceChildren(failed);
  }
}

for (const preset of presets) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'preset';
  button.title = preset.detail;
  button.disabled = true;
  const label = document.createElement('span');
  label.textContent = preset.name;
  button.append(icon(preset.icon), label);
  button.addEventListener('click', () => clean({ keys: preset.keys }));
  presetButtons.push(button);
  byId('presets').append(button);
}

// ---------- Actions ----------

async function request(type, fields = {}) {
  const response = await chrome.runtime.sendMessage({ type, tabId: tab.id, origin: site.origin, ...fields });
  if (!response || response.error) throw new Error(response?.error ?? t('noReply'));
  return response.result;
}

async function inspect() {
  const version = ++inspectVersion;
  try {
    const counts = await request('inspect');
    if (version !== inspectVersion) return;
    for (const [key, output] of stats) {
      const count = counts[key];
      output.textContent = count ?? '—';
      output.title = count == null ? t('countUnavailable') : t('countFound', count);
    }
    byId('usage').textContent = Number.isFinite(counts.usage) && counts.usage > 0
      ? t('storageUsage', formatBytes(counts.usage))
      : site.origin;
    void loadCookies();
  } catch {
    // Counts are optional. The cleanup action validates the site independently.
  }
}

async function loadBackup() {
  const { backups = {} } = await chrome.storage.local.get('backups');
  backup = site ? backups[site.origin] ?? null : null;
  refreshControls();
}

async function clean({ keys, auto = false } = {}) {
  if (busy || !site) return;
  busy = true;
  inspectVersion++;
  refreshControls();
  showStatus(t('cleaning'));
  try {
    await pendingSettings;
    const result = await request('clean', { keys, auto });
    showStatus(result.message, result.ok ? 'success' : 'error');
    // After an automatic cleanup keep the menu open so the result is visible.
    if (result.close && !auto) window.close();
  } catch (error) {
    showStatus(error.message, 'error');
  } finally {
    busy = false;
    refreshControls();
    void inspect();
  }
}

run.addEventListener('click', () => clean());

byId('restore').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  refreshControls();
  showStatus(t('restoring'));
  try {
    const result = await request('restore');
    showStatus(result.message, result.ok ? 'success' : 'error');
  } catch (error) {
    showStatus(error.message, 'error');
  } finally {
    busy = false;
    await loadBackup();
    void inspect();
  }
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (tabId === tab?.id && change.status === 'complete' && !busy) void inspect();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.backups) void loadBackup();
});

// ---------- Settings view ----------

function showSettings(open) {
  byId('main-view').hidden = open;
  byId('settings-view').hidden = !open;
  (open ? byId('close-settings') : byId('open-settings')).focus();
}

byId('open-settings').addEventListener('click', () => showSettings(true));
byId('close-settings').addEventListener('click', () => showSettings(false));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !byId('settings-view').hidden) {
    event.preventDefault();
    showSettings(false);
  }
});

for (const key of settingKeys) {
  byId(key).addEventListener('change', event => {
    saveSettings({ [key]: event.target.checked });
    if (key === 'showIp') updateIpBar();
    if (key === 'subdomains') void pendingSettings.then(inspect);
  });
}

byId('site-whitelist').addEventListener('change', event => toggleSite('whitelist', event.target.checked));
byId('site-close-clean').addEventListener('change', event => toggleSite('closeClean', event.target.checked));

byId('widget').addEventListener('change', async event => {
  const enabled = event.target.checked;
  busy = true;
  refreshControls();
  try {
    await pendingSettings;
    await request('widget', { enabled });
  } catch (error) {
    showStatus(error.message, 'error');
  } finally {
    try {
      settings = await readSettings();
    } finally {
      busy = false;
      refreshControls();
    }
  }
});

byId('edit-shortcut').addEventListener('click', () => {
  void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
});

// ---------- Start ----------

try {
  const [tabs, preferences, commands] = await Promise.all([
    chrome.tabs.query({ active: true, currentWindow: true }),
    readSettings(),
    chrome.commands.getAll()
  ]);
  [tab] = tabs;
  site = webUrl(tab?.url);
  settings = preferences;
  setTheme(settings.theme);
  updateIpBar();

  byId('shortcut').textContent = commands.find(command => command.name === 'clean-site')?.shortcut || t('shortcutNone');
  byId('site').textContent = site?.host ?? t('noSite');
  byId('site').title = site?.origin ?? '';
  byId('usage').textContent = site?.origin ?? (tab?.url ? t('pageKind', URL.parse(tab.url)?.protocol.replace(':', '')) : '');
  byId('settings-site').textContent = site?.host ?? '';
  byId('site-content').hidden = !site;
  byId('empty').hidden = Boolean(site);

  if (site) {
    const favicon = byId('favicon');
    favicon.src = chrome.runtime.getURL('/_favicon/?pageUrl=' + encodeURIComponent(site.href) + '&size=32');
    favicon.addEventListener('load', () => {
      favicon.hidden = false;
      byId('favicon-fallback').setAttribute('hidden', '');
    });
  }

  if (tab?.id != null) void chrome.action.setBadgeText({ tabId: tab.id, text: '' }).catch(() => {});
  await loadBackup();
  if (site) {
    if (settings.auto && settings.selected.length && !settings.whitelist.includes(site.origin)) void clean({ auto: true });
    else void inspect();
  }
} catch (error) {
  showStatus(error.message, 'error');
}
