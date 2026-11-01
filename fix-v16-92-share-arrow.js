#!/usr/bin/env node
/* v16.92 — DETECTOR SETA Share_a (owner 29/10). kimi-bridge.cjs: fallback do
 * isgen:false — a seta Share_a so existe no ultimo segmento quando a geracao
 * TERMINOU. Consulta barata por poll; presenca = aposentar isGenerating. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'kimi-bridge.cjs');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.92-share-arrow')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
const A1 = '        const { _debug, ...rest } = structureBased;';
if (src.split(A1).length - 1 !== 1) { console.error('[FAIL] A1 nao unico — NADA escrito'); process.exit(1); }
src = src.replace(A1, A1 + `
        // v16.92-share-arrow (owner 29/10): a seta Share_a so aparece quando a
        // geracao TERMINOU — fallback do marker isgen:false.
        let _shareFound = false;
        try {
          _shareFound = await page.evaluate(() => {
            const segs = document.querySelectorAll('.segment-assistant');
            const last = segs[segs.length - 1];
            if (!last) return false;
            return !!(last.querySelector('.iconify[name="Share_a"], svg[name="Share_a"], [name="Share_a"]'));
          });
        } catch (e) {}`);
const A2 = "if (!_ngtDone && /isgen\\s*:\\s*false/i.test(String(rest.response || '').slice(-200))) _ngtDone = true; // v16.15-fix: marker do modelo = fim de acao";
if (src.split(A2).length - 1 !== 1) {
  console.error('[FAIL] A2 nao unico — NADA escrito');
  const i = src.indexOf('_ngtDone = true; // v16.15-fix');
  if (i >= 0) console.error('[DIAG]\n---\n' + src.slice(i - 200, i + 200) + '\n---');
  process.exit(1);
}
src = src.replace(A2, A2 + `
        if (!_ngtDone && _shareFound) { _ngtDone = true; } // v16.92-share-arrow: seta = geracao terminou`);
if (!src.includes('v16.92-share-arrow')) { console.error('[FAIL] insert falhou'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe: ' + e.message); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-sharearrow-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.92-share-arrow instalado (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel');
