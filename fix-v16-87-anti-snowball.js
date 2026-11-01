#!/usr/bin/env node
/* v16.87 — ANTI-SNOWBALL do prompt (owner 29/10).
 * luna-soul.cjs followUp: o prompt injetado fica VISIVEL na conversa da
 * aba; o capture do turno seguinte devolve ele inteiro como "msg do
 * usuario" -> ROTEAMENTO + labels se acumulam a cada turno (bola de neve
 * visto no print: MENSAGEM DE AGORA == ANTES DESSA, ROTEAMENTO x3+).
 * Fix: se o input contem nosso marcador, o texto real vem DEPOIS do ultimo
 * 'MENSAGEM DE AGORA:' e ANTES do proximo ciclo. Corta o resto — ponto
 * fixo = so a msg real, loop morto.
 * Ancora verbatim (sed 4886-4906 colado na sessao). CRLF normalizado. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');

if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;

if (src.includes('v16.87-anti-snowball')) { console.log('[OK] v16.87 ja aplicado — idempotente'); process.exit(0); }
console.log('[INFO] fim de linha: ' + (CRLF ? 'CRLF (normalizado)' : 'LF'));

const A = "          this._lastUserInputById = this._lastUserInputById || {};\n          const _prevUi = this._lastUserInputById[followUpUserId] || null;";
const c = src.split(A).length - 1;
if (c !== 1) {
  console.error('[FAIL] anchor com ' + c + ' ocorrencias (esperado 1) — NADA escrito');
  const i = src.indexOf('_lastUserInputById = this._lastUserInputById');
  if (i >= 0) { console.error('[DIAG] trecho REAL:\n---\n' + src.slice(i - 100, i + 400) + '\n---'); }
  process.exit(1);
}

const INSERT = "          // v16.87-anti-snowball (owner 29/10): o capture da aba devolve o prompt\n" +
"          // INJETADO do turno anterior como \"msg do usuario\" (ele fica visivel\n" +
"          // na conversa) -> bola de neve. Se o input contem nosso marcador, o\n" +
"          // texto real vem DEPOIS do ultimo 'MENSAGEM DE AGORA:' e ANTES do\n" +
"          // proximo ciclo. Corta o resto.\n" +
"          if (!isToolResult && typeof userInput === 'string' && userInput.indexOf('MENSAGEM DE AGORA:') >= 0) {\n" +
"            const _asMarker = 'MENSAGEM DE AGORA:';\n" +
"            let _asNew = userInput.slice(userInput.lastIndexOf(_asMarker) + _asMarker.length);\n" +
"            const _asCut = _asNew.search(/\\[(ROTEAMENTO|TOOL LOOP|OVERRIDE)|ANTIGAS:|MENSAGEM (DE AGORA|ANTES DESSA):/);\n" +
"            if (_asCut > 0) _asNew = _asNew.slice(0, _asCut);\n" +
"            _asNew = _asNew.trim();\n" +
"            if (_asNew && _asNew.length < userInput.length) {\n" +
"              console.log('[LUNA-SOUL] v16.87 anti-snowball: ' + userInput.length + ' -> ' + _asNew.length + ' chars');\n" +
"              userInput = _asNew;\n" +
"            }\n" +
"          }";

const cnt = (s, ch) => s.split(ch).length - 1;
if (cnt(INSERT, '{') !== cnt(INSERT, '}')) { console.error('[FAIL] insert desbalanceado — NADA escrito'); process.exit(1); }
src = src.replace(A, A + '\n' + INSERT);
if (!src.includes('v16.87-anti-snowball')) { console.error('[FAIL] marcador ausente — NADA escrito'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe — NADA escrito: ' + e.message); process.exit(1); }

const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-snowball-' + Date.now();
fs.copyFileSync(F, bak);
fs.writeFileSync(F, out);

console.log('\n[OK] v16.87 anti-snowball instalado (backup: ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] mande msg -> log mostra: [LUNA-SOUL] v16.87 anti-snowball: 4500 -> 180 chars (tamanho cai, nao cresce)');
console.log('[VALIDA-2] depois de 2-3 turnos, o prompt PARA de crescer (sem ROTEAMENTO acumulado)');
console.log('[LIMPEZA RECOMENDADA] New chat 1x na aba do trabalho (o historico atual ja esta uma bola de neve; o fix para o crescimento, o New chat limpa o acumulado)');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" && pm2 restart luna-kernel');
