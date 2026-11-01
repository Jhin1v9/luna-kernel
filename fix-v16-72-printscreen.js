#!/usr/bin/env node
/* fix-v16-72-printscreen.js — nova tool printScreen:
 * captura a tela (PowerShell/System.Drawing, Windows), salva PNG e copia a
 * imagem pro clipboard; a soul cola no composer logo apos o resultado
 * (colagem em patch separado — precisa de 1 trecho da soul).
 * 4 cadastros: modulo novo + require/spread no luna-tools + catalog +
 * registry + case na soul. Idempotente, backups, valida cada arquivo. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const K = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel');

// ── A) novo modulo screen-tools.cjs ──
const stPath = path.join(K, 'screen-tools.cjs');
if (fs.existsSync(stPath) && fs.readFileSync(stPath, 'utf8').includes('v16.72-printscreen')) {
  console.log('[OK] screen-tools.cjs ja existe — idempotente');
} else {
  fs.writeFileSync(stPath, [
    "'use strict';",
    '// v16.72-printscreen (owner 28/10): captura de tela Windows + clipboard.',
    '// Auto-diagnostico: a Luna enxerga a tela (quota, erros, WA) via imagem.',
    "const { execFileSync } = require('child_process');",
    "const fs = require('fs'); const os = require('os'); const path = require('path');",
    "const DIR = path.join(os.tmpdir(), 'luna-screenshots');",
    'fs.mkdirSync(DIR, { recursive: true });',
    '',
    'async function printScreen(params = {}) {',
    '  try {',
    "    const ts = Date.now();",
    "    const file = path.join(DIR, 'print-' + ts + '.png');",
    '    const q = (s) => String(s).replace(/\'/g, "\'\'");',
    '    const ps =',
    "      'Add-Type -AssemblyName System.Windows.Forms,System.Drawing; ' +",
    "      '$b=[System.Windows.Forms.SystemInformation]::VirtualScreen; ' +",
    "      '$bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; ' +",
    "      '$g=[System.Drawing.Graphics]::FromImage($bmp); ' +",
    "      '$g.CopyFromScreen($b.Left,$b.Top,0,0,$bmp.Size); ' +",
    "      '$bmp.Save(\\'' + q(file) + '\\',[System.Drawing.Imaging.ImageFormat]::Png); ' +",
    "      '$g.Dispose(); $bmp.Dispose(); ' +",
    "      'Set-Clipboard -Path \\'' + q(file) + '\\'';",
    "    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 20000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });",
    '    if (!fs.existsSync(file)) return { success: false, error: \'printScreen: arquivo nao foi criado (falha na captura)\' };',
    '    const kb = Math.round(fs.statSync(file).size / 1024);',
    "    return { success: true, stdout: '[printScreen] OK — captura em ' + file + ' (' + kb + ' KB). IMAGEM COPIADA pro clipboard e sera colada no chat a seguir. ANALISE O PRINT: o que a tela mostra? (quota esgotada? erro? tela branca? WA desconectado?)' };",
    '  } catch (e) {',
    "    return { success: false, error: 'printScreen falhou: ' + (e && e.message ? e.message : e) };",
    '  }',
    '}',
    '',
    'module.exports = { printScreen };',
    '',
  ].join('\n'));
  try { new vm.Script(fs.readFileSync(stPath, 'utf8')); } catch (e) { console.error('[FAIL] screen-tools sintaxe: ' + e.message); process.exit(1); }
  console.log('[OK] screen-tools.cjs criado');
}

// ── helper de patch por ancora ──
const patch = (rel, fn) => {
  const f = path.join(K, rel);
  if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + rel); process.exit(1); }
  let src = fs.readFileSync(f, 'utf8');
  if (src.includes('v16.72-printscreen') || src.includes('printScreen')) {
    if (rel === 'luna-tools.cjs' || rel === 'luna-soul.cjs' || rel === path.join('lib', 'tool-registry.cjs')) {
      if (src.includes('printScreen')) { console.log('[OK] ' + rel + ' ja tem printScreen — idempotente'); return; }
    }
  }
  const bak = f + '.bak-printscreen-' + Date.now();
  fs.copyFileSync(f, bak);
  const out = fn(src);
  try { new vm.Script(out); } catch (e) { console.error('[FAIL] ' + rel + ' sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
  fs.writeFileSync(f, out);
  console.log('[OK] ' + rel + ' patchado (backup ' + path.basename(bak) + ')');
};

// B) luna-tools.cjs: require + spread
patch('luna-tools.cjs', (src) => {
  const a = "const whatsappTools = require('./whatsapp-tools.cjs');";
  if (!src.includes(a)) { console.error('[FAIL] anchor require whatsappTools'); process.exit(1); }
  src = src.replace(a, a + "\nconst screenTools = require('./screen-tools.cjs'); // v16.72-printscreen");
  const b = '  ...whatsappTools,';
  if (!src.includes(b)) { console.error('[FAIL] anchor spread whatsappTools'); process.exit(1); }
  return src.replace(b, b + '\n  // v16.72-printscreen\n  ...screenTools,');
});

// C) tool-catalog.cjs: entrada no indice
patch('tool-catalog.cjs', (src) => {
  const a = "{ name: 'whatsappClearQueue'";
  const i = src.indexOf(a);
  if (i < 0) { console.error('[FAIL] anchor catalog whatsappClearQueue'); process.exit(1); }
  const lineEnd = src.indexOf('\n', i);
  const ind = (src.slice(src.lastIndexOf('\n', i - 1) + 1, i).match(/^\s*/) || [''])[0];
  const entry = ind + "{ name: 'printScreen', desc: '📸 Captura a TELA (Windows), copia a imagem pro clipboard e cola no chat pra analise visual — use em auto-diagnostico (quota esgotada, telas de erro, WA desconectado). Depois do print, LEIA a imagem.', params: ['modo?', 'alvo?'] }, // v16.72-printscreen";
  return src.slice(0, lineEnd + 1) + entry + '\n' + src.slice(lineEnd + 1);
});

