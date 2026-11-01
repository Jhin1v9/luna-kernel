#!/usr/bin/env node
/* v16.76 — GATE DE SESSAO: tools de EFEITO (whatsappSendMessage, sendAudio)
 * so executam de sessao APROVADA. Qualquer aba Kimi imita o protocolo e
 * mandava msg pro WhatsApp sem gate — fim do vazamento na raiz.
 * Cadastros: session-gate.cjs (novo) + gate no extension-handler +
 * spread no luna-tools.cjs + case no switch da soul. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const KDIR = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel');
const GATE = path.join(KDIR, 'session-gate.cjs');
const HAND = path.join(KDIR, 'luna-extension-handler.cjs');
const TOOLS = path.join(KDIR, 'luna-tools.cjs');
const SOUL = path.join(KDIR, 'luna-soul.cjs');
const bak = [];
function backup(f) { const b = f + '.bak-gate-' + Date.now(); fs.copyFileSync(f, b); bak.push([f, b]); return b; }
function patchFile(f, anchor, insert, expected) {
  let src = fs.readFileSync(f, 'utf8');
  const count = src.split(anchor).length - 1;
  if (count !== 1) { console.error('[FAIL] anchor com ' + count + ' ocorrencias em ' + path.basename(f) + ' — NADA escrito'); process.exit(1); }
  src = src.replace(anchor, insert);
  try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe quebrada em ' + path.basename(f) + ' — NADA escrito: ' + e.message); process.exit(1); }
  backup(f); fs.writeFileSync(f, src);
  console.log('[OK] ' + path.basename(f) + ' patchado');
}

// ── 1) modulo novo: session-gate.cjs ──
if (fs.existsSync(GATE) && fs.readFileSync(GATE, 'utf8').includes('v16.76-session-gate')) {
  console.log('[OK] session-gate.cjs ja existe — idempotente');
} else {
  const gateMod = `// v16.76-session-gate (owner 28/10): gate de capacidade por sessao.
// Tools de EFEITO so executam de sessao aprovada (persistida em JSON —
// sobrevive restart; sessionId e estavel entre restarts do kernel, so
// muda em reload da extensao). Aprovacao via tool approveToolSession
// (nao-e-efeito: executa de qualquer sessao). Ping ao owner 1x/10min
// por sessao, so se LUNA_OWNER_CHAT estiver no .env do kernel.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, 'data', 'approved-tool-sessions.json');
const EFFECT_TOOLS = ['whatsappSendMessage', 'sendAudio'];
let _approved = null;
const _notifyMap = new Map();

function load() {
  if (_approved) return _approved;
  _approved = new Set();
  try {
    if (fs.existsSync(FILE)) JSON.parse(fs.readFileSync(FILE, 'utf8')).forEach(id => _approved.add(String(id)));
  } catch (e) { console.log('[LUNA-GATE] load falhou: ' + e.message); }
  return _approved;
}
function save() {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify([...load()], null, 2));
  } catch (e) { console.log('[LUNA-GATE] save falhou: ' + e.message); }
}
function isEffectTool(tool) { return EFFECT_TOOLS.includes(tool); }
function isApproved(sessionId) { return load().has(String(sessionId)); }
function approvedList() { return [...load()]; }

function notifyOwnerOnce(sessionId, tool) {
  const now = Date.now();
  const last = _notifyMap.get(sessionId) || 0;
  if (now - last < 10 * 60 * 1000) return;
  _notifyMap.set(sessionId, now);
  const ownerChat = process.env.LUNA_OWNER_CHAT;
  if (!ownerChat) { console.log('[LUNA-GATE] LUNA_OWNER_CHAT nao configurado — ping pulado (log apenas)'); return; }
  try {
    const wt = require('./whatsapp-tools.cjs');
    const msg = '[Luna-GATE] Aba ' + sessionId + ' tentou ' + tool + ' SEM autorizacao (bloqueada).\\n' +
      'Pra liberar essa aba: approveToolSession {"sessionId":"' + sessionId + '"}\\n' +
      'Pra ignorar: nada — a aba segue bloqueada.';
    Promise.resolve(wt.whatsappSendMessage({ to: ownerChat, message: msg }))
      .catch(e => console.log('[LUNA-GATE] ping falhou: ' + e.message));
  } catch (e) { console.log('[LUNA-GATE] ping erro: ' + e.message); }
}

async function approveToolSession(params = {}) {
  const sid = params.sessionId || params.id;
  if (!sid) return { success: false, error: 'approveToolSession: informe sessionId (ex: {"sessionId":"ext-1793..."})' };
  load().add(String(sid)); save();
  console.log('[LUNA-GATE] sessao aprovada: ' + sid);
  return { success: true, aprovada: sid, total_aprovadas: load().size, lista: approvedList() };
}

module.exports = { isEffectTool, isApproved, notifyOwnerOnce, approveToolSession, approvedList, sessionGateTools: { approveToolSession } };
`;
  fs.writeFileSync(GATE, gateMod);
  try { new vm.Script(gateMod); } catch (e) { console.error('[FAIL] session-gate.cjs sintaxe: ' + e.message); process.exit(1); }
  console.log('[OK] session-gate.cjs criado');
}

// ── 2) gate na porta do extension-handler ──
{
  const anchor = '      this.processedToolCalls.set(toolKey, now);';
  const insert = anchor + '\n' +
    '\n' +
    '      // v16.76-session-gate: tools de EFEITO so de sessao aprovada.\n' +
    "      const _gate = require('./session-gate.cjs');\n" +
    '      if (_gate.isEffectTool(data.tool) && !_gate.isApproved(sessionId)) {\n' +
    '        _gate.notifyOwnerOnce(sessionId, data.tool);\n' +
    "        console.log('[LunaExt] v16.76 GATE: ' + data.tool + ' recusado — sessao ' + sessionId + ' nao autorizada');\n" +
    '        this.emit(\'tool_completed\', { sessionId, tool: data.tool, params: data.params, result: { success: false, error: \'sessao nao autorizada\' }, timestamp: Date.now() });\n' +
    '        this._sendToSession(sessionId, {\n' +
    "          type: 'tool_error',\n" +
    '          tool: data.tool,\n' +
    '          error: \'sessao nao autorizada a executar \' + data.tool + \'. Peca ao owner: approveToolSession {"sessionId":"\' + sessionId + \'"}\',\n' +
    '          timestamp: Date.now()\n' +
    '        });\n' +
    '        return;\n' +
    '      }';
  const src = fs.readFileSync(HAND, 'utf8');
  if (src.includes('v16.76-session-gate')) console.log('[OK] extension-handler ja tem o gate — idempotente');
  else patchFile(HAND, anchor, insert);
}

// ── 3) spread no luna-tools.cjs ──
{
  const anchor = '  ...callResponseTools,\n};';
  const insert = '  ...callResponseTools,\n' +
    '  // v16.76: aprovacao de sessao pro gate de tools de efeito — 2026-10-28\n' +
    "  ...require('./session-gate.cjs').sessionGateTools,\n};";
  const src = fs.readFileSync(TOOLS, 'utf8');
  if (src.includes('v16.76-session-gate')) console.log('[OK] luna-tools.cjs ja tem o spread — idempotente');
  else patchFile(TOOLS, anchor, insert);
}

// ── 4) case no switch principal da soul ──
{
  const anchor = "              case 'whatsappClearQueue': return lunaTools.whatsappClearQueue(p);";
  const insert = anchor + '\n' +
    '              // v16.76: aprovacao de sessao pro gate de tools de efeito\n' +
    "              case 'approveToolSession': return lunaTools.approveToolSession(p);";
  const src = fs.readFileSync(SOUL, 'utf8');
  if (src.includes("case 'approveToolSession'")) console.log('[OK] soul ja tem o case — idempotente');
  else patchFile(SOUL, anchor, insert);
}

console.log('\n[OK] v16.76 completo: gate + approveToolSession instalados');
console.log('[NEXT] echo LUNA_OWNER_CHAT=Abner >> ~/Documents/luna-kernel/packages/kernel/.env && pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] grep -a "v16.76 GATE" "$HOME/.pm2/logs/luna-kernel-out.log" | tail -3');
console.log('[IMPORTANTE] a 1a entrega da aba de trabalho sera BLOQUEADA de proposito — e o esperado.');
console.log('  Aprove uma vez: approveToolSession {"sessionId":"ext-..."} (id no log/ping) — libera pra sempre.');
console.log('[ROLLBACK] restore dos backups .bak-gate-* + del session-gate.cjs + pm2 restart luna-kernel');
