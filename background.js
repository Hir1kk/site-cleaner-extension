import { dataTypes, keysOf, presets, readSettings, t, webUrl, widgetPattern } from './model.js';

const siteStorageKeys = ['cache', 'cacheStorage', 'indexedDB', 'serviceWorkers', 'fileSystems'];
const pageKeys = ['localStorage', 'sessionStorage'];
const maxBackups = 10;
const activeCleanups = new Map();

async function getSite(tabId, origin) {
  const tab = await chrome.tabs.get(tabId);
  const url = webUrl(tab.url);
  if (tab.incognito || !url || url.origin !== origin || tab.pendingUrl && webUrl(tab.pendingUrl)?.origin !== origin) {
    throw new Error(t('errTabChanged'));
  }
  return url;
}

// ---------- Cookies ----------

async function cookieScope(tabId, hostname) {
  const stores = await chrome.cookies.getAllCookieStores();
  const store = stores.find(item => item.tabIds.includes(tabId));
  if (!store) throw new Error(t('errCookieStore'));
  const { partitionKey } = await chrome.cookies.getPartitionKey({ tabId, frameId: 0 });
  const siteHost = webUrl(partitionKey?.topLevelSite)?.hostname;
  const base = siteHost && (hostname === siteHost || hostname.endsWith('.' + siteHost)) ? siteHost : hostname;
  return { storeId: store.id, partitionKey, base };
}

function bareDomain(cookie) {
  return cookie.domain.replace(/^\./, '');
}

// The cookie is sent to the active hostname itself (own or parent-domain cookie).
function sentToHost(cookie, hostname) {
  const domain = bareDomain(cookie);
  return hostname === domain || (!cookie.hostOnly && hostname.endsWith('.' + domain));
}

async function siteCookies(tabId, hostname, subdomains) {
  const { storeId, partitionKey, base } = await cookieScope(tabId, hostname);
  const query = { storeId, domain: base };
  const batches = [chrome.cookies.getAll(query)];
  if (partitionKey?.topLevelSite) batches.push(chrome.cookies.getAll({ ...query, partitionKey }));
  return (await Promise.all(batches)).flat().filter(cookie => {
    if (sentToHost(cookie, hostname)) return true;
    const domain = bareDomain(cookie);
    return subdomains && (domain === base || domain.endsWith('.' + base));
  });
}

function cookieUrl(cookie, url) {
  // Use the active hostname for cookies it receives so parent-domain cookies
  // never target host-only cookies of a different hostname.
  const host = sentToHost(cookie, url.hostname) ? url.hostname : bareDomain(cookie);
  const scheme = cookie.secure ? 'https:' : url.protocol;
  const path = cookie.path.replace(/\?/g, '%3F').replace(/#/g, '%23');
  return scheme + '//' + host + path;
}

function cookieId(cookie) {
  return JSON.stringify([cookie.name, cookie.domain, cookie.path, cookie.partitionKey?.topLevelSite ?? '']);
}

function removeCookie(cookie, url) {
  return chrome.cookies.remove({
    url: cookieUrl(cookie, url),
    name: cookie.name,
    storeId: cookie.storeId,
    ...(cookie.partitionKey && { partitionKey: cookie.partitionKey })
  });
}

async function removeSiteCookies(tabId, url, subdomains) {
  for (const cookie of await siteCookies(tabId, url.hostname, subdomains)) {
    await removeCookie(cookie, url);
  }
  if ((await siteCookies(tabId, url.hostname, subdomains)).length) {
    throw new Error(t('errCookiesLeft'));
  }
}

async function listCookies(tabId, origin) {
  const url = await getSite(tabId, origin);
  const { subdomains } = await readSettings();
  const cookies = await siteCookies(tabId, url.hostname, subdomains);
  return cookies
    .map(cookie => ({
      id: cookieId(cookie),
      name: cookie.name,
      domain: cookie.domain,
      path: cookie.path,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
      partitioned: Boolean(cookie.partitionKey),
      expires: cookie.session ? null : Math.round(cookie.expirationDate * 1000),
      size: cookie.name.length + cookie.value.length
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function deleteCookie(tabId, origin, id) {
  const url = await getSite(tabId, origin);
  const { subdomains } = await readSettings();
  const cookie = (await siteCookies(tabId, url.hostname, subdomains)).find(item => cookieId(item) === id);
  if (!cookie) throw new Error(t('errCookieGone'));
  await removeCookie(cookie, url);
}

// ---------- Page scripts ----------

async function pageData(tabId, origin, keys, clear) {
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    args: [origin, keys, clear],
    func: async (expectedOrigin, types, remove) => {
      if (location.origin !== expectedOrigin) return null;
      const entries = await Promise.all(types.map(async type => {
        try {
          if (remove) {
            window[type].clear();
            return [type, true];
          }
          switch (type) {
            case 'cacheStorage': return [type, (await caches.keys()).length];
            case 'indexedDB': return [type, (await indexedDB.databases()).length];
            case 'serviceWorkers': return [type, (await navigator.serviceWorker.getRegistrations()).length];
            case 'usage': return [type, (await navigator.storage.estimate()).usage ?? null];
            default: return [type, window[type].length];
          }
        } catch {
          return [type, remove ? false : null];
        }
      }));
      return Object.fromEntries(entries);
    }
  });
  if (!injection?.result) throw new Error(t('errDocChanged'));
  return injection.result;
}

async function readLocalStorage(tabId, origin) {
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    args: [origin],
    func: expectedOrigin => location.origin === expectedOrigin ? { ...localStorage } : null
  });
  if (!injection?.result) throw new Error(t('errDocChanged'));
  return injection.result;
}

async function writeLocalStorage(tabId, origin, data) {
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    args: [origin, data],
    func: (expectedOrigin, entries) => {
      if (location.origin !== expectedOrigin) return null;
      let written = 0;
      for (const [key, value] of Object.entries(entries)) {
        try {
          localStorage.setItem(key, value);
          written++;
        } catch {}
      }
      return written;
    }
  });
  if (injection?.result == null) throw new Error(t('errDocChanged'));
  return injection.result;
}

