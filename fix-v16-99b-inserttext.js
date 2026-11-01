#!/usr/bin/env node
/* v16.99b — ENVIO RÁPIDO E INTEIRO (owner 30/10). whatsplay/src/browser.ts
 * composeTypeAndSend: keyboard.type char-a-char (15-45ms/char, msg de 1500
 * chars = ~60s digitando + re-render no meio que corta texto) -> insertText
 * (1 evento de input só, instantâneo, inteiro). Delay anti-ban pré (300-800ms)
 * permanece. Validacao real: tsx no restart do whatsplay. */
const fs = require('fs'), path = require('path');
const HOME = process.env.USERPROFILE || process.env.HOME;
const F = path.join(HOME, 'Documents', 'Luna cto', 'luna-agent', 'apps', 'whatsplay', 'src', 'browser.ts');
if (!fs.existsSync(F)) { console.error('[FAIL] nao achado: ' + F); process.exit(1); }
const raw = fs.readFileSync(F, 'utf8');
const CRLF = raw.includes('\r\n');
let src = CRLF ? raw.replace(/\r\n/g, '\n') : raw;
if (src.includes('v16.99b-inserttext')) { console.log('[OK] ja aplicado — idempotente'); process.exit(0); }
const A = "    await page.keyboard.type(text, { delay: 15 + Math.floor(Math.random() * 30) });\n    await page.keyboard.press('Enter');";
if (src.split(A).length - 1 !== 1) { console.error('[FAIL] anchor nao unico (' + (src.split(A).length - 1) + ') — NADA escrito'); process.exit(1); }
const NEW = "    // v16.99b-inserttext (owner 30/10): insertText em vez de keyboard.type\n" +
"    // char-a-char — 1 evento de input só (sem re-render no meio), mensagem\n" +
"    // longa chega INTEIRA e rápida. Delay anti-ban pré (300-800ms) permanece.\n" +
"    await page.keyboard.insertText(text);\n" +
"    await page.keyboard.press('Enter');";
src = src.replace(A, NEW);
if (!src.includes('v16.99b-inserttext')) { console.error('[FAIL] insert falhou'); process.exit(1); }
const out = CRLF ? src.replace(/\n/g, '\r\n') : src;
const bak = F + '.bak-inserttext-' + Date.now();
fs.copyFileSync(F, bak); fs.writeFileSync(F, out);
console.log('[OK] v16.99b: insertText instalado (backup ' + bak + ')');
console.log('[NEXT] rm -rf "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\node_modules\\.cache" "$TEMP/tsx" 2>/dev/null; pm2 restart luna-whatsplay; sleep 15');
console.log('[VALIDA] peca msg LONGA pra Luna (>900 chars) -> chega INTEIRA e rapida no Zap');
console.log('[ROLLBACK] cp "' + bak + '" "' + F + '" + limpar tsx + pm2 restart luna-whatsplay');
