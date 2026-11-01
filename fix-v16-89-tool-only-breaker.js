#!/usr/bin/env node
/* v16.89 — BREAKER POR NOME DE TOOL (owner 29/10).
 * luna-soul.cjs: o v16.88 contava tool+params — a Luna driblava mudando o
 * param ('teste','teste2',...,'teste8') e o nag nunca armava. Este patch
 * adiciona contador por NOME DA TOOL (ignorando params): 4x a mesma tool
 * em um turno, com qualquer param -> BLOQUEIO DE REPETICAO dispara.
 * Ancoras verbatim (bloco v13.1 + nag v16.88). CRLF normalizado. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');

if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;

if (src.includes('v16.89-tool-only-breaker')) { console.log('[OK] v16.89 ja aplicado — idempotente'); process.exit(0); }
console.log('[INFO] fim de linha: ' + (CRLF ? 'CRLF (normalizado)' : 'LF'));

// ── A1: contador por nome de tool (ignora params — fecha o dribble) ──
const A1 = "        const cbCount = (emittedToolCalls.get(cbKey) || 0) + 1;\n        emittedToolCalls.set(cbKey, cbCount);";
if (src.split(A1).length - 1 !== 1) {
  console.error('[FAIL] A1 nao unico — NADA escrito');
  const i = src.indexOf('emittedToolCalls.set(cbKey');
  if (i >= 0) { console.error('[DIAG] trecho REAL:\n---\n' + src.slice(i - 260, i + 200) + '\n---'); }
  process.exit(1);
}
src = src.replace(A1, A1 + "\n" +
"        // v16.89-tool-only-breaker (owner 29/10): a Luna driblava o v16.88\n" +
"        // mudando o param ('teste','teste2'...). Contador por NOME da tool,\n" +
"        // ignorando params: 4x a mesma tool no turno = repeticao real.\n" +
"        const _toolOnly = parsed.mode === 'SCRIPT' ? 'executeScript' : (parsed.tool || '?');\n" +
"        const _toCount = (emittedToolCalls.get('tool:' + _toolOnly) || 0) + 1;\n" +
"        emittedToolCalls.set('tool:' + _toolOnly, _toCount);");
console.log('[OK] A1: contador por nome de tool adicionado');

// ── A2: condicao do breaker agora considera os dois contadores ──
const A2 = '        if (cbCount > 3) {';
if (src.split(A2).length - 1 !== 1) { console.error('[FAIL] A2 nao unico — NADA escrito'); process.exit(1); }
src = src.replace(A2, '        if (cbCount > 3 || _toCount > 3) { // v16.89: tool-only conta tambem');
console.log('[OK] A2: condicao do breaker ampliada');

// ── A3: o nag mostra o maior dos contadores (mensagem certa) ──
const A3 = "          cbNag = '\\n\\n[BLOQUEIO DE REPETICAO — voce ja tentou a MESMA tool ' + cbCount + 'x]\\n' +";
if (src.split(A3).length - 1 !== 1) {
  console.error('[FAIL] A3 nao achado (o v16.88 esta instalado?) — NADA escrito');
  const i = src.indexOf('BLOQUEIO DE REPETICAO');
  if (i >= 0) { console.error('[DIAG] trecho REAL:\n---\n' + src.slice(i - 200, i + 200) + '\n---'); }
  process.exit(1);
}
src = src.replace(A3, "          cbNag = '\\n\\n[BLOQUEIO DE REPETICAO — voce ja tentou a MESMA tool ' + Math.max(cbCount, _toCount) + 'x]\\n' +");
console.log('[OK] A3: nag mostra a contagem real');

if (!src.includes('v16.89-tool-only-breaker')) { console.error('[FAIL] marcador ausente — NADA escrito'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe — NADA escrito: ' + e.message); process.exit(1); }

const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-toolbreaker-' + Date.now();
fs.copyFileSync(F, bak);
fs.writeFileSync(F, out);

console.log('\n[OK] v16.89 instalado (backup: ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] faca ela errar a mesma tool 4x (mesmo mudando param) -> 4o resultado vem com [BLOQUEIO DE REPETICAO — 4x]');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" && pm2 restart luna-kernel');
