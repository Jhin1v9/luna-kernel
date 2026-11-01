const fs = require("fs");
const { execSync } = require("child_process");
const SOUL = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
let src = fs.readFileSync(SOUL, "utf8");
if (src.includes("v16.139: caminho normal tambem devolve")) { console.log("[OK] JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
const ANCHOR = '          console.log(`[LUNA] All ${domActionPromises.length} background action(s) completed.`);';
if (src.split(ANCHOR).length - 1 !== 1) { console.error("[FAIL] anchor drain nao unico"); process.exit(1); }
const BLOCK = [
  ANCHOR,
  "          // v16.139: caminho NORMAL tambem devolve resultado pra Kimi.",
  "          // Antes so cancel/crash injetavam — turno normal morria com o resultado",
  "          // so no frontend. Agora: injeta pela extensao (rota unica v14.4) + log.",
  "          if (domActionResults.length > 0) {",
  "            let _out = '';",
  "            for (const _dar of domActionResults) { _out += this._formatToolFeedbackBlock(_dar); }",
  "            const _tools = domActionResults.map(d => d.tool).join(', ');",
  "            const _ok = domActionResults.filter(d => d.result && d.result.success).length;",
  "            const _prompt = buildToolResultPrompt({ toolsUsed: _tools, successCount: String(_ok), totalCount: String(domActionResults.length), outputText: _out });",
  "            const _inj = this._sendToolResultViaExtension(_prompt);",
  "            console.log('[LUNA-SOUL] v16.139: caminho normal — ' + _inj + ' resultado(s) injetado(s) pra Kimi via extensao | tools: ' + _tools + ' (' + _ok + '/' + domActionResults.length + ' ok)');",
  "          }"
].join(NL);
src = src.replace(ANCHOR, BLOCK);
const BAK = SOUL + ".bak-v16139-" + Date.now();
fs.copyFileSync(SOUL, BAK);
fs.writeFileSync(SOUL, src);
try { execSync("node --check \"" + SOUL + "\"", { stdio: "pipe" }); console.log("[OK] v16.139: caminho normal devolve resultado pra Kimi + sintaxe validada"); }
catch (e) { fs.copyFileSync(BAK, SOUL); console.error("[FAIL] sintaxe quebrou — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
