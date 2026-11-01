'use strict';

/**
 * v16.65 — listTools v2: params + demo JSON por tool.
 * Patch cirúrgico: altera APENAS _fmtIndexList em tool-catalog.cjs.
 * Uso: node fix-v16-65-list-tools-v2.js
 * Teste/alvo alternativo: node fix-v16-65-list-tools-v2.js "C:\caminho\tool-catalog.cjs"
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const MARKER = '// v16.65-list-tools-v2';
const target = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(
      process.env.USERPROFILE || os.homedir(),
      'Documents',
      'luna-kernel',
      'packages',
      'kernel',
      'tool-catalog.cjs',
    );

const anchor = `function _fmtIndexList(tools) {
  return tools.map((t) => \`- \${t.name} (\${t.cat}) — \${t.desc}\`).join('\\n');
}`;

const replacement = `function _fmtIndexList(tools) {
  ${MARKER}: params + demo JSON em cada item do índice.
  return tools.map((t) => {
    let demo = t.ex;
    if (!demo) {
      demo = {};
      const rawParams = String(t.params || '').split(',').map((s) => s.trim()).filter(Boolean);
      for (const raw of rawParams) {
        const name = raw
          .replace(/\\s*\\(.*$/, '')
          .replace(/\\s*\\|.*$/, '')
          .replace(/\\?$/, '')
          .trim();
        if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) continue;
        demo[name] = /id$/i.test(name)
          ? 'ID_DO_REGISTRO'
          : /amount|value|total|limit|lines|quorum/i.test(name)
            ? 100
            : /^(unreadOnly|dryRun)$/i.test(name)
              ? true
              : 'valor';
      }
    }
    return \`- \${t.name} (\${t.cat}) — \${t.desc}\\n  params: \${t.params || '{}'}\\n  demo: \${fmtExample(t.name, demo)}\`;
  }).join('\\n');
}`;

function restoreEol(text, eol) {
  return eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text;
}

function syntaxCheck(file) {
  execFileSync(process.execPath, ['--check', file], { stdio: ['pipe', 'pipe', 'pipe'] });
}

if (!fs.existsSync(target)) {
  console.error(`[FAIL] Arquivo não encontrado: ${target}`);
  process.exit(1);
}

const original = fs.readFileSync(target, 'utf8');
const eol = original.includes('\r\n') ? '\r\n' : '\n';
const normalized = original.replace(/\r\n/g, '\n');

if (normalized.includes(MARKER)) {
  syntaxCheck(target);
  console.log('[OK] v16.65 já aplicada — idempotente; nenhum arquivo alterado.');
  process.exit(0);
}

const occurrences = normalized.split(anchor).length - 1;
if (occurrences !== 1) {
  console.error(`[FAIL] Âncora _fmtIndexList aparece ${occurrences}x; esperado 1x. NADA foi alterado.`);
  console.error('[NEXT] Extraia o bloco local com: grep -n -A 8 -B 2 "function _fmtIndexList" packages/kernel/tool-catalog.cjs');
  process.exit(1);
}

const patchedNormalized = normalized.replace(anchor, replacement);
if (
  !patchedNormalized.includes(MARKER) ||
  !patchedNormalized.includes('  params: ${t.params ||') ||
  !patchedNormalized.includes('  demo: ${fmtExample(t.name, demo)}') ||
  patchedNormalized.includes(anchor)
) {
  console.error('[FAIL] Validação pós-patch não confirmou a alteração. NADA foi alterado.');
  process.exit(1);
}

const backup = `${target}.bak-listtoolsv2-${Date.now()}`;
const temp = `${target}.tmp-listtoolsv2-${process.pid}${path.extname(target) || '.cjs'}`;
let wrote = false;

try {
  fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
  fs.writeFileSync(temp, restoreEol(patchedNormalized, eol), 'utf8');
  syntaxCheck(temp);
  fs.renameSync(temp, target);
  wrote = true;
  syntaxCheck(target);
} catch (error) {
  try { if (fs.existsSync(temp)) fs.unlinkSync(temp); } catch {}
  if (wrote) {
    try { fs.copyFileSync(backup, target); } catch {}
  }
  console.error(`[FAIL] Patch não aplicado ou validação falhou: ${error.message}`);
  console.error(wrote ? '[ROLLBACK] Arquivo original restaurado automaticamente.' : '[SAFE] Arquivo original não foi substituído.');
  process.exit(1);
}

console.log(`[OK] v16.65 aplicada: listTools agora retorna params + demo JSON por tool.`);
console.log(`[OK] Sintaxe validada: ${target}`);
console.log(`[BACKUP] ${backup}`);
console.log('[NEXT] pm2 restart luna-kernel');
console.log('[VALIDA] Peça à Luna: listTools {"busca":"whatsappSendMessage"} — deve sair nome, params e demo.');
console.log(`[ROLLBACK] cp "${backup}" "${target}" && pm2 restart luna-kernel`);
