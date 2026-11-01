#!/usr/bin/env node
/* v16.96 — MODO CONVERSA no ROTEAMENTO (owner 29/10).
 * luna-soul.cjs: a Luna usava whatsappSendMessage ate pra responder o PROPRIO
 * chat de origem -> timeout falso -> retentativas -> tools estranhas. Decreto:
 * mesma chat = ESCREVA LIVREMENTE (relay entrega automatico); tool so pra
 * OUTRO chat. Extende o texto do ROTEAMENTO (substring sem escapes, presente
 * nas 2 linhas: first-message ~4867 e followUp ~4916). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('MODO CONVERSA (v16.96-fix)')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
const A = 'Prioridade MAIOR que qualquer padrao do historico.';
const n = src.split(A).length - 1;
if (n < 1) { console.error('[FAIL] substring nao achada — NADA escrito'); process.exit(1); }
const EXT = ' MODO CONVERSA (v16.96-fix): voce JA ESTA no chat X de origem desta msg. Resposta para ESTE MESMO chat = NAO use whatsappSendMessage; ESCREVA LIVREMENTE — a entrega ao chat de origem e AUTOMATICA. Use whatsappSendMessage SOMENTE para enviar a OUTRO chat. PROIBIDO usar tool para responder o proprio chat de origem.';
src = src.split(A).join(A + EXT);
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe: ' + e.message); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-modoconversa-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.96 MODO CONVERSA instalado em ' + n + ' ponto(s) (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel');