async function inspect(tabId, origin) {
  const url = await getSite(tabId, origin);
  const { subdomains } = await readSettings();
  const [page, cookies] = await Promise.allSettled([
    pageData(tabId, origin, [...pageKeys, 'cacheStorage', 'indexedDB', 'serviceWorkers', 'usage'], false),
    siteCookies(tabId, url.hostname, subdomains)
  ]);
  return {
    ...(page.status === 'fulfilled' ? page.value : {}),
    cookies: cookies.status === 'fulfilled' ? cookies.value.length : null
  };
}

// ---------- Snapshots ----------

async function saveSnapshot(tabId, url, keys, settings) {
  const snapshot = { time: Date.now(), cookies: [], localStorage: {} };
  if (keys.includes('cookies')) {
    snapshot.cookies = await siteCookies(tabId, url.hostname, settings.subdomains);
  }
  if (keys.includes('localStorage')) {
    snapshot.localStorage = await readLocalStorage(tabId, url.origin);
  }
  if (!snapshot.cookies.length && !Object.keys(snapshot.localStorage).length) return;

  const { backups = {} } = await chrome.storage.local.get('backups');
  backups[url.origin] = snapshot;
  const kept = Object.entries(backups).sort(([, a], [, b]) => b.time - a.time).slice(0, maxBackups);
  await chrome.storage.local.set({ backups: Object.fromEntries(kept) });
}

async function restoreSnapshot(tabId, origin) {
  const url = await getSite(tabId, origin);
  const { backups = {} } = await chrome.storage.local.get('backups');
  const snapshot = backups[origin];
  if (!snapshot) throw new Error(t('errNoSnapshot'));

  const now = Date.now() / 1000;
  let cookies = 0;
  let failed = 0;
  for (const cookie of snapshot.cookies) {
    if (!cookie.session && cookie.expirationDate <= now) continue;
    try {
      await chrome.cookies.set({
        url: cookieUrl(cookie, url),
        name: cookie.name,
        value: cookie.value,
        path: cookie.path,
        secure: cookie.secure,
        httpOnly: cookie.httpOnly,
        sameSite: cookie.sameSite,
        storeId: cookie.storeId,
        ...(!cookie.hostOnly && { domain: cookie.domain }),
        ...(!cookie.session && { expirationDate: cookie.expirationDate }),
        ...(cookie.partitionKey && { partitionKey: cookie.partitionKey })
      });
      cookies++;
    } catch {
      failed++;
    }
  }
  const entries = Object.keys(snapshot.localStorage).length
    ? await writeLocalStorage(tabId, origin, snapshot.localStorage)
    : 0;

  delete backups[origin];
  await chrome.storage.local.set({ backups });

  const settings = await readSettings();
  if (settings.reload) await chrome.tabs.reload(tabId).catch(() => {});
  return {
    ok: failed === 0,
    message: [t('restored', cookies, entries), failed && t('restoreFailed', failed)].filter(Boolean).join(' ')
  };
}

