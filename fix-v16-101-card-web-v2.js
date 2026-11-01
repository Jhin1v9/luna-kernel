#!/usr/bin/env node
/* v16.101 — CARDS ESTILO LUNA WEB (owner 30/10). luna-soul.cjs
 * Substitui o bloco de metodos v16.100-toolcard (entre o marcador e
 * _formatToolFeedbackBlock) por versao com: params formatados (1/linha),
 * resultado grande em mensagem separada em bloco monospace (o "ler mais"
 * forcado do WA — sem botao nativo, mas visualmente identico ao Luna Web).
 * Card NUNCA quebra: preview curto no card, completo abaixo.
 * Hooks do v16.100 ja estao no codigo (chamam _toolCardStart/Finish). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.101-cardweb')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
if (!src.includes('v16.100-toolcard')) { console.error('[FAIL] v16.100 nao encontrado — rode ele primeiro'); process.exit(1); }

const NL = String.fromCharCode(10);
const M_START = '  // v16.100-toolcard (owner 30/10): notificacoes';
const M_END = '  _formatToolFeedbackBlock(dar) {';
const iStart = src.indexOf(M_START);
const iEnd = src.indexOf(M_END);
if (iStart < 0 || iEnd < 0 || iEnd <= iStart) { console.error('[FAIL] bloco v16.100 nao localizado — NADA escrito'); process.exit(1); }

const METHODS = [
"  // v16.101-cardweb (owner 30/10): cards estilo Luna Web no WhatsApp do",
"  // owner — params formatados (1/linha), resultado grande vai em mensagem",
"  // separada em bloco monospace (o 'ler mais' forcado: WA nao tem botao em",
"  // msg normal, o completo abaixo do card emula o expand do painel).",
"  // Card NUNCA quebra: preview curto nele, peso no bloco separado.",
"  // Kernel-direct, notify_only: nao entra no contexto dela, nao disputa fila.",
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
"      setTimeout(() => {",
"        if (!map.has(instanceId)) return;",
"        const ps = this._toolCardParams(params);",
"        this._toolCardSend('⚙️ *executando*' + String.fromCharCode(10) + '▸ *tool:* ' + tool + (ps ? String.fromCharCode(10) + '▸ *params:*' + String.fromCharCode(10) + ps : '') + String.fromCharCode(10) + '⏳ rodando...');",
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
"      const NL2 = String.fromCharCode(10);",
"      const full = String((result && (result.stdout || result.result || result.message)) || '');",
"      if (ok) {",
"        const pv = full.replace(/\\s+/g, ' ').trim().slice(0, 120);",
"        this._toolCardSend('✅ *' + tool + '* — ' + (ms / 1000).toFixed(1) + 's' + (pv ? NL2 + '▸ ' + pv : ''));",
"      } else {",
"        const err = String((result && (result.error || result.friendlyMessage)) || 'falha').replace(/\\s+/g, ' ').trim();",
"        this._toolCardSend('❌ *' + tool + '*' + NL2 + '▸ ' + err.slice(0, 150));",
"      }",
"      // 'ler mais' forcado: resultado grande vai em bloco monospace separado",
"      if (ok && full.trim().length > 300) {",
"        const body = full.trim().length > 4000 ? full.trim().slice(0, 4000) + NL2 + '... [+' + (full.trim().length - 4000) + ' chars — peça o completo pra Luna]' : full.trim();",
"        this._toolCardSend('📋 *resultado completo — ' + tool + '* (' + full.trim().length + ' chars):' + NL2 + '```' + NL2 + body + NL2 + '```');",
"      }",
"    } catch (e) {}",
"  }",
"",
"  _toolCardParams(params) {",
"    try {",
"      const p = params || {};",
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
if (!src.includes('v16.101-cardweb')) { console.error('[FAIL] insert falhou'); process.exit(1); }
try { new vm.Script(src, { filename: 'luna-soul-spliced.cjs' }); } catch (e) { console.error('[FAIL] sintaxe: ' + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-cardweb-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.101 cards estilo Luna Web instalado (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] tool com resultado grande (>300 chars) -> card compacto + 📋 bloco monospace separado');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" && pm2 restart luna-kernel');
