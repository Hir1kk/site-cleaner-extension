// Рендерит assets/icon*.svg в icons/{16,32,48,128}.png через headless Chrome.
// Запуск: node tools/render-icons.mjs [путь к chrome.exe]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const chrome = process.argv[2] ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const work = mkdtempSync(join(tmpdir(), 'icons-'));

// Два набора: icons/ — для магазина, icons-dev/ — тестовая сборка с разводным ключом (manifest.json смотрит сюда).
try {
  for (const [dir, suffix] of [['icons', ''], ['icons-dev', '-dev']])
  for (const size of [16, 32, 48, 128]) {
    const svg = readFileSync(join(root, 'assets', (size === 16 ? 'icon-16' : 'icon') + suffix + '.svg'), 'utf8');
    const html = join(work, dir + size + '.html');
    writeFileSync(html, `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    execFileSync(chrome, [
      '--headless', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      '--default-background-color=00000000', `--window-size=${size},${size}`,
      `--screenshot=${join(root, dir, size + '.png')}`, 'file:///' + html.replace(/\\/g, '/')
    ], { stdio: 'ignore' });
    console.log(dir + '/' + size + '.png');
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
