// Renders public/favicon.svg to the PNG icons the PWA manifest needs (uses the pre-installed Playwright).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // global install is fine
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
const out = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['apple-touch-icon.png', 180, true],
  ['icon-maskable-512.png', 512, true],
];
for (const [name, size, fullBleed] of out) {
  await page.setViewportSize({ width: size, height: size });
  // maskable/apple: square full-bleed background, artwork inside the safe zone
  const inner = fullBleed ? svg.replace('rx="112"', 'rx="0"').replace('<svg ', '<svg style="transform:scale(1)" ') : svg;
  await page.setContent(`<html><body style="margin:0;background:${fullBleed ? '#0f766e' : 'transparent'}">
    <div style="width:${size}px;height:${size}px;display:grid;place-items:center">
      <div style="width:${fullBleed ? size * 0.8 : size}px;height:${fullBleed ? size * 0.8 : size}px">${inner.replace('<svg ', '<svg width="100%" height="100%" ')}</div>
    </div></body></html>`);
  await page.screenshot({ path: new URL(`../public/${name}`, import.meta.url).pathname, omitBackground: !fullBleed });
}
await browser.close();
console.log('icons written');
