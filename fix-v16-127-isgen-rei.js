const fs = require("fs");
const { execSync } = require("child_process");
const FILE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-extension-handler.cjs";
let src = fs.readFileSync(FILE, "utf8");
if (src.includes("v16.127")) { console.log("[OK] v16.127 JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);

const ANCHOR = [
  "        // v16.94-ext-watchdog: thinking congelado + response vazio + isStreaming",
  "        // por 45s = turno morto -> aposenta (mesmo contrato do v16.84, via ext).",
  "        if (data.isStreaming) {"
].join(NL);
const REPLACEMENT = [
  "        // v16.127: isgen:false = protocolo de encerramento — REI absoluto sobre heuristic de DOM.",
  "        // A UI ja mostrou a msg completa (botoes, share, isgen:false); o kernel estava cego.",
  "        if (data.isStreaming && (String(data.response || '').includes('isgen:false') || String(data.thinking || '').includes('isgen:false'))) {",
  "          console.log('[LunaExt] v16.127: isgen:false detectado no texto — stream ENCERRADO por decreto sessao=' + sessionId);",
  "          data.isStreaming = false;",
  "        }",
  "        // v16.94-ext-watchdog: thinking congelado + response vazio + isStreaming",
  "        // por 45s = turno morto -> aposenta (mesmo contrato do v16.84, via ext).",
  "        // v16.127b: comparacao por tamanho+cabeca — cursor piscante alterava o ultimo char",
  "        // da string, zerava o cronometro invisivel e o watchdog nunca disparava.",
  "        if (data.isStreaming) {"
].join(NL);

const n1 = src.split(ANCHOR).length - 1;
if (n1 < 1) { console.error("[FAIL] anchor watchdog nao encontrado"); process.exit(1); }
src = src.split(ANCHOR).join(REPLACEMENT);
console.log("[OK] decreto isgen inserido em " + n1 + " ocorrencia(s)");

const COND_OLD = "if (_et && !_er && _et === _ep.think) {";
const COND_NEW = "if (_et && !_er && _et.length === _ep.think.length && _et.slice(0, 60) === _ep.think.slice(0, 60)) {";
const n2 = src.split(COND_OLD).length - 1;
if (n2 < 1) { console.error("[FAIL] condicao nao encontrada"); process.exit(1); }
src = src.split(COND_OLD).join(COND_NEW);
console.log("[OK] watchdog anti-cursor em " + n2 + " ocorrencia(s)");

const BAK = FILE + ".bak-v16127-" + Date.now();
fs.copyFileSync(FILE, BAK);
fs.writeFileSync(FILE, src);
try { execSync("node --check \"" + FILE + "\"", { stdio: "pipe" }); console.log("[OK] v16.127 aplicado + sintaxe validada"); }
catch (e) { fs.copyFileSync(BAK, FILE); console.error("[FAIL] sintaxe quebrou — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
