#!/usr/bin/env node
/* v16.108 — FOTO-INBOUND VIA files (owner 30/10). orchestrator handler.ts
 * O orchestrator JA le a imagem inbound (imageBase64, handler.ts:485-494)
 * mas NUNCA enviava pro kernel — morria na praia. A rota /api/chat do kernel
 * JA aceita `files` com data-url (mesmo formato do message.txt v5.3).
 * Fix: askKernelWorkKernel ganha param imageBase64 e manda no POST.
 * 3 cortes cirurgicos. Validacao: tsx no restart do orchestrator. */
const fs = require("fs"), path = require("path");
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, "Documents", "Luna cto", "luna-agent", "apps", "orchestrator", "src", "agent", "handler.ts");
if (!fs.existsSync(F)) { console.error("[FAIL] nao achado: " + F); process.exit(1); }
const raw = fs.readFileSync(F, "utf8");
const CRLF = raw.includes("\r\n");
let src = CRLF ? raw.replace(/\r\n/g, "\n") : raw;
if (src.includes("v16.108-foto")) { console.log("[OK] ja aplicado — idempotente"); process.exit(0); }
const NL = String.fromCharCode(10);
let done = 0;

// 1) assinatura: acrescenta imageBase64 (ancora: linha do log + fechamento)
const A1 = "  log: { info: (obj: unknown, msg: string) => void; warn: (obj: unknown, msg: string) => void }," + NL + "): Promise<string> {";
if (src.split(A1).length - 1 !== 1) { console.error("[FAIL] A1 assinatura nao unica — NADA escrito"); process.exit(1); }
src = src.replace(A1, "  log: { info: (obj: unknown, msg: string) => void; warn: (obj: unknown, msg: string) => void }," + NL + "  imageBase64?: string, // v16.108-foto" + NL + "): Promise<string> {");
done++;
console.log("[OK] 1/3 assinatura: imageBase64 adicionado");

// 2) call site (linha 608): passa o imageBase64
const A2 = "const answerText = await askKernelWorkKernel(originTag + '\\n' + batchText, conversationId, log);";
if (src.split(A2).length - 1 !== 1) { console.error("[FAIL] A2 call site nao unico — NADA escrito"); process.exit(1); }
src = src.replace(A2, "const answerText = await askKernelWorkKernel(originTag + '\\n' + batchText, conversationId, log, imageBase64); // v16.108-foto");
done++;
console.log("[OK] 2/3 call site: imageBase64 passado");

// 3) POST body: files com a imagem (a rota /api/chat ja aceita data-url)
const A3 = "      mode: process.env.LUNA_WORK_MODE || 'instant',";
if (src.split(A3).length - 1 !== 1) { console.error("[FAIL] A3 body nao unico — NADA escrito"); process.exit(1); }
src = src.replace(A3, A3 + NL + "      // v16.108-foto: imagem do WhatsApp viaja no files (data-url, formato" + NL + "      // que /api/chat ja entende — mesmo mecanismo do message.txt v5.3)" + NL + "      ...(imageBase64 ? { files: [{ name: 'foto-whatsapp.jpg', type: 'image/jpeg', size: Math.floor((imageBase64.length * 3) / 4), data: 'data:image/jpeg;base64,' + imageBase64 }] } : {}),");
done++;
console.log("[OK] 3/3 POST body: files com a imagem");

if (done !== 3 || !src.includes("v16.108-foto")) { console.error("[FAIL] incompleto — NADA escrito"); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, "\r\n") : src;
const bak = F + ".bak-foto-" + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log("[OK] v16.108 foto-inbound instalado (backup " + bak + ")");
console.log("[NEXT] rm -rf \"C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\node_modules\\.cache\" \"$TEMP/tsx\" 2>/dev/null; pm2 restart luna-orchestrator; sleep 15");
console.log("[VALIDA] mande uma FOTO pra Luna no privado -> a imagem chega no chat dela (Kimi multimodal) junto com o texto");
console.log("[ROLLBACK] cp \"" + bak + "\" \"" + F + "\" + limpar tsx + pm2 restart luna-orchestrator");
