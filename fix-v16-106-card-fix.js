#!/usr/bin/env node
/* v16.106 — CARDS: FIM DO [object Object] + FALHA COM CONTEXTO (owner 30/10).
 * Substitui o bloco v16.101-cardweb (ate _formatToolFeedbackBlock):
 * - _toolCardPick: extracao profunda e a prova de objetos (stdout/stderr/
 *   output/text/result aninhados) — nunca mais "[object Object]";
 * - card de FALHA mostra params (o que ela tentou) + erro real caçado em
 *   qualquer profundidade (result.error || result.result.error || ...). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.106-cardfix')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
if (!src.includes('v16.101-cardweb')) { console.error('[FAIL] v16.101 nao encontrado — rode ele antes'); process.exit(1); }
const NL = String.fromCharCode(10);
const M_START = '  // v16.101-cardweb';
const M_END = '  _formatToolFeedbackBlock(dar) {';
const iStart = src.indexOf(M_START);
const iEnd = src.indexOf(M_END);
if (iStart < 0 || iEnd < 0 || iEnd <= iStart) { console.error('[FAIL] bloco nao localizado — NADA escrito'); process.exit(1); }

const METHODS = [
"  // v16.106-cardfix (owner 30/10): cards a prova de objetos + falha com",
"  // contexto completo (params + erro real caçado em qualquer profundidade).",
"  // Kernel-direct, notify_only: visibilidade pro owner, silencio pro modelo.",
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
"      if (tool === 'whatsappSendMessage') return;",
"      const map = this._toolCards || (this._toolCards = new Map());",
"      map.set(instanceId, Date.now());",
"      const lp = this._toolCardLastParams || (this._toolCardLastParams = new Map());",
"      lp.set(instanceId, params);",
"      setTimeout(() => {",
"        if (!map.has(instanceId)) return;",
"        const ps = this._toolCardParams(params);",
"        this._toolCardSend('⚙️ *executando*' + String.fromCharCode(10) + '▸ *tool:* ' + tool + (ps ? String.fromCharCode(10) + '▸ *params:*' + String.fromCharCode(10) + ps : '') + String.fromCharCode(10) + '⏳ rodando...');",
"      }, 8000);",
"    } catch (e) {}",
"  }",
"",
"  // extracao profunda a prova de objetos: devolve SEMPRE string util",
"  _toolCardPick(result) {",
"    try {",
"      if (result === null || result === undefined) return '';",
"      if (typeof result === 'string') return result;",
"      const seen = [];",
"      let cur = result;",
"      for (let d = 0; d < 4 && cur && typeof cur === 'object'; d++) {",
"        if (seen.includes(cur)) break;",
"        seen.push(cur);",
"        if (typeof cur.stdout === 'string' && cur.stdout) return cur.stdout;",
"        if (typeof cur.output === 'string' && cur.output) return cur.output;",
"        if (typeof cur.text === 'string' && cur.text) return cur.text;",
"        if (typeof cur.content === 'string' && cur.content) return cur.content;",
"        if (typeof cur.message === 'string' && cur.message) return cur.message;",
"        cur = cur.result;",
"      }",
"      try { return JSON.stringify(result).slice(0, 400); } catch (e) { return String(result).slice(0, 200); }",
"    } catch (e) { return ''; }",
"  }",
"",
"  _toolCardFinish(tool, result, instanceId) {",
"    try {",
"      if (tool === 'whatsappSendMessage') return;",
"      const map = this._toolCards || new Map();",
"      const t0 = map.get(instanceId) || Date.now();",
"      map.delete(instanceId);",
"      const ms = Date.now() - t0;",
"      const NL2 = String.fromCharCode(10);",
"      const ok = result && result.success !== false;",
"      if (ok) {",
"        const full = this._toolCardPick(result);",
"        const pv = full.replace(/\\s+/g, ' ').trim().slice(0, 120);",
"        this._toolCardSend('✅ *' + tool + '* — ' + (ms / 1000).toFixed(1) + 's' + (pv ? NL2 + '▸ ' + pv : ''));",
"        if (full.trim().length > 300) {",
"          const body = full.trim().length > 4000 ? full.trim().slice(0, 4000) + NL2 + '... [+' + (full.trim().length - 4000) + ' chars — peça o completo pra Luna]' : full.trim();",
"          this._toolCardSend('📋 *resultado completo — ' + tool + '* (' + full.trim().length + ' chars):' + NL2 + '```' + NL2 + body + NL2 + '```');",
"        }",
"      } else {",
"        let err = '';",
"        try {",
"          let cur = result;",
"          for (let d = 0; d < 4 && cur && !err; d++) {",
"            const c = cur.error || cur.friendlyMessage || (cur.result && (cur.result.error || cur.result.friendlyMessage));",
"            if (c) err = String(c);",
"            cur = cur.result;",
"          }",
"          if (!err) err = this._toolCardPick(result).slice(0, 150) || 'falha sem mensagem';",
"        } catch (e) { err = 'falha'; }",
"        const ps = this._toolCardParams(this._toolCardLastParams ? this._toolCardLastParams.get(instanceId) : null);",
"        this._toolCardLastParams && this._toolCardLastParams.delete(instanceId);",
"        this._toolCardSend('❌ *' + tool + '*' + (ps ? NL2 + '▸ *tentou:*' + NL2 + ps : '') + NL2 + '▸ *erro:* ' + err.replace(/\\s+/g, ' ').trim().slice(0, 200));",
"      }",
"    } catch (e) {}",
"  }",
"",
"  _toolCardParams(params) {",
"    try {",
"      const p = params || {};",
"      if (typeof p !== 'object') return String(p).slice(0, 80);",
"      const keys = Object.keys(p).filter(k => p[k] !== undefined && p[k] !== null && p[k] !== '');",
"      if (!keys.length) return '';",
"      const lines = keys.slice(0, 5).map(k => '    ' + k + ': ' + String(p[k]).replace(/\\s+/g, ' ').trim().slice(0, 60));",
"      if (keys.length > 5) lines.push('    … +' + (keys.length - 5) + ' params');",
"      return lines.join(String.fromCharCode(10));",
"    } catch (e) { return ''; }",
"  }",
""
].join(NL);

src = src.slice(0, iStart) + METHODS + src.slice(iEnd);
if (!src.includes('v16.106-cardfix')) { console.error('[FAIL] insert falhou'); process.exit(1); }
try { new vm.Script(src, { filename: 'luna-soul-spliced.cjs' }); } catch (e) { console.error('[FAIL] sintaxe: ' + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-cardfix-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.106 cards corrigidos (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] tool com objeto no resultado -> preview real (sem [object Object]); falha -> params + erro real');
