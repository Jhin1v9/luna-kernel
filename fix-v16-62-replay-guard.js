#!/usr/bin/env node
/* fix-v16-62-replay-guard.js — o MESMO input reprocessado na mesma sessão
 * dentro da janela (10min) = replay (orquestrador re-enviando, re-delivery
 * pós-done, re-poll). Loga e encerra com ZERO ação — fim das respostas
 * repetidas e da fila outbound que crescia sozinha (130 msgs).
 * Ancora: bloco v12.0 turn-seq no entry de processMessageStream (verificado).
 * Idempotente, backup, valida sintaxe. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v16.62-replay-guard')) { console.log('[OK] v16.62 ja aplicado — idempotente'); process.exit(0); }
const anchor = 'this._turnSeqByUser.set(userId, myTurnSeq);';
if (!src.includes(anchor)) { console.error('[FAIL] anchor do turn-seq nao achado'); process.exit(1); }
const guard = anchor + '\n' +
'\n' +
'    // v16.62-replay-guard (owner 27/10): o MESMO input reprocessado nesta\n' +
'    // sessao dentro da janela (10min) = replay — orquestrador re-enviando,\n' +
'    // re-delivery pos-done, re-poll. Loga e encerra com ZERO acao. Fim das\n' +
'    // respostas repetidas e da fila que crescia sozinha. Depois da janela o\n' +
'    // user pode reenviar normalmente.\n' +
'    if (!this._recentInputsBySession) this._recentInputsBySession = new Map();\n' +
'    const _crypto = require(\'crypto\');\n' +
'    const _inputHash = _crypto.createHash(\'sha1\').update(String(input || \'\')).digest(\'hex\').slice(0, 16);\n' +
'    const _sessKey = sessionId || userId;\n' +
'    const _nowTs = Date.now();\n' +
'    const _prevInput = this._recentInputsBySession.get(_sessKey);\n' +
'    if (_prevInput && _prevInput.hash === _inputHash && (_nowTs - _prevInput.at) < 10 * 60 * 1000) {\n' +
"      console.log('[LUNA-SOUL] v16.62 replay ignorado (mesmo input ha ' + Math.round((_nowTs - _prevInput.at) / 1000) + 's) hash=' + _inputHash + ' sessao=' + _sessKey);\n" +
"      yield { type: 'done', result: { success: true, mode: 'CHAT', response: '', sessionId, replayIgnored: true }, sessionId };\n" +
'      return;\n' +
'    }\n' +
'    this._recentInputsBySession.set(_sessKey, { hash: _inputHash, at: _nowTs });';
src = src.replace(anchor, guard);
if (!src.includes('v16.62-replay-guard')) { console.error('[FAIL] insert incompleto'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
const bak = f + '.bak-replay-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, src);
console.log('[OK] v16.62 replay-guard instalado (backup: ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] mande 2x a mesma msg rapido — a 2ª deve gerar: "v16.62 replay ignorado" no log e ZERO resposta');
console.log('[ROLLBACK] se quebrar: cp "' + bak + '" "' + f + '" && pm2 restart luna-kernel');
