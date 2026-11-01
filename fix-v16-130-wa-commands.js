const fs = require("fs");
const { execSync } = require("child_process");
const DIR = "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\apps\\orchestrator\\src\\agent";
const CMD_FILE = DIR + "\\wa-commands.ts";
const HANDLER = DIR + "\\handler.ts";

// 1) Registry de comandos (arquivo novo)
const TS = [
  "// v16.130 — comandos diretos WhatsApp (decreto owner 30/10)",
  "// Bypass total de LLM: /status /queue /clearpendings /diag executam nativo.",
  "// Resposta etiquetada '⚡' e segue pelo pipeline normal de outbound.",
  "import { execSync } from 'child_process';",
  "",
  "export interface WaCommandCtx {",
  "  db: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };",
  "  log: { info: (obj: unknown, msg: string) => void };",
  "}",
  "",
  "function fmtUptime(ms: number): string {",
  "  if (!ms || ms < 0) return '0s';",
  "  const s = Math.floor(ms / 1000);",
  "  const h = Math.floor(s / 3600);",
  "  const m = Math.floor((s % 3600) / 60);",
  "  if (h > 0) return h + 'h' + (m ? m + 'm' : '');",
  "  if (m > 0) return m + 'm' + (s % 60 ? (s % 60) + 's' : '');",
  "  return s + 's';",
  "}",
  "",
  "async function cmdStatus(): Promise<string> {",
  "  try {",
  "    const out = execSync('pm2 jlist', { encoding: 'utf8', timeout: 15000 });",
  "    const list = JSON.parse(out);",
  "    const lines = (list as any[]).map((p: any) => {",
  "      const st = p.pm2_env?.status ?? '?';",
  "      const up = fmtUptime(Date.now() - (p.pm2_env?.pm_uptime || 0));",
  "      const rst = p.pm2_env?.restart_time ?? 0;",
  "      const mark = st === 'online' ? '🟢' : '🔴';",
  "      return mark + ' ' + p.name + ': ' + st + ' (' + up + ', ↺' + rst + ')';",
  "    });",
  "    return '⚡ /status — pm2 direto (sem LLM)' + String.fromCharCode(10) + lines.join(String.fromCharCode(10));",
  "  } catch (e: any) {",
  "    return '⚡ /status falhou: ' + String(e?.message || e).slice(0, 120);",
  "  }",
  "}",
  "",
  "async function cmdQueue(ctx: WaCommandCtx): Promise<string> {",
  "  try {",
  "    const r = await ctx.db.query(\"SELECT count(*)::int AS n FROM messages WHERE direction='outbound' AND send_state <> 'delivered'\", []);",
  "    const n = (r.rows[0] as any)?.n ?? 0;",
  "    return '⚡ /queue — outbound pendentes: ' + n + String.fromCharCode(10) + (n > 20 ? '⚠️ acima de 20 — rode /clearpendings' : '✅ fila saudável');",
  "  } catch (e: any) {",
  "    return '⚡ /queue falhou: ' + String(e?.message || e).slice(0, 120);",
  "  }",
  "}",
  "",
  "async function cmdClearPendings(ctx: WaCommandCtx): Promise<string> {",
  "  try {",
  "    const r = await ctx.db.query(\"DELETE FROM messages WHERE direction='outbound' AND send_state <> 'delivered' RETURNING id\", []);",
  "    return '⚡ /clearpendings — zumbis apagados: ' + r.rows.length + String.fromCharCode(10) + (r.rows.length > 0 ? '✅ loop de re-injeção interrompido' : '✅ fila já estava limpa');",
  "  } catch (e: any) {",
  "    return '⚡ /clearpendings falhou: ' + String(e?.message || e).slice(0, 120);",
  "  }",
  "}",
  "",
  "async function cmdDiag(ctx: WaCommandCtx): Promise<string> {",
  "  try {",
  "    let health = '❌ sem resposta';",
  "    try {",
  "      const res = await fetch('http://127.0.0.1:3458/health', { signal: AbortSignal.timeout(5000) } as any);",
  "      const j: any = await res.json();",
  "      health = '✅ ' + j.status + ' (' + j.service + ')';",
  "    } catch { /* health fica ❌ */ }",
  "    const q = await cmdQueue(ctx);",
  "    return '⚡ /diag' + String.fromCharCode(10) + '• kernel 3458: ' + health + String.fromCharCode(10) + '• ' + q.split(String.fromCharCode(10))[0];",
  "  } catch (e: any) {",
  "    return '⚡ /diag falhou: ' + String(e?.message || e).slice(0, 120);",
  "  }",
  "}",
  "",
  "const COMMANDS: Record<string, (ctx: WaCommandCtx) => Promise<string>> = {",
  "  status: cmdStatus,",
  "  queue: cmdQueue,",
  "  clearpendings: cmdClearPendings,",
  "  diag: cmdDiag,",
  "};",
  "",
  "export async function runWaCommand(text: string, ctx: WaCommandCtx): Promise<string | null> {",
  "  const m = String(text || '').trim().match(/^\\/([a-zA-Z]+)\\s*$/);",
  "  if (!m) return null;",
  "  const name = (m[1] || '').toLowerCase();",
  "  ctx.log.info({ command: name }, 'v16.130: comando direto WhatsApp — bypass LLM');",
  "  const cmd = COMMANDS[name];",
  "  if (!cmd) return '⚡ comando desconhecido: /' + name + String.fromCharCode(10) + 'Disponíveis: ' + Object.keys(COMMANDS).map((c) => '/' + c).join(' ');",
  "  return await cmd(ctx);",
  "}",
].join(String.fromCharCode(10));
fs.writeFileSync(CMD_FILE, TS);
console.log("[OK] wa-commands.ts criado");

