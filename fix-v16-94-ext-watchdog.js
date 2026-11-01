#!/usr/bin/env node
/* v16.94-ext-watchdog — gemeo do v16.84 no caminho da EXTENSAO (owner 29/10).
 * thinking congelado + response vazio + isStreaming por 45s = turno morto. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-extension-handler.cjs');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.94-ext-watchdog')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
// ancora: a linha do console.log de Stream state (string com crase e ${} literais)
const A = '        console.log(`[LunaExt] Stream state: thinking=${(data.thinking||\'\').length} response=${(data.response||\'\').length} isStreaming=${data.isStreaming} (session=${sessionId})`);';
if (src.split(A).length - 1 !== 1) { console.error('[FAIL] anchor nao unico (' + (src.split(A).length - 1) + ') — NADA escrito'); process.exit(1); }
const INS = A + String.fromCharCode(10) +
'        // v16.94-ext-watchdog: thinking congelado + response vazio + isStreaming' + String.fromCharCode(10) +
'        // por 45s = turno morto -> aposenta (mesmo contrato do v16.84, via ext).' + String.fromCharCode(10) +
'        if (data.isStreaming) {' + String.fromCharCode(10) +
'          const _ew = this._extWatchdog || (this._extWatchdog = new Map());' + String.fromCharCode(10) +
'          const _ep = _ew.get(sessionId) || { think: \'\', since: 0 };' + String.fromCharCode(10) +
'          const _et = String(data.thinking || \'\');' + String.fromCharCode(10) +
'          const _er = String(data.response || \'\');' + String.fromCharCode(10) +
'          if (_et && !_er && _et === _ep.think) {' + String.fromCharCode(10) +
'            if (!_ep.since) _ep.since = Date.now();' + String.fromCharCode(10) +
'            else if (Date.now() - _ep.since > 45000) {' + String.fromCharCode(10) +
"              console.log('[LunaExt] v16.94 watchdog: thinking congelado 45s sem resposta — aposentando isStreaming sessao=' + sessionId);" + String.fromCharCode(10) +
'              data.isStreaming = false;' + String.fromCharCode(10) +
'              _ep.since = 0;' + String.fromCharCode(10) +
'            }' + String.fromCharCode(10) +
'          } else { _ep.since = 0; }' + String.fromCharCode(10) +
'          _ep.think = _et;' + String.fromCharCode(10) +
'          _ew.set(sessionId, _ep);' + String.fromCharCode(10) +
'        }';
src = src.replace(A, INS);
if (!src.includes('v16.94-ext-watchdog')) { console.error('[FAIL] insert falhou'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe: ' + e.message); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-extwd-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.94-ext-watchdog instalado (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel');
