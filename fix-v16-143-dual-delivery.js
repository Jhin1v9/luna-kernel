const fs = require("fs");
const { execSync } = require("child_process");
const SOUL = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
let src = fs.readFileSync(SOUL, "utf8");
if (src.includes("v16.143-dual-delivery")) { console.log("[OK] JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
const ANCHOR = [
  "      // v16.78-lite LUZ: marca no log qual caminho respondeu (so loga, nao muda nada)",
  "      if (isPureChat) {",
  "        console.log('[LUNA-RELAY] caminho=CONVERSA | chars=' + String(fullResponse || '').length + ' | session=' + sessionId);",
  "      }"
].join(NL);
if (src.split(ANCHOR).length - 1 !== 1) { console.error("[FAIL] anchor relay"); process.exit(1); }
const BLOCK = [
  ANCHOR,
  "",
  "      // v16.143-dual-delivery (decreto owner 01/11): prosa VAI pro Zap MESMO com",
  "      // tools no turno. Stripa os JSONs de tool do texto, relaya o resto e deixa",
  "      // as execucoes async (v16.137) devolverem os resultados pro Kimi em paralelo.",
  "      // Nao é OU conversa OU tool — é AMBOS.",
  "      if (_inlineCount > 0 && fullResponse) {",
  "        let _clean = String(fullResponse);",
  "        try {",
  "          for (const _o of extractBalancedJsonObjects(_clean)) {",
  "            if (/:\"tool\"\\s*:/.test(_o) || /\"tool\"\\s*:/.test(_o)) { _clean = _clean.split(_o).join('[tool executada — resultado a caminho]'); }",
  "          }",
  "          _clean = _clean.split('\\n').filter(function (l) { return !/^\\s*(isgen|done)\\s*:/i.test(l); }).join('\\n').trim();",
  "        } catch (e) {}",
  "        if (_clean && _clean.replace(/\\[tool executada[^\\]]*\\]/g, '').trim()) {",
  "          console.log('[LUNA-RELAY] caminho=CONVERSA+TOOL | chars=' + _clean.length + ' | tools=' + _inlineCount + ' | session=' + sessionId);",
  "          yield { type: 'done', result: { success: true, mode: 'CHAT', response: _clean, sessionId }, sessionId };",
  "          return;",
  "        }",
  "      }"
].join(NL);
src = src.replace(ANCHOR, BLOCK);
const BAK = SOUL + ".bak-v16143-" + Date.now();
fs.copyFileSync(SOUL, BAK);
fs.writeFileSync(SOUL, src);
try { execSync("node --check \"" + SOUL + "\"", { stdio: "pipe" }); console.log("[OK] v16.143: dual delivery (prosa + tool no mesmo turno) + sintaxe validada"); }
catch (e) { fs.copyFileSync(BAK, SOUL); console.error("[FAIL] sintaxe — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
