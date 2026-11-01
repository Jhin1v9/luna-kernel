#!/usr/bin/env node
/* v16.111 — FOTO VIA CLIPBOARD (owner 30/10). kimi-bridge.cjs
 * Decreto owner: "clica em copiar e cola, tão fácil". O setInputFiles
 * (v16.109/110) falhava silencioso. Nova rota pra IMAGENS: temp file ->
 * powershell Set-Clipboard -Path (Ctrl+C) -> pasteClipboardImage (v16.75,
 * mecanismo PROVADO no printScreen — Ctrl+V no composer). Outros arquivos
 * (pdf/html) seguem pelo setInputFiles. Substitui o bloco v16.109/110. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, "Documents", "luna-kernel", "packages", "kernel", "kimi-bridge.cjs");
if (!fs.existsSync(F)) { console.error("[FAIL] nao achado: " + F); process.exit(1); }
const raw = fs.readFileSync(F, "utf8");
const CRLF = raw.includes("\r\n");
let src = CRLF ? raw.replace(/\r\n/g, "\n") : raw;
if (src.includes("v16.111-clipboard")) { console.log("[OK] ja aplicado — idempotente"); process.exit(0); }
const NL = String.fromCharCode(10);
const Q = String.fromCharCode(39);
const M_START = "        // v16.109-img + v16.110-anexo-total (owner 30/10): QUALQUER arquivo";
const M_END = "        options.files = options.files.filter(f => !f._injected);";
const iStart = src.indexOf(M_START);
const iEnd = src.indexOf(M_END);
if (iStart < 0 || iEnd < 0 || iEnd <= iStart) { console.error("[FAIL] bloco v16.109/110 nao localizado — NADA escrito"); process.exit(1); }

const BLOCK = [
"        // v16.111-clipboard (owner 30/10): IMAGEM viaja por CLIPBOARD de",
"        // verdade (Ctrl+C/Ctrl+V — decreto owner). Rota: temp file ->",
"        // Set-Clipboard -Path -> pasteClipboardImage (v16.75, provado no",
"        // printScreen). setInputFiles falhava silencioso e foi rebaixado",
"        // pra nao-imagens (pdf/html continuam por ele).",
"        for (const file of options.files) {",
"          if (file._injected) continue;",
"          if (file.data && file.data.includes(" + Q + "base64" + Q + ")) {",
"            try {",
"              const _b64 = file.data.replace(/^data:.*?;base64,/, " + Q + Q + ");",
"              const _os = require(" + Q + "os" + Q + ");",
"              const _path2 = require(" + Q + "path" + Q + ");",
"              const _fs2 = require(" + Q + "fs" + Q + ");",
"              const _cp = require(" + Q + "child_process" + Q + ");",
"              const _isImg = !!(file.type && String(file.type).startsWith(" + Q + "image/" + Q + "));",
"              const _safe = String(file.name || " + Q + "anexo" + Q + ").replace(/[^\w.-]/g, " + Q + "_" + Q + ");",
"              const _tmp = _path2.join(_os.tmpdir(), " + Q + "luna-file-" + Q + " + Date.now() + " + Q + "-" + Q + " + _safe);",
"              _fs2.writeFileSync(_tmp, Buffer.from(_b64, " + Q + "base64" + Q + "));",
"              if (_isImg && typeof this.pasteClipboardImage === " + Q + "function" + Q + ") {",
"                const _cmd = 'Set-Clipboard -Path ' + String.fromCharCode(34) + _tmp + String.fromCharCode(34);",
"                await new Promise((res, rej) => _cp.exec(" + Q + "powershell -NoProfile -Command " + Q + " + _cmd, (e) => e ? rej(e) : res()));",
"                await page.waitForTimeout(600);",
"                await this.pasteClipboardImage();",
"                await page.waitForTimeout(2000);",
"                log.info(" + Q + "[sendMessageStream] v16.111: imagem COLADA via clipboard: " + Q + " + _safe);",
"              } else {",
"                const _fi = page.locator(" + Q + "input[type=\"file\"]" + Q + ").first();",
"                await _fi.setInputFiles(_tmp);",
"                await page.waitForTimeout(2500);",
"                log.info(" + Q + "[sendMessageStream] v16.111: arquivo anexado (setInputFiles): " + Q + " + _safe);",
"              }",
"              file._injected = true;",
"              setTimeout(() => { try { _fs2.unlinkSync(_tmp); } catch (e) {} }, 60000);",
"            } catch (e) {",
"              log.error(" + Q + "[sendMessageStream] v16.111: falha ao anexar: " + Q + " + (e && e.message ? e.message : e));",
"            }",
"          }",
"        }"
].join(NL);

src = src.slice(0, iStart) + BLOCK + src.slice(iEnd);
if (!src.includes("v16.111-clipboard")) { console.error("[FAIL] insert falhou"); process.exit(1); }
try { new vm.Script(src, { filename: "kimi-bridge-spliced.cjs" }); } catch (e) { console.error("[FAIL] sintaxe: " + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, "\r\n") : src;
const bak = F + ".bak-clipboard-" + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log("[OK] v16.111 foto via clipboard instalado (backup " + bak + ")");
console.log("[NEXT] pm2 restart luna-kernel && sleep 12");
console.log("[VALIDA] ANTES: New chat na aba do trabalho (mata o stall) -> manda a foto -> log v16.111 imagem COLADA -> ela descreve");
console.log("[ROLLBACK] cp \"" + bak + "\" \"" + F + "\" && pm2 restart luna-kernel");
