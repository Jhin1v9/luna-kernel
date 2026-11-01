#!/usr/bin/env node
/* v16.112 — ISGEN ABSOLUTO (owner 30/10). kimi-bridge.cjs
 * Decreto owner: "se o kernel consegue inserir e enviar, NAO existe geracao
 * acontecendo — o streaming ta OFF obviamente". KERNEL > UI, irmão do
 * REDE > UI (v14.7). Dois cortes:
 *   1) _fillContentEditable: ao escrever -> _kernelInjecting=true + _ngtDone
 *      (reseta o estado do poll na hora, sem esperar watchdog);
 *   2) _detectUiState: a forçada "isGenerating=true por indicadores" nao
 *      vale enquanto o kernel esta escrevendo.
 * Ancoras verbatim (grep 7639 + assinatura conhecida). CRLF normalizado. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, "Documents", "luna-kernel", "packages", "kernel", "kimi-bridge.cjs");
if (!fs.existsSync(F)) { console.error("[FAIL] nao achado: " + F); process.exit(1); }
const raw = fs.readFileSync(F, "utf8");
const CRLF = raw.includes("\r\n");
let src = CRLF ? raw.replace(/\r\n/g, "\n") : raw;
if (src.includes("v16.112-isgen-absoluto")) { console.log("[OK] ja aplicado — idempotente"); process.exit(0); }
const NL = String.fromCharCode(10);

// corte 2 primeiro (linha 7639): a forcada respeita o kernel escrevendo
const A1 = "      if (hasLoading && !result.isGenerating && !networkFinished) {";
if (src.split(A1).length - 1 !== 1) { console.error("[FAIL] A1 nao unico — NADA escrito"); process.exit(1); }
src = src.replace(A1, "      if (hasLoading && !result.isGenerating && !networkFinished && !this._kernelInjecting) { // v16.112-isgen-absoluto: kernel escrevendo = sem geracao");
console.log("[OK] 1/2 _detectUiState: forçada respeita _kernelInjecting");

// corte 1: _fillContentEditable marca a janela de escrita
const A2 = "  async _fillContentEditable(inputLocator, text) {";
if (src.split(A2).length - 1 !== 1) { console.error("[FAIL] A2 nao unico — NADA escrito"); process.exit(1); }
src = src.replace(A2, A2 + NL + "    // v16.112-isgen-absoluto (owner 30/10): kernel ESCREVENDO = verdade" + NL + "    // absoluta — nao existe geracao do modelo agora. Reseta o estado na hora." + NL + "    this._kernelInjecting = true;" + NL + "    this._ngtDone = true;" + NL + "    this._ngtStableSince = 0;" + NL + "    setTimeout(() => { this._kernelInjecting = false; }, 15000);");
console.log("[OK] 2/2 _fillContentEditable: janela de escrita marcada");

if (!src.includes("v16.112-isgen-absoluto")) { console.error("[FAIL] insert falhou"); process.exit(1); }
try { new vm.Script(src, { filename: "kimi-bridge-spliced.cjs" }); } catch (e) { console.error("[FAIL] sintaxe: " + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, "\r\n") : src;
const bak = F + ".bak-isgenabs-" + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log("[OK] v16.112 isgen absoluto instalado (backup " + bak + ")");
console.log("[NEXT] pm2 restart luna-kernel && sleep 12 && pm2 save");
console.log("[VALIDA] thinking=X congelado some na hora que o kernel injeta (sem os 45s do watchdog)");
console.log("[ROLLBACK] cp \"" + bak + "\" \"" + F + "\" && pm2 restart luna-kernel");
