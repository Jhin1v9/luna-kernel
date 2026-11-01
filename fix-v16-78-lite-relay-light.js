#!/usr/bin/env node
/* v16.78-lite LUZ (owner 29/10): so LOGA qual caminho respondeu.
 * CHAT/DONE puro -> [LUNA-RELAY] caminho=CONVERSA (resposta texto).
 * ACTION/PLAN ja tem rastro: [TRACE][TOOL_STARTED] (caminho AGENTE).
 * Zero mudanca de comportamento — uma linha de log. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const SOUL = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');

if (!fs.existsSync(SOUL)) {
  console.error('[FAIL] nao achado: ' + SOUL);
  console.error('[HINT]  ajuste o caminho na const SOUL se o repo estiver em outro lugar');
  process.exit(1);
}

let src = fs.readFileSync(SOUL, 'utf8');

if (src.includes('v16.78-lite')) {
  console.log('[OK] v16.78-lite ja aplicado — idempotente, nada a fazer');
  process.exit(0);
}

const anchor = "      const isPureChat = (parsed.mode === 'CHAT' || parsed.mode === 'DONE') && (domActionResults.length === 0 || allCached);";
const count = src.split(anchor).length - 1;
if (count !== 1) {
  console.error('[FAIL] anchor com ' + count + ' ocorrencias (esperado 1) — NADA escrito');
  console.error('[HINT]  o arquivo mudou desde a leitura? Rode: sed -n \'3514,3522p\' luna-soul.cjs e me envie');
  process.exit(1);
}

const insert = anchor + '\n' +
  '      // v16.78-lite LUZ: marca no log qual caminho respondeu (so loga, nao muda nada)\n' +
  '      if (isPureChat) {\n' +
  "        console.log('[LUNA-RELAY] caminho=CONVERSA | chars=' + String(fullResponse || '').length + ' | session=' + sessionId);\n" +
  '      }';

src = src.replace(anchor, insert);

try {
  new vm.Script(src);
} catch (e) {
  console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message);
  process.exit(1);
}

const bak = SOUL + '.bak-relaylight-' + Date.now();
fs.copyFileSync(SOUL, bak);
fs.writeFileSync(SOUL, src);

console.log('[OK] v16.78-lite LUZ instalada (backup: ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] mande "oi" p/ Luna e rode: grep -a "LUNA-RELAY" "$HOME/.pm2/logs/luna-kernel-out.log" | tail -3');
console.log('[LEITURA] CONVERSA = respondeu texto puro | (sem linha) = caminho AGENTE via tool, ver TOOL_STARTED');
console.log('[ROLLBACK] cp "' + bak + '" "' + SOUL + '" && pm2 restart luna-kernel');
