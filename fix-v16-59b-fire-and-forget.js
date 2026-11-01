#!/usr/bin/env node
/* fix-v16-59b — igual ao v16-59, mas por LINHA EXATA + verificacao de
 * conteudo em cada linha (cada boundary conferido antes do splice). Falha
 * sem escrever se qualquer verificacao nao bater. */
const fs = require('fs'), path = require('path');
const HOME = process.env.USERPROFILE || process.env.HOME;
const f = path.join(HOME, 'Documents', 'Luna cto', 'luna-agent', 'apps', 'whatsplay', 'src', 'outbound.ts');
if (!fs.existsSync(f)) { console.error('[FAIL] arquivo nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v16.59-fire-and-forget')) { console.log('[OK] v16.59 ja aplicado — idempotente'); process.exit(0); }
const lines = src.split(/\r?\n/);
// verificacoes (1-based -> 0-based): grep confirmou seguranca em 442, if em 444
const iS = 441;
if (!lines[iS] || !lines[iS].includes('const seguranca')) { console.error('[FAIL] linha ' + (iS + 1) + ' nao contem "const seguranca": ' + JSON.stringify((lines[iS] || '').slice(0, 80))); process.exit(1); }
const iIf = iS + 2;
if (!lines[iIf] || !lines[iIf].includes('if (!seguranca && attempts < 5)')) { console.error('[FAIL] linha ' + (iIf + 1) + ' nao contem o if do retry'); process.exit(1); }
let depth = 0, e = -1;
for (let k = iIf; k < Math.min(iIf + 40, lines.length); k++) {
  for (const ch of lines[k]) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  if (k > iIf && depth === 0) { e = k; break; }
}
if (e < 0) { console.error('[FAIL] fim do if nao achado'); process.exit(1); }
if (lines[e].trim() !== '}') { console.error('[FAIL] linha ' + (e + 1) + ' nao fecha com "}" sozinho'); process.exit(1); }
const ind = (lines[iS].match(/^\s*/) || [''])[0];
lines.splice(iS, e - iS + 1,
  ind + '// v16.59-fire-and-forget (decreto owner 26/10): retry automatico DESATIVADO.',
  ind + '// Falhou = falha permanente: marca, loga e acabou. Reenfileirar com backoff',
  ind + '// gerava flood de msgs velhas (duplicadas, atrasadas). Reenvio = manual.',
  ind + "await mark(messageId, 'failed', errorMsg.slice(0, 300));",
  ind + "log.error({ message_id: messageId, target, err: errorMsg.slice(0, 200) }, 'entrega falhou — fire-and-forget, sem retry (reenvie manual se precisar)');",
  ind + 'return;');
const out = lines.join('\n');
if (!out.includes('v16.59-fire-and-forget') || out.includes('reenfileirada com backoff')) { console.error('[FAIL] splice incompleto'); process.exit(1); }
const o = (out.match(/{/g) || []).length, c = (out.match(/}/g) || []).length;
if (o !== c) { console.error('[FAIL] chaves desbalanceadas (' + o + ' vs ' + c + ')'); process.exit(1); }
const bak = f + '.bak-fireforget-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, out);
console.log('[OK] v16.59 aplicado (linhas ' + (iS + 1) + '..' + (e + 1) + ' substituidas; backup ' + bak + ')');
console.log('[NEXT] rm -rf "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\node_modules\\.cache" "$TEMP/tsx" 2>/dev/null; pm2 restart luna-whatsplay; sleep 15');
console.log('[VALIDA] pm2 logs luna-whatsplay --lines 15 --nostream | grep -aiE "pronto|erro|syntax" | tail -4');
console.log('[ROLLBACK] se quebrar: cp "' + bak + '" "' + f + '" && pm2 restart luna-whatsplay');
