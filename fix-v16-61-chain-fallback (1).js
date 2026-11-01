#!/usr/bin/env node
/* fix-v16-61-chain-fallback.js — a cadeia if/else da soul (nativas browser/
 * computer/...) terminava num else seco "Ferramenta desconhecida" MESMO pra
 * tool que EXISTE no lunaTools (whatsappClearQueue caiu ai pelo first-emit).
 * Agora: fallback generico — se lunaTools[tool] existe, executa; so erro se
 * nao existir de verdade. Por linha exata + verificacao. Idempotente. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v16.61-chain-fallback')) { console.log('[OK] v16.61 ja aplicado — idempotente'); process.exit(0); }
const lines = src.split(/\r?\n/);
// grep confirmou: erro na linha 5819 (1-based) -> 0-based 5818; o "} else {" em 5817
const iErr = 5818;
if (!lines[iErr] || !lines[iErr].includes('Ferramenta desconhecida: ${tool}. Use uma das')) {
  console.error('[FAIL] linha ' + (iErr + 1) + ' nao contem o erro esperado: ' + JSON.stringify((lines[iErr] || '').slice(0, 90))); process.exit(1);
}
const iElse = iErr - 1;
if (!lines[iElse] || lines[iElse].trim() !== '} else {') {
  console.error('[FAIL] linha ' + (iElse + 1) + ' nao e "} else {": ' + JSON.stringify((lines[iElse] || '').trim())); process.exit(1);
}
const ind = (lines[iElse].match(/^\s*/) || [''])[0];
lines.splice(iElse, 1,
  ind + '} else if (typeof lunaTools[tool] === \'function\') {',
  ind + '  // v16.61-chain-fallback (owner 26/10): fallback generico — a tool EXISTE no',
  ind + '  // lunaTools (exportada) mas sem branch nessa cadeia: executa direto. So cai',
  ind + '  // no "desconhecida" se nao existir de verdade. Fim do whack-a-mole de cases.',
  ind + '  result = await lunaTools[tool](params);',
  ind + '} else {');
const out = lines.join('\n');
if (!out.includes('v16.61-chain-fallback')) { console.error('[FAIL] splice incompleto'); process.exit(1); }
try { new vm.Script(out); } catch (e) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
const bak = f + '.bak-chainfb-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, out);
console.log('[OK] v16.61 aplicado: fallback generico na cadeia (linha ' + (iElse + 1) + '; backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] pede: usa o whatsappClearQueue sem parametros → esperado [vazio] Fila outbound VAZIA (voce zerou os 415)');
