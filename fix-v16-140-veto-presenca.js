const fs = require("fs");
const { execSync } = require("child_process");
const FILE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\kimi-bridge.cjs";
let src = fs.readFileSync(FILE, "utf8");
if (src.includes("v16.140")) { console.log("[OK] v16.140 JA aplicado"); process.exit(0); }
const OLD = "          if (/isgen\\s*:\\s*false\\s*(done\\s*:\\s*\\w+\\s*)?$/i.test(_t.trim())) return false;";
if (src.split(OLD).length - 1 !== 1) { console.error("[FAIL] anchor veto nao unica"); process.exit(1); }
const NEW = "          if (_t.indexOf('isgen:false') !== -1) return false; // v16.140: veto por PRESENCA — isgen pode vir no meio da msg (modelo escreve prosa depois)";
src = src.replace(OLD, NEW);
const BAK = FILE + ".bak-v16140-" + Date.now();
fs.copyFileSync(FILE, BAK);
fs.writeFileSync(FILE, src);
try { execSync("node --check \"" + FILE + "\"", { stdio: "pipe" }); console.log("[OK] v16.140 veto por presenca + sintaxe validada"); }
catch (e) { fs.copyFileSync(BAK, FILE); console.error("[FAIL] sintaxe quebrou — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
