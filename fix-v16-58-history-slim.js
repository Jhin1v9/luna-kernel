#!/usr/bin/env node
/* fix-v16-58-history-slim.js — prompt CDP com rotulos claros e historico
 * mínimo: so MENSAGEM DE AGORA (completa) + MENSAGEM ANTES DESSA (a
 * anterior, guardada por sessão). O resto vive na conversa da aba (ANTIGAS).
 * Fim do "historico poluindo DEMAIS". Idempotente, backup, valida. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.HOME || process.env.USERPROFILE;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v16.58-history-slim')) { console.log('[OK] v16.58 ja aplicado — idempotente'); process.exit(1 - 1); process.exit(0); }
const lines = src.split(/\r?\n/);
const i = lines.findIndex(l => l.includes('ROTEAMENTO — INEGOCIAVEL (v16.26-fix)') && l.includes('+ userInput;'));
if (i < 0) { console.error('[FAIL] linha do prompt CDP nao achada'); process.exit(1); }
const ind = (lines[i].match(/^\s*/) || [''])[0];
lines.splice(i, 0,
  ind + '// v16.58-history-slim (owner 26/10): so AGORA + ANTES DESSA com rotulos;',
  ind + '// o resto do historico vive na conversa da aba (ver ANTIGAS).',
  ind + 'this._lastUserInputById = this._lastUserInputById || {};',
  ind + 'const _prevUi = this._lastUserInputById[followUpUserId] || null;',
  ind + "const _labeledUi = (_prevUi ? 'ANTIGAS: mensagens anteriores estao na conversa acima.\\nMENSAGEM ANTES DESSA: ' + _prevUi + '\\n\\n' : '') + 'MENSAGEM DE AGORA: ' + userInput;",
  ind + 'this._lastUserInputById[followUpUserId] = userInput;');
lines[i + 6] = lines[i + 6].replace('+ userInput;', '+ _labeledUi;');
const out = lines.join('\n');
if (!out.includes('v16.58-history-slim') || !out.includes('_labeledUi;')) { console.error('[FAIL] splice incompleto'); process.exit(1); }
try { new vm.Script(out); } catch (e) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
const bak = f + '.bak-histslim-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, out);
console.log('[OK] v16.58 aplicado: prompt agora = ANTIGAS + ANTES DESSA + AGORA (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
