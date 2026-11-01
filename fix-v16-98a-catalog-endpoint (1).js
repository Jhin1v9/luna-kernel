#!/usr/bin/env node
/* v16.98a v2 — ENDPOINT DO CATALOGO, sem escapes (owner 30/10). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-server.js');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.98a-luna-web-catalog')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
const A = "app.get('*', (req, res) => {";
if (src.split(A).length - 1 !== 1) { console.error('[FAIL] anchor nao unico — NADA escrito'); process.exit(1); }
const NL = String.fromCharCode(10);
const NEW = [
"// v16.98a-luna-web-catalog (owner 30/10): endpoint REAL do catalogo — o",
"// orchestrator chamava esta rota e o catch-all do SPA respondia HTML 200,",
"// gerando 'catalogo indisponivel: HTTP 200'. Formato: {ok, index, executable}.",
"app.get('/api/luna-web-catalog', (req, res) => {",
"  try {",
"    const lt = require('./luna-tools.cjs');",
"    const executable = Object.keys(lt).filter(k => typeof lt[k] === 'function' && k !== 'listTools' && k !== 'toolInfo');",
"    const _NL = String.fromCharCode(10);",
"    const index = 'Luna Web Catalog - ' + executable.length + ' tools executaveis:' + _NL + executable.join(_NL);",
"    res.json({ ok: true, index, executable });",
"  } catch (e) {",
"    res.status(500).json({ ok: false, error: String(e && e.message ? e.message : e) });",
"  }",
"});",
""
].join(NL);
src = src.replace(A, NEW + A);
if (!src.includes('v16.98a-luna-web-catalog')) { console.error('[FAIL] insert falhou'); process.exit(1); }
try { new vm.Script(src, { filename: 'luna-server-spliced.js' }); } catch (e) { console.error('[FAIL] sintaxe: ' + (e.stack || e.message)); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-catalogendpoint-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.98a endpoint criado (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] curl -s http://127.0.0.1:3458/api/luna-web-catalog | head -c 300');
