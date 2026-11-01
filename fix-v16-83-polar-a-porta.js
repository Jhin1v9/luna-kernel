#!/usr/bin/env node
/* v16.83 — GUARD POLAR-A-PORTA (owner 29/10). EADDRINUSE -> polar a porta
 * (prova a cada 3s) ate liberar, max 60s. Fim da corrida do restart. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-server.js');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('_polarTries')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
const A = "    console.error(`[LUNA-LISTEN] Porta ${PORT} ocupada — saida explicita, sem retry e sem matar processo.`);\n    process.exit(1);\n    return;";
if (src.split(A).length - 1 !== 1) { console.error('[FAIL] anchor nao unico (' + (src.split(A).length - 1) + ') — NADA escrito'); process.exit(1); }
const NEW_A = "    console.error(`[LUNA-LISTEN] Porta ${PORT} ocupada — v16.83 polar-a-porta: aguardando liberar (ate 60s).`);";
const NEW_B = [
"    let _polarTries = 0;",
"    const _polar = setInterval(() => {",
"      _polarTries++;",
"      const _probe = require('net').createConnection({ port: PORT, host: '127.0.0.1' });",
"      _probe.once('connect', () => { _probe.end(); });",
"      _probe.once('error', () => {",
"        clearInterval(_polar);",
"        console.log('[LUNA-LISTEN] v16.83: porta liberada — subindo.');",
"        server.listen(PORT, onLunaListening);",
"      });",
"      if (_polarTries > 20) {",
"        clearInterval(_polar);",
"        console.error('[LUNA-LISTEN] v16.83: porta ocupada apos 60s — saida explicita.');",
"        process.exit(1);",
"      }",
"    }, 3000);",
"    return;"
].join(String.fromCharCode(10));
src = src.replace(A, NEW_A + String.fromCharCode(10) + NEW_B);
if (!src.includes('_polarTries')) { console.error('[FAIL] insert falhou de verdade — me envie o sed 480-510 do luna-server.js'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe: ' + e.message); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-polar-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.83 polar-a-porta INSTALADO DE VERDADE (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 15 && curl -s http://127.0.0.1:3458/health');
