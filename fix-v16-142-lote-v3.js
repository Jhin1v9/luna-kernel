const fs = require("fs");
const { execSync } = require("child_process");
const SOUL = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
let src = fs.readFileSync(SOUL, "utf8");
if (src.includes("v16.142-lote")) { console.log("[OK] JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
let patches = 0;

const A1 = "for (const _dar of domActionResults) { _out += this._formatToolFeedbackBlock(_dar); }";
if (src.split(A1).length - 1 === 1) {
  src = src.replace(A1, "for (const _dar of domActionResults) { _out += '\\n▸ id=' + (_dar.toolInstanceId || 'n/d') + ' | ' + _dar.tool + ' | params=' + JSON.stringify(_dar.params || (_dar.action && _dar.action.params) || {}) + '\\n' + this._formatToolFeedbackBlock(_dar); } // v16.142-lote");
  patches++;
} else { console.error("[FAIL] A1: " + (src.split(A1).length - 1)); process.exit(1); }

const B1 = "let outputText = '';";
if (src.split(B1).length - 1 === 1) {
  src = src.replace(B1, "let outputText = '📦 FILA: ' + domActionResults.length + ' resultado(s) neste prompt (v16.142-lote)\\n\\n'; // v16.142-lote: header");
  patches++;
} else { console.error("[FAIL] B1: " + (src.split(B1).length - 1)); process.exit(1); }

const B2 = "outputText += this._formatToolFeedbackBlock(dar);";
const nB2 = src.split(B2).length - 1;
if (nB2 === 2) {
  src = src.split(B2).join("outputText += '\\n▸ id=' + (dar.toolInstanceId || 'n/d') + ' | ' + dar.tool + ' | params=' + JSON.stringify(dar.params || (dar.action && dar.action.params) || {}) + '\\n' + this._formatToolFeedbackBlock(dar); // v16.142-lote");
  patches++;
} else { console.error("[FAIL] B2: " + nB2); process.exit(1); }

const BAK = SOUL + ".bak-v16142v3-" + Date.now();
fs.copyFileSync(SOUL, BAK);
fs.writeFileSync(SOUL, src);
try { execSync("node --check \"" + SOUL + "\"", { stdio: "pipe" }); console.log("[OK] v16.142-lote v3: " + patches + " patches — fila enriquecida (id/params/header)"); }
catch (e) { fs.copyFileSync(BAK, SOUL); console.error("[FAIL] sintaxe — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
