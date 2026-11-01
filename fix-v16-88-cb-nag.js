#!/usr/bin/env node
/* v16.88 — CIRCUIT-BREAKER QUE ENSINA (owner 29/10).
 * luna-soul.cjs: hoje, 3x a MESMA tool -> o v13.1 so loga "continuando" ->
 * a execucao e engolida pelo anti-dup -> a Luna fica MUDA pra sempre.
 * Fix: a partir da 4a tentativa identica, o PROXIMO tool-result carrega um
 * BLOQUEIO DE REPETICAO com o erro real + orientacao de mudar abordagem +
 * ponteiro pro listTools. O turno NUNCA e encerrado (decreto v14.3
 * mantido: so se comunica, nao corta).
 * Ancoras verbatim do sed 3505-3560. CRLF normalizado. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');

if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;

if (src.includes('v16.88-cb-nag')) { console.log('[OK] v16.88 ja aplicado — idempotente'); process.exit(0); }
console.log('[INFO] fim de linha: ' + (CRLF ? 'CRLF (normalizado)' : 'LF'));

// ── A: declara o acumulador do nag (mesmo escopo do outputText) ──
const A1 = '      let skipModeExecution = false;';
if (src.split(A1).length - 1 !== 1) { console.error('[FAIL] A1 nao unico — NADA escrito'); process.exit(1); }
src = src.replace(A1, '      let cbNag = \'\'; // v16.88-cb-nag: preenchido no 4o+ retry identico\n' + A1);
console.log('[OK] A1: acumulador cbNag declarado');

// ── B: no breaker (cbCount > 3), em vez de so logar -> monta o nag ──
const A2 = "        if (cbCount > 3) {\n" +
"          // v14.3-fix (owner 2026-10-19): circuit breaker NUNCA encerra o turno.\n" +
"          // O owner decide quando parar — o loop continua.\n" +
"          console.warn('[LUNA-SOUL] mesma chamada (' + (parsed.mode === 'SCRIPT' ? 'executeScript' : parsed.tool) + ') emitida ' + cbCount + 'x — continuando (decreto owner: sem breaker)');\n" +
"        }";
if (src.split(A2).length - 1 !== 1) {
  console.error('[FAIL] A2 nao unico — NADA escrito');
  const i = src.indexOf('circuit breaker NUNCA encerra');
  if (i >= 0) { console.error('[DIAG] trecho REAL:\n---\n' + src.slice(i - 200, i + 400) + '\n---'); }
  process.exit(1);
}
const NEW2 = A2 + "\n" +
"          // v16.88-cb-nag (owner 29/10): em vez de so logar, ALIMENTA o modelo\n" +
"          // no proximo tool-result — insistir no identico nao e opcao.\n" +
"          let _cbErr = '';\n" +
"          try {\n" +
"            const _pr = (domActionResults && domActionResults.length) ? domActionResults[domActionResults.length - 1].result : null;\n" +
"            if (_pr) _cbErr = String(_pr.error || _pr.stderr || (_pr.success === false ? JSON.stringify(_pr).slice(0, 300) : '') || '').slice(0, 300);\n" +
"          } catch (e) {}\n" +
"          cbNag = '\\n\\n[BLOQUEIO DE REPETICAO — voce ja tentou a MESMA tool ' + cbCount + 'x]\\n' +\n" +
"            'MOTIVO DO ERRO (leia de verdade, ele esta na sua cara): >' + (_cbErr || 'desconhecido — veja o resultado anterior') + '\\n' +\n" +
"            'REGRA DE OURO: repetir o identico NAO e opcao. Com as tools voce PODE fazer\\n' +\n" +
"            'qualquer coisa — mude a abordagem: outra tool, outros params, outra ordem.\\n' +\n" +
"            'Sem ideia? Execute {\"tool\":\"listTools\",\"params\":{}} e veja TUDO que voce e capaz.\\n' +\n" +
"            'Se for impossivel, responda o usuario com o que descobriu (done:true).';";
src = src.replace(A2, NEW2);
console.log('[OK] A2: breaker agora monta o nag (com erro real do ultimo resultado)');

// ── C: o nag entra no proximo tool-result ──
const A3 = '          outputText: `${outputText}${fixInstructions}`,';
if (src.split(A3).length - 1 !== 1) { console.error('[FAIL] A3 nao unico — NADA escrito'); process.exit(1); }
src = src.replace(A3, '          outputText: `${outputText}${fixInstructions}${cbNag}`,');
console.log('[OK] A3: nag anexado ao tool-result');

if (!src.includes('v16.88-cb-nag')) { console.error('[FAIL] marcador ausente — NADA escrito'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe — NADA escrito: ' + e.message); process.exit(1); }

const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-cbnag-' + Date.now();
fs.copyFileSync(F, bak);
fs.writeFileSync(F, out);

console.log('\n[OK] v16.88 instalado (backup: ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] provoque 3x a mesma tool com erro -> o 4o resultado vem com [BLOQUEIO DE REPETICAO]');
console.log('[NOTA] decreto v14.3 mantido: o turno NUNCA e encerrado pelo breaker — so se comunica');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" && pm2 restart luna-kernel');
