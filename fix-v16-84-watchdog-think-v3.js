#!/usr/bin/env node
/* v16.84 — WATCHDOG DE STREAM PENSANDO-CONGELADO (owner 29/10).
 * kimi-bridge.cjs: o watchdog v16.14 (NET-DEGRADED, 45s) e o aposentador
 * v16.15 (isgen:false) so cobrem response NAO VAZIO. O stall mid-thinking
 * (thinking=159 response=0 congelado) passava reto e segurava a fila do
 * privado por horas. Este patch estende: thinking identico + response vazia
 * por 45s -> isGenerating=false (mesmo contrato do NET-DEGRADED).
 * Ancora verbatim do sed 7330-7435. CRLF normalizado (licao v16.76b). */
const fs = require('fs'), path = require('path');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'kimi-bridge.cjs');

if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;

if (src.includes('v16.84-watchdog-think')) { console.log('[OK] v16.84 ja aplicado — idempotente'); process.exit(0); }
console.log('[INFO] fim de linha: ' + (CRLF ? 'CRLF (normalizado)' : 'LF'));

const A = "        const _ngtNow = Date.now();\n        if (rest.response && rest.response === this._ngtLastResp) {";
const c = src.split(A).length - 1;
if (c !== 1) {
  console.error('[FAIL] anchor com ' + c + ' ocorrencias (esperado 1) — NADA escrito');
  const i = src.indexOf('_ngtLastResp');
  if (i >= 0) {
    console.error('[DIAG] trecho REAL (me envie se falhar de novo):\n---');
    console.error(src.slice(i - 300, i + 400));
    console.error('---');
  }
  process.exit(1);
}

const NEW = "        const _ngtNow = Date.now();\n" +
"        // v16.84-watchdog-think (owner 29/10): turno morto MID-THINKING —\n" +
"        // thinking congelado + response VAZIA por 45s = aposentar isGenerating.\n" +
"        // (v16.14 so cobre response nao-vazio; o stall thinking=159/response=0\n" +
"        //  passava reto e segurava a fila do privado por horas)\n" +
"        if (!rest.response && rest.thinking && rest.thinking === this._ngtLastThink) {\n" +
"          if (!this._ngtThinkStableSince) this._ngtThinkStableSince = _ngtNow;\n" +
"          else if (_ngtNow - this._ngtThinkStableSince > 45000) {\n" +
"            log.info('[WATCHDOG-THINK] v16.84: thinking congelado ha 45s sem resposta — aposentando isGenerating.');\n" +
"            return { ...rest, isContextLimit, canSteer, isGenerating: false, _thinkStall: true };\n" +
"          }\n" +
"        } else {\n" +
"          this._ngtThinkStableSince = 0;\n" +
"          this._ngtLastThink = rest.thinking || '';\n" +
"        }\n" +
"        if (rest.response && rest.response === this._ngtLastResp) {";

// validacao: bloco novo internamente balanceado (splice nao-net-zero por
// natureza — adiciona if/else; o que importa e cada bloco fechar as proprias
// chaves). Sintaxe final validada no boot do kernel (node --check equivalente
// via vm.Script abaixo, .cjs puro).
// valida o MIOLO inserido (NEW sem a 1a linha `const _ngtNow` e sem a ultima
// linha do anchor — o resto tem que fechar as proprias chaves)
const _ml = NEW.split('\n');
const _middle = _ml.slice(1, -1).join('\n');
const cnt = (s, ch) => s.split(ch).length - 1;
if (cnt(_middle, '{') !== cnt(_middle, '}')) {
  console.error('[FAIL] miolo com chaves desbalanceadas (' + cnt(_middle, '{') + ' vs ' + cnt(_middle, '}') + ') — NADA escrito');
  process.exit(1);
}
src = src.replace(A, NEW);
if (!src.includes('v16.84-watchdog-think')) { console.error('[FAIL] marcador ausente pos-insert — NADA escrito'); process.exit(1); }
try { new (require('vm').Script)(src); } catch (e) { console.error('[FAIL] sintaxe — NADA escrito: ' + e.message); process.exit(1); }

const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-wdthink-' + Date.now();
fs.copyFileSync(F, bak);
fs.writeFileSync(F, out);

console.log('\n[OK] v16.84 instalado: watchdog pensando-congelado (45s) — backup: ' + bak);
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA-1] regressao: mande msg normal -> resposta como sempre (thinking que CRESCE nao dispara)');
console.log('[VALIDA-2] no proximo stall natural, em vez de thinking=159 eterno:');
console.log('  grep -a "WATCHDOG-THINK" "$HOME/.pm2/logs/luna-kernel-out.log" | tail -2');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" && pm2 restart luna-kernel');
