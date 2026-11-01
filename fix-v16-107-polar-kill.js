#!/usr/bin/env node
/* v16.107 — POLAR ESCALATION (owner 30/10). luna-server.js
 * O polar (v16.83) esperava 60s e morria se a porta continuasse ocupada —
 * e o ocupante (orphan) nunca morria sozinho: loop infinito de restarts.
 * Decreto owner: "quem conseguir executar, executa — resolve sozinho".
 * Agora: apos 60s ocupada, o polar da taskkill no PID da porta e espera
 * mais 40s. Sobe sozinho. Fim do ciclo queda->cookies->queda.
 * Substitui o bloco "if (_polarTries > 20)" do v16.83 (meu codigo, ancora
 * conhecida). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-server.js');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.107-polar-kill')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
if (!src.includes('v16.83 polar-a-porta')) { console.error('[FAIL] v16.83 nao encontrado — rode ele primeiro'); process.exit(1); }

const NL = String.fromCharCode(10);
// A1: declara a flag antes do setInterval
const A1 = '    const _polar = setInterval(() => {';
if (src.split(A1).length - 1 !== 1) { console.error('[FAIL] A1 nao unico — NADA escrito'); process.exit(1); }
src = src.replace(A1, '    let _polarKilled = false; // v16.107' + NL + A1);

// A2: substitui a morte por escalacao (taskkill no ocupante + 40s extras)
const A2 = [
'      if (_polarTries > 20) {',
'        clearInterval(_polar);',
"        console.error('[LUNA-LISTEN] v16.83: porta ocupada apos 60s — saida explicita.');",
'        process.exit(1);',
'      }'
].join(NL);
if (src.split(A2).length - 1 !== 1) { console.error('[FAIL] A2 nao unico — NADA escrito'); process.exit(1); }
const NEW2 = [
'      // v16.107-polar-kill (owner 30/10): ocupante nao morreu sozinho —',
'      // decreto owner: resolve sozinho. taskkill na porta e espera mais.',
'      if (_polarTries === 20 && !_polarKilled) {',
'        _polarKilled = true;',
'        try {',
"          require('child_process').exec('netstat -ano | findstr :' + PORT + ' | findstr LISTENING', (e, out) => {",
'            const pid = (out || '').trim().split(/\s+/).pop();',
'            if (pid && /^\d+$/.test(pid)) {',
"              console.error('[LUNA-LISTEN] v16.107: ocupante teimoso — taskkill /PID ' + pid + ' /T /F');",
"              require('child_process').exec('taskkill /PID ' + pid + ' /T /F', () => {});",
'            }',
'          });',
'        } catch (e) {}',
'      }',
'      if (_polarTries > 33) {',
'        clearInterval(_polar);',
"        console.error('[LUNA-LISTEN] v16.83+107: porta ocupada apos kill+100s — saida explicita.');",
'        process.exit(1);',
'      }'
].join(NL);
src = src.replace(A2, NEW2);

if (!src.includes('v16.107-polar-kill')) { console.error('[FAIL] insert falhou'); process.exit(1); }
try { new vm.Script(src, { filename: 'luna-server-spliced.js' }); } catch (e) { console.error('[FAIL] sintaxe: ' + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-polarkill-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.107 polar-kill instalado (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12 && pm2 save');
console.log('[VALIDA] proximo restart com porta ocupada -> log "v16.107: ocupante teimoso — taskkill" e sobe sozinho');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" && pm2 restart luna-kernel');
