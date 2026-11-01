'use strict';

/**
 * v16.68 — Autorrecuperação permanente da porta 3458 no Windows/PM2.
 *
 * Em EADDRINUSE, o kernel sob PM2 identifica o ocupante. Só remove a árvore
 * quando for Node + ProcessContainerFork.js (worker PM2) ou luna-server.js.
 * Processo desconhecido: nenhum kill, saída explícita. Uma recuperação por boot.
 *
 * Uso: node fix-v16-68-autorrecuperacao-porta-3458.js
 * Teste sem PM2: node fix-v16-68-autorrecuperacao-porta-3458.js "C:\caminho\luna-server.js"
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

const MARKER = 'v16.68-port-3458-self-healing';
const PORT = 3458;
const patchOnly = Boolean(process.argv[2]);
const target = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(
      process.env.USERPROFILE || os.homedir(),
      'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-server.js'
    );

const retriesAnchor = 'const LISTEN_MAX_RETRIES = 15;';
const retriesReplacement = 'const LISTEN_MAX_RETRIES = 1; // uma recuperacao real; conflito persistente = falha explicita';

const handlerAnchor = [
  "server.on('error', (err) => {",
  '  if (shuttingDown) return;',
  "  if (err.code === 'EADDRINUSE') {",
  '    if (listenRetries >= LISTEN_MAX_RETRIES) {',
  '      console.error(`[LUNA-LISTEN] EADDRINUSE persistente na ${PORT} após ${LISTEN_MAX_RETRIES} tentativas — encerrando para o PM2 recuperar.`);',
  '      process.exit(1);',
  '      return;',
  '    }',
  '    listenRetries++;',
  '    const delay = Math.min(1000 * listenRetries, 5000);',
  '    console.error(`[LUNA-LISTEN] Porta ${PORT} ocupada — tentativa ${listenRetries}/${LISTEN_MAX_RETRIES} em ${delay}ms.`);',
  '    listenRetryTimer = setTimeout(() => server.listen(PORT, onLunaListening), delay);',
  '    return;',
  '  }',
  "  console.error('[LUNA-LISTEN] Erro fatal no servidor:', err.stack || err);",
  '  process.exit(1);',
  '});',
].join('\n');

const handlerReplacement = [
  `// ${MARKER}: recupera apenas workers Luna/PM2 comprovados; nunca mata desconhecido.`,
  'function lunaPortListenerPids() {',
  "  const out = require('child_process').execFileSync('netstat', ['-ano'], {",
  "    encoding: 'utf8', windowsHide: true, timeout: 10000,",
  '  });',
  '  const pids = out.split(/\\r?\\n/)',
  "    .filter(line => line.includes(`:${PORT}`) && line.includes('LISTENING'))",
  '    .map(line => Number(line.trim().split(/\\s+/).pop()))',
  '    .filter(pid => Number.isInteger(pid) && pid > 0 && pid !== process.pid);',
  '  return [...new Set(pids)];',
  '}',
  '',
  'function windowsProcessIdentity(pid) {',
  '  const ps =',
  '    \'$p = Get-CimInstance Win32_Process -Filter "ProcessId=\' + pid + \'"; \' +',
  "    'if ($null -eq $p) { exit 3 }; ' +",
  "    '$p | Select-Object ProcessId,ParentProcessId,CreationDate,ExecutablePath,CommandLine | ConvertTo-Json -Compress';",
  "  const out = require('child_process').execFileSync('powershell.exe', [",
  "    '-NoProfile', '-NonInteractive', '-Command', ps,",
  "  ], { encoding: 'utf8', windowsHide: true, timeout: 15000 });",
  '  return JSON.parse(out);',
  '}',
  '',
  'async function reclaimStaleLunaPort() {',
  "  if (process.platform !== 'win32') {",
  "    throw new Error('Recuperacao automatica so e permitida no Windows; conflito sera fatal.');",
  '  }',
  '  if (!process.env.PM2_USAGE && process.env.pm_id === undefined) {',
  "    throw new Error('Fora do PM2: o kernel nao remove outro processo automaticamente.');",
  '  }',
  '',
  '  const owners = lunaPortListenerPids();',
  '  if (owners.length === 0) return; // corrida: o ocupante saiu antes da inspecao',
  '  if (owners.length !== 1) {',
  "    throw new Error(`Mais de um listener na ${PORT}: ${owners.join(',')}; nenhum processo foi removido.`);",
  '  }',
  '',
  '  const pid = owners[0];',
  '  let identity;',
  '  try {',
  '    identity = windowsProcessIdentity(pid);',
  '  } catch (error) {',
  '    if (error && error.status === 3) return; // morreu entre netstat e CIM',
  '    throw error;',
  '  }',
  '',
  "  const commandLine = String(identity.CommandLine || '');",
  '  const normalizedCommand = commandLine.toLowerCase();',
  "  const executable = String(identity.ExecutablePath || '').trim();",
  '  const isNode = /(?:^|[\\\\/])node\\.exe$/i.test(executable);',
  "  const isPm2Worker = normalizedCommand.includes('processcontainerfork.js');",
  "  const isLunaServer = normalizedCommand.includes('luna-server.js');",
  '',
  '  if (!isNode || (!isPm2Worker && !isLunaServer)) {',
  '    throw new Error(',
  "      `Ocupante desconhecido/intocado na ${PORT}: PID=${pid}; ` +",
  '      `ExecutablePath=${executable}; CommandLine=${commandLine}`',
  '    );',
  '  }',
  '',
  '  console.warn(',
  "    `[LUNA-PORT-GUARD] Worker antigo confirmado na ${PORT}: PID=${pid}; ` +",
  '    `ParentPID=${identity.ParentProcessId}; removendo somente essa arvore.`',
  '  );',
  '  try {',
  "    require('child_process').execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], {",
  "      encoding: 'utf8', windowsHide: true, timeout: 15000,",
  '    });',
  '  } catch (error) {',
  '    if (lunaPortListenerPids().includes(pid)) throw error;',
  '  }',
  '',
  '  for (let attempt = 0; attempt < 40; attempt++) {',
  '    if (lunaPortListenerPids().length === 0) {',
  "      console.log(`[LUNA-PORT-GUARD] Porta ${PORT} liberada; novo kernel assumira.`);",
  '      return;',
  '    }',
  '    await new Promise(resolve => setTimeout(resolve, 250));',
  '  }',
  "  throw new Error(`PID ${pid} foi sinalizado, mas a porta ${PORT} nao liberou em 10s.`);",
  '}',
  '',
  "server.on('error', (err) => {",
  '  if (shuttingDown) return;',
  "  if (err.code === 'EADDRINUSE') {",
  '    if (listenRetries >= LISTEN_MAX_RETRIES) {',
  '      console.error(`[LUNA-LISTEN] EADDRINUSE persistente na ${PORT} apos recuperacao — encerrando sem fingir online.`);',
  '      process.exit(1);',
  '      return;',
  '    }',
  '    listenRetries++;',
  '    console.error(`[LUNA-PORT-GUARD] Porta ${PORT} ocupada — validando o ocupante antes de qualquer acao.`);',
  '    reclaimStaleLunaPort()',
  '      .then(() => {',
  '        if (shuttingDown) return;',
  '        listenRetryTimer = setTimeout(() => {',
  '          if (!shuttingDown) server.listen(PORT, onLunaListening);',
  '        }, 1000);',
  '      })',
  '      .catch(reclaimError => {',
  "        console.error('[LUNA-PORT-GUARD] Recuperacao recusada/falhou:', reclaimError.stack || reclaimError);",
  '        process.exit(1);',
  '      });',
  '    return;',
  '  }',
  "  console.error('[LUNA-LISTEN] Erro fatal no servidor:', err.stack || err);",
  '  process.exit(1);',
  '});',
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

function pidAlive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code !== 'ESRCH'; }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function restartAndAccept(label) {
  const previous = pm2KernelPid();
  console.log(`[TESTE ${label}] PID antes=${previous}; executando pm2 restart luna-kernel...`);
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

  console.log(`[TESTE ${label}] PID depois=${current || 'indefinido'}; listener(s)=${owners.join(',') || 'nenhum'}; HTTP=${healthy ? 'OK' : 'FALHOU'}`);
  if (!healthy) {
    throw new Error(`Restart ${label} falhou: PM2 PID precisa ser o unico dono da ${PORT} e /health precisa responder OK.`);
  }
  if (current === previous) {
    throw new Error(`Restart ${label} nao trocou o PID ${previous}; teste inconclusivo.`);
  }
  if (pidAlive(previous)) {
    throw new Error(`Restart ${label}: PID anterior ${previous} continua vivo; fantasma nao aceito.`);
  }
  console.log(`[TESTE ${label}] APROVADO: PID anterior morreu, novo PID e dono unico e HTTP esta saudavel.`);
  return current;
}

async function main() {
  if (!fs.existsSync(target)) throw new Error(`Arquivo nao encontrado: ${target}`);

  const originalRaw = fs.readFileSync(target, 'utf8');
  const eol = originalRaw.includes('\r\n') ? '\r\n' : '\n';
  const original = originalRaw.replace(/\r\n/g, '\n');
  const already = original.includes(MARKER);
  let backup = null;

  if (already && count(original, handlerAnchor) === 0 && count(original, retriesAnchor) === 0) {
    console.log('[OK] v16.68 ja aplicada — codigo idempotente; validando runtime novamente.');
  } else {
    if (count(original, retriesAnchor) !== 1 || count(original, handlerAnchor) !== 1) {
      throw new Error(
        `Ancora v16.66 invalida: retries=${count(original, retriesAnchor)}, handler=${count(original, handlerAnchor)}. ` +
        'Esperado 1 em cada. Nenhum arquivo foi alterado.'
      );
    }

    let updated = original.replace(retriesAnchor, retriesReplacement);
    updated = updated.replace(handlerAnchor, handlerReplacement);
    if (count(updated, MARKER) !== 1 || count(updated, handlerAnchor) !== 0 || count(updated, retriesAnchor) !== 0) {
      throw new Error('Validacao interna do patch falhou. Nenhum arquivo foi alterado.');
    }

    backup = `${target}.bak-port-selfhealing-${Date.now()}`;
    fs.writeFileSync(backup, originalRaw, 'utf8');
    const temp = `${target}.tmp-v16-68-${process.pid}.js`;
    try {
      fs.writeFileSync(temp, updated.replace(/\n/g, eol), 'utf8');
      syntaxCheck(temp);
      fs.renameSync(temp, target);
    } finally {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
    syntaxCheck(target);
    console.log(`[OK] v16.68 aplicada e sintaxe validada. Backup: ${backup}`);
  }

  if (patchOnly) {
    console.log('[OK] Modo de teste: PM2 e restarts ignorados.');
    return;
  }

  await restartAndAccept('1/2');
  await restartAndAccept('2/2');

  console.log('[OK] AUTORRECUPERACAO ACEITA NOS DOIS RESTARTS CONSECUTIVOS.');
  console.log('[OK] A partir de agora, EADDRINUSE valida e remove apenas worker Luna/PM2 antigo; desconhecido fica intacto.');
  if (backup) {
    console.log(`[ROLLBACK] copy /Y "${backup}" "${target}" && pm2 restart luna-kernel`);
  }
}

main().catch(err => {
  console.error(`[FAIL] ${err.stack || err.message || err}`);
  process.exitCode = 1;
});
