const fs = require("fs");
const { execSync } = require("child_process");
const SOUL = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
let src = fs.readFileSync(SOUL, "utf8");
if (src.includes("v16.142a-dedup-inline")) { console.log("[OK] JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
const ANCHOR = "        const _tool = _m[1];";
if (src.split(ANCHOR).length - 1 !== 1) { console.error("[FAIL] anchor _tool"); process.exit(1); }
const BLOCK = [
  "        const _tool = _m[1];",
  "        // v16.142a-dedup-inline: se o caminho domAction JA executou essa tool neste",
  "        // turno, o inline CEDE (era a mesma acao vista por dois olhos = resultado duplicado).",
  "        const _jaFoi = domActionResults.some(function (d) { return d && String(d.tool) === _tool; });",
  "        if (_jaFoi) { console.log('[LUNA-SOUL] v16.142a: tool inline \"' + _tool + '\" ja processada via domAction este turno — skip'); continue; }"
].join(NL);
src = src.replace(ANCHOR, BLOCK);
const BAK = SOUL + ".bak-v16142a-" + Date.now();
fs.copyFileSync(SOUL, BAK);
fs.writeFileSync(SOUL, src);
try { execSync("node --check \"" + SOUL + "\"", { stdio: "pipe" }); console.log("[OK] v16.142a: inline cede pro domAction + sintaxe validada"); }
catch (e) { fs.copyFileSync(BAK, SOUL); console.error("[FAIL] sintaxe — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
