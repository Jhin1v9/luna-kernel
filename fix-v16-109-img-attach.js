#!/usr/bin/env node
/* v16.109 — ANEXO REAL DE IMAGENS (owner 30/10). kimi-bridge.cjs
 * O injector de files (v6.1) so tratava .txt (base64 -> inline no prompt).
 * Imagens eram SILENCIOSAMENTE descartadas — por isso a foto do WhatsApp
 * nunca chegava na aba. Agora: image/* decodifica -> temp file ->
 * setInputFiles no input[type=file] do composer (mecanismo nativo do 📎) ->
 * chip da imagem renderiza e viaja com o texto.
 * Ancora: a linha do filter _injected (logo apos o loop .txt). CRLF ok. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, "Documents", "luna-kernel", "packages", "kernel", "kimi-bridge.cjs");
if (!fs.existsSync(F)) { console.error("[FAIL] nao achado: " + F); process.exit(1); }
const raw = fs.readFileSync(F, "utf8");
const CRLF = raw.includes("\r\n");
let src = CRLF ? raw.replace(/\r\n/g, "\n") : raw;
if (src.includes("v16.109-img")) { console.log("[OK] ja aplicado — idempotente"); process.exit(0); }
const NL = String.fromCharCode(10);
const A = "        options.files = options.files.filter(f => !f._injected);";
if (src.split(A).length - 1 !== 1) { console.error("[FAIL] anchor filter nao unico — NADA escrito"); process.exit(1); }

const Q = String.fromCharCode(39);
const INS = [
"        // v16.109-img (owner 30/10): imagens anexam de verdade — antes eram",
"        // silenciosamente descartadas (o injector so tratava .txt).",
"        for (const file of options.files) {",
"          if (file._injected) continue;",
"          if (file.type && String(file.type).startsWith(" + Q + "image/" + Q + ") && file.data && file.data.includes(" + Q + "base64" + Q + ")) {",
"            try {",
"              const _b64 = file.data.replace(/^data:.*?;base64,/, " + Q + Q + ");",
"              const _os = require(" + Q + "os" + Q + ");",
"              const _path2 = require(" + Q + "path" + Q + ");",
"              const _fs2 = require(" + Q + "fs" + Q + ");",
"              const _safe = String(file.name || " + Q + "imagem.png" + Q + ").replace(/[^\w.-]/g, " + Q + "_" + Q + ");",
"              const _tmp = _path2.join(_os.tmpdir(), " + Q + "luna-img-" + Q + " + Date.now() + " + Q + "-" + Q + " + _safe);",
"              _fs2.writeFileSync(_tmp, Buffer.from(_b64, " + Q + "base64" + Q + "));",
"              const _fi = page.locator(" + Q + "input[type=\"file\"]" + Q + ").first();",
"              await _fi.setInputFiles(_tmp);",
"              await page.waitForTimeout(2500); // chip da imagem renderiza",
"              file._injected = true;",
"              log.info(" + Q + "[sendMessageStream] v16.109: imagem anexada no composer: " + Q + " + _safe);",
"              setTimeout(() => { try { _fs2.unlinkSync(_tmp); } catch (e) {} }, 60000);",
"            } catch (e) {",
"              log.error(" + Q + "[sendMessageStream] v16.109: falha ao anexar imagem: " + Q + " + (e && e.message ? e.message : e));",
"            }",
"          }",
"        }"
].join(NL);

src = src.replace(A, INS + NL + A);
if (!src.includes("v16.109-img")) { console.error("[FAIL] insert falhou"); process.exit(1); }
try { new vm.Script(src, { filename: "kimi-bridge-spliced.cjs" }); } catch (e) { console.error("[FAIL] sintaxe: " + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, "\r\n") : src;
const bak = F + ".bak-imgattach-" + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log("[OK] v16.109 anexo de imagem instalado (backup " + bak + ")");
console.log("[NEXT] pm2 restart luna-kernel && sleep 12");
console.log("[VALIDA] mande a foto de novo -> chip de imagem aparece no composer da aba + ela descreve");
console.log("[ROLLBACK] cp \"" + bak + "\" \"" + F + "\" && pm2 restart luna-kernel");
