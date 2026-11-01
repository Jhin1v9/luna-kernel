#!/usr/bin/env node
/* v16.105 — voiceCallPlace UUID (owner 30/10). voice-call-tools.cjs
 * Bug diagnosticado PELA LUNA: id gerado como 'call-<timestamp>' era rejeitado
 * pelo Postgres (coluna uuid). Fix dela: crypto.randomUUID(). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'voice-call-tools.cjs');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.105-uuid')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
const A = "    const id = 'call-' + Date.now();";
if (src.split(A).length - 1 !== 1) { console.error('[FAIL] anchor nao unico — NADA escrito'); process.exit(1); }
src = src.replace(A, "    const id = require('crypto').randomUUID(); // v16.105-uuid (fix da Luna: Postgres exige uuid, nao call-timestamp)");
if (!src.includes('v16.105-uuid')) { console.error('[FAIL] insert falhou'); process.exit(1); }
try { new vm.Script(src, { filename: 'voice-call-tools-spliced.cjs' }); } catch (e) { console.error('[FAIL] sintaxe: ' + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-uuid-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.105: voiceCallPlace agora gera UUID real (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel');
console.log('[VALIDA] peca pra Luna: me liga na real -> a chamada deve iniciar (sem o erro de uuid)');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" && pm2 restart luna-kernel');
