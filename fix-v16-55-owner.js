#!/usr/bin/env node
/* fix-v16-55-owner.js — fila com dono: todo whatsappSendMessage grava
 * metadata.owner='luna' (venus grava 'venus' quando o sendAudio chegar) e
 * a listagem da fila mostra o dono em caixa alta. Idempotente + validacao. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.HOME || process.env.USERPROFILE;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'whatsapp-tools.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes("owner: 'luna'")) { console.log('[OK] owner ja gravado — idempotente'); }
else {
  const a1 = "JSON.stringify({ source: 'kernel-whatsapp-tools', chat_id: chatId, chat_name: target.display })";
  if (!src.includes(a1)) { console.error('[FAIL] anchor do INSERT metadata nao achado'); process.exit(1); }
  src = src.replace(a1, "JSON.stringify({ source: 'kernel-whatsapp-tools', chat_id: chatId, chat_name: target.display, owner: 'luna' })");
  console.log("[OK] INSERT grava metadata.owner='luna'");
}
if (src.includes('meta.owner')) { console.log('[OK] listagem ja mostra dono — idempotente'); }
else {
  const a2 = "return r.id + ' | ' + (meta.chat_name || meta.chat_id || '?') + ' | \"' + String(r.body).slice(0, 80) + '\"';";
  if (!src.includes(a2)) { console.error('[FAIL] anchor da listagem (prev) nao achado'); process.exit(1); }
  const b2 = "return (meta.owner ? String(meta.owner).toUpperCase() + ' | ' : '') + r.id + ' | ' + (meta.chat_name || meta.chat_id || '?') + ' | \"' + String(r.body).slice(0, 80) + '\"';";
  src = src.replace(a2, b2);
  console.log('[OK] listagem da fila mostra o dono (LUNA/VENUS)');
}
try { new vm.Script(src); } catch (err) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + err.message); process.exit(1); }
const bak = f + '.bak-owner-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, src);
console.log('[OK] whatsapp-tools.cjs gravado (backup: ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
