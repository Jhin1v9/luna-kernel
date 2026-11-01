const fs = require("fs");
const { execSync } = require("child_process");
const SOUL = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
let src = fs.readFileSync(SOUL, "utf8");
if (src.includes("v16.141")) { console.log("[OK] v16.141 JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
const ANCHOR = "    this._turnSeqByUser.set(userId, myTurnSeq);";
if (src.split(ANCHOR).length - 1 !== 1) { console.error("[FAIL] anchor turn-seq nao unica"); process.exit(1); }
const BLOCK = [
  ANCHOR,
  "    // v16.141 New Turn Reset (decreto owner 31/10): msg ingerida = turno novo = estado zerado.",
  "    // O estado de stream do turno anterior (extensao: isStreaming/thinking stale) travava o",
  "    // turno seguinte (thinking congelado, watchdog apostando, detectUiState forçando).",
  "    // Guarda do v12.0 intacta: resultados orfaos do turno velho sao descartados pelo turn-seq,",
  "    // nunca misturados no novo. Fase 2: implementar resetUserStreamState no bridge/extensao.",
  "    try {",
  "      const _b141 = this.kimiBridge;",
  "      if (_b141 && typeof _b141.stopUserStreams === 'function') { _b141.stopUserStreams(userId); }",
  "      if (_b141 && typeof _b141.resetUserStreamState === 'function') { _b141.resetUserStreamState(userId); }",
  "      const _h141 = (global.__lunaApp && global.__lunaApp.locals && global.__lunaApp.locals.extensionHandler) || null;",
  "      if (_h141 && typeof _h141.resetSessionState === 'function') { _h141.resetSessionState(userId); }",
  "      console.log('[LUNA-SOUL] v16.141: new-turn reset pedido para user ' + userId + ' (turn ' + myTurnSeq + ')');",
  "    } catch (e141) { console.warn('[LUNA-SOUL] v16.141: reset falhou (nao-fatal): ' + (e141 && e141.message ? e141.message : e141)); }"
].join(NL);
src = src.replace(ANCHOR, BLOCK);
const BAK = SOUL + ".bak-v16141-" + Date.now();
fs.copyFileSync(SOUL, BAK);
fs.writeFileSync(SOUL, src);
try { execSync("node --check \"" + SOUL + "\"", { stdio: "pipe" }); console.log("[OK] v16.141 fase 1: hook de reset no nascimento do turno"); }
catch (e) { fs.copyFileSync(BAK, SOUL); console.error("[FAIL] sintaxe quebrou — restaurado"); process.exit(1); }
console.log("[NEXT] grep fase 2 + pm2 restart luna-kernel");
