const fs = require("fs");
const { execSync } = require("child_process");
const BRIDGE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\kimi-bridge.cjs";
let src = fs.readFileSync(BRIDGE, "utf8");
if (src.includes("resetUserStreamState")) { console.log("[OK] fase 2 JA aplicada"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
const ANCHOR = "  /**" + NL + "   * v7.0: Enqueue a DOM event for a user." + NL + "   */" + NL + "  _enqueueDomEvent(userId, event) {";
if (src.split(ANCHOR).length - 1 !== 1) { console.error("[FAIL] anchor _enqueueDomEvent"); process.exit(1); }
const BLOCK = [
  "  /**",
  "   * v16.141 fase 2: New Turn Reset — zera estado de stream do turno anterior.",
  "   * (extensao ficava com isStreaming/thinking stale e travava o 2o turno na mesma aba)",
  "   */",
  "  async resetUserStreamState(userId) {",
  "    try {",
  "      await this._stopDomPoller(userId).catch(() => {});",
  "      const session = this.userSessions.get(userId);",
  "      if (session) { session.isStreaming = false; session.lastStreamState = null; }",
  "      this.domEventQueues.delete(userId);",
  "      console.log('[v16.141] resetUserStreamState: stream state zerado para ' + hashUserId(userId));",
  "    } catch (e) { console.warn('[v16.141] resetUserStreamState falhou: ' + e.message); }",
  "  }",
  "",
  ANCHOR
].join(NL);
src = src.replace(ANCHOR, BLOCK);
const BAK = BRIDGE + ".bak-v16141b-" + Date.now();
fs.copyFileSync(BRIDGE, BAK);
fs.writeFileSync(BRIDGE, src);
try { execSync("node --check \"" + BRIDGE + "\"", { stdio: "pipe" }); console.log("[OK] v16.141 fase 2: resetUserStreamState no bridge + sintaxe validada"); }
catch (e) { fs.copyFileSync(BAK, BRIDGE); console.error("[FAIL] sintaxe — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
