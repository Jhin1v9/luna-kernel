#!/usr/bin/env node
/* v16.76b — partes 3+4 do session-gate: spread no luna-tools.cjs (anchor de
 * LINHA UNICA — o de duas linhas falhou por CRLF) + case na soul. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const KDIR = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel');
const TOOLS = path.join(KDIR, 'luna-tools.cjs');
const SOUL = path.join(KDIR, 'luna-soul.cjs');

function patch(f, anchor, insert, marker) {
  let src = fs.readFileSync(f, 'utf8');
  if (src.includes(marker)) { console.log('[OK] ' + path.basename(f) + ' ja tem — idempotente'); return; }
  const count = src.split(anchor).length - 1;
  if (count !== 1) { console.error('[FAIL] anchor com ' + count + ' ocorrencias em ' + path.basename(f) + ' — NADA escrito'); process.exit(1); }
  src = src.replace(anchor, insert);
  try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe — NADA escrito: ' + e.message); process.exit(1); }
  const b = f + '.bak-gateb-' + Date.now();
  fs.copyFileSync(f, b);
  fs.writeFileSync(f, src);
  console.log('[OK] ' + path.basename(f) + ' patchado (backup ' + b + ')');
}

// 3) spread no objeto de exports (linha 3246)
patch(TOOLS,
  '  ...callResponseTools,',
  '  ...callResponseTools,\n  // v16.76: aprovacao de sessao pro gate de tools de efeito — 2026-10-28\n  ...require(\'./session-gate.cjs\').sessionGateTools,',
  'sessionGateTools');

// 4) case no switch principal da soul
patch(SOUL,
  "              case 'whatsappClearQueue': return lunaTools.whatsappClearQueue(p);",
  "              case 'whatsappClearQueue': return lunaTools.whatsappClearQueue(p);\n              // v16.76: aprovacao de sessao pro gate de tools de efeito\n              case 'approveToolSession': return lunaTools.approveToolSession(p);",
  "case 'approveToolSession'");

console.log('\n[OK] v16.76 completo (gate + spread + case + modulo)');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] grep -a "v16.76 GATE" "$HOME/.pm2/logs/luna-kernel-out.log" | tail -3');
console.log('[ROLLBACK] restore backups .bak-gateb-* + .bak-gate-* + del session-gate.cjs + pm2 restart luna-kernel');
