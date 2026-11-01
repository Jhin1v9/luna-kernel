#!/usr/bin/env node
/* v16.74 — gancho de colagem do printScreen na soul: logo apos o resultado
 * da tool ser submetido, se a tool foi printScreen, pede pro bridge colar a
 * imagem do clipboard no composer da aba Kimi. Se o bridge ainda nao tem o
 * metodo, loga e segue (sem quebrar). Ancora: RESULT_SUBMIT_STARTED. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v16.74-printscreen-paste')) { console.log('[OK] v16.74 ja aplicado — idempotente'); process.exit(0); }
const anchor = 'console.log(`[TRACE][RESULT_SUBMIT_STARTED] time=${Date.now()} sessionId=${sessionId} promptSize=${loopContext.prompt.length}`);';
if (!src.includes(anchor)) { console.error('[FAIL] anchor RESULT_SUBMIT_STARTED nao achado'); process.exit(1); }
const hook = anchor + '\n' +
  '        // v16.74-printscreen-paste: se a tool foi printScreen, a imagem esta no\n' +
  '        // clipboard — pede pro bridge colar no composer (imagem vira mensagem\n' +
  '        // propria no chat, logo apos o texto do resultado).\n' +
  "        if (String(toolsUsed || '') === 'printScreen' && this.bridge) {\n" +
  '          try {\n' +
  "            if (typeof this.bridge.pasteClipboardImage === 'function') {\n" +
  '              await this.bridge.pasteClipboardImage();\n' +
  '            } else {\n' +
  "              console.log('[LUNA-SOUL] v16.74: bridge.pasteClipboardImage ainda nao existe — colagem pendente (patch do bridge)');\n" +
  '            }\n' +
  "          } catch (e) { console.log('[LUNA-SOUL] v16.74 paste falhou: ' + (e && e.message ? e.message : e)); }\n" +
  '        }';
src = src.replace(anchor, hook);
if (!src.includes('v16.74-printscreen-paste')) { console.error('[FAIL] insert incompleto'); process.exit(1); }
try { new vm.Script(src); } catch (e) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
const bak = f + '.bak-pspaste-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, src);
console.log('[OK] v16.74 aplicado: gancho de colagem na soul (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel');
