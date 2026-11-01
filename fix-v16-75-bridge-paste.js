#!/usr/bin/env node
/* v16.75 — bridge.pasteClipboardImage: cola a imagem do clipboard no
 * composer da aba Kimi (completa o printScreen: v16.72 tool + v16.74 gancho
 * + este metodo). Ancora: _fillContentEditable (verificada no grep local). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'kimi-bridge.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v16.75-printscreen-paste')) { console.log('[OK] v16.75 ja aplicado — idempotente'); process.exit(0); }
const anchor = '  async _fillContentEditable(inputLocator, text) {';
if (!src.includes(anchor)) { console.error('[FAIL] anchor _fillContentEditable nao achado'); process.exit(1); }
const method = [
  '  // v16.75-printscreen-paste: cola a imagem do clipboard no composer da aba',
  '  // Kimi (a tool printScreen ja copiou a captura pro clipboard via PowerShell).',
  '  async pasteClipboardImage() {',
  '    const page = this.page;',
  "    if (!page) throw new Error('pasteClipboardImage: sem page');",
  '    const composer = page.locator(\'textarea, [contenteditable="true"]\').first();',
  '    await composer.click();',
  '    await page.waitForTimeout(400);',
  "    await page.keyboard.press('Control+V');",
  '    await page.waitForTimeout(2500);',
  "    if (typeof log !== 'undefined') log.info('[pasteClipboardImage] imagem colada no composer');",
  '  }',
  '',
  anchor,
].join('\n');
src = src.replace(anchor, method);
if (!src.includes('v16.75-printscreen-paste')) { console.error('[FAIL] insert incompleto'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
const bak = f + '.bak-bridgepaste-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, src);
console.log('[OK] v16.75 aplicado: bridge.pasteClipboardImage (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[TESTE] peca: printScreen → a imagem deve aparecer como mensagem no chat dela, e ela deve descrever o que ve');
