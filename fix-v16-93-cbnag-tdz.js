#!/usr/bin/env node
/* v16.93 — FIX TDZ do cbNag (owner 29/10, bug do v16.88).
 * luna-soul.cjs: o `let cbNag` foi declarado ANTES do skipModeExecution, mas
 * o circuit breaker (que atribui cbNag) executa ANTES no loop -> TDZ:
 * "Cannot access 'cbNag' before initialization" derrubando o turno inteiro
 * quando o breaker disparava (visto no log 22:40, luna-soul.cjs:3560).
 * Fix: move a declaracao para ANTES do bloco do breaker.
 * Ancoras verbatim. CRLF normalizado. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');

if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;

if (src.includes('v16.93-cbnag-tdz')) { console.log('[OK] v16.93 ja aplicado — idempotente'); process.exit(0); }
console.log('[INFO] fim de linha: ' + (CRLF ? 'CRLF (normalizado)' : 'LF'));

// ── A1: remove a declaracao na posicao errada (antes do skipModeExecution) ──
const A1 = "      let cbNag = ''; // v16.88-cb-nag: preenchido no 4o+ retry identico\n";
if (src.split(A1).length - 1 !== 1) {
  console.error('[FAIL] A1 (remocao) nao unico — NADA escrito');
  const i = src.indexOf('let cbNag');
  if (i >= 0) { console.error('[DIAG] trecho REAL:\n---\n' + src.slice(i - 150, i + 150) + '\n---'); }
  process.exit(1);
}
src = src.replace(A1, '');
console.log('[OK] A1: declaracao removida da posicao errada');

// ── A2: declara ANTES do bloco do breaker (escopo correto, zero TDZ) ──
const A2 = '      if (parsed.mode === \'ACTION\' || parsed.mode === \'SCRIPT\') {';
if (src.split(A2).length - 1 !== 1) {
  console.error('[FAIL] A2 com ' + (src.split(A2).length - 1) + ' ocorrencias (esperado 1) — NADA escrito');
  process.exit(1);
}
src = src.replace(A2, "      let cbNag = ''; // v16.93-cbnag-tdz: declarado ANTES do breaker (fix TDZ do v16.88)\n" + A2);
console.log('[OK] A2: declaracao movida para antes do breaker');

// verificacoes: marcador, ordem (declaracao < primeiro uso), sintaxe
if (!src.includes('v16.93-cbnag-tdz')) { console.error('[FAIL] marcador ausente — NADA escrito'); process.exit(1); }
const _d = src.indexOf('let cbNag');
const _u = src.indexOf('cbNag =');
if (_d < 0 || _u < 0 || _d > _u) { console.error('[FAIL] ordem ainda errada (decl em ' + _d + ', uso em ' + _u + ') — NADA escrito'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe — NADA escrito: ' + e.message); process.exit(1); }

const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-cbnagtdz-' + Date.now();
fs.copyFileSync(F, bak);
fs.writeFileSync(F, out);

console.log('\n[OK] v16.93 instalado: cbNag declarado antes do breaker — TDZ morto (backup: ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] 4x a mesma tool -> [BLOQUEIO DE REPETICAO] no resultado e ZERO "Cannot access cbNag" no log');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" && pm2 restart luna-kernel');
