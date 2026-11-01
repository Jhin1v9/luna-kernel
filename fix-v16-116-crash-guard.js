const fs = require("fs");
const { execSync } = require("child_process");
const FILE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
const NL = String.fromCharCode(10);
const IND = "          ";
let src = fs.readFileSync(FILE, "utf8");
if (src.includes("v16.116: loopContext invalido antes do stream")) {
  console.log("[OK] v16.116 JA aplicado");
  process.exit(0);
}
const A = "const stream = this.kimiBridge.sendMessageStream(userId, loopContext.prompt, { mode, files: options.files, newChat: forceNewChat, isAutoContinue: safety > 1, skipSubmit: _skipSubmitOnce }, provider);";
if (src.split(A).length - 1 !== 1) {
  console.error("[FAIL] anchor nao unica");
  process.exit(1);
}
const GUARD = [
  "// v16.116: loopContext NUNCA undefined no stream — rebuild defensivo (crash-killer)",
  "if (!loopContext || typeof loopContext.prompt !== \"string\") {",
  "  console.error(\"[LUNA-SOUL] v16.116: loopContext invalido antes do stream — rebuild defensivo\");",
  "  loopContext = await this._buildContext(sessionId, loopInput || \"\", { ...options, isFirstMessage: false });",
  "  if (!loopContext || typeof loopContext.prompt !== \"string\") {",
  "    throw new Error(\"v16.116: loopContext invalido apos rebuild — erro honesto, sem morte silenciosa\");",
  "  }",
  "}"
].map(l => (l ? IND + l : l)).join(NL);
src = src.replace(A, GUARD + NL + IND + A);
const BAK = FILE + ".bak-crashguard-" + Date.now();
fs.copyFileSync(FILE, BAK);
fs.writeFileSync(FILE, src);
try {
  execSync("node --check \"" + FILE + "\"", { stdio: "pipe" });
  console.log("[OK] v16.116 instalado + sintaxe validada");
  console.log("[OK] backup: " + BAK);
} catch (e) {
  console.error("[FAIL] sintaxe quebrou — restaurando");
  fs.copyFileSync(BAK, FILE);
  process.exit(1);
}
