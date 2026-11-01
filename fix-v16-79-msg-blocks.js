#!/usr/bin/env node
/* v16.79 — PROTOCOLO DE BLOCOS DE MENSAGEM (owner 29/10).
 * handler.ts (luna-agent): o batch por autor passa a selecionar
 * created_at/author_name e cada msg vira um bloco com autor + hora real +
 * abertura/fechamento. Fim do texto derretido sem timestamp que fazia a
 * Luna atribuir fala errada. Zero mudanca no resto do fluxo.
 * Ancoras verbatim do sed 500-640. Validacao: contagem de ocorrencias ==
 * 1 + delta de chaves == 0 (licao v16.59b). */
const fs = require('fs'), path = require('path');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'Luna cto', 'luna-agent', 'apps', 'orchestrator', 'src', 'agent', 'handler.ts');

if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
let src = fs.readFileSync(F, 'utf8');
if (src.includes('v16.79-msg-blocks')) { console.log('[OK] v16.79 ja aplicado — idempotente'); process.exit(0); }

// ── A1: o SELECT que descartava o horario ──
const A1 = '`SELECT m.body FROM messages m';
const c1 = src.split(A1).length - 1;
if (c1 !== 1) { console.error('[FAIL] A1 com ' + c1 + ' ocorrencias (esperado 1) — NADA escrito'); process.exit(1); }
src = src.replace(A1, '`SELECT m.body, m.created_at, m.author_name FROM messages m');
console.log('[OK] A1: SELECT agora traz created_at + author_name');

// ── A2: o bloco do batch (msgs + join) -> blocos por mensagem ──
const A2 = "          const msgs = (pend.rows as Array<{ body?: string | null }>)\n" +
"            .map((r) => (r.body ?? '').trim()).filter(Boolean);\n" +
"          if (msgs.length > 1) {\n" +
"            batchText = '(varias mensagens seguidas do mesmo autor — responda a todas de uma vez, em 1 so msg)' + '\\n' + msgs.join('\\n');\n" +
"            log.info({ conversation_id: conversationId, author, folded: msgs.length }, 'work: batch por autor');\n" +
"          } else if (msgs.length === 1) {\n" +
"            batchText = msgs[0] || text;\n" +
"          }";

const c2 = src.split(A2).length - 1;
if (c2 !== 1) { console.error('[FAIL] A2 com ' + c2 + ' ocorrencias (esperado 1) — NADA escrito'); process.exit(1); }

const NEW2 = "          // v16.79-msg-blocks (owner 29/10): 1 bloco por msg — autor + hora\n" +
"          // real + abertura/fechamento. Fim do texto derretido sem timestamp.\n" +
"          const rows = (pend.rows as Array<{ body?: string | null; created_at?: string; author_name?: string | null }>)\n" +
"            .map((r) => ({\n" +
"              body: (r.body ?? '').trim(),\n" +
"              author: r.author_name || author || 'desconhecido',\n" +
"              hhmm: r.created_at\n" +
"                ? (() => { const d = new Date(r.created_at as string); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); })()\n" +
"                : '--:--',\n" +
"            }))\n" +
"            .filter((r) => r.body);\n" +
"          const fmtBlock = (r: { body: string; author: string; hhmm: string }) => {\n" +
"            const inner = r.body.split('\\n').map((l) => '| ' + l).join('\\n');\n" +
"            return '┌─ ' + r.author + ' · ' + r.hhmm + ' ──\\n' + inner + '\\n└─ fim';\n" +
"          };\n" +
"          if (rows.length > 1) {\n" +
"            batchText = '(varias mensagens seguidas do mesmo autor — responda a todas de uma vez, em 1 so msg)' + '\\n' + rows.map(fmtBlock).join('\\n');\n" +
"            log.info({ conversation_id: conversationId, author, folded: rows.length }, 'work: batch por autor');\n" +
"          } else if (rows.length === 1) {\n" +
"            batchText = fmtBlock(rows[0]);\n" +
"          }\n" +
"          const msgs = rows.map((r) => r.body);";

// validacao: delta de chaves tem que ser zero (net-zero, licao v16.59b)
const cnt = (s, ch) => s.split(ch).length - 1;
if (cnt(A2, '{') !== cnt(NEW2, '{') || cnt(A2, '}') !== cnt(NEW2, '}')) {
  console.error('[FAIL] delta de chaves != 0 — NADA escrito');
  process.exit(1);
}
src = src.replace(A2, NEW2);
console.log('[OK] A2: batch emite blocos por mensagem (autor + hora + fim)');

const bak = F + '.bak-msgblocks-' + Date.now();
fs.copyFileSync(F, bak);
fs.writeFileSync(F, src);

console.log('\n[OK] v16.79 completo (backup: ' + bak + ')');
console.log('[NEXT] rm -rf "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\node_modules\\.cache" "$TEMP/tsx" 2>/dev/null; pm2 restart luna-orchestrator; sleep 12');
console.log('[VALIDA] mande 2 msgs seguidas no grupo/privado -> a resposta da Luna deve tratar as duas; no log do orchestrator: "work: batch por autor" com folded=2');
console.log('[SWITCH A/B] se algo agir estranho: LUNA_WORK_BATCH=0 desliga o batch inteiro (volta msg unica)');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" + limpar tsx + pm2 restart luna-orchestrator');
