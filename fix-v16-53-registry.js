#!/usr/bin/env node
/* fix-v16-53-registry.js — registra whatsappClearQueue no TOOL_REGISTRY
 * (lista executavel de schemas). Fim do "Ferramenta desconhecida".
 * Insere apos a entrada do whatsappSendMessage (fim por profundidade de
 * chaves). Idempotente, backup, valida sintaxe. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.HOME || process.env.USERPROFILE;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'lib', 'tool-registry.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('whatsappClearQueue')) { console.log('[OK] whatsappClearQueue ja no registry — idempotente'); process.exit(0); }
const bak = f + '.bak-reg53-' + Date.now();
fs.copyFileSync(f, bak);
const lines = src.split(/\r?\n/);
const s = lines.findIndex(l => l.includes('whatsappSendMessage'));
if (s < 0) { console.error('[FAIL] whatsappSendMessage nao achado no registry'); process.exit(1); }
let depth = 0, e = -1;
for (let k = s; k < Math.min(s + 40, lines.length); k++) {
  for (const ch of lines[k]) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  if (k > s && depth === 0) { e = k; break; }
}
if (e < 0) { console.error('[FAIL] fim da entrada nao achado por profundidade'); process.exit(1); }
const ind = (lines[s].match(/^\s*/) || [''])[0];
const entry = ind + 'whatsappClearQueue: {\n' +
  ind + "  schema: {\n" +
  ind + '    required: [],\n' +
  ind + "    types: { modo: 'string', id: 'string', chat: 'string' },\n" +
  ind + '  },\n' +
  ind + '  meta: {\n' +
  ind + "    description: 'Fila outbound: sem params = LISTA (id+chat+previa); modo:\"uma\"+id apaga uma; modo:\"chat\"+chat apaga de um chat; modo:\"todas\" zera. Sempre mostra o que apagou.',\n" +
  ind + "    group: 'WhatsApp',\n" +
  ind + "    risk: 'medium',\n" +
  ind + '  },\n' +
  ind + '},';
lines.splice(e + 1, 0, entry);
const out = lines.join('\n');
try { new vm.Script(out); } catch (err) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + err.message); process.exit(1); }
fs.writeFileSync(f, out);
console.log('[OK] whatsappClearQueue registrada (apos linha ' + (e + 1) + ', backup ' + bak + ')');
