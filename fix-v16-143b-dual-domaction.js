const fs = require("fs");
const { execSync } = require("child_process");
const SOUL = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
let src = fs.readFileSync(SOUL, "utf8");
if (src.includes("v16.143b")) { console.log("[OK] JA aplicado"); process.exit(0); }
const OLD = "      if (_inlineCount > 0 && fullResponse) {";
if (src.split(OLD).length - 1 !== 1) { console.error("[FAIL] anchor 143"); process.exit(1); }
const NEW = "      // v16.143b: dual delivery TAMBEM em turnos domAction (feedback deles ja e acoplado)\n      if ((_inlineCount > 0 || domActionResults.length > 0) && fullResponse) {";
src = src.replace(OLD, NEW);
const BAK = SOUL + ".bak-v16143b-" + Date.now();
fs.copyFileSync(SOUL, BAK);
fs.writeFileSync(SOUL, src);
try { execSync("node --check \"" + SOUL + "\"", { stdio: "pipe" }); console.log("[OK] v16.143b: prosa chega no Zap em turnos tool (inline E domAction)"); }
catch (e) { fs.copyFileSync(BAK, SOUL); console.error("[FAIL] sintaxe — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
