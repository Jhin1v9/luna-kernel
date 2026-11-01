const fs = require("fs");
const { execSync } = require("child_process");
const NL = String.fromCharCode(10);

// ===== FIX A — luna-soul.cjs:5427: perna de feedback endurecida =====
const SOUL = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
let soul = fs.readFileSync(SOUL, "utf8");
if (soul.includes("v16.138")) { console.log("[OK] Fix A JA aplicado"); }
else {
  const A_OLD = "            h._sendToSession(sid, { type: 'tool_result', result: text, text: text, source: 'luna-soul-feedback', id: 'tr-' + Date.now() + '-' + (++global.__lunaResultCounter || (global.__lunaResultCounter = 1)) });";
  if (soul.split(A_OLD).length - 1 !== 1) { console.error("[FAIL] anchor 5427 nao unica"); process.exit(1); }
  const A_NEW = [
    "            // v16.138: perna de feedback endurecida — era falha muda; agora log + erro visivel",
    "            try {",
    "              const _fid = 'tr-' + Date.now() + '-' + (++global.__lunaResultCounter || (global.__lunaResultCounter = 1));",
    "              console.log('[LUNA-SOUL] v16.138: tool_result -> sessao ' + sid + ' (' + String(text).length + ' chars, ' + _fid + ')');",
    "              const _r = h._sendToSession(sid, { type: 'tool_result', result: text, text: text, source: 'luna-soul-feedback', id: _fid });",
    "              if (_r && typeof _r.catch === 'function') { _r.catch(function (e) { console.error('[LUNA-SOUL] v16.138: tool_result FALHOU sessao=' + sid + ' — ' + (e && e.message ? e.message : e)); }); }",
    "            } catch (e) {",
    "              console.error('[LUNA-SOUL] v16.138: tool_result throw sessao=' + sid + ' — ' + (e && e.message ? e.message : e));",
    "            }"
  ].join(NL);
  soul = soul.replace(A_OLD, A_NEW);
  const BAKa = SOUL + ".bak-v16138-" + Date.now();
  fs.copyFileSync(SOUL, BAKa);
  fs.writeFileSync(SOUL, soul);
  try { execSync("node --check \"" + SOUL + "\"", { stdio: "pipe" }); console.log("[OK] Fix A: perna de feedback com log + catch"); }
  catch (e) { fs.copyFileSync(BAKa, SOUL); console.error("[FAIL] soul sintaxe — restaurado"); process.exit(1); }
}

// ===== FIX B — handler.ts: strip isgen/done antes do INSERT outbound =====
const HANDLER = "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\apps\\orchestrator\\src\\agent\\handler.ts";
let h = fs.readFileSync(HANDLER, "utf8");
if (h.includes("v16.138")) { console.log("[OK] Fix B JA aplicado"); }
else {
  const B_OLD = "        decision.answerText,";
  if (h.split(B_OLD).length - 1 !== 1) { console.error("[FAIL] anchor INSERT nao unica"); process.exit(1); }
  const B_NEW = "        String(decision.answerText || '').split('\\n').filter(function (l) { return !/^\\s*(isgen|done)\\s*:/i.test(l); }).join('\\n').trim(), // v16.138: protocolo nunca vai pro Zap";
  h = h.replace(B_OLD, B_NEW);
  const BAKb = HANDLER + ".bak-v16138-" + Date.now();
  fs.copyFileSync(HANDLER, BAKb);
  fs.writeFileSync(HANDLER, h);
  console.log("[OK] Fix B: strip de isgen/done no outbound (TS sem node-check, anchor exato)");
}

// ===== EXTRA: bloco do relay pra Fix C (deteccao de tool na rota conversa) =====
const H2 = fs.readFileSync(SOUL, "utf8");
const NLh = H2.indexOf("\r\n") !== -1 ? "\r\n" : NL;
const lines = H2.split(NLh);
const idx = lines.findIndex(function (l) { return l.includes("LUNA-RELAY"); });
if (idx >= 0) {
  console.log("--- BLOCO RELAY (cole aqui pra Fix C) ---");
  console.log(lines.slice(Math.max(0, idx - 25), idx + 5).join(NLh));
}
console.log("[NEXT] rm -rf tsx cache && pm2 restart luna-kernel && pm2 restart luna-orchestrator");
