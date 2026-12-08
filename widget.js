(() => {
  if (globalThis.siteCleanerWidgetInitialized) return;
  globalThis.siteCleanerWidgetInitialized = true;

  const label = chrome.i18n.getMessage('widgetLabel');
  const host = document.createElement('div');
  host.style.cssText = 'all:initial !important;position:fixed !important;right:18px !important;bottom:18px !important;z-index:2147483647 !important;';
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML = `
    <style>
      button {
        display: flex; align-items: center; gap: 8px;
        height: 36px; padding: 0 14px 0 12px; border: 1px solid #26262c; border-radius: 999px;
        background: #17171b; color: #ececf0; cursor: pointer;
        font: 500 12.5px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
        box-shadow: 0 6px 20px rgb(0 0 0 / .25); transition: border-color .15s, transform .15s;
      }
      button:hover:enabled { border-color: #a78bfa; transform: translateY(-1px); }
      button:disabled { cursor: default; }
      button:focus-visible { outline: 2px solid #a78bfa; outline-offset: 2px; }
      svg { width: 15px; height: 15px; fill: none; stroke: #a78bfa; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
      @media (prefers-color-scheme: light) {
        button { background: #fff; color: #17171b; border-color: #e7e7ec; box-shadow: 0 6px 20px rgb(0 0 0 / .12); }
        button:hover:enabled { border-color: #7c5cd6; }
        svg { stroke: #7c5cd6; }
      }
    </style>
    <button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg><span></span></button>`;
  const button = shadow.querySelector('button');
  const text = shadow.querySelector('span');
  text.textContent = label;

  function updateWidget(widgets) {
    if (widgets.includes(location.origin)) {
      if (!host.isConnected) document.documentElement.append(host);
    } else {
      host.remove();
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.widgets) updateWidget(changes.widgets.newValue ?? []);
  });
  chrome.storage.local.get({ widgets: [] }).then(({ widgets }) => updateWidget(widgets));

  button.addEventListener('click', async event => {
    if (!event.isTrusted || button.disabled) return;
    button.disabled = true;
    text.textContent = chrome.i18n.getMessage('widgetBusy');
    try {
      const response = await chrome.runtime.sendMessage({ type: 'widget-clean', origin: location.origin });
      text.textContent = response.result?.message ?? response.error;
    } catch {
      text.textContent = chrome.i18n.getMessage('widgetUnavailable');
    } finally {
      setTimeout(() => {
        text.textContent = label;
        button.disabled = false;
      }, 3500);
    }
  });
})();