// D) lib/tool-registry.cjs: schema executavel
patch(path.join('lib', 'tool-registry.cjs'), (src) => {
  const a = 'whatsappClearQueue: {';
  const i = src.indexOf(a);
  if (i < 0) { console.error('[FAIL] anchor registry'); process.exit(1); }
  // fim da entrada por profundidade
  let depth = 0, j = -1;
  const lines = src.split('\n');
  const si = lines.findIndex(l => l.includes(a));
  for (let k = si; k < Math.min(si + 30, lines.length); k++) {
    for (const ch of lines[k]) { if (ch === '{') depth++; else if (ch === '}') depth--; }
    if (k > si && depth === 0) { j = k; break; }
  }
  if (j < 0) { console.error('[FAIL] fim da entrada registry'); process.exit(1); }
  const ind = (lines[si].match(/^\s*/) || [''])[0];
  lines.splice(j + 1, 0,
    ind + 'printScreen: { // v16.72-printscreen',
    ind + '  schema: { required: [], types: { modo: \'string\', alvo: \'string\' } },',
    ind + '  meta: { description: \'Captura a tela e envia a imagem pro chat pra analise visual (auto-diagnostico).\', group: \'Sistema\', risk: \'low\' },',
    ind + '},');
  return lines.join('\n');
});

// E) luna-soul.cjs: case no switch principal
patch('luna-soul.cjs', (src) => {
  const a = "case 'whatsappClearQueue': return lunaTools.whatsappClearQueue(p);";
  if (!src.includes(a)) { console.error('[FAIL] anchor soul case'); process.exit(1); }
  return src.replace(a, a + "\n              case 'printScreen': return lunaTools.printScreen(p); // v16.72-printscreen");
});

console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[FALTA] a colagem do clipboard no composer (a imagem aparecer no chat): preciso do trecho da soul em que o tool result eh submetido a aba. Rode: grep -n "RESULT_SUBMIT_STARTED" packages/kernel/luna-soul.cjs | head -3 e cole o sed em volta da 1a ocorrencia.');
