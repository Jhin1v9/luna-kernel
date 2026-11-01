// v16.77-gate-sim-nao (owner 28/10): GATE v2 — pergunta "sim ou nao" vai
// DIRETO pro WhatsApp do owner; a resposta e consumida PELO KERNEL na entrada
// da soul (nunca chega ao modelo). Lazy match: minusculas, sem acento, trim.
// Negada = persistida: sessao negada nunca mais recebe ping.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, 'data', 'approved-tool-sessions.json');
const EFFECT_TOOLS = ['whatsappSendMessage', 'sendAudio'];
const PENDING_TTL = 30 * 60 * 1000;
let _state = null;
const _pending = new Map();

function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ');
}

function load() {
  if (_state) return _state;
  _state = { approved: new Set(), denied: new Set() };
  try {
    if (fs.existsSync(FILE)) {
      const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
      if (Array.isArray(raw)) raw.forEach(id => _state.approved.add(String(id))); // migracao v16.76
      else {
        (raw.approved || []).forEach(id => _state.approved.add(String(id)));
        (raw.denied || []).forEach(id => _state.denied.add(String(id)));
        _state.trustUntil = Number(raw.trustUntil || 0); // v16.133
        _state.approveAll = !!raw.approveAll; // v16.133
      }
    }
  } catch (e) { console.log('[LUNA-GATE] load falhou: ' + e.message); }
  return _state;
}
function save() {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const s = load();
    fs.writeFileSync(FILE, JSON.stringify({ approved: [...s.approved], denied: [...s.denied], trustUntil: s.trustUntil || 0, approveAll: !!s.approveAll }, null, 2)); // v16.133
  } catch (e) { console.log('[LUNA-GATE] save falhou: ' + e.message); }
}
function isEffectTool(tool) { return EFFECT_TOOLS.includes(tool); }
// v16.133: 'sim' do owner abre janela de confiança (6h padrao, env LUNA_GATE_TRUST_HOURS);
// 'sim sempre' aprova tudo permanentemente. Aba nova nao repete a pergunta.
function isApproved(sessionId) { const s = load(); return s.approved.has(String(sessionId)) || !!s.approveAll || (Number(s.trustUntil || 0) > Date.now()); }
function isDenied(sessionId) { return load().denied.has(String(sessionId)); }
function ownerChat() { return process.env.LUNA_OWNER_CHAT || null; }

function sendOwner(text) {
  const oc = ownerChat();
  if (!oc) { console.log('[LUNA-GATE] LUNA_OWNER_CHAT nao configurado — pulado: ' + text); return; }
  try {
    const wt = require('./whatsapp-tools.cjs');
    Promise.resolve(wt.whatsappSendMessage({ to: oc, message: text }))
      .catch(e => console.log('[LUNA-GATE] send falhou: ' + e.message));
  } catch (e) { console.log('[LUNA-GATE] send erro: ' + e.message); }
}

function askOwner(sessionId, tool) {
  if (isDenied(sessionId)) { console.log('[LUNA-GATE] ' + sessionId + ' negada antes — recusado sem ping'); return; }
  const p = _pending.get(sessionId);
  if (p && (Date.now() - p.at) < PENDING_TTL) return; // pergunta ja na mesa
  _pending.set(sessionId, { tool: tool, at: Date.now() });
  sendOwner('[Luna-GATE] Aba ' + sessionId + ' pediu pra executar ' + tool + ' (nao autorizada).\nAutorizar essa aba? Responda: sim ou nao');
}

function approve(sessionId) {
  const s = load();
  s.approved.add(String(sessionId)); s.denied.delete(String(sessionId));
  s.trustUntil = Date.now() + Number(process.env.LUNA_GATE_TRUST_HOURS || 6) * 3600 * 1000; // v16.133: sim = 6h de paz
  save();
  sendOwner('[Luna-GATE] Aprovada ✅ — aba ' + sessionId + ' agora pode executar tools de efeito.');
}

function deny(sessionId) {
  const s = load();
  s.denied.add(String(sessionId)); s.approved.delete(String(sessionId)); save();
  sendOwner('[Luna-GATE] Negada ❌ — aba ' + sessionId + ' bloqueada de vez (sem novos pings).');
}

// Intercepta a resposta do owner na entrada da soul. input = texto bruto
// (com cabecalho [chat: X | autor: Y]). {handled:true} = consumiu, pare tudo.
function handleOwnerReply(input) {
  if (_pending.size === 0) return { handled: false };
  const oc = ownerChat();
  if (!oc) return { handled: false };
  const m = String(input || '').match(/\[chat: ([^|\]]+)\|/);
  const fromChat = norm(m ? m[1] : '');
  if (fromChat !== norm(oc)) return { handled: false };
  const idx = String(input).indexOf(']:');
  const msg = norm(idx >= 0 ? String(input).slice(idx + 2) : input);
  let acao = null;
  let sempre = false; // v16.133
  const msim = msg.match(/^(sim|s|yes|y|ok|pode|autoriza|autorizar|aceito)( sempre)?$/);
  if (msim) { acao = 'aprovada'; sempre = !!msim[2]; }
  else if (/^(nao|n|no|nope|negativo|nunca)$/.test(msg)) acao = 'negada';
  if (!acao) return { handled: false };
  const todos = [..._pending.keys()]; // v16.133: aprova TODAS as pendentes, nao so a primeira
  _pending.clear();
  if (acao === 'aprovada') {
    todos.forEach(id => approve(id));
    if (sempre) { const st = load(); st.approveAll = true; save(); sendOwner('[Luna-GATE] SIM SEMPRE registrado — GATE em confiança total.'); }
  } else {
    todos.forEach(id => deny(id));
  }
  return { handled: true, acao: acao, sessionId: todos[0] || null };
}

async function approveToolSession(params = {}) {
  const sid = params.sessionId || params.id;
  if (!sid) return { success: false, error: 'approveToolSession: informe sessionId' };
  approve(sid);
  console.log('[LUNA-GATE] sessao aprovada (tool): ' + sid);
  return { success: true, aprovada: sid };
}

module.exports = { isEffectTool, isApproved, isDenied, askOwner, handleOwnerReply, approveToolSession, sessionGateTools: { approveToolSession } };
