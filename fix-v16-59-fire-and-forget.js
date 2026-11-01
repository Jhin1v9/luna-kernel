#!/usr/bin/env node
/* fix-v16-59-fire-and-forget.js — fim do retry automatico de entrega
 * (decreto owner 26/10). Falhou = marca FALHA + loga e PRONTO — nada de
 * reenfileirar com backoff (era isso que gerava flood de msgs velhas
 * duplicadas/atrasadas). Reenvio = manual. Idempotente, backup. */
const fs = require('fs'), path = require('path');
const HOME = process.env.HOME || process.env.USERPROFILE;
const f = path.join(HOME, 'Documents', 'Luna cto', 'luna-agent', 'apps', 'whatsplay', 'src', 'outbound.ts');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v16.59-fire-and-forget')) { console.log('[OK] v16.59 ja aplicado — idempotente'); process.exit(0); }
const lines = src.split(/\r?\n/);
const s = lines.findIndex(l => l.includes('const seguranca = /send_safety/'));
if (s < 0) { console.error('[FAIL] inicio do bloco de retry nao achado'); process.exit(1); }
const iIf = lines.findIndex((l, k) => k >= s && l.includes('if (!seguranca && attempts < 5) {'));
if (iIf < 0) { console.error('[FAIL] if do retry nao achado'); process.exit(1); }
let depth = 0, e = -1;
for (let k = iIf; k < Math.min(iIf + 40, lines.length); k++) {
  for (const ch of lines[k]) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  if (k > iIf && depth === 0) { e = k; break; }
}
if (e < 0) { console.error('[FAIL] fim do if de retry nao achado'); process.exit(1); }
const ind = (lines[s].match(/^\s*/) || [''])[0];
lines.splice(s, e - s + 1,
  ind + '// v16.59-fire-and-forget (decreto owner 26/10): retry automatico DESATIVADO.',
  ind + '// Falhou = falha permanente: marca no banco, loga e acabou. Reenfileirar com',
  ind + '// backoff gerava flood de msgs velhas (duplicadas, atrasadas). Reenvio = manual.',
  ind + "await mark(messageId, 'failed', errorMsg.slice(0, 300));",
  ind + "log.error({ message_id: messageId, target, err: errorMsg.slice(0, 200) }, 'entrega falhou — fire-and-forget, sem retry (reenvie manual se precisar)');",
  ind + 'return;');
const out = lines.join('\n');
if (!out.includes('v16.59-fire-and-forget') || out.includes('reenfileirada com backoff')) { console.error('[FAIL] splice incompleto'); process.exit(1); }
// validacao leve: chaves balanceadas no arquivo
const o = (out.match(/{/g) || []).length, c = (out.match(/}/g) || []).length;
if (o !== c) { console.error('[FAIL] chaves desbalanceadas apos splice (' + o + ' vs ' + c + ')'); process.exit(1); }
const bak = f + '.bak-fireforget-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, out);
console.log('[OK] v16.59 aplicado: retry removido, falha = marca + log + return (backup ' + bak + ')');
console.log('[NEXT] rm -rf "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\node_modules\\.cache" "$TEMP/tsx" 2>/dev/null; pm2 restart luna-whatsplay; sleep 15');
console.log('[VALIDA] pm2 logs luna-whatsplay --lines 15 --nostream | grep -aiE "pronto|erro|syntax" | tail -4');
console.log('[ROLLBACK] se o boot quebrar: cp "' + bak + '" "' + f + '" && pm2 restart luna-whatsplay');
