#!/usr/bin/env node
/* v16.100 — TOOL CARDS NO WHATSAPP (owner 30/10). luna-soul.cjs
 * F1: card bonito (nativo WA) de cada tool no privado do owner.
 * F2: status especifico — "executando" aparece so se a tool demorar (>8s);
 *     rapida recebe so o conclusao. Kernel-direct, notify_only: NAO entra no
 *     contexto dela, NAO disputa a fila do turno (igual tool card Luna Web).
 * Ancoras verbatim (grep -Fn): TOOL_STARTED 3078 + 3142, TOOL_FINISHED 5253,
 * metodos antes de _formatToolFeedbackBlock. CRLF normalizado. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.100-toolcard')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
const NL = String.fromCharCode(10);

const METHODS = [
"  // v16.100-toolcard (owner 30/10): notificacoes de atividade de tool no",
"  // WhatsApp do owner. Kernel-direct, notify_only — cards NAO entram no",
"  // contexto dela e NAO disputam a fila do turno (mesma natureza dos tool",
"  // cards do Luna Web: visibilidade pro owner, silencio pro modelo).",
"  _toolCardSend(text) {",
"    try {",
"      const oc = process.env.LUNA_OWNER_CHAT;",
"      if (!oc) return;",
"      const wt = require('./whatsapp-tools.cjs');",
"      Promise.resolve(wt.whatsappSendMessage({ to: oc, message: text })).catch(() => {});",
"    } catch (e) {}",
"  }",
"",
"  _toolCardStart(tool, params, instanceId) {",
"    try {",
"      if (tool === 'whatsappSendMessage') return; // sem eco",
"      const map = this._toolCards || (this._toolCards = new Map());",
"      map.set(instanceId, Date.now());",
"      setTimeout(() => {",
"        if (!map.has(instanceId)) return; // ja terminou — so o done",
"        const act = this._toolCardAction(tool, params);",
"        this._toolCardSend('⚙️ *executando*' + String.fromCharCode(10) + '▸ *tool:* ' + tool + (act ? String.fromCharCode(10) + '▸ *ação:* ' + act : '') + String.fromCharCode(10) + '⏳ rodando...');",
"      }, 8000);",
"    } catch (e) {}",
"  }",
"",
"  _toolCardFinish(tool, result, instanceId) {",
"    try {",
"      if (tool === 'whatsappSendMessage') return;",
"      const map = this._toolCards || new Map();",
"      const t0 = map.get(instanceId) || Date.now();",
"      map.delete(instanceId);",
"      const ms = Date.now() - t0;",
"      const ok = result && result.success !== false;",
"      if (ok) {",
"        let pv = '';",
"        try { pv = String((result && (result.stdout || result.result || result.message)) || '').replace(/\\s+/g, ' ').trim().slice(0, 120); } catch (e) {}",
"        this._toolCardSend('✅ *' + tool + '* — ' + (ms / 1000).toFixed(1) + 's' + (pv ? String.fromCharCode(10) + '▸ ' + pv : ''));",
"      } else {",
"        let err = '';",
"        try { err = String((result && (result.error || result.friendlyMessage)) || 'falha').replace(/\\s+/g, ' ').trim().slice(0, 150); } catch (e) {}",
"        this._toolCardSend('❌ *' + tool + '*' + String.fromCharCode(10) + '▸ ' + (err || 'falhou'));",
"      }",
"    } catch (e) {}",
"  }",
"",
"  _toolCardAction(tool, params) {",
"    try {",
"      const p = params || {};",
"      const pick = p.command || p.query || p.to || p.path || p.url || p.text || p.message || '';",
"      return String(pick).replace(/\\s+/g, ' ').trim().slice(0, 80);",
"    } catch (e) { return ''; }",
"  }",
""
].join(NL);

// 1) metodos antes de _formatToolFeedbackBlock
const A4 = '  _formatToolFeedbackBlock(dar) {';
if (src.split(A4).length - 1 !== 1) { console.error('[FAIL] A4 nao unico — NADA escrito'); process.exit(1); }
src = src.replace(A4, METHODS + A4);
console.log('[OK] metodos _toolCard* inseridos na classe');

// 2) hooks TOOL_STARTED (2 caminhos)
const A1 = 'console.log(`[TRACE][TOOL_STARTED] time=${Date.now()} tool=${parsedAction.tool} sessionId=${sessionId} toolInstanceId=${toolInstanceId}`);';
if (src.split(A1).length - 1 !== 1) { console.error('[FAIL] A1 nao unico'); process.exit(1); }
src = src.replace(A1, A1 + NL + '              try { this._toolCardStart(parsedAction.tool, parsedAction.params, toolInstanceId); } catch (e) {} // v16.100');
const A2 = 'console.log(`[TRACE][TOOL_STARTED] time=${Date.now()} tool=${parsedAction.tool} sessionId=${sessionId} toolInstanceId=${toolInstanceId} source=delimited_protocol`);';
if (src.split(A2).length - 1 !== 1) { console.error('[FAIL] A2 nao unico'); process.exit(1); }
src = src.replace(A2, A2 + NL + '                try { this._toolCardStart(parsedAction.tool, parsedAction.params, toolInstanceId); } catch (e) {} // v16.100');
console.log('[OK] hooks TOOL_STARTED (2 caminhos)');

// 3) hook TOOL_FINISHED
const A3 = "console.log(`[TRACE][TOOL_FINISHED] time=${Date.now()} tool=${parsedAction.tool} sessionId=${sessionId} toolInstanceId=${toolInstanceId} success=${actionResult?.success} resultSize=${JSON.stringify(actionResult || '').length}`);";
if (src.split(A3).length - 1 !== 1) { console.error('[FAIL] A3 nao unico'); process.exit(1); }
src = src.replace(A3, A3 + NL + '      try { this._toolCardFinish(parsedAction.tool, actionResult, toolInstanceId); } catch (e) {} // v16.100');
console.log('[OK] hook TOOL_FINISHED');

if (!src.includes('v16.100-toolcard')) { console.error('[FAIL] marcador ausente'); process.exit(1); }
try { new vm.Script(src, { filename: 'luna-soul-spliced.cjs' }); } catch (e) { console.error('[FAIL] sintaxe: ' + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-toolcards-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.100 tool cards instalado (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] peca qualquer tool -> cards chegam no teu privado: rapida so o ✅/❌, lenta ⚙️ + ✅/❌');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" && pm2 restart luna-kernel');
