#!/usr/bin/env node
/* v16.110 — ANEXO TOTAL (owner 30/10). kimi-bridge.cjs
 * Decreto owner: aceitar o que for — pdf, png, html, tudo. Generaliza o
 * v16.109 (que filtrava image/*): qualquer file nao-.txt com data base64
 * vai pro anexo real (setInputFiles no input do composer). .txt continua
 * inline (loop v6.1, que roda antes e marca _injected).
 * Idempotente e converte a versao estreita do v16.109 se existir. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, "Documents", "luna-kernel", "packages", "kernel", "kimi-bridge.cjs");
if (!fs.existsSync(F)) { console.error("[FAIL] nao achado: " + F); process.exit(1); }
const raw = fs.readFileSync(F, "utf8");
const CRLF = raw.includes("\r\n");
let src = CRLF ? raw.replace(/\r\n/g, "\n") : raw;
const NL = String.fromCharCode(10);
const Q = String.fromCharCode(39);

const NARROW = "if (file.type && String(file.type).startsWith(" + Q + "image/" + Q + ") && file.data && file.data.includes(" + Q + "base64" + Q + ")) {";
const BROAD  = "if (file.data && file.data.includes(" + Q + "base64" + Q + ")) { // v16.110: anexo total — pdf/png/html/tudo";

if (src.includes("v16.110-anexo-total")) {
  console.log("[OK] ja aplicado — idempotente"); process.exit(0);
}

if (src.includes("v16.109-img")) {
  // converte a condicao estreita em total
  if (src.split(NARROW).length - 1 !== 1) { console.error("[FAIL] condicao estreita nao unica — NADA escrito"); process.exit(1); }
  src = src.replace(NARROW, BROAD);
  // marca o bloco como total
  src = src.replace("        // v16.109-img (owner 30/10): imagens anexam de verdade — antes eram",
                    "        // v16.109-img + v16.110-anexo-total (owner 30/10): QUALQUER arquivo anexa de verdade");
  if (!src.includes("v16.110-anexo-total")) { console.error("[FAIL] marcador nao entrou"); process.exit(1); }
  try { new vm.Script(src, { filename: "kimi-bridge-spliced.cjs" }); } catch (e) { console.error("[FAIL] sintaxe: " + (e.stack || e.message)); process.exit(1); }
  const o1 = CRLF ? src.replace(/\n/g, "\r\n") : src;
  const b1 = F + ".bak-anexototal-" + Date.now();
  fs.copyFileSync(F, b1); fs.writeFileSync(F, o1);
  console.log("[OK] v16.109 estreito convertido em v16.110 ANEXO TOTAL (backup " + b1 + ")");
  console.log("[NEXT] pm2 restart luna-kernel && sleep 12");
  process.exit(0);
}

// v16.109 nem instalado: instala ja no formato total
const A = "        options.files = options.files.filter(f => !f._injected);";
if (src.split(A).length - 1 !== 1) { console.error("[FAIL] anchor filter nao unico — NADA escrito"); process.exit(1); }
const INS = [
"        // v16.109-img + v16.110-anexo-total (owner 30/10): QUALQUER arquivo",
"        // anexa de verdade (pdf/png/html/tudo) — antes so .txt ia (inline),",
"        // o resto era descartado silenciosamente.",
"        for (const file of options.files) {",
"          if (file._injected) continue;",
"          if (file.data && file.data.includes(" + Q + "base64" + Q + ")) {",
"            try {",
"              const _b64 = file.data.replace(/^data:.*?;base64,/, " + Q + Q + ");",
"              const _os = require(" + Q + "os" + Q + ");",
"              const _path2 = require(" + Q + "path" + Q + ");",
"              const _fs2 = require(" + Q + "fs" + Q + ");",
"              const _safe = String(file.name || " + Q + "anexo" + Q + ").replace(/[^\w.-]/g, " + Q + "_" + Q + ");",
"              const _tmp = _path2.join(_os.tmpdir(), " + Q + "luna-file-" + Q + " + Date.now() + " + Q + "-" + Q + " + _safe);",
"              _fs2.writeFileSync(_tmp, Buffer.from(_b64, " + Q + "base64" + Q + "));",
"              const _fi = page.locator(" + Q + "input[type=\"file\"]" + Q + ").first();",
"              await _fi.setInputFiles(_tmp);",
"              await page.waitForTimeout(2500); // chip do anexo renderiza",
"              file._injected = true;",
"              log.info(" + Q + "[sendMessageStream] v16.110: anexado no composer: " + Q + " + _safe);",
"              setTimeout(() => { try { _fs2.unlinkSync(_tmp); } catch (e) {} }, 60000);",
"            } catch (e) {",
"              log.error(" + Q + "[sendMessageStream] v16.110: falha ao anexar: " + Q + " + (e && e.message ? e.message : e));",
"            }",
"          }",
"        }"
].join(NL);
src = src.replace(A, INS + NL + A);
if (!src.includes("v16.110-anexo-total")) { console.error("[FAIL] insert falhou"); process.exit(1); }
try { new vm.Script(src, { filename: "kimi-bridge-spliced.cjs" }); } catch (e) { console.error("[FAIL] sintaxe: " + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, "\r\n") : src;
const bak = F + ".bak-anexototal-" + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log("[OK] v16.110 ANEXO TOTAL instalado (backup " + bak + ")");
console.log("[NEXT] pm2 restart luna-kernel && sleep 12");
