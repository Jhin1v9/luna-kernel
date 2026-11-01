'use strict';

/**
 * v16.67 — Handler canônico da extensão (fim do "0 sessões" com polls ativos).
 *
 * Causa-raiz: apps/dashboard/luna-chat-routes.js exigia './luna-server' ANTES
 * de consultar global.__lunaApp. Quando o servidor ativo era o do kernel, isso
 * carregava apps/dashboard/luna-server.js, criava um segundo servidor/handler
 * e sobrescrevia o app global. O poll usava um handler; a soul consultava outro.
 *
 * Uso: node fix-v16-67-handler-canonico.js
 * Teste sem PM2: node fix-v16-67-handler-canonico.js "C:\caminho\luna-chat-routes.js"
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

const MARKER = 'v16.67-canonical-extension-handler';
const PORT = 3458;
const patchOnly = Boolean(process.argv[2]);
const target = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(
      process.env.USERPROFILE || os.homedir(),
      'Documents', 'luna-kernel', 'apps', 'dashboard', 'luna-chat-routes.js'
    );

const anchor = "      const expressApp = require('./luna-server').app || global.__lunaApp;";
const replacement = [
  `      // ${MARKER}: o app ativo e o handler com as sessoes reais vem primeiro.`,
  `      // require('./luna-server') fica so como fallback standalone; carrega-lo`,
  `      // antes criava um segundo servidor/handler vazio e sequestrava o global.`,
  "      const expressApp = global.__lunaApp || require('./luna-server').app;",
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
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error(`PID invalido retornado pelo PM2: ${value}`);
  }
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
    const req = http.get({
      hostname: '127.0.0.1', port: PORT, path: '/health', timeout: 3000,
    }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          const data = JSON.parse(body);
          resolve(res.statusCode === 200 && data.status === 'ok');
        } catch {
          resolve(false);
        }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  if (!fs.existsSync(target)) {
    throw new Error(`Arquivo nao encontrado: ${target}`);
  }

  const originalRaw = fs.readFileSync(target, 'utf8');
  const eol = originalRaw.includes('\r\n') ? '\r\n' : '\n';
  const original = originalRaw.replace(/\r\n/g, '\n');
  const already = original.includes(MARKER) &&
    original.includes("const expressApp = global.__lunaApp || require('./luna-server').app;");

  let backup = null;
  if (already && count(original, anchor) === 0) {
    console.log('[OK] v16.67 ja aplicada — idempotente; nenhum byte alterado.');
  } else {
    if (count(original, anchor) !== 1) {
      throw new Error(
        `Ancora invalida: esperada exatamente 1 ocorrencia, encontrada ${count(original, anchor)}. ` +
        'Nenhum arquivo foi alterado.'
      );
    }
    if (already) {
      throw new Error('Marcador v16.67 presente, mas a ancora antiga tambem existe. Revisao manual necessaria.');
    }

    const updated = original.replace(anchor, replacement);
    if (count(updated, anchor) !== 0 || count(updated, MARKER) !== 1) {
      throw new Error('Validacao interna do patch falhou. Nenhum arquivo foi alterado.');
    }

    backup = `${target}.bak-handler-canonico-${Date.now()}`;
    fs.writeFileSync(backup, originalRaw, 'utf8');

    const temp = `${target}.tmp-v16-67-${process.pid}.js`;
    try {
      fs.writeFileSync(temp, updated.replace(/\n/g, eol), 'utf8');
      syntaxCheck(temp);
      fs.renameSync(temp, target);
    } finally {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
    syntaxCheck(target);
    console.log(`[OK] v16.67 aplicada e sintaxe validada. Backup: ${backup}`);
  }

  if (patchOnly) {
    console.log('[OK] Modo de teste: PM2 e verificacao de runtime ignorados.');
    return;
  }

  console.log('[RUNTIME] Reiniciando luna-kernel com o handler canonico...');
  run('pm2', ['restart', 'luna-kernel'], 60000);

  const deadline = Date.now() + 60000;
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

  console.log(`[RUNTIME] PM2 luna-kernel PID=${current || 'indefinido'}`);
  console.log(`[RUNTIME] Listener(s) 3458=${owners.join(',') || 'nenhum'}; HTTP=${healthy ? 'OK' : 'FALHOU'}`);
  if (!healthy) {
    throw new Error(
      'Patch aplicado, mas a aceitacao de runtime falhou: e necessario um unico listener, ' +
      'com PID igual ao do PM2 e /health OK.'
    );
  }

  console.log('[OK] Runtime aceito: um kernel, um dono da 3458 e HTTP saudavel.');
  console.log('[PROXIMO] Recarregue a extensao e teste listTools novamente.');
  console.log('[LOGS] Na nova tentativa deve aparecer "tool result -> extensao", nao "0 sessoes".');
  if (backup) {
    console.log(`[ROLLBACK] copy /Y "${backup}" "${target}" && pm2 restart luna-kernel`);
  }
}

main().catch(err => {
  console.error(`[FAIL] ${err.stack || err.message || err}`);
  process.exitCode = 1;
});
