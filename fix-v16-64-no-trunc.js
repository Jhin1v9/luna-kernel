#!/usr/bin/env node
/* fix-v16-64-no-trunc.js — reverte o truncamento de 800 chars do v16.63
 * (decreto owner: NUNCA truncar resultado de tool — o indice completo das
 * 166 tools e qualquer resultado vao INTEIROS pro modelo). O formato focado
 * do prompt RESULTADO DA TOOL fica. Idempotente, backup, valida. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (!src.includes('v16.63: trunca o resultado em 800 chars')) { console.log('[OK] truncamento ja ausente — idempotente'); process.exit(0); }
const lines = src.split(/\r?\n/);
const i = lines.findIndex(l => l.includes('v16.63: trunca o resultado em 800 chars'));
if (i < 0) { console.error('[FAIL] marcador nao achado'); process.exit(1); }
// o bloco: linha do comentario + 5 linhas ate o fecha-chave da div (const v / if / const s / v.outputText = / })
let e = -1;
for (let k = i + 1; k < Math.min(i + 10, lines.length); k++) { if (lines[k].trim() === '}') { e = k; break; } }
if (e < 0) { console.error('[FAIL] fim do bloco de truncamento nao achado'); process.exit(1); }
// remove o bloco inteiro e troca "return interpolateTemplate(template, v);" por vars
lines.splice(i, e - i + 1);
const out = lines.join('\n').replace('return interpolateTemplate(template, v);', 'return interpolateTemplate(template, vars);');
if (out.includes('trunca o resultado em 800') || out.includes('truncado: ')) { console.error('[FAIL] remocao incompleta'); process.exit(1); }
try { new vm.Script(out); } catch (er) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + er.message); process.exit(1); }
const bak = f + '.bak-notrunc-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, out);
console.log('[OK] v16.64: truncamento removido — resultados de tool voltam INTEIROS (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
