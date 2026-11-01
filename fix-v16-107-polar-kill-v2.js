#!/usr/bin/env node
/* v16.107 v2 — POLAR ESCALATION (owner 30/10). luna-server.js
 * Polar esperava 60s e morria com porta ocupada -> loop de restarts.
 * Agora: apos 20 tentativas (60s), taskkill no PID da porta; espera ate 33.
 * Substituicao cirurgica no bloco v16.83 (codigo meu, ancora conhecida). */
const fs = require("fs"), path = require("path"), vm = require("vm");
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, "Documents", "luna-kernel", "packages", "kernel", "luna-server.js");
if (!fs.existsSync(F)) { console.error("[FAIL] nao achado: " + F); process.exit(1); }
const raw = fs.readFileSync(F, "utf8");
const CRLF = raw.includes("\r\n");
let src = CRLF ? raw.replace(/\r\n/g, "\n") : raw;
if (src.includes("v16.107-polar-kill")) { console.log("[OK] ja aplicado — idempotente"); process.exit(0); }
if (!src.includes("v16.83 polar-a-porta")) { console.error("[FAIL] v16.83 nao encontrado"); process.exit(1); }
const NL = String.fromCharCode(10);

const A1 = "    const _polar = setInterval(() => {";
if (src.split(A1).length - 1 !== 1) { console.error("[FAIL] A1 nao unico"); process.exit(1); }
src = src.replace(A1, "    let _polarKilled = false; // v16.107" + NL + A1);

const A2 = [
"      if (_polarTries > 20) {",
"        clearInterval(_polar);",
"        console.error('[LUNA-LISTEN] v16.83: porta ocupada apos 60s — saida explicita.');",
"        process.exit(1);",
"      }"
].join(NL);
if (src.split(A2).length - 1 !== 1) { console.error("[FAIL] A2 nao unico"); process.exit(1); }

const Q = String.fromCharCode(39); // aspas simples p/ montar strings do target sem nesting
const NEW2 = [
"      // v16.107-polar-kill (owner 30/10): ocupante nao morreu sozinho —",
"      // decreto owner: resolve sozinho. taskkill na porta e espera mais.",
"      if (_polarTries === 20 && !_polarKilled) {",
"        _polarKilled = true;",
"        try {",
"          const cp = require(" + Q + "child_process" + Q + ");",
"          cp.exec(" + Q + "netstat -ano | findstr :" + Q + " + PORT + " + Q + " | findstr LISTENING" + Q + ", (e, out) => {",
"            const parts = String(out || " + Q + " " + Q + ").trim().split(" + Q + " " + Q + ");",
"            const pid = parts[parts.length - 1] || " + Q + Q + ";",
"            if (pid && !isNaN(Number(pid)) && Number(pid) > 0) {",
"              console.error(" + Q + "[LUNA-LISTEN] v16.107: ocupante teimoso — taskkill /PID " + Q + " + pid + " + Q + " /T /F" + Q + ");",
"              cp.exec(" + Q + "taskkill /PID " + Q + " + pid + " + Q + " /T /F" + Q + ", () => {});",
"            }",
"          });",
"        } catch (e) {}",
"      }",
"      if (_polarTries > 33) {",
"        clearInterval(_polar);",
"        console.error('[LUNA-LISTEN] v16.83+107: porta ocupada apos kill+100s — saida explicita.');",
"        process.exit(1);",
"      }"
].join(NL);
src = src.replace(A2, NEW2);

if (!src.includes("v16.107-polar-kill")) { console.error("[FAIL] insert falhou"); process.exit(1); }
try { new vm.Script(src, { filename: "luna-server-spliced.js" }); } catch (e) { console.error("[FAIL] sintaxe: " + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, "\r\n") : src;
const bak = F + ".bak-polarkill-" + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log("[OK] v16.107 polar-kill instalado (backup " + bak + ")");
console.log("[NEXT] pm2 restart luna-kernel && sleep 12 && pm2 save");
console.log("[ROLLBACK] cp \"" + bak + "\" \"" + F + "\" && pm2 restart luna-kernel");
