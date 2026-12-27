// Ouvre la vraie adresse sur un téléphone et un ordinateur : erreurs, débordement, captures.
import { chromium, devices } from 'playwright';
import fs from 'fs';
const url = process.argv[2]; fs.mkdirSync('captures', { recursive: true }); let ko = 0;
const b = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--disable-speech-api'] });
for (const [nom, o] of [['telephone', { ...devices['iPhone 13'], defaultBrowserType: undefined }], ['pc', { viewport: { width: 1440, height: 900 } }]]) {
  const p = await (await b.newContext(o)).newPage(); const err = [];
  p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => m.type() === 'error' && err.push(m.text()));
  const r = await p.goto(url); await p.waitForTimeout(5000);
  const texte = (await p.locator('body').innerText()).replace(/\s+/g, ' ').trim();
  const deborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await p.screenshot({ path: `captures/${nom}.png` });
  const bien = r.status() === 200 && texte.length > 20 && deborde <= 0 && !err.length; if (!bien) ko++;
  console.log(bien ? 'ok' : 'KO', nom, r.status(), 'déborde', deborde, 'erreurs', err.slice(0, 3), '|', texte.slice(0, 140));
}
await b.close(); process.exit(ko ? 1 : 0);
