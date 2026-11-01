const fs = require("fs");
const { execSync } = require("child_process");
const SOUL = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
let src = fs.readFileSync(SOUL, "utf8");
if (src.includes("v16.142-lote")) { console.log("[OK] JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
let patches = 0;

// A) meu bloco v16.139: header + metadata por resultado
const A1 = "            let _out = '';";
const A1n = "            let _out = `📦 FILA: ${domActionResults.length} resultado(s) — todos neste unico prompt (v16.142-lote)\n`;";
if (src.split(A1).length - 1 === 1) { src = src.replace(A1, A1n); patches++; } else { console.error("[FAIL] A1"); process.exit(1); }

const A2 = "            for (const _dar of domActionResults) { _out += this._formatToolFeedbackBlock(_dar); }";
const A2n = "            for (const _dar of domActionResults) { _out += `\n▸ id=${_dar.toolInstanceId || 'n/d'} | ${_dar.tool} | params=${JSON.stringify(_dar.params || (_dar.action && _dar.action.params) || {})}\n` + this._formatToolFeedbackBlock(_dar); } // v16.142-lote";
if (src.split(A2).length - 1 === 1) { src = src.replace(A2, A2n); patches++; } else { console.error("[FAIL] A2"); process.exit(1); }

// B) cancel + crash paths: header (2 ocorrencias de let outputText = '')
const B1 = "let outputText = '';";
const nB1 = src.split(B1).length - 1;
if (nB1 === 2) {
  src = src.split(B1).join("let outputText = `📦 FILA: ${domActionResults.length} resultado(s) — todos neste unico prompt (v16.142-lote)\n`;");
  patches += 2;
} else { console.error("[FAIL] B1 ocorre " + nB1 + "x"); process.exit(1); }

// C) linha do loop nos 2 caminhos (mesmo texto, 2x)
const B2 = "              outputText += this._formatToolFeedbackBlock(dar);";
const nB2 = src.split(B2).length - 1;
if (nB2 === 2) {
  src = src.split(B2).join("              outputText += `\n▸ id=${dar.toolInstanceId || 'n/d'} | ${dar.tool} | params=${JSON.stringify(dar.params || (dar.action && dar.action.params) || {})}\n` + this._formatToolFeedbackBlock(dar); // v16.142-lote");
  patches += 2;
} else { console.error("[FAIL] B2 ocorre " + nB2 + "x"); process.exit(1); }

const BAK = SOUL + ".bak-v16142-" + Date.now();
fs.copyFileSync(SOUL, BAK);
fs.writeFileSync(SOUL, src);
try { execSync("node --check \"" + SOUL + "\"", { stdio: "pipe" }); console.log("[OK] v16.142-lote: " + patches + " patches — fila enriquecida (id/params/todos num prompt)"); }
catch (e) { fs.copyFileSync(BAK, SOUL); console.error("[FAIL] sintaxe — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