// ---------- Cleanup ----------

async function clean(tabId, origin, options = {}) {
  if (activeCleanups.has(origin)) throw new Error(t('errCleanupRunning'));
  const operation = performCleanup(tabId, origin, options);
  activeCleanups.set(origin, operation);
  try {
    return await operation;
  } finally {
    activeCleanups.delete(origin);
  }
}

async function performCleanup(tabId, origin, { keys, source = 'popup' }) {
  const url = await getSite(tabId, origin);
  const settings = await readSettings();
  if (source !== 'popup' && settings.whitelist.includes(origin)) {
    throw new Error(t('errWhitelisted'));
  }
  const wanted = keys ?? settings.selected;
  const selected = dataTypes.filter(({ key }) => wanted.includes(key));
  if (!selected.length) throw new Error(t('errNoCategory'));
  const selectedKeys = selected.map(({ key }) => key);
  const failures = [];
  const storage = selectedKeys.filter(key => siteStorageKeys.includes(key));
  const inPageKeys = selectedKeys.filter(key => pageKeys.includes(key));
  let backupFailed = false;

  if (settings.backup) {
    try {
      await saveSnapshot(tabId, url, selectedKeys, settings);
    } catch {
      backupFailed = true;
    }
  }

  if (inPageKeys.length) {
    try {
      const results = await pageData(tabId, origin, inPageKeys, true);
      failures.push(...inPageKeys.filter(key => !results[key]));
    } catch {
      failures.push(...inPageKeys);
    }
  }

  for (const key of storage) {
    try {
      await chrome.browsingData.remove({
        origins: [url.origin],
        originTypes: { unprotectedWeb: true, protectedWeb: settings.protectedWeb, extension: false }
      }, { [key]: true });
    } catch {
      failures.push(key);
    }
  }

  if (selectedKeys.includes('cookies')) {
    try {
      await getSite(tabId, origin);
      await removeSiteCookies(tabId, url, settings.subdomains);
    } catch {
      failures.push('cookies');
    }
  }

  const note = backupFailed ? t('snapshotFailed') : '';
  const failureNames = selected.filter(({ key }) => failures.includes(key)).map(({ name }) => name);
  if (failureNames.length) {
    return {
      ok: false,
      message: [
        t(failures.length === selected.length ? 'cleanNotConfirmed' : 'cleanPartial'),
        t('checkCategories', failureNames.join(', ')),
        note
      ].filter(Boolean).join(' ')
    };
  }
  if (settings.reload) {
    try {
      await getSite(tabId, origin);
      await chrome.tabs.reload(tabId, { bypassCache: selectedKeys.includes('cache') });
    } catch {
      return { ok: true, message: [t('cleanedNoReload'), note].filter(Boolean).join(' ') };
    }
  }
  return { ok: true, message: [t('cleanDone'), note].filter(Boolean).join(' '), close: settings.close };
}

// Cleanup without a page: used after the last tab of a site is closed.
async function cleanClosedSite(origin) {
  const settings = await readSettings();
  const keys = settings.selected.filter(key => key !== 'sessionStorage');
  if (!keys.length) return;
  await chrome.browsingData.remove({
    origins: [origin],
    originTypes: { unprotectedWeb: true, protectedWeb: settings.protectedWeb, extension: false }
  }, Object.fromEntries(keys.map(key => [key, true])));
}

// ---------- Floating widget ----------

async function updateWidget(tabId, origin, enabled) {
  await getSite(tabId, origin);
  const settings = await readSettings();
  const widgets = new Set(settings.widgets);
  if (enabled) widgets.add(origin);
  else widgets.delete(origin);

  const matches = [...new Set([...widgets].map(value => widgetPattern(webUrl(value))))];
  const [registered] = await chrome.scripting.getRegisteredContentScripts({ ids: ['site-widget'] });
  if (matches.length && registered) {
    await chrome.scripting.updateContentScripts([{ id: 'site-widget', matches }]);
  } else if (matches.length) {
    await chrome.scripting.registerContentScripts([{
      id: 'site-widget', matches, js: ['widget.js'], runAt: 'document_idle'
    }]);
  } else if (registered) {
    await chrome.scripting.unregisterContentScripts({ ids: ['site-widget'] });
  }

  await chrome.storage.local.set({ widgets: [...widgets] });
  if (enabled) {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['widget.js'] });
  }
}

let widgetUpdate = Promise.resolve();

