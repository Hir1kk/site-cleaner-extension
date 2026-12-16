# Privacy Policy — Site Cleaner / Политика конфиденциальности — «Точка очистки»

*Русская версия ниже / the Russian version is below.*

Last updated: 2026-12-08

## English

**Site Cleaner** clears cookies and storage of the website open in the current tab. It has no servers of its own, no accounts, no analytics, no telemetry and no advertising, it does not load remote code, and the developer receives no data from you. Nothing is sold or shared for advertising or any other purpose.

### What the extension reads and stores — locally only

- **Data of the current site** (cookies, Local/Session Storage, cache, IndexedDB, Cache Storage, Service Workers, site files). It is read only to show counters and the list of cookies in the popup and to delete the categories you select. It never leaves your browser.
- **Settings**, the lists of sites you marked (exclusions, "clean on close", floating button) and the theme are stored in `chrome.storage.local` on your device. They are not synchronized and not sent anywhere.
- **Snapshots.** If "Snapshot before cleanup" is on (default), the extension saves the full cookies (including their values) and the Local Storage of the site you are cleaning in `chrome.storage.local`, so that you can restore them with the "Restore" button. One latest snapshot per site, for at most 10 sites; a snapshot is deleted after restoring or when replaced. It stays in the extension's local storage unencrypted until then, so turn the option off if you do not want that. Uninstalling the extension deletes all of it.
- **Open tabs' sites.** To clean a site after its last tab closes, the extension keeps a map "tab → site address" in `chrome.storage.session` (in memory, cleared when the browser closes).

### Network requests

The only requests the extension makes are for the optional block "Show IP and region" (on by default, can be turned off in Settings → Interface; when it is off, no requests are made):

1. `https://api64.ipify.org` — returns your public IP address. This service necessarily sees your IP address because you connect to it.
2. `https://api.ip.sb` and, if it gives no answer, `https://free.freeipapi.com` — receive your public IP address in the URL and return an approximate city, region and country. The same services also receive an IP address you type into the lookup field yourself.

The requests carry no cookies, no referrer and **no address or content of the websites you visit**. The answers are shown in the popup and are not stored. These services process data under their own privacy policies. The country flag is bundled with the extension and the site icon comes from Chrome's local cache, so no other requests are made.

### Permissions and why they are needed

- `cookies`, `browsingData` — read and delete the site's cookies, cache, IndexedDB, Cache Storage, Service Workers and files;
- `scripting`, `activeTab` and access to `http://*/*` and `https://*/*` — clear Local/Session Storage inside the page, count stored items, show the optional floating button on sites you chose, and clean after a tab closes or by hotkey/menu on any site you choose to clean. The extension acts only on a site when you ask it to (popup, hotkey, context menu, floating button) or when you enabled automatic options for it;
- `storage` — settings and snapshots (see above);
- `contextMenus` — cleanup entries in the page and the toolbar-icon context menus;
- `favicon` — show the site's icon from Chrome's local cache;
- `clipboardRead` — read the clipboard only when you press the Paste button in the IP lookup field; the text is never stored or sent anywhere except as the IP you asked to check.

Incognito mode is not supported.

### Contact

Questions and requests: https://github.com/Hir1kk/site-cleaner-extension/issues

Changes to this policy are published in this file with a new date.

---

## Русский

**«Точка очистки»** очищает cookies и хранилища сайта, открытого в текущей вкладке. У расширения нет своих серверов, учётных записей, аналитики, телеметрии и рекламы, оно не загружает удалённый код, а разработчик не получает от вас никаких данных. Данные не продаются и никому не передаются.

### Что расширение читает и хранит — только локально

- **Данные текущего сайта** (cookies, Local/Session Storage, кэш, IndexedDB, Cache Storage, Service Workers, файлы сайта). Читаются только для счётчиков и списка cookies в меню и для удаления выбранных вами категорий. Из браузера они не уходят.
- **Настройки**, списки отмеченных сайтов (исключения, «очищать при закрытии», плавающая кнопка) и тема хранятся в `chrome.storage.local` на вашем устройстве. Они не синхронизируются и никуда не отправляются.
- **Снимки.** Если включён «Снимок перед очисткой» (по умолчанию да), расширение сохраняет в `chrome.storage.local` cookies очищаемого сайта целиком (вместе со значениями) и его Local Storage, чтобы вы могли вернуть их кнопкой «Вернуть». Хранится один последний снимок на сайт, не больше 10 сайтов; снимок удаляется после восстановления или при замене. До этого он лежит в хранилище расширения в открытом виде, поэтому отключите опцию, если вас это не устраивает. При удалении расширения всё стирается.
- **Сайты открытых вкладок.** Чтобы очистить сайт после закрытия его последней вкладки, расширение держит соответствие «вкладка → адрес сайта» в `chrome.storage.session` (в памяти, стирается при закрытии браузера).

### Сетевые запросы

Единственные запросы расширения нужны необязательному блоку «Показывать IP и регион» (включён по умолчанию, отключается в Настройки → Интерфейс; при выключении запросы не выполняются):

1. `https://api64.ipify.org` — возвращает ваш публичный IP-адрес. Этот сервис неизбежно видит ваш IP, так как вы к нему обращаетесь.
2. `https://api.ip.sb` и, если ответа нет, `https://free.freeipapi.com` — получают ваш публичный IP в адресе запроса и возвращают примерные город, регион и страну. Им же уходит IP, который вы сами вводите в строку проверки.

В запросах нет cookies и заголовка Referer, **нет адресов и содержимого посещаемых вами сайтов**. Ответы показываются в меню и не сохраняются. Эти сервисы обрабатывают данные по собственным политикам конфиденциальности. Флаг страны встроен в расширение, значок сайта берётся из локального кэша Chrome, поэтому других запросов нет.

### Разрешения и зачем они нужны

- `cookies`, `browsingData` — чтение и удаление cookies, кэша, IndexedDB, Cache Storage, Service Workers и файлов сайта;
- `scripting`, `activeTab` и доступ к `http://*/*` и `https://*/*` — очистка Local/Session Storage внутри страницы, подсчёт записей, необязательная плавающая кнопка на выбранных сайтах, очистка после закрытия вкладки и по горячей клавише/из меню на сайте, который вы решили очистить. Расширение действует на сайт только по вашей команде (меню, горячая клавиша, контекстное меню, плавающая кнопка) или если вы включили для него автоматические опции;
- `storage` — настройки и снимки (см. выше);
- `contextMenus` — пункты очистки в контекстных меню страницы и значка;
- `favicon` — показ значка сайта из локального кэша Chrome;
- `clipboardRead` — чтение буфера обмена только при нажатии кнопки «Вставить» в строке проверки IP; текст нигде не сохраняется и уходит только как IP, который вы просите проверить.

Режим инкогнито не поддерживается.

### Контакты

Вопросы и обращения: https://github.com/Hir1kk/site-cleaner-extension/issues

Изменения политики публикуются в этом файле с новой датой.
