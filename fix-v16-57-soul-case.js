#!/usr/bin/env node
/* fix-v16-57-soul-case.js — o dispatcher do CEREBRO (luna-soul.cjs) tem um
 * switch case-por-tool; whatsappClearQueue existia no modulo/catalogo/registry
 * mas SEM case => caia no default "Ferramenta desconhecida". Adiciona o case
 * no padrao dos vizinhos. Idempotente, backup, valida. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.HOME || process.env.USERPROFILE;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes("case 'whatsappClearQueue'")) { console.log('[OK] case ja existe — idempotente'); process.exit(0); }
const anchor = "case 'whatsappSendMessage': return lunaTools.whatsappSendMessage(p);";
if (!src.includes(anchor)) { console.error('[FAIL] anchor do whatsappSendMessage nao achado'); process.exit(1); }
const indent = (src.split('\n').find(l => l.includes(anchor)).match(/^\s*/) || [''])[0];
src = src.replace(anchor, anchor + '\n' + indent + "// v16.57 (owner 26/10): case faltava — a tool existia no modulo/catalogo/registry\n" + indent + "// mas o dispatcher do cerebro caiava no default 'Ferramenta desconhecida'.\n" + indent + "case 'whatsappClearQueue': return lunaTools.whatsappClearQueue(p);");
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
const bak = f + '.bak-soulcase-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, src);
console.log('[OK] case whatsappClearQueue adicionado ao dispatcher da soul (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] pede pra Luna: usa o whatsappClearQueue sem parametros  → esperado: LISTA a fila com dono (LUNA | …)');
