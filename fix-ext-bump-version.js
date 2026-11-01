#!/usr/bin/env node
/* fix-ext-bump-version.js — sobe a versao visivel da extensao (manifest +
 * string de log do SW) pra voce SABER quando ela atualizou. Idempotente. */
const fs = require('fs'), path = require('path');
const HOME = process.env.HOME || process.env.USERPROFILE;
const DIR = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-extension');
const mf = path.join(DIR, 'manifest.json');
const bg = path.join(DIR, 'background.js');
for (const fp of [mf, bg]) { if (!fs.existsSync(fp)) { console.error('[FAIL] nao achado: ' + fp); process.exit(1); } }
const NEWVER = '2.11.0';
let m = JSON.parse(fs.readFileSync(mf, 'utf8'));
if (m.version === NEWVER) { console.log('[OK] manifest ja em ' + NEWVER + ' — idempotente'); }
else {
  const bak = mf + '.bak-ver-' + Date.now();
  fs.copyFileSync(mf, bak);
  m.version = NEWVER;
  fs.writeFileSync(mf, JSON.stringify(m, null, 2) + '\n');
  console.log('[OK] manifest: ' + m.version + ' -> ' + NEWVER + ' (backup ' + bak + ')');
}
let bsrc = fs.readFileSync(bg, 'utf8');
const LOG_ANCHOR = "console.log('[Luna BG] Service Worker loaded v11.6');";
if (bsrc.includes('Service Worker loaded v13.3')) { console.log('[OK] log do SW ja em v13.3 — idempotente'); }
else if (bsrc.includes(LOG_ANCHOR)) {
  bsrc = bsrc.replace(LOG_ANCHOR, "console.log('[Luna BG] Service Worker loaded v13.3 (heartbeat Port + poll-on-restore)');");
  const bbak = bg + '.bak-ver-' + Date.now();
  fs.copyFileSync(bg, bbak);
  fs.writeFileSync(bg, bsrc);
  console.log('[OK] log do SW: v11.6 -> v13.3');
} else { console.log('[WARN] anchor do log do SW nao achado — manifest ja bumado, segue o jogo'); }
console.log('[NEXT] chrome://extensions -> Luna -> Recarregar (o numero 2.11.0 so aparece DEPOIS do reload)');
