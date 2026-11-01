const fs = require("fs");
const { execSync } = require("child_process");
const FILE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-tools.cjs";
let src = fs.readFileSync(FILE, "utf8");
if (src.includes("v16.117")) { console.log("[OK] v16.117 JA aplicado"); process.exit(0); }
const OLD = "FROM messages WHERE channel='whatsapp' AND (metadata->>'chat_id' ILIKE $1 OR sender ILIKE $1)";
const NEW = "FROM messages WHERE channel='whatsapp' AND (metadata->>'chat_id' ILIKE $1 OR sender ILIKE $1 OR author_name ILIKE $1) -- v16.117: busca por nome do autor";
if (src.split(OLD).length - 1 !== 1) { console.error("[FAIL] anchor nao unica"); process.exit(1); }
src = src.replace(OLD, NEW);
const BAK = FILE + ".bak-v16117-" + Date.now();
fs.copyFileSync(FILE, BAK);
fs.writeFileSync(FILE, src);
try { execSync("node --check \"" + FILE + "\"", { stdio: "pipe" }); console.log("[OK] v16.117 aplicado + sintaxe validada"); }
catch (e) { fs.copyFileSync(BAK, FILE); console.error("[FAIL] sintaxe quebrou — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
