const fs = require("fs");
const CFG = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\config\\luna-prompt-config.json";
const raw = fs.readFileSync(CFG, "utf8");
const cfg = JSON.parse(raw);
if (cfg.toolResultPrompt && cfg.toolResultPrompt.includes("v16.149")) {
  console.log("[OK] v16.149 JA aplicado");
  process.exit(0);
}
const NL = String.fromCharCode(10);
const CLEAN = [
  "RESULTADO DA TOOL — use isto para a PROXIMA acao (v16.149: formato texto puro,",
  "SEM envelope JSON — o envelope antigo quebrava as aspas do resultado e o modelo",
  "reciclava params corrompidos):",
  "- tool: {{toolsUsed}}",
  "- status: {{successCount}}/{{totalCount}}",
  "- resultado:",
  "{{outputText}}",
  "",
  "Proximo passo:",
  "- Tarefa CONCLUIDA? Responda ao usuario + isgen:false / done:true.",
  "- Precisa de mais dados? Proxima tool + isgen:false / done:false.",
  "- Erro? Leia o erro, corrija os params e tente de novo — nunca finja.",
  "- NAO sabe qual tool usar? {\"tool\":\"listTools\",\"params\":{}} primeiro."
].join(NL);
const BAK = CFG + ".bak-v16149-" + Date.now();
fs.copyFileSync(CFG, BAK);
cfg.toolResultPrompt = CLEAN;
fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2));
// valida que o JSON ainda parseia
JSON.parse(fs.readFileSync(CFG, "utf8"));
console.log("[OK] v16.149: toolResultPrompt do config substituido por texto puro (backup: " + BAK.split("\\").pop() + ")");
console.log("[NEXT] pm2 restart luna-kernel");
