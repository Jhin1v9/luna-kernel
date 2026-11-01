'use strict';

/**
 * v16.69 — Tool result limpo no provider (sem histórico/instruções vazadas).
 *
 * 1. Tool-loop CDP envia somente buildToolResultPrompt (loopInput/userInput).
 * 2. Remove o rodapé "💡 suas tools..." de todo resultado.
 * 3. Não altera follow-up normal, roteamento WhatsApp, catálogo ou conteúdo da tool.
 *
 * Uso: node fix-v16-69-tool-result-limpo.js
 * Teste sem PM2: node fix-v16-69-tool-result-limpo.js "C:\caminho\luna-soul.cjs"
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

const MARKER = 'v16.69-clean-tool-result';
const PORT = 3458;
const patchOnly = Boolean(process.argv[2]);
const target = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(
      process.env.USERPROFILE || os.homedir(),
      'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-soul.cjs'
    );

const contextAnchor = [
  '      if (!isStatelessApi) {',
  '        // v16.58-history-slim (owner 26/10): so AGORA + ANTES DESSA com rotulos;',
  '        // o resto do historico vive na conversa da aba (ver ANTIGAS).',
  '        this._lastUserInputById = this._lastUserInputById || {};',
  '        const _prevUi = this._lastUserInputById[followUpUserId] || null;',
  "        const _labeledUi = (_prevUi ? 'ANTIGAS: mensagens anteriores estao na conversa acima.\\nMENSAGEM ANTES DESSA: ' + _prevUi + '\\n\\n' : '') + 'MENSAGEM DE AGORA: ' + userInput;",
  '        this._lastUserInputById[followUpUserId] = userInput;',
  '        prompt = "[ROTEAMENTO — INEGOCIAVEL (v16.26-fix)]: toda resposta a um usuario vai pro CHAT de origem do cabecalho [chat: X | autor: Y] — o campo \'to\' do whatsappSendMessage = EXATAMENTE o nome do chat X. NUNCA pro privado do autor Y. (Ex.: autor Enoque no chat \'Production\' -> to=\'Production\', nao \'Enoque\'.) Prioridade MAIOR que qualquer padrao do historico.\\\\n\\\\n" + _labeledUi;',
  "        systemPrompt = isToolResult ? '[TOOL LOOP]' : '[FOLLOW UP]';",
  "        console.log(`[LUNA-PROMPT] kind=${isToolResult ? 'toolLoop' : 'followUp'}-light bytes=${Buffer.byteLength(prompt, 'utf8')}`);",
  '      }',
].join('\n');

const contextReplacement = [
  '      if (!isStatelessApi) {',
  `        // ${MARKER}: tool result NAO carrega historico, roteamento ou instrucoes.`,
  '        if (isToolResult) {',
  '          prompt = userInput;',
  "          systemPrompt = '[TOOL LOOP]';",
  "          console.log(`[LUNA-PROMPT] kind=toolLoop-clean bytes=${Buffer.byteLength(prompt, 'utf8')}`);",
  '        } else {',
  '          // v16.58-history-slim (owner 26/10): so AGORA + ANTES DESSA com rotulos;',
  '          // o resto do historico vive na conversa da aba (ver ANTIGAS).',
  '          this._lastUserInputById = this._lastUserInputById || {};',
  '          const _prevUi = this._lastUserInputById[followUpUserId] || null;',
  "          const _labeledUi = (_prevUi ? 'ANTIGAS: mensagens anteriores estao na conversa acima.\\nMENSAGEM ANTES DESSA: ' + _prevUi + '\\n\\n' : '') + 'MENSAGEM DE AGORA: ' + userInput;",
  '          this._lastUserInputById[followUpUserId] = userInput;',
  '          prompt = "[ROTEAMENTO — INEGOCIAVEL (v16.26-fix)]: toda resposta a um usuario vai pro CHAT de origem do cabecalho [chat: X | autor: Y] — o campo \'to\' do whatsappSendMessage = EXATAMENTE o nome do chat X. NUNCA pro privado do autor Y. (Ex.: autor Enoque no chat \'Production\' -> to=\'Production\', nao \'Enoque\'.) Prioridade MAIOR que qualquer padrao do historico.\\\\n\\\\n" + _labeledUi;',
  "          systemPrompt = '[FOLLOW UP]';",
  "          console.log(`[LUNA-PROMPT] kind=followUp-light bytes=${Buffer.byteLength(prompt, 'utf8')}`);",
  '        }',
  '      }',
].join('\n');

const footerAnchor = [
  '    // 2026-10-13 (decreto owner): TODO resultado de tool carrega o lembrete das',
  '    // meta-tools — o modelo nunca fica sem saber como re-olhar o próprio arsenal.',
  '    out += `\\n💡 suas tools: listTools {} (índice) · toolInfo {"name": "NOME"} (docs) · brainSearch {"query": "..."} (memória da empresa)`;',
].join('\n');

const footerReplacement = [
  '    // Resultado da tool termina no resultado real: nenhum rodape comercial/instrucional.',
].join('\n');

function count(text, part) {
  return text.split(part).length - 1;
}

function run(cmd, args, timeout = 30000) {
  if (process.platform === 'win32' && cmd === 'pm2') {
    const commandLine = ['pm2', ...args].join(' ');
    return execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', commandLine], {
      encoding: 'utf8', timeout, windowsHide: true,
    }).trim();
  }
  return execFileSync(cmd, args, {
    encoding: 'utf8', timeout, windowsHide: true,
  }).trim();
}

function syntaxCheck(file) {
  execFileSync(process.execPath, ['--check', file], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function pm2KernelPid() {
  const value = run('pm2', ['pid', 'luna-kernel']);
  const pid = Number(value.split(/\r?\n/).pop().trim());
  if (!Number.isInteger(pid) || pid <= 0) throw new Error(`PID invalido do PM2: ${value}`);
  return pid;
}

function listenerPids() {
  const out = run('netstat', ['-ano']);
  const pids = out.split(/\r?\n/)
    .filter(line => line.includes(`:${PORT}`) && line.includes('LISTENING'))
    .map(line => Number(line.trim().split(/\s+/).pop()))
    .filter(pid => Number.isInteger(pid) && pid > 0);
  return [...new Set(pids)];
}

function httpHealthy() {
  return new Promise(resolve => {
    const req = http.get({ hostname: '127.0.0.1', port: PORT, path: '/health', timeout: 3000 }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          const data = JSON.parse(body);
          resolve(res.statusCode === 200 && data.status === 'ok');
        } catch { resolve(false); }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  if (!fs.existsSync(target)) throw new Error(`Arquivo nao encontrado: ${target}`);
  const originalRaw = fs.readFileSync(target, 'utf8');
  const eol = originalRaw.includes('\r\n') ? '\r\n' : '\n';
  const original = originalRaw.replace(/\r\n/g, '\n');
  const already = original.includes(MARKER) && !original.includes(footerAnchor);
  let backup = null;

  if (already) {
    console.log('[OK] v16.69 ja aplicada — idempotente; nenhum byte alterado.');
  } else {
    const contextCount = count(original, contextAnchor);
    const footerCount = count(original, footerAnchor);
    if (contextCount !== 1 || footerCount !== 1) {
      throw new Error(
        `Ancora invalida: contexto=${contextCount}, rodape=${footerCount}; esperado 1 em cada. ` +
        'Nenhum arquivo foi alterado.'
      );
    }

    let updated = original.replace(contextAnchor, contextReplacement);
    updated = updated.replace(footerAnchor, footerReplacement);
    if (count(updated, MARKER) !== 1 || updated.includes(footerAnchor) || updated.includes(contextAnchor)) {
      throw new Error('Validacao interna do patch falhou. Nenhum arquivo foi alterado.');
    }

    backup = `${target}.bak-tool-result-limpo-${Date.now()}`;
    fs.writeFileSync(backup, originalRaw, 'utf8');
    const temp = `${target}.tmp-v16-69-${process.pid}.cjs`;
    try {
      fs.writeFileSync(temp, updated.replace(/\n/g, eol), 'utf8');
      syntaxCheck(temp);
      fs.renameSync(temp, target);
    } finally {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
    syntaxCheck(target);
    console.log(`[OK] v16.69 aplicada e sintaxe validada. Backup: ${backup}`);
  }

  if (patchOnly) {
    console.log('[OK] Modo de teste: PM2 ignorado.');
    return;
  }

  console.log('[RUNTIME] Reiniciando luna-kernel...');
  run('pm2', ['restart', 'luna-kernel'], 60000);
  const deadline = Date.now() + 75000;
  let current = 0;
  let owners = [];
  let healthy = false;
  while (Date.now() < deadline) {
    await sleep(2000);
    try {
      current = pm2KernelPid();
      owners = listenerPids();
      healthy = owners.length === 1 && owners[0] === current && await httpHealthy();
      if (healthy) break;
    } catch {}
  }
  console.log(`[RUNTIME] PM2 PID=${current || 'indefinido'}; listener(s)=${owners.join(',') || 'nenhum'}; HTTP=${healthy ? 'OK' : 'FALHOU'}`);
  if (!healthy) throw new Error('Aceitacao de runtime falhou: PID do PM2 = unico listener + /health OK sao obrigatorios.');

  console.log('[OK] Runtime aceito. Teste listTools novamente.');
  console.log('[ESPERADO] kind=toolLoop-clean; no Kimi somente [TOOL RESULT]...[/TOOL RESULT].');
  console.log('[PROIBIDO] ROTEAMENTO/ANTIGAS/MENSAGEM ANTES/Decida/suas tools dentro do retorno.');
  if (backup) console.log(`[ROLLBACK] copy /Y "${backup}" "${target}" && pm2 restart luna-kernel`);
}

main().catch(err => {
  console.error(`[FAIL] ${err.stack || err.message || err}`);
  process.exitCode = 1;
});
