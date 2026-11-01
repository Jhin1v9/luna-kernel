#!/usr/bin/env node
/* fix-v16-63-tool-result-prompt.js — o resultado de tool ganha prompt FOCADO
 * (sem rótulo de chat/ROTEAMENTO) + truncamento de 800 chars no outputText
 * (fim dos dumps de 4k) + dica listTools. Idempotente, backup, valida. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const HOME = process.env.USERPROFILE || process.env.HOME;
const f = path.join(HOME, 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs');
if (!fs.existsSync(f)) { console.error('[FAIL] nao achado: ' + f); process.exit(1); }
let src = fs.readFileSync(f, 'utf8');
if (src.includes('v16.63-tool-result')) { console.log('[OK] v16.63 ja aplicado — idempotente'); process.exit(0); }
const lines = src.split(/\r?\n/);

// T1: substitui o template DEFAULT_TOOL_RESULT_PROMPT
const t1 = lines.findIndex(l => l.includes('const DEFAULT_TOOL_RESULT_PROMPT ='));
if (t1 < 0) { console.error('[FAIL] template nao achado'); process.exit(1); }
let t1e = -1;
for (let k = t1 + 1; k < Math.min(t1 + 12, lines.length); k++) { if (lines[k].trim().endsWith('`;')) { t1e = k; break; } }
if (t1e < 0) { console.error('[FAIL] fim do template nao achado'); process.exit(1); }
lines.splice(t1, t1e - t1 + 1,
  '// v16.63-tool-result (owner 27/10): prompt FOCADO em tool — sem rotulo de chat,',
  '// sem ROTEAMENTO. O kernel organiza o que ja tem (tool, status, resultado)',
  '// e o LLM entende na hora qual e a proxima acao.',
  'const DEFAULT_TOOL_RESULT_PROMPT = `RESULTADO DA TOOL — use isto para a PROXIMA acao:',
  '- tool: {{toolsUsed}}',
  '- status: {{successCount}}/{{totalCount}}',
  '- resultado:',
  '{{outputText}}',
  '',
  'Proximo passo:',
  '- Tarefa CONCLUIDA? Responda ao usuario (code block json com whatsappSendMessage) + isgen:false / done:true.',
  '- Precisa de mais dados? Proxima tool em code block json + isgen:false / done:false.',
  '- NAO sabe qual tool usar? {"tool":"listTools","params":{}} primeiro pra ver o indice oficial.',
  '- Erro? Leia o erro, corrija os params e tente de novo — nunca finja.`;',
  '');

// T2: buildToolResultPrompt trunca outputText em 800 (vale pra template custom tb)
const t2 = lines.findIndex(l => l.includes('function buildToolResultPrompt(vars, cfg = getPromptConfig()) {'));
if (t2 < 0) { console.error('[FAIL] buildToolResultPrompt nao achado'); process.exit(1); }
let t2e = -1;
for (let k = t2 + 1; k < Math.min(t2 + 10, lines.length); k++) { if (lines[k].trim() === '}') { t2e = k; break; } }
if (t2e < 0) { console.error('[FAIL] fim do buildToolResultPrompt nao achado'); process.exit(1); }
lines.splice(t2, t2e - t2 + 1,
  'function buildToolResultPrompt(vars, cfg = getPromptConfig()) {',
  '  const template = (cfg && typeof cfg.toolResultPrompt === \'string\' && cfg.toolResultPrompt)',
  '    ? cfg.toolResultPrompt',
  '    : DEFAULT_TOOL_RESULT_PROMPT;',
  '  // v16.63: trunca o resultado em 800 chars — fim dos dumps gigantes no prompt',
  '  const v = { ...vars };',
  '  if (v.outputText && String(v.outputText).length > 800) {',
  '    const s = String(v.outputText);',
  "    v.outputText = s.slice(0, 800) + '\\n… [truncado: ' + s.length + ' chars no total]';",
  '  }',
  '  return interpolateTemplate(template, v);',
  '}');

const out = lines.join('\n');
if (!out.includes('v16.63-tool-result') || !out.includes('truncado: ')) { console.error('[FAIL] splice incompleto'); process.exit(1); }
// validacao relativa ao baseline: o patch eh net-zero em chaves (templates/strings
// podem ter chaves soltas legitimas — conta absoluta do arquivo e um falso alarme)
const baseOpen = (src.match(/{/g) || []).length, baseClose = (src.match(/}/g) || []).length;
const outOpen = (out.match(/{/g) || []).length, outClose = (out.match(/}/g) || []).length;
if (outOpen - baseOpen !== outClose - baseClose) { console.error('[FAIL] delta de chaves do patch != 0 (' + (outOpen - baseOpen) + ' vs ' + (outClose - baseClose) + ')'); process.exit(1); }
try { new vm.Script(out); } catch (e) { console.error('[FAIL] sintaxe quebrada — NADA escrito: ' + e.message); process.exit(1); }
const bak = f + '.bak-toolprompt-' + Date.now();
fs.copyFileSync(f, bak);
fs.writeFileSync(f, out);
console.log('[OK] v16.63 aplicado: prompt de tool focado + truncamento 800 (backup ' + bak + ')');
console.log('[NEXT] pm2 restart luna-kernel && sleep 12');
console.log('[VALIDA] peca uma tool pra Luna e veja o novo formato "RESULTADO DA TOOL" (sem [TOOL RESULT] JSON)');
console.log('[ROLLBACK] se quebrar: cp "' + bak + '" "' + f + '" && pm2 restart luna-kernel');
