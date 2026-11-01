const fs = require("fs");
const FILE = "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\apps\\worker\\src\\jobs\\classify.ts";
const NL = String.fromCharCode(10);
let src = fs.readFileSync(FILE, "utf8");
if (src.includes("v16.121")) { console.log("[OK] v16.121 JA aplicado"); process.exit(0); }

const A_OLD = [
  "    'Você é a Luna classificando uma conversa de atendimento ENCERRADA da Nexo Digital.',",
  "    `Cliente: ${clientName}.`,",
  "    'Responda APENAS o JSON da classificação, sem texto fora.',",
  "    'REGRAS DURAS (v16.16): PROIBIDO usar whatsappSendMessage ou qualquer envio — a classificação NUNCA vai pro WhatsApp (read-only). Leia ao vivo com dashboardGetWhatsAppHistory — a tool DEVE ser seguida das linhas isgen:false e done:false. Quando TODAS as leituras terminarem e o JSON da classificação estiver pronto: output = APENAS o JSON + linha done:true. done:true NUNCA antes do JSON final.',"
].join(NL);
const A_NEW = [
  "    // v16.121: one-shot puro — sem persona, sem tool ao vivo, sem isgen/done (parser extrai JSON solto)",
  "    'Classifique a conversa de atendimento ENCERRADA abaixo (Nexo Digital).',",
  "    `Cliente: ${clientName}.`,",
  "    'Responda APENAS o JSON da classificação — sem texto fora, sem code block, sem explicação.',"
].join(NL);
if (src.split(A_OLD).length - 1 !== 1) { console.error("[FAIL] anchor A"); process.exit(1); }
src = src.replace(A_OLD, A_NEW);

const B_OLD = "    'Contexto (leia ao vivo pela tool; amostra minima abaixo):',";
const B_NEW = "    'Transcrição (ordem cronológica, últimas mensagens):',";
if (src.split(B_OLD).length - 1 !== 1) { console.error("[FAIL] anchor B"); process.exit(1); }
src = src.replace(B_OLD, B_NEW);

const C_OLD = [
  "    // v16.11-fix (owner 20/10): o modelo LE o chat ao vivo via",
  "    // dashboardGetWhatsAppHistory e classifica pelo que leu. A amostra",
  "    // (ultimas 8, ordem cronologica) e so cinto-e-suspensorio.",
  "    const recentSample = msgs.rows.slice().reverse()",
  "      .map((m) => `${m.author_name ?? (m.direction === 'inbound' ? 'cliente' : 'Luna')}: ${m.body}`)",
  "      .join('\\n');",
  "    const transcript = 'INSTRUCAO: antes de classificar, LEIA as mensagens recentes deste chat ao vivo usando a tool dashboardGetWhatsAppHistory (parametro chat = o nome desta conversa). Classifique com base no que voce LEU. Amostra minima das ultimas 8 mensagens (use so se a tool falhar):\\n' + recentSample;"
].join(NL);
const C_NEW = [
  "    // v16.121: classificacao direta na amostra — leitura ao vivo removida",
  "    // (causava sessao contaminada pelo protocolo work + redelivery do prompt em loop)",
  "    const transcript = msgs.rows.slice().reverse()",
  "      .map((m) => `${m.author_name ?? (m.direction === 'inbound' ? 'cliente' : 'Luna')}: ${m.body}`)",
  "      .join('\\n');"
].join(NL);
if (src.split(C_OLD).length - 1 !== 1) { console.error("[FAIL] anchor C"); process.exit(1); }
src = src.replace(C_OLD, C_NEW);

fs.writeFileSync(FILE, src);
console.log("[OK] v16.121 aplicado — classifier one-shot");
console.log("[NEXT] rm -rf tsx cache && pm2 restart luna-worker");
