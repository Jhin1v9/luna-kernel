#!/usr/bin/env node
/* fix-ext-v13c-poll-on-restore.js — background.js: o caminho de RESTORE da
 * sessao dava return true ANTES de criar o setInterval(pollServer, 3000) =>
 * extensao restaurada nunca mais polla => lastPing morre => cleanup(120s)
 * deleta a sessao => "0 sessoes conectadas" ate o proximo reload.
 * Agora o poll tambem inicia no restore. Idempotente, backup, valida. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.HOME || process.env.USERPROFILE;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-extension', 'background.js');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v13.3-poll-on-restore')) { console.log('[OK] v13.3 ja aplicado — idempotente'); process.exit(0); }
const anchor = "      console.log('[Luna BG] Restored session:', sessionId);\n      return true;";
if (!src.includes(anchor)) { console.error('[FAIL] anchor do restore nao achado — background.js diverge'); process.exit(1); }
const repl = "      console.log('[Luna BG] Restored session:', sessionId);\n" +
  "      // v13.3-poll-on-restore: o early return original deixava a extensao\n" +
  "      // SEM poll quando a sessao vinha do storage — lastPing congelava, o\n" +
  "      // cleanup(120s) matava a sessao e o kernel via '0 sessoes conectadas'\n" +
  "      // ate o proximo reload. Agora o poll inicia tambem no caminho de restore.\n" +
  "      if (!globalThis.__lunaPollInterval) {\n" +
  "        globalThis.__lunaPollInterval = setInterval(pollServer, 3000);\n" +
  "        pollServer();\n" +
  "      }\n" +
  "      return true;";
src = src.replace(anchor, repl);
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
const bak = f + '.bak-pollrestore-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, src);
console.log('[OK] v13.3 aplicado: poll inicia tambem no restore (backup: ' + bak + ')');
console.log('[NEXT] chrome://extensions -> Luna -> Recarregar');
console.log('[VALIDA] grep -ac "0 sessoes conectadas" ~/.pm2/logs/luna-kernel-out.log  (marca, espera 3min, confere delta=0)');
