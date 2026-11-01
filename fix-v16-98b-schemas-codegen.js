#!/usr/bin/env node
/* v16.98b — SCHEMAS EM MASSA via codegen (owner 30/10).
 * Le tool-catalog.cjs (CORE_TOOLS: params "{a, b?}") e dashboard-tool-registry.cjs
 * (params ["a","b"]) e gera TOOL_SCHEMAS_FROM_CATALOG, injetado no tool-registry.cjs
 * ANTES do buildToolSchemas() (ancora: "function buildToolSchemas() {").
 * Merge so preenche o que esta orfao — schemas existentes nao sao tocados.
 * O codegen LE os arquivos reais: schemas sempre casam com o catalogo atual. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const KDIR = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel');
const REG = path.join(KDIR, 'lib', 'tool-registry.cjs');
const CAT = path.join(KDIR, 'tool-catalog.cjs');
const DASH = path.join(KDIR, 'dashboard-tool-registry.cjs');
for (const f of [REG, CAT, DASH]) {
  if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
}
let reg = fs.readFileSync(REG, 'utf8');
const CRLF = reg.includes('\r\n');
if (CRLF) reg = reg.replace(/\r\n/g, '\n');
if (reg.includes('v16.98b-schemas-from-catalog')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }

// ── 1) parse CORE_TOOLS (tool-catalog.cjs): 1 entrada por linha ──
const catSrc = fs.readFileSync(CAT, 'utf8');
const found = new Map();
for (const line of catSrc.split('\n')) {
  const nm = line.match(/\{ name: '([^']+)'/);
  if (!nm) continue;
  const pm = line.match(/params: '([^']*)'/);
  if (!pm) continue;
  const raw = pm[1].replace(/^\{/, '').replace(/\}$/, '').trim();
  const required = [], types = {};
  if (raw) {
    for (let p of raw.split(',')) {
      p = p.trim();
      if (!p || p.startsWith('...')) continue;
      const opt = p.endsWith('?');
      const key = p.replace(/\?$/, '').trim();
      if (!key) continue;
      types[key] = 'string';
      if (!opt) required.push(key);
    }
  }
  if (!found.has(nm[1])) found.set(nm[1], { required, types });
}

// ── 2) parse DASHBOARD_TOOL_REGISTRY: params sao todos opcionais (filtros) ──
const dashSrc = fs.readFileSync(DASH, 'utf8');
for (const line of dashSrc.split('\n')) {
  const nm = line.match(/name: '([^']+)'/);
  if (!nm || found.has(nm[1])) continue;
  const pm = line.match(/params: \[([^\]]*)\]/);
  const types = {};
  if (pm) {
    const items = pm[1].match(/'([^']+)'/g) || [];
    for (const it of items) types[it.replace(/'/g, '').trim()] = 'string';
  }
  found.set(nm[1], { required: [], types });
}

// ── 3) gera o objeto JS ──
const NL = String.fromCharCode(10);
const entries = [];
for (const [name, sch] of found) {
  const req = sch.required.length ? '[' + sch.required.map(r => "'" + r + "'").join(', ') + ']' : '[]';
  const tys = Object.keys(sch.types).length
    ? '{ ' + Object.entries(sch.types).map(([k, v]) => k + ": '" + v + "'").join(', ') + ' }'
    : '{}';
  entries.push("  '" + name + "': { required: " + req + ', types: ' + tys + ' }');
}
const GEN = [
  '// v16.98b-schemas-from-catalog (owner 30/10): codegen — derivado do',
  '// tool-catalog.cjs + dashboard-tool-registry.cjs. NAO EDITAR A MAO;',
  '// rode o fix de novo apos mudar o catalogo (idempotente).',
  'const TOOL_SCHEMAS_FROM_CATALOG = {',
  entries.join(',' + NL),
  '};',
  '// merge: so preenche o que esta sem schema (existencias preservadas)',
  'for (const _k of Object.keys(TOOL_SCHEMAS_FROM_CATALOG)) {',
  '  if (!TOOL_REGISTRY[_k]) TOOL_REGISTRY[_k] = { schema: TOOL_SCHEMAS_FROM_CATALOG[_k], meta: {} };',
  '  else if (!TOOL_REGISTRY[_k].schema) TOOL_REGISTRY[_k].schema = TOOL_SCHEMAS_FROM_CATALOG[_k];',
  '}',
  ''
].join(NL);

// ── 4) injeta antes do buildToolSchemas ──
const A = 'function buildToolSchemas() {';
if (reg.split(A).length - 1 !== 1) { console.error('[FAIL] anchor buildToolSchemas nao unico — NADA escrito'); process.exit(1); }
reg = reg.replace(A, GEN + A);
if (!reg.includes('v16.98b-schemas-from-catalog')) { console.error('[FAIL] insert falhou'); process.exit(1); }
try { new vm.Script(reg, { filename: 'tool-registry-spliced.cjs' }); } catch (e) { console.error('[FAIL] sintaxe: ' + (e.stack || e.message)); process.exit(1); }

const out = CRLF ? reg.replace(/\n/g, '\r\n') : reg;
const bak = REG + '.ak-schemacodegen-' + Date.now();
fs.copyFileSync(REG, bak); fs.writeFileSync(REG, out);
console.log('[OK] v16.98b: ' + found.size + ' schemas gerados do catalogo e mergeados (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] rode uma tool qualquer -> o log NAO deve mais mostrar "[tool-guard] Sem schema estrito"');
console.log('[VALIDA2] grep -c "Sem schema estrito" "$HOME/.pm2/logs/luna-kernel-out.log"  (so linhas antigas)');
