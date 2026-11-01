#!/usr/bin/env node
/* v16.73 — replay-guard no caminho CDP do followUp (a porta que ficou sem
 * guarda: as repeticoes do loop vinham daqui, nao do processMessageStream).
 * Mesmo input na mesma sessao em 10min = replay -> log + return, zero acao.
 * Ancora: o bloco v16.58 (ultima linha: _lastUserInputById[...] = userInput). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v16.73-replay-guard-followup')) { console.log('[OK] v16.73 ja aplicado — idempotente'); process.exit(0); }
const anchor = 'this._lastUserInputById[followUpUserId] = userInput;';
if (!src.includes(anchor)) { console.error('[FAIL] anchor v16.58 nao achado'); process.exit(1); }
const ind = '        ';
const guard = anchor + '\n' +
  ind + '// v16.73-replay-guard-followup (owner 28/10): o MESMO userInput reprocessado\n' +
  ind + '// nesta sessao em 10min = replay (porta CDP do followUp ficou sem guarda no\n' +
  ind + '// v16.62 — as repeticoes do loop vinham daqui). Loga e sai: zero acao.\n' +
  ind + 'if (!isToolResult) {\n' +
  ind + '  const _c2 = require(\'crypto\');\n' +
  ind + "  const _h2 = _c2.createHash('sha1').update(String(userInput || '')).digest('hex').slice(0, 16);\n" +
  ind + '  const _r2 = this._recentInputsBySession || new Map();\n' +
  ind + '  const _p2 = _r2.get(followUpUserId);\n' +
  ind + '  if (_p2 && _p2.hash === _h2 && (Date.now() - _p2.at) < 10 * 60 * 1000) {\n' +
  ind + "    console.log('[LUNA-SOUL] v16.73 replay-followup ignorado (mesmo input ha ' + Math.round((Date.now() - _p2.at) / 1000) + 's) sessao=' + followUpUserId);\n" +
  ind + '    return;\n' +
  ind + '  }\n' +
  ind + '  _r2.set(followUpUserId, { hash: _h2, at: Date.now() });\n' +
  ind + '  this._recentInputsBySession = _r2;\n' +
  ind + '}';
src = src.replace(anchor, guard);
if (!src.includes('v16.73-replay-guard-followup')) { console.error('[FAIL] insert incompleto'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
const bak = f + '.bak-replayfu-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, src);
console.log('[OK] v16.73 aplicado: replay-guard no followUp CDP (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[ROLLBACK] cp "' + bak + '" "' + f + '" && pm2 restart luna-kernel');
