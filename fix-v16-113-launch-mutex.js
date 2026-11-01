#!/usr/bin/env node
/* v16.113 — MUTEX DE LAUNCH DO CHROME (owner 30/10).
 * kimi-bridge.cjs (site 1) + bridge-libs/chrome-launcher.cjs (site 2):
 * os DOIS tem spawn proprio e boot+recovery chamavam em corrida —
 * double-launch, lock de perfil, CDP disconnect, ciclo infinito.
 * Lock global com validade de 30s: quem chega segundo AGUARDA o primeiro
 * subir (probe da porta) em vez de lancar duplicata. Fim do ciclo.
 * Ancoras verbatim (logs "Starting" dos dois sites). CRLF normalizado. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const HOME = process.env.USERPROFILE || process.env.HOME;
const KDIR = path.join(HOME, "Documents", "luna-kernel", "packages", "kernel");
const F1 = path.join(KDIR, "kimi-bridge.cjs");
const F2 = path.join(KDIR, "bridge-libs", "chrome-launcher.cjs");
for (const f of [F1, F2]) {
  if (!fs.existsSync(f)) { console.error("[FAIL] nao achado: " + f); process.exit(1); }
}

// ---------- site 1: kimi-bridge ----------
{
  let src = fs.readFileSync(F1, "utf8");
  const CRLF = src.includes("\r\n");
  if (CRLF) src = src.replace(/\r\n/g, "\n");
  if (!src.includes("v16.113-launch-mutex")) {
    const A = '      log.info(`Starting ${chromePath} with Luna profile (synced from user): ${profileDir}`);';
    if (src.split(A).length - 1 !== 1) { console.error("[FAIL] A1 nao unico — NADA escrito"); process.exit(1); }
    const NL = String.fromCharCode(10);
    const INS = [
"      // v16.113-launch-mutex (owner 30/10): fim do double-launch. Lock global",
"      // com validade de 30s — quem chega segundo PULA (o primeiro ja esta",
"      // subindo o Chrome pro mesmo perfil; duplicata = lock de perfil =",
"      // CDP disconnect = o ciclo que reiniciava o kernel a tarde inteira).",
"      const _lk1 = (global.__lunaLaunchLock || 0);",
"      if (Date.now() - _lk1 < 30000) {",
"        log.info('[v16.113] launch de Chrome ja em andamento — duplicata pulada');",
"        return { running: true, started: false, skipped: true };",
"      }",
"      global.__lunaLaunchLock = Date.now();"
].join(NL);
    src = src.replace(A, INS + NL + A);
    if (!src.includes("v16.113-launch-mutex")) { console.error("[FAIL] insert site1 falhou"); process.exit(1); }
    try { new vm.Script(src, { filename: "kimi-bridge-spliced.cjs" }); } catch (e) { console.error("[FAIL] sintaxe site1: " + (e.stack || e.message)); process.exit(1); }
    const out = CRLF ? src.replace(/\n/g, "\r\n") : src;
    const bak = F1 + ".bak-launchmutex-" + Date.now();
    fs.copyFileSync(F1, bak); fs.writeFileSync(F1, out);
    console.log("[OK] site 1 (kimi-bridge): mutex instalado (backup " + bak + ")");
  } else {
    console.log("[OK] site 1 ja tinha o mutex — idempotente");
  }
}

// ---------- site 2: chrome-launcher ----------
{
  let src = fs.readFileSync(F2, "utf8");
  const CRLF = src.includes("\r\n");
  if (CRLF) src = src.replace(/\r\n/g, "\n");
  if (!src.includes("v16.113-launch-mutex")) {
    const A = "    this.logger.info(`Starting Chrome with persistent profile: ${profileDir}`);";
    if (src.split(A).length - 1 !== 1) { console.error("[FAIL] A2 nao unico — NADA escrito"); process.exit(1); }
    const NL = String.fromCharCode(10);
    const INS = [
"    // v16.113-launch-mutex (owner 30/10): segundo chamador AGUARDA o primeiro",
"    // subir (probe da porta ate 15s) em vez de lancar duplicata.",
"    const _lk2 = (global.__lunaLaunchLock || 0);",
"    if (Date.now() - _lk2 < 30000 && _lk2 > 0) {",
"      this.logger.info('[v16.113] launch em andamento — aguardando o existente subir');",
"      const _deadline = Date.now() + 15000;",
"      while (Date.now() < _deadline) {",
"        if (await this._probePort(startPort)) {",
"          return { pid: null, port: startPort, cdpUrl: this._makeCdpUrl(startPort), reused: true };",
"        }",
"        await new Promise(r => setTimeout(r, 1000));",
"      }",
"      this.logger.warn('[v16.113] espera esgotada — assumindo lock (stale) e lancando');",
"    }",
"    global.__lunaLaunchLock = Date.now();"
].join(NL);
    src = src.replace(A, INS + NL + A);
    if (!src.includes("v16.113-launch-mutex")) { console.error("[FAIL] insert site2 falhou"); process.exit(1); }
    try { new vm.Script(src, { filename: "chrome-launcher-spliced.cjs" }); } catch (e) { console.error("[FAIL] sintaxe site2: " + (e.stack || e.message)); process.exit(1); }
    const out = CRLF ? src.replace(/\n/g, "\r\n") : src;
    const bak = F2 + ".bak-launchmutex-" + Date.now();
    fs.copyFileSync(F2, bak); fs.writeFileSync(F2, out);
    console.log("[OK] site 2 (chrome-launcher): mutex instalado (backup " + bak + ")");
  } else {
    console.log("[OK] site 2 ja tinha o mutex — idempotente");
  }
}

console.log("[NEXT] pm2 restart luna-kernel && sleep 15 && pm2 save");
console.log("[VALIDA] boot/restart com Chrome subindo -> UMA linha 'Starting', sem duplicata, sem ciclo de disconnect");
console.log("[ROLLBACK] restore os dois backups .bak-launchmutex-* + pm2 restart luna-kernel");