// 2) Intercept no handler (NL detectado do arquivo — CRLF-safe)
let src = fs.readFileSync(HANDLER, "utf8");
if (src.includes("v16.130")) { console.log("[OK] handler JA interceptado"); }
else {
  const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
  const ANCHOR = [
    "      const answerText = await askKernelWorkKernel(originTag + '\\n' + batchText, conversationId, log, imageBase64); // v16.108-foto",
    "      decision = {",
    "        output: { type: 'ANSWER' as const },",
    "        answerText,",
    "        toolRounds: 0,",
    "        turn: {},",
    "      } as unknown as FastDecision;"
  ].join(NL);
  const REPLACEMENT = [
    "      // v16.130: comandos diretos WhatsApp — bypass total de LLM (decreto owner 30/10).",
    "      // Se a msg for /comando: executa nativo e pula o kernel. O INSERT outbound",
    "      // abaixo segue IDENTICO — a resposta chega pelo mesmo pipeline de envio.",
    "      const { runWaCommand } = await import('./wa-commands');",
    "      const _cmdOut = await runWaCommand(String(text || ''), { db, log });",
    "      if (_cmdOut !== null) {",
    "        decision = {",
    "          output: { type: 'ANSWER' as const },",
    "          answerText: _cmdOut,",
    "          toolRounds: 0,",
    "          turn: {},",
    "        } as unknown as FastDecision;",
    "      } else {",
    "      const answerText = await askKernelWorkKernel(originTag + '\\n' + batchText, conversationId, log, imageBase64); // v16.108-foto",
    "      decision = {",
    "        output: { type: 'ANSWER' as const },",
    "        answerText,",
    "        toolRounds: 0,",
    "        turn: {},",
    "      } as unknown as FastDecision;",
    "      }"
  ].join(NL);
  const n = src.split(ANCHOR).length - 1;
  if (n !== 1) { console.error("[FAIL] anchor handler: " + n + " ocorrencias"); process.exit(1); }
  src = src.replace(ANCHOR, REPLACEMENT);
  const BAK = HANDLER + ".bak-v16130-" + Date.now();
  fs.copyFileSync(HANDLER, BAK);
  fs.writeFileSync(HANDLER, src);
  console.log("[OK] handler interceptado (bypass LLM ancorado)");
}
console.log("[NEXT] rm -rf tsx cache && pm2 restart luna-orchestrator");