// ---------- Messages ----------

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const fromPopup = sender.url === chrome.runtime.getURL('popup.html');
  const fromWidget = sender.frameId === 0 && Number.isInteger(sender.tab?.id)
    && webUrl(sender.url)?.origin === message.origin;

  let operation;
  if (fromPopup) {
    const { tabId, origin } = message;
    switch (message.type) {
      case 'inspect': operation = inspect(tabId, origin); break;
      case 'clean': operation = clean(tabId, origin, {
        keys: keysOf(message.keys) ?? undefined,
        source: message.auto === true ? 'auto' : 'popup'
      }); break;
      case 'cookies': operation = listCookies(tabId, origin); break;
      case 'cookie-remove': operation = deleteCookie(tabId, origin, String(message.id)); break;
      case 'restore': operation = restoreSnapshot(tabId, origin); break;
      case 'widget':
        operation = widgetUpdate.then(() => updateWidget(tabId, origin, message.enabled === true));
        widgetUpdate = operation.catch(() => {});
        break;
    }
  } else if (fromWidget && message.type === 'widget-clean') {
    operation = (async () => {
      const settings = await readSettings();
      if (!settings.widgets.includes(message.origin)) throw new Error(t('errWidgetOff'));
      return clean(sender.tab.id, message.origin, { source: 'widget' });
    })();
  }
  if (!operation) return false;
  operation.then(result => respond({ result }), error => respond({ error: error.message }));
  return true;
});

// ---------- Hotkey and context menu ----------

async function cleanFromBrowser(tab, keys, source) {
  const url = webUrl(tab?.url);
  if (!url) return;
  let badge = 'OK';
  let title;
  try {
    const result = await clean(tab.id, url.origin, { keys, source });
    if (!result.ok) badge = '!';
    title = result.message;
  } catch (error) {
    badge = '!';
    title = error.message;
  }
  await chrome.action.setTitle({ tabId: tab.id, title }).catch(() => {});
  await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: badge === 'OK' ? '#7c5cd6' : '#c03535' }).catch(() => {});
  await chrome.action.setBadgeText({ tabId: tab.id, text: badge }).catch(() => {});
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'clean-site') void cleanFromBrowser(tab, undefined, 'hotkey');
});

const menuItems = [
  { id: 'selected', title: t('menuSelected') },
  ...presets.map(({ id, name, detail }) => ({ id: 'preset-' + id, title: name + ' — ' + detail }))
];

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    const documentUrlPatterns = ['http://*/*', 'https://*/*'];
    chrome.contextMenus.create({ id: 'page', title: t('extName'), contexts: ['page'], documentUrlPatterns });
    for (const { id, title } of menuItems) {
      chrome.contextMenus.create({ id: 'page:' + id, parentId: 'page', title, contexts: ['page'], documentUrlPatterns });
      chrome.contextMenus.create({ id: 'action:' + id, title, contexts: ['action'] });
    }
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const id = String(info.menuItemId).split(':')[1];
  const preset = presets.find(item => 'preset-' + item.id === id);
  if (id === 'selected' || preset) void cleanFromBrowser(tab, preset?.keys, 'menu');
});

// ---------- Cleanup when the last tab of a site closes ----------

const tabOrigins = chrome.storage.session.get({ tabOrigins: {} }).then(({ tabOrigins }) => tabOrigins);
let tabWrite = Promise.resolve();

function trackTabs(update) {
  tabWrite = tabWrite.then(async () => {
    const map = await tabOrigins;
    update(map);
    await chrome.storage.session.set({ tabOrigins: map });
  }).catch(() => {});
  return tabWrite;
}

chrome.tabs.query({}).then(tabs => trackTabs(map => {
  for (const tab of tabs) {
    const origin = webUrl(tab.url)?.origin;
    if (origin && !tab.incognito) map[tab.id] = origin;
  }
}));

chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (!change.url || tab.incognito) return;
  const origin = webUrl(change.url)?.origin;
  void trackTabs(map => {
    if (origin) map[tabId] = origin;
    else delete map[tabId];
  });
});

chrome.tabs.onRemoved.addListener(async tabId => {
  let origin;
  await trackTabs(map => {
    origin = map[tabId];
    delete map[tabId];
  });
  if (!origin) return;
  const settings = await readSettings();
  if (!settings.closeClean.includes(origin) || settings.whitelist.includes(origin)) return;
  const tabs = await chrome.tabs.query({});
  if (tabs.some(tab => webUrl(tab.url)?.origin === origin)) return;
  await cleanClosedSite(origin).catch(() => {});
});
