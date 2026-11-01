#!/usr/bin/env node
/* v16.97 — RESULTADO LIMPO (owner 30/10). luna-soul.cjs
 * _serializeToolResultForFeedback: (1) stdout colado sem rotulo, stderr
 * perdido; (2) JSON.stringify com whitelist SAFE_KEYS que descartava campos;
 * (3) zero limite decretado — stdout/stderr rotulados e completos.
 * Ancora verbatim (linhas 5019-5028). CRLF normalizado. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.97-resultado-limpo')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
const A = "    const direct = innerResult.stdout || innerResult.output || innerResult.text || innerResult.content;\n    if (direct) return String(direct);\n    const SAFE_KEYS = ['cwd','branch','modified','untracked','added','deleted','files','entries','path','total','truncated','matches','results','count','success','error','data','message','friendlyMessage'];\n    try {\n      const hasContent = Object.keys(innerResult).some(k => innerResult[k] !== undefined && innerResult[k] !== null && innerResult[k] !== '');\n      if (!hasContent) return '';\n      return JSON.stringify(innerResult, SAFE_KEYS, 2);\n    } catch { return ''; }";
if (src.split(A).length - 1 !== 1) { console.error('[FAIL] anchor nao unico (' + (src.split(A).length - 1) + ') — NADA escrito'); process.exit(1); }
const NEW = [
"    // v16.97-resultado-limpo (owner 30/10): stdout/stderr ROTULADOS e",
"    // COMPLETOS (decreto: zero limite). Antes: so stdout colado sem rotulo,",
"    // stderr perdido, e whitelist SAFE_KEYS que descartava campos.",
"    const _so = innerResult.stdout || innerResult.output || '';",
"    const _se = innerResult.stderr || '';",
"    if (_so || _se) {",
"      let _blk = '';",
"      if (_so) _blk += 'stdout:\n' + String(_so);",
"      if (_se) _blk += (_so ? '\n\n' : '') + 'stderr:\n' + String(_se);",
"      return _blk;",
"    }",
"    const direct = innerResult.text || innerResult.content;",
"    if (direct) return String(direct);",
"    try {",
"      const hasContent = Object.keys(innerResult).some(k => innerResult[k] !== undefined && innerResult[k] !== null && innerResult[k] !== '');",
"      if (!hasContent) return '';",
"      return JSON.stringify(innerResult, null, 2); // v16.97: sem whitelist — tudo",
"    } catch { return ''; }"
].join(String.fromCharCode(10));
src = src.replace(A, NEW);
if (!src.includes('v16.97-resultado-limpo')) { console.error('[FAIL] insert falhou'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe: ' + e.message); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-resultlimpo-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.97 resultado-limpo instalado (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] peca um executeShell com output grande -> [TOOL RESULT] mostra stdout/stderr rotulados e COMPLETOS');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" && pm2 restart luna-kernel');
