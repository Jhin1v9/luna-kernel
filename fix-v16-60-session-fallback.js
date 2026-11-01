#!/usr/bin/env node
/* fix-v16-60-session-fallback.js — a soul pedia getConnectedSessions() (filtro
 * lastPing 60s) e caia no CDP quando vinha vazio, MESMO com a extensao viva
 * (ping chega por caminho que nao atualiza lastPing — ex. WS). Agora: se o
 * filtro vem vazio mas o mapa tem sessao, usa a MAIS RECENTE independente da
 * idade. Extensao = via rapida do loop de tools (decreto owner: resultado na
 * hora, proxima tool na hora). Idempotente, backup, valida. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v16.60-session-fallback')) { console.log('[OK] v16.60 ja aplicado — idempotente'); process.exit(0); }
const lines = src.split(/\r?\n/);
const iZero = lines.findIndex(l => l.includes("0 sessoes conectadas no momento"));
if (iZero < 0) { console.error('[FAIL] linha do 0 sessoes nao achada'); process.exit(1); }
const iIf = iZero - 1;
if (!lines[iIf] || !lines[iIf].includes('if (sids.length === 0)')) { console.error('[FAIL] if anterior nao e o esperado: ' + JSON.stringify((lines[iIf] || '').trim())); process.exit(1); }
const ind = (lines[iIf].match(/^\s*/) || [''])[0];
lines.splice(iIf, 0,
  ind + '// v16.60-session-fallback (owner 26/10): filtro de 60s vazio mas o mapa tem',
  ind + '// sessao viva (ping por caminho que nao atualiza lastPing, ex. WS) => usa a',
  ind + '// MAIS RECENTE independente da idade. Extensao = via rapida do tool loop.',
  ind + 'if (sids.length === 0 && h.sessions && typeof h.sessions.keys === \'function\') {',
  ind + '  let bestSid = null, bestPing = 0;',
  ind + '  for (const [sid2, s2] of h.sessions) {',
  ind + '    const p = (s2 && s2.lastPing) || 0;',
  ind + '    if (p > bestPing) { bestPing = p; bestSid = sid2; }',
  ind + '  }',
  ind + "  if (bestSid) { sids = [bestSid]; console.log('[LUNA-SOUL] filtro 60s vazio — fallback p/ sessao mais recente: ' + bestSid + ' (ping ha ' + Math.round((Date.now() - bestPing) / 1000) + 's)'); }",
  ind + '}');
const out = lines.join('\n');
if (!out.includes('v16.60-session-fallback')) { console.error('[FAIL] splice incompleto'); process.exit(1); }
try { new vm.Script(out); } catch (e) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
const bak = f + '.bak-sessfb-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, out);
console.log('[OK] v16.60 aplicado (fallback de sessao na soul; backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] pm2 logs luna-kernel --lines 40 --nostream | grep -aE "tool result -> extensao|0 sessoes|fallback" | tail -6');
