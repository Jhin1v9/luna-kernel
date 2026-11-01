'use strict';

/**
 * v16.71 — Ciclo de vida oficial PM2/Windows: shutdown message + ready.
 * Compatível com pm2 restart luna-kernel e pm2 restart all.
 * O novo processo NUNCA mata o antigo. Limpeza de fantasmas só na migração,
 * com o PM2 parado e identidade do ocupante comprovada.
 *
 * Uso: node fix-v16-71-pm2-shutdown-ready.js
 * Teste sem PM2: node fix-v16-71-pm2-shutdown-ready.js "C:\caminho\luna-server.js"
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

const MARKER = 'v16.71-pm2-graceful-lifecycle';
const OLD_68 = '// v16.68-port-3458-self-healing:';
const OLD_70 = '// v16.70-external-port-lifecycle:';
const PORT = 3458;
const patchOnly = Boolean(process.argv[2]);
const repoRoot = path.join(process.env.USERPROFILE || os.homedir(), 'Documents', 'luna-kernel');
const target = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(repoRoot, 'packages', 'kernel', 'luna-server.js');
const ecosystemTarget = path.join(repoRoot, 'ecosystem.luna-kernel.config.js');

const HANDLER_66 = "server.on('error', (err) => {\n  if (shuttingDown) return;\n  if (err.code === 'EADDRINUSE') {\n    if (listenRetries >= LISTEN_MAX_RETRIES) {\n      console.error(`[LUNA-LISTEN] EADDRINUSE persistente na ${PORT} após ${LISTEN_MAX_RETRIES} tentativas — encerrando para o PM2 recuperar.`);\n      process.exit(1);\n      return;\n    }\n    listenRetries++;\n    const delay = Math.min(1000 * listenRetries, 5000);\n    console.error(`[LUNA-LISTEN] Porta ${PORT} ocupada — tentativa ${listenRetries}/${LISTEN_MAX_RETRIES} em ${delay}ms.`);\n    listenRetryTimer = setTimeout(() => server.listen(PORT, onLunaListening), delay);\n    return;\n  }\n  console.error('[LUNA-LISTEN] Erro fatal no servidor:', err.stack || err);\n  process.exit(1);\n});";
const ECOSYSTEM_SOURCE = "const path = require('path');\nconst ROOT = __dirname;\n\nmodule.exports = {\n  apps: [{\n    name: 'luna-kernel',\n    script: path.join(ROOT, 'packages', 'kernel', 'luna-server.js'),\n    cwd: path.join(ROOT, 'packages', 'kernel'),\n    instances: 1,\n    exec_mode: 'fork',\n    autorestart: true,\n    watch: false,\n    shutdown_with_message: true,\n    wait_ready: true,\n    kill_timeout: 10000,\n    listen_timeout: 30000,\n    max_restarts: 10,\n    min_uptime: '10s',\n    restart_delay: 3000,\n    max_memory_restart: '1G',\n    vizion: false,\n  }],\n};\n";

const readyAnchor = 'function onLunaListening() {\n  listenRetries = 0;';
const readyReplacement = [
  'function onLunaListening() {',
  '  listenRetries = 0;',
  '  // PM2 wait_ready: online somente depois do bind real da porta.',
  "  if (typeof process.send === 'function') process.send('ready');",
].join('\n');

const shutdownAnchor = [
  "process.on('SIGTERM', () => gracefulLunaShutdown('SIGTERM'));",
  "process.on('SIGINT', () => gracefulLunaShutdown('SIGINT'));",
].join('\n');
const shutdownReplacement = [
  shutdownAnchor,
  "process.on('message', (msg) => {",
  "  if (msg === 'shutdown' || (msg && msg.type === 'shutdown')) {",
  "    gracefulLunaShutdown('PM2 shutdown message');",
  '  }',
  '});',
].join('\n');

const handlerReplacement = [
  `// ${MARKER}: PM2 encerra o antigo; o novo nunca mata o ocupante.`,
  "server.on('error', (err) => {",
  '  if (shuttingDown) return;',
  "  if (err.code === 'EADDRINUSE') {",
  '    console.error(`[LUNA-LISTEN] Porta ${PORT} ocupada — saida explicita, sem retry e sem matar processo.`);',
  '    process.exit(1);',
  '    return;',
  '  }',
  "  console.error('[LUNA-LISTEN] Erro fatal no servidor:', err.stack || err);",
  '  process.exit(1);',
  '});',
].join('\n');

function count(text, part) { return text.split(part).length - 1; }

function run(cmd, args, timeout = 30000) {
  if (process.platform === 'win32' && cmd === 'pm2') {
    const commandLine = ['pm2', ...args].join(' ');
    return execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', commandLine], {
      encoding: 'utf8', timeout, windowsHide: true,
    }).trim();
  }
  return execFileSync(cmd, args, { encoding: 'utf8', timeout, windowsHide: true }).trim();
}

function syntaxCheck(file) {
  execFileSync(process.execPath, ['--check', file], { stdio: ['pipe', 'pipe', 'pipe'] });
}

function listenerPids() {
  const out = run('netstat', ['-ano']);
  const pids = out.split(/\r?\n/)
    .filter(line => line.includes(`:${PORT}`) && line.includes('LISTENING'))
    .map(line => Number(line.trim().split(/\s+/).pop()))
    .filter(pid => Number.isInteger(pid) && pid > 0);
  return [...new Set(pids)];
}

function processIdentity(pid) {
  const ps =
    '$p = Get-CimInstance Win32_Process -Filter "ProcessId=' + pid + '"; ' +
    'if ($null -eq $p) { exit 3 }; ' +
    '$p | Select-Object ProcessId,ParentProcessId,CreationDate,ExecutablePath,CommandLine | ConvertTo-Json -Compress';
  const out = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], 15000);
  return JSON.parse(out);
}

function validateResidual(pid) {
  let identity;
  try { identity = processIdentity(pid); }
  catch (error) { if (error.status === 3) return null; throw error; }
  const commandLine = String(identity.CommandLine || '');
  const normalized = commandLine.toLowerCase();
  const executable = String(identity.ExecutablePath || '').trim();
  const isNode = /(?:^|[\\/])node\.exe$/i.test(executable);
  const isPm2 = normalized.includes('processcontainerfork.js');
  const isLuna = normalized.includes('luna-server.js');
  if (!isNode || (!isPm2 && !isLuna)) {
    throw new Error(`Ocupante desconhecido/intocado: PID=${pid}; ${executable}; ${commandLine}`);
  }
  return identity;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function cleanResidualAfterStop() {
  let owners = listenerPids();
  if (!owners.length) return;
  console.log(`[MIGRACAO] PM2 parado; residual(is) na 3458: ${owners.join(',')}`);
  const validated = [];
  for (const pid of owners) {
    const identity = validateResidual(pid);
    if (identity) validated.push({ pid, identity });
  }
  for (const { pid, identity } of validated) {
    console.log(`[MIGRACAO] Removendo worker antigo comprovado PID=${pid}; ParentPID=${identity.ParentProcessId}`);
    try { run('taskkill', ['/PID', String(pid), '/T', '/F'], 15000); }
    catch (error) { if (listenerPids().includes(pid)) throw error; }
  }
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    owners = listenerPids();
    if (!owners.length) return;
    await sleep(250);
  }
  throw new Error(`Porta ainda ocupada apos limpeza de migracao: ${owners.join(',')}`);
}

function pm2KernelPid() {
  const value = run('pm2', ['pid', 'luna-kernel']);
  const pid = Number(value.split(/\r?\n/).pop().trim());
  if (!Number.isInteger(pid) || pid <= 0) throw new Error(`PID invalido do PM2: ${value}`);
  return pid;
}

function httpHealthy() {
  return new Promise(resolve => {
    const req = http.get({ hostname: '127.0.0.1', port: PORT, path: '/health', timeout: 3000 }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try { const data = JSON.parse(body); resolve(res.statusCode === 200 && data.status === 'ok'); }
        catch { resolve(false); }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

function pidAlive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code !== 'ESRCH'; }
}

async function waitSingleHealthy() {
  const deadline = Date.now() + 75000;
  let current = 0, owners = [];
  while (Date.now() < deadline) {
    await sleep(2000);
    try {
      current = pm2KernelPid();
      owners = listenerPids();
      if (owners.length === 1 && owners[0] === current && await httpHealthy()) return current;
    } catch {}
  }
  throw new Error(`Boot nao aceito: PM2=${current}; listeners=${owners.join(',') || 'nenhum'}.`);
}

async function requireStable(pid, seconds = 20) {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    await sleep(2500);
    const current = pm2KernelPid();
    const owners = listenerPids();
    if (current !== pid || owners.length !== 1 || owners[0] !== pid || !(await httpHealthy())) {
      throw new Error(`Instabilidade: esperado=${pid}; PM2=${current}; listeners=${owners.join(',') || 'nenhum'}.`);
    }
  }
}

async function restartAndAccept(label) {
  const previous = pm2KernelPid();
  console.log(`[TESTE ${label}] pm2 restart luna-kernel; PID antes=${previous}`);
  run('pm2', ['restart', 'luna-kernel'], 60000);
  const current = await waitSingleHealthy();
  if (current === previous) throw new Error(`PID nao mudou no restart ${label}.`);
  if (pidAlive(previous)) throw new Error(`PID anterior ${previous} continua vivo apos restart ${label}.`);
  await requireStable(current, 20);
  console.log(`[TESTE ${label}] APROVADO E ESTAVEL: PID=${current}; antigo morto; listener unico; HTTP OK.`);
}

function patchServer(original) {
  if (original.includes(MARKER) && original.includes("process.send('ready')") && original.includes("msg === 'shutdown'")) return null;
  if (count(original, readyAnchor) !== 1 || count(original, shutdownAnchor) !== 1) {
    throw new Error(`Ancoras de ready/shutdown invalidas: ${count(original, readyAnchor)}/${count(original, shutdownAnchor)}.`);
  }
  let updated = original.replace(readyAnchor, readyReplacement).replace(shutdownAnchor, shutdownReplacement);

  const start68 = updated.indexOf(OLD_68);
  const start70 = updated.indexOf(OLD_70);
  const start = start68 >= 0 ? start68 : start70;
  if (start >= 0) {
    const endAnchor = '\n\nserver.listen(PORT, onLunaListening);';
    const end = updated.indexOf(endAnchor, start);
    if (end < 0) throw new Error('Fim do handler antigo nao encontrado.');
    updated = updated.slice(0, start) + handlerReplacement + updated.slice(end);
  } else {
    if (count(updated, HANDLER_66) !== 1) throw new Error('Nenhum handler conhecido (v16.66/68/70) encontrado.');
    updated = updated.replace(HANDLER_66, handlerReplacement);
  }
  if (!updated.includes(MARKER) || updated.includes('reclaimStaleLunaPort')) throw new Error('Validacao do patch falhou.');
  return updated;
}

async function main() {
  if (!fs.existsSync(target)) throw new Error(`Arquivo nao encontrado: ${target}`);
  if (!patchOnly) {
    console.log('[SAFE] Parando luna-kernel antes da migracao...');
    run('pm2', ['stop', 'luna-kernel'], 60000);
  }

  const originalRaw = fs.readFileSync(target, 'utf8');
  const eol = originalRaw.includes('\r\n') ? '\r\n' : '\n';
  const original = originalRaw.replace(/\r\n/g, '\n');
  const updated = patchServer(original);
  let backup = null;
  if (updated === null) {
    console.log('[OK] v16.71 ja aplicada — idempotente.');
  } else {
    backup = `${target}.bak-pm2-lifecycle-${Date.now()}`;
    fs.writeFileSync(backup, originalRaw, 'utf8');
    const temp = `${target}.tmp-v16-71-${process.pid}.js`;
    try {
      fs.writeFileSync(temp, updated.replace(/\n/g, eol), 'utf8');
      syntaxCheck(temp);
      fs.renameSync(temp, target);
    } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
    syntaxCheck(target);
    console.log(`[OK] shutdown + ready aplicados; sintaxe validada. Backup: ${backup}`);
  }

  if (patchOnly) {
    console.log('[OK] Modo de teste: PM2 ignorado.');
    return;
  }

  const oldEco = fs.existsSync(ecosystemTarget) ? fs.readFileSync(ecosystemTarget, 'utf8') : null;
  if (oldEco !== ECOSYSTEM_SOURCE) {
    if (oldEco !== null) fs.writeFileSync(`${ecosystemTarget}.bak-${Date.now()}`, oldEco, 'utf8');
    fs.writeFileSync(ecosystemTarget, ECOSYSTEM_SOURCE, 'utf8');
  }
  syntaxCheck(ecosystemTarget);
  console.log(`[OK] Configuracao PM2 declarativa: ${ecosystemTarget}`);

  try {
    await cleanResidualAfterStop();
    run('pm2', ['delete', 'luna-kernel'], 60000);
    run('pm2', ['start', ecosystemTarget], 60000);
    const first = await waitSingleHealthy();
    await requireStable(first, 20);
    console.log(`[BOOT] APROVADO E ESTAVEL: PID=${first}`);

    await restartAndAccept('1/2');
    await restartAndAccept('2/2');
    run('pm2', ['save'], 60000);
    console.log('[OK] CONFIGURACAO SALVA NO PM2.');
    console.log('[OK] pm2 restart luna-kernel aprovado duas vezes; pm2 restart all usa a mesma configuracao.');
  } catch (error) {
    try { run('pm2', ['stop', 'luna-kernel'], 60000); } catch {}
    throw error;
  }
  if (backup) console.log(`[ROLLBACK-CODIGO] copy /Y "${backup}" "${target}"`);
}

main().catch(error => {
  console.error(`[FAIL] ${error.stack || error.message || error}`);
  process.exitCode = 1;
});
