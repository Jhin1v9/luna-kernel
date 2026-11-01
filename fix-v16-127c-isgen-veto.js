const fs = require("fs");
const { execSync } = require("child_process");
const FILE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\kimi-bridge.cjs";
let src = fs.readFileSync(FILE, "utf8");
if (src.includes("v16.127c")) { console.log("[OK] v16.127c JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
const ANCHOR = [
  "  async _hasActiveLoadingIndicators(page) {",
  "    try {",
  "      return await page.evaluate(() => {",
  "        // 1. Spinners / loading dots"
].join(NL);
const REPLACEMENT = [
  "  async _hasActiveLoadingIndicators(page) {",
  "    try {",
  "      return await page.evaluate(() => {",
  "        // v16.127c — decreto isgen (owner 30/10): isgen:false no FIM do ultimo",
  "        // segmento assistant = geracao ENCERRADA. Aposenta spinner/cursor residual.",
  "        // A UI ja sabe que acabou (botoes, share); o kernel obedecia ao DOM errado.",
  "        try {",
  "          const _segs = Array.from(document.querySelectorAll('.segment-container'));",
  "          const _last = _segs.length ? _segs[_segs.length - 1] : null;",
  "          const _t = _last ? String(_last.innerText || '') : '';",
  "          if (/isgen\\s*:\\s*false\\s*(done\\s*:\\s*\\w+\\s*)?$/i.test(_t.trim())) return false;",
  "        } catch (e) { /* segue com os indicadores */ }",
  "",
  "        // 1. Spinners / loading dots"
].join(NL);
const n = src.split(ANCHOR).length - 1;
if (n !== 1) { console.error("[FAIL] anchor: " + n + " ocorrencias"); process.exit(1); }
src = src.replace(ANCHOR, REPLACEMENT);
const BAK = FILE + ".bak-v16127c-" + Date.now();
fs.copyFileSync(FILE, BAK);
fs.writeFileSync(FILE, src);
try { execSync("node --check \"" + FILE + "\"", { stdio: "pipe" }); console.log("[OK] v16.127c veto isgen aplicado + sintaxe validada"); }
catch (e) { fs.copyFileSync(BAK, FILE); console.error("[FAIL] sintaxe quebrou — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
