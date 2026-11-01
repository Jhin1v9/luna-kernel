#!/usr/bin/env node
/* v16.104 — INSTRUMENTACAO DO STREAM ERROR (owner 30/10). luna-soul.cjs
 * O catch geral (linha ~3393) logava so a mensagem — sem stack nao da pra
 * achar a linha exata do "Cannot read properties of undefined (reading
 * 'prompt')". Agora loga o stack completo: proxima ocorrencia entrega a
 * linha certa pra cirurgia. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.104-stream-stack')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
const A = '        console.error(`[LUNA-SOUL] Stream error: ${err.message} (provider=${options.provider || defaultProvider()})`);';
if (src.split(A).length - 1 !== 1) { console.error('[FAIL] anchor nao unico (' + (src.split(A).length - 1) + ') — NADA escrito'); process.exit(1); }
src = src.replace(A, A + String.fromCharCode(10) + '        console.error('[LUNA-SOUL] v16.104-stream-stack: ' + (err && err.stack ? err.stack : String(err))); // v16.104');
if (!src.includes('v16.104-stream-stack')) { console.error('[FAIL] insert falhou'); process.exit(1); }
try { new vm.Script(src, { filename: 'luna-soul-spliced.cjs' }); } catch (e) { console.error('[FAIL] sintaxe: ' + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-streamstack-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.104: stack log instalado (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel');
