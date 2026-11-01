const fs = require("fs");
const { execSync } = require("child_process");
const FILE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\session-gate.cjs";
let src = fs.readFileSync(FILE, "utf8");
if (src.includes("v16.133")) { console.log("[OK] v16.133 JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
let patches = 0;

const A_OLD = "function isApproved(sessionId) { return load().approved.has(String(sessionId)); }";
const A_NEW = "// v16.133: 'sim' do owner abre janela de confiança (6h padrao, env LUNA_GATE_TRUST_HOURS);"
  + NL + "// 'sim sempre' aprova tudo permanentemente. Aba nova nao repete a pergunta."
  + NL + "function isApproved(sessionId) { const s = load(); return s.approved.has(String(sessionId)) || !!s.approveAll || (Number(s.trustUntil || 0) > Date.now()); }";
if (src.split(A_OLD).length - 1 === 1) { src = src.replace(A_OLD, A_NEW); patches++; } else { console.error("[FAIL] A"); process.exit(1); }

const B_OLD = ["      else {",
  "        (raw.approved || []).forEach(id => _state.approved.add(String(id)));",
  "        (raw.denied || []).forEach(id => _state.denied.add(String(id)));",
  "      }"].join(NL);
const B_NEW = ["      else {",
  "        (raw.approved || []).forEach(id => _state.approved.add(String(id)));",
  "        (raw.denied || []).forEach(id => _state.denied.add(String(id)));",
  "        _state.trustUntil = Number(raw.trustUntil || 0); // v16.133",
  "        _state.approveAll = !!raw.approveAll; // v16.133",
  "      }"].join(NL);
if (src.split(B_OLD).length - 1 === 1) { src = src.replace(B_OLD, B_NEW); patches++; } else { console.error("[FAIL] B"); process.exit(1); }

const C_OLD = "    fs.writeFileSync(FILE, JSON.stringify({ approved: [...s.approved], denied: [...s.denied] }, null, 2));";
const C_NEW = "    fs.writeFileSync(FILE, JSON.stringify({ approved: [...s.approved], denied: [...s.denied], trustUntil: s.trustUntil || 0, approveAll: !!s.approveAll }, null, 2)); // v16.133";
if (src.split(C_OLD).length - 1 === 1) { src = src.replace(C_OLD, C_NEW); patches++; } else { console.error("[FAIL] C"); process.exit(1); }

const D_OLD = ["function approve(sessionId) {",
  "  const s = load();",
  "  s.approved.add(String(sessionId)); s.denied.delete(String(sessionId)); save();"].join(NL);
const D_NEW = ["function approve(sessionId) {",
  "  const s = load();",
  "  s.approved.add(String(sessionId)); s.denied.delete(String(sessionId));",
  "  s.trustUntil = Date.now() + Number(process.env.LUNA_GATE_TRUST_HOURS || 6) * 3600 * 1000; // v16.133: sim = 6h de paz",
  "  save();"].join(NL);
if (src.split(D_OLD).length - 1 === 1) { src = src.replace(D_OLD, D_NEW); patches++; } else { console.error("[FAIL] D"); process.exit(1); }

const E_OLD = ["  if (/^(sim|s|yes|y|ok|pode|autoriza|autorizar|aceito)$/.test(msg)) acao = 'aprovada';",
  "  else if (/^(nao|n|no|nope|negativo|nunca)$/.test(msg)) acao = 'negada';",
  "  if (!acao) return { handled: false };",
  "  const sessionId = _pending.keys().next().value;",
  "  _pending.delete(sessionId);",
  "  if (acao === 'aprovada') approve(sessionId); else deny(sessionId);",
  "  return { handled: true, acao: acao, sessionId: sessionId };"].join(NL);
const E_NEW = ["  let sempre = false; // v16.133",
  "  const msim = msg.match(/^(sim|s|yes|y|ok|pode|autoriza|autorizar|aceito)( sempre)?$/);",
  "  if (msim) { acao = 'aprovada'; sempre = !!msim[2]; }",
  "  else if (/^(nao|n|no|nope|negativo|nunca)$/.test(msg)) acao = 'negada';",
  "  if (!acao) return { handled: false };",
  "  const todos = [..._pending.keys()]; // v16.133: aprova TODAS as pendentes, nao so a primeira",
  "  _pending.clear();",
  "  if (acao === 'aprovada') {",
  "    todos.forEach(id => approve(id));",
  "    if (sempre) { const st = load(); st.approveAll = true; save(); sendOwner('[Luna-GATE] SIM SEMPRE registrado — GATE em confiança total.'); }",
  "  } else {",
  "    todos.forEach(id => deny(id));",
  "  }",
  "  return { handled: true, acao: acao, sessionId: todos[0] || null };"].join(NL);
if (src.split(E_OLD).length - 1 === 1) { src = src.replace(E_OLD, E_NEW); patches++; } else { console.error("[FAIL] E"); process.exit(1); }

const BAK = FILE + ".bak-v16133-" + Date.now();
fs.copyFileSync(FILE, BAK);
fs.writeFileSync(FILE, src);
try { execSync("node --check \"" + FILE + "\"", { stdio: "pipe" }); console.log("[OK] v16.133 aplicado (" + patches + " patches) + sintaxe validada"); }
catch (e) { fs.copyFileSync(BAK, FILE); console.error("[FAIL] sintaxe quebrou — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
