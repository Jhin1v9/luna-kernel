#!/usr/bin/env node
/* v16.77 — GATE v2: pergunta "sim ou nao" DIRETO no WhatsApp do owner e a
 * resposta consumida PELO KERNEL (soul intercepta antes de qualquer
 * processamento — nunca chega ao modelo). Lazy match + deny persistido
 * (sessao negada nunca mais pinga). Migracao do JSON v16.76 automatica. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const KDIR = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel');
const GATE = path.join(KDIR, 'session-gate.cjs');
const HAND = path.join(KDIR, 'luna-extension-handler.cjs');
const SOUL = path.join(KDIR, 'luna-soul.cjs');

// ── 1) session-gate.cjs reescrito (v2: askOwner + handleOwnerReply + denied) ──
const mod = [
'// v16.77-gate-sim-nao (owner 28/10): GATE v2 — pergunta "sim ou nao" vai',
'// DIRETO pro WhatsApp do owner; a resposta e consumida PELO KERNEL na entrada',
'// da soul (nunca chega ao modelo). Lazy match: minusculas, sem acento, trim.',
'// Negada = persistida: sessao negada nunca mais recebe ping.',
'const fs = require(\'fs\');',
'const path = require(\'path\');',
'const FILE = path.join(__dirname, \'data\', \'approved-tool-sessions.json\');',
"const EFFECT_TOOLS = ['whatsappSendMessage', 'sendAudio'];",
'const PENDING_TTL = 30 * 60 * 1000;',
'let _state = null;',
'const _pending = new Map();',
'',
'function norm(s) {',
"  return String(s || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').trim().replace(/\\s+/g, ' ');",
'}',
'',
'function load() {',
'  if (_state) return _state;',
'  _state = { approved: new Set(), denied: new Set() };',
'  try {',
'    if (fs.existsSync(FILE)) {',
'      const raw = JSON.parse(fs.readFileSync(FILE, \'utf8\'));',
'      if (Array.isArray(raw)) raw.forEach(id => _state.approved.add(String(id))); // migracao v16.76',
'      else {',
'        (raw.approved || []).forEach(id => _state.approved.add(String(id)));',
'        (raw.denied || []).forEach(id => _state.denied.add(String(id)));',
'      }',
'    }',
"  } catch (e) { console.log('[LUNA-GATE] load falhou: ' + e.message); }",
'  return _state;',
'}',
'function save() {',
'  try {',
'    fs.mkdirSync(path.dirname(FILE), { recursive: true });',
'    const s = load();',
"    fs.writeFileSync(FILE, JSON.stringify({ approved: [...s.approved], denied: [...s.denied] }, null, 2));",
"  } catch (e) { console.log('[LUNA-GATE] save falhou: ' + e.message); }",
'}',
'function isEffectTool(tool) { return EFFECT_TOOLS.includes(tool); }',
'function isApproved(sessionId) { return load().approved.has(String(sessionId)); }',
'function isDenied(sessionId) { return load().denied.has(String(sessionId)); }',
'function ownerChat() { return process.env.LUNA_OWNER_CHAT || null; }',
'',
'function sendOwner(text) {',
'  const oc = ownerChat();',
"  if (!oc) { console.log('[LUNA-GATE] LUNA_OWNER_CHAT nao configurado — pulado: ' + text); return; }",
'  try {',
"    const wt = require('./whatsapp-tools.cjs');",
'    Promise.resolve(wt.whatsappSendMessage({ to: oc, message: text }))',
"      .catch(e => console.log('[LUNA-GATE] send falhou: ' + e.message));",
"  } catch (e) { console.log('[LUNA-GATE] send erro: ' + e.message); }",
'}',
'',
'function askOwner(sessionId, tool) {',
"  if (isDenied(sessionId)) { console.log('[LUNA-GATE] ' + sessionId + ' negada antes — recusado sem ping'); return; }",
'  const p = _pending.get(sessionId);',
'  if (p && (Date.now() - p.at) < PENDING_TTL) return; // pergunta ja na mesa',
'  _pending.set(sessionId, { tool: tool, at: Date.now() });',
"  sendOwner('[Luna-GATE] Aba ' + sessionId + ' pediu pra executar ' + tool + ' (nao autorizada).\\nAutorizar essa aba? Responda: sim ou nao');",
'}',
'',
'function approve(sessionId) {',
'  const s = load();',
'  s.approved.add(String(sessionId)); s.denied.delete(String(sessionId)); save();',
"  sendOwner('[Luna-GATE] Aprovada ✅ — aba ' + sessionId + ' agora pode executar tools de efeito.');",
'}',
'',
'function deny(sessionId) {',
'  const s = load();',
'  s.denied.add(String(sessionId)); s.approved.delete(String(sessionId)); save();',
"  sendOwner('[Luna-GATE] Negada ❌ — aba ' + sessionId + ' bloqueada de vez (sem novos pings).');",
'}',
'',
'// Intercepta a resposta do owner na entrada da soul. input = texto bruto',
'// (com cabecalho [chat: X | autor: Y]). {handled:true} = consumiu, pare tudo.',
'function handleOwnerReply(input) {',
'  if (_pending.size === 0) return { handled: false };',
'  const oc = ownerChat();',
'  if (!oc) return { handled: false };',
'  const m = String(input || \'\').match(/\\[chat: ([^|\\]]+)\\|/);',
'  const fromChat = norm(m ? m[1] : \'\');',
'  if (fromChat !== norm(oc)) return { handled: false };',
'  const idx = String(input).indexOf(\']:\');',
'  const msg = norm(idx >= 0 ? String(input).slice(idx + 2) : input);',
'  let acao = null;',
"  if (/^(sim|s|yes|y|ok|pode|autoriza|autorizar|aceito)$/.test(msg)) acao = 'aprovada';",
"  else if (/^(nao|n|no|nope|negativo|nunca)$/.test(msg)) acao = 'negada';",
'  if (!acao) return { handled: false };',
'  const sessionId = _pending.keys().next().value;',
'  _pending.delete(sessionId);',
'  if (acao === \'aprovada\') approve(sessionId); else deny(sessionId);',
'  return { handled: true, acao: acao, sessionId: sessionId };',
'}',
'',
'async function approveToolSession(params = {}) {',
'  const sid = params.sessionId || params.id;',
"  if (!sid) return { success: false, error: 'approveToolSession: informe sessionId' };",
'  approve(sid);',
"  console.log('[LUNA-GATE] sessao aprovada (tool): ' + sid);",
'  return { success: true, aprovada: sid };',
'}',
'',
"module.exports = { isEffectTool, isApproved, isDenied, askOwner, handleOwnerReply, approveToolSession, sessionGateTools: { approveToolSession } };",
'' ].join('\n');
fs.writeFileSync(GATE, mod);
try { new vm.Script(mod); } catch (e) { console.error('[FAIL] session-gate.cjs: ' + e.message); process.exit(1); }
console.log('[OK] session-gate.cjs v2 (askOwner + handleOwnerReply + denied persistido)');

function patch(f, anchor, insert, marker) {
  let src = fs.readFileSync(f, 'utf8');
  if (marker && src.includes(marker)) { console.log('[OK] ' + path.basename(f) + ' ja tem — idempotente'); return; }
  if (src.split(anchor).length - 1 !== 1) { console.error('[FAIL] anchor nao unico em ' + path.basename(f) + ' — NADA escrito'); process.exit(1); }
  src = src.replace(anchor, insert);
  try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe em ' + path.basename(f) + ' — NADA escrito: ' + e.message); process.exit(1); }
  const b = f + '.bak-simnao-' + Date.now();
  fs.copyFileSync(f, b); fs.writeFileSync(f, src);
  console.log('[OK] ' + path.basename(f) + ' (backup ' + b + ')');
}

// ── 2) handler: notifyOwnerOnce -> askOwner ──
patch(HAND,
  '_gate.notifyOwnerOnce(sessionId, data.tool);',
  '_gate.askOwner(sessionId, data.tool);',
  '_gate.askOwner(sessionId, data.tool);');

// ── 3) soul: intercepta sim/nao na ENTRADA (antes de tudo, nem persiste) ──
patch(SOUL,
  'const myTurnSeq = (this._turnSeqByUser.get(userId) || 0) + 1;',
  '      // v16.77-gate-reply: "sim/nao" do owner p/ pergunta do GATE e consumido\n' +
  '      // PELO KERNEL aqui na entrada — nunca chega ao modelo nem ao historico.\n' +
  '      try {\n' +
  "        const _gate77 = require('./session-gate.cjs');\n" +
  '        const _r77 = _gate77.handleOwnerReply(input);\n' +
  '        if (_r77 && _r77.handled) {\n' +
  "          console.log('[LUNA-SOUL] v16.77 gate-reply consumido: ' + _r77.acao + ' sessao=' + _r77.sessionId);\n" +
  '          return;\n' +
  '        }\n' +
  '      } catch (e) { /* gate offline: fluxo normal */ }\n' +
  '      const myTurnSeq = (this._turnSeqByUser.get(userId) || 0) + 1;',
  'v16.77-gate-reply');

console.log('\n[OK] v16.77 completo: pergunta direta + resposta consumida pelo kernel');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[TESTE] msg "oi" p/ Luna -> bloqueio -> chega a pergunta -> responda "sim" -> confirmacao -> "oi" de novo -> resposta normal');
console.log('[ROLLBACK] restore backups .bak-simnao-* + recolocar session-gate.cjs do backup .bak-gate-* (ou regravar v1) + pm2 restart luna-kernel');
