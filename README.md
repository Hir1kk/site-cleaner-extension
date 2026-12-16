# Site Cleaner / Точка очистки

Chrome extension (Manifest V3, Chrome 132+) that clears cookies and storage of the current site by the categories you choose. The interface is available in English and Russian.

Расширение для Chrome (Manifest V3, Chrome 132+): очищает cookies и хранилища текущего сайта по выбранным категориям. Интерфейс на английском и русском.

## Features / Возможности

- Categories: Cookies, Local Storage, Session Storage, HTTP cache, Cache Storage, IndexedDB, Service Workers, site files
- Quick presets: Log out, Cache only, Full reset
- Cookie list with deletion of a single cookie
- Snapshot before cleanup with one-click restore (cookies and Local Storage)
- Exclusions, cleanup on closing the last tab of a site, subdomain cookies, floating button on chosen sites
- Hotkey (Alt+Shift+K) and context menus
- Light / dark / system theme
- Optional public IP and region block, with a quick lookup: paste any IP to see its country (can be disabled)

## Install from source / Установка из исходников

1. Download or clone this repository.
2. Open `chrome://extensions/`, enable **Developer mode**.
3. Click **Load unpacked** and select the repository folder (the one with `manifest.json`).

There is no build step: the extension is plain ES modules.

## Privacy / Конфиденциальность

No data is collected or sent to the developer. See [PRIVACY.md](PRIVACY.md) (English and Russian) for exactly what is stored and which network requests are made.

## Icons

Sources are in `assets/`; PNGs in `icons/` are rendered with `node tools/render-icons.mjs` (needs Chrome installed).

## License

[MIT](LICENSE). Country flags: [circle-flags](https://github.com/HatScripts/circle-flags) (MIT).
