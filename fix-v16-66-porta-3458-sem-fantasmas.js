'use strict';

/**
 * v16.66 — Porta 3458 sem processos fantasmas.
 *
 * 1. Exceções fatais deixam o PM2 reiniciar o processo (não ficam engolidas).
 * 2. SIGTERM/SIGINT fazem shutdown limpo, inclusive com conexões keep-alive.
 * 3. EADDRINUSE tem retry limitado; conflito persistente encerra, nunca finge online.
 * 4. Remove APENAS o órfão 19996 comprovado nesta investigação.
 * 5. Reinicia o kernel e prova que o PID do PM2 é o dono da 3458 + HTTP OK.
 *
 * Uso no Windows: node fix-v16-66-porta-3458-sem-fantasmas.js
 * Teste de patch: node fix-v16-66-porta-3458-sem-fantasmas.js "C:\caminho\luna-server.js"
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

const MARKER = 'v16.66-port-3458-single-owner';
const EXPECTED_ORPHAN_PID = 19996;
const PORT = 3458;
const isPatchOnly = Boolean(process.argv[2]);
const target = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(process.env.USERPROFILE || os.homedir(), 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-server.js');

const topAnchor = [
  '// v5.3-fix: KEEP-ALIVE — agent never dies unless Chrome is intentionally closed',
  'process.on(\'uncaughtException\', (err) => {',
  '  console.error(\'[LUNA-KEEP-ALIVE] Uncaught Exception:\', err.message);',
  '  console.error(err.stack);',
  '});',
  'process.on(\'unhandledRejection\', (reason, promise) => {',
  '  console.error(\'[LUNA-KEEP-ALIVE] Unhandled Rejection at:\', promise, \'reason:\', reason);',
  '});',
  '// Also catch SIGTERM/SIGINT to prevent accidental death',
  'process.on(\'SIGTERM\', () => {',
  '  console.log(\'[LUNA-KEEP-ALIVE] SIGTERM received — ignoring, agent stays alive\');',
  '});',
  'process.on(\'SIGINT\', () => {',
  '  console.log(\'[LUNA-KEEP-ALIVE] SIGINT received — ignoring, agent stays alive\');',
  '});',
].join('\n');

const topReplacement = [
  `// ${MARKER}: PM2 gerencia o ciclo de vida; erro fatal nunca vira processo zumbi.`,
  'process.on(\'uncaughtException\', (err) => {',
  '  console.error(\'[LUNA-FATAL] Uncaught Exception:\', err.stack || err);',
  '  process.exit(1);',
  '});',
  'process.on(\'unhandledRejection\', (reason) => {',
  '  console.error(\'[LUNA-FATAL] Unhandled Rejection:\', reason);',
  '  process.exit(1);',
  '});',
].join('\n');

const listenAnchor = [
  'server.listen(PORT, () => {',
  '  console.log(`🌙 Luna Web rodando em http://localhost:${PORT}`);',
  '  console.log(`   luna-dir: ${LUNA_DIR}`);',
  '  console.log(`   runtime:  ${RUNTIME_PATH}`);',
  '  console.log(\'\');',
  '  console.log(\'   Endpoints:\');',
  '  console.log(\'   - Chat:    POST /api/chat | GET /api/chat/stream (SSE)\');',
  '  console.log(\'   - Sessions: GET /api/chat/sessions | POST /api/chat/session\');',
  '  console.log(\'   - Config:  GET/POST /api/config\');',
  '  console.log(\'   - Tests:   GET /api/test/* | POST /api/system/*\');',
  '  console.log(\'   - Legacy:  GET /config.html\');',
  '  console.log(\'   - Ext WS:  ws://localhost:\' + PORT + \'/ext/ws\');',
  '  console.log(\'\');',
  '  console.log(\'   Frontend:\');',
  '  console.log(\'   - Serves luna-web/dist/ (SPA fallback)\');',
  '  console.log(\'\');',
  '});',
].join('\n');

const listenReplacement = [
  `// ${MARKER}: shutdown limpo + retry de listen + fail-fast sem falso online.`,
  'const LISTEN_MAX_RETRIES = 15;',
  'let listenRetries = 0;',
  'let listenRetryTimer = null;',
  'let shuttingDown = false;',
  '',
  'function onLunaListening() {',
  '  listenRetries = 0;',
  '  console.log(`🌙 Luna Web rodando em http://localhost:${PORT} (pid=${process.pid})`);',
  '  console.log(`   luna-dir: ${LUNA_DIR}`);',
  '  console.log(`   runtime:  ${RUNTIME_PATH}`);',
  '  console.log(\'\');',
  '  console.log(\'   Endpoints:\');',
  '  console.log(\'   - Chat:    POST /api/chat | GET /api/chat/stream (SSE)\');',
  '  console.log(\'   - Sessions: GET /api/chat/sessions | POST /api/chat/session\');',
  '  console.log(\'   - Config:  GET/POST /api/config\');',
  '  console.log(\'   - Tests:   GET /api/test/* | POST /api/system/*\');',
  '  console.log(\'   - Legacy:  GET /config.html\');',
  '  console.log(\'   - Ext WS:  ws://localhost:\' + PORT + \'/ext/ws\');',
  '  console.log(\'\');',
  '  console.log(\'   Frontend:\');',
  '  console.log(\'   - Serves luna-web/dist/ (SPA fallback)\');',
  '  console.log(\'\');',
  '}',
  '',
  'function gracefulLunaShutdown(signal) {',
  '  if (shuttingDown) return;',
  '  shuttingDown = true;',
  '  if (listenRetryTimer) clearTimeout(listenRetryTimer);',
  '  console.log(`[LUNA-SHUTDOWN] ${signal} recebido — fechando porta ${PORT} (pid=${process.pid})`);',
  '  const forceTimer = setTimeout(() => {',
  '    try { server.closeAllConnections(); } catch {}',
  '    process.exit(0);',
  '  }, 5000);',
  '  forceTimer.unref();',
  '  try {',
  '    server.close(() => {',
  '      clearTimeout(forceTimer);',
  '      process.exit(0);',
  '    });',
  '    try { server.closeIdleConnections(); } catch {}',
  '  } catch {',
  '    clearTimeout(forceTimer);',
  '    process.exit(0);',
  '  }',
  '}',
  'process.on(\'SIGTERM\', () => gracefulLunaShutdown(\'SIGTERM\'));',
  'process.on(\'SIGINT\', () => gracefulLunaShutdown(\'SIGINT\'));',
  '',
  'server.on(\'error\', (err) => {',
  '  if (shuttingDown) return;',
  '  if (err.code === \'EADDRINUSE\') {',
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
  '  console.error(\'[LUNA-LISTEN] Erro fatal no servidor:\', err.stack || err);',
  '  process.exit(1);',
  '});',
  '',
  'server.listen(PORT, onLunaListening);',
].join('\n');

function restoreEol(text, eol) {
  return eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text;
}

function syntaxCheck(file) {
  execFileSync(process.execPath, ['--check', file], { stdio: ['pipe', 'pipe', 'pipe'] });
}

function count(haystack, needle) {
  return haystack.split(needle).length - 1;
}

function run(cmd, args, timeout = 30000) {
  if (process.platform === 'win32' && cmd === 'pm2') {
    // Node no Windows recusa execFileSync('pm2.cmd') com EINVAL. Os comandos
    // PM2 aqui são fixos e não contêm entrada do usuário; o cmd.exe resolve o shim.
    const commandLine = ['pm2', ...args].join(' ');
    return execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', commandLine], {
      encoding: 'utf8', timeout, windowsHide: true,
    }).trim();
  }
  return execFileSync(cmd, args, { encoding: 'utf8', timeout, windowsHide: true }).trim();
}

function pm2KernelPid() {
  const value = run('pm2', ['pid', 'luna-kernel']);
  const pid = Number(value.split(/\r?\n/).pop().trim());
  if (!Number.isInteger(pid) || pid <= 0) throw new Error(`PM2 PID inválido: ${value}`);
  return pid;
}

function listenerPid() {
  const out = run('netstat', ['-ano']);
  const pids = out.split(/\r?\n/)
    .filter(line => line.includes(`:${PORT}`) && line.includes('LISTENING'))
    .map(line => Number(line.trim().split(/\s+/).pop()))
    .filter(pid => Number.isInteger(pid) && pid > 0);
  return [...new Set(pids)];
}

function httpHealthy() {
  return new Promise((resolve) => {
    const req = http.get({ hostname: '127.0.0.1', port: PORT, path: '/', timeout: 3000 }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function runtimeSingleOwnerHealthy() {
  try {
    const current = pm2KernelPid();
    const owners = listenerPid();
    return owners.length === 1 && owners[0] === current && await httpHealthy();
  } catch {
    return false;
  }
}

function pidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; }
}

function killOldPid(pid) {
  if (!pidAlive(pid)) {
    console.log(`[RUNTIME] PID ${pid} já encerrou.`);
    return;
  }
  console.log(`[RUNTIME] Encerrando PID antigo confirmado ${pid}...`);
  run('taskkill', ['/PID', String(pid), '/T', '/F']);
}

async function recoverRuntime() {
  const currentBefore = pm2KernelPid();
  const ownersBefore = listenerPid();
  console.log(`[RUNTIME] PM2 luna-kernel=${currentBefore}; dono(s) da ${PORT}=${ownersBefore.join(',') || 'nenhum'}`);

  if (ownersBefore.length > 1) {
    throw new Error(`Mais de um listener na ${PORT}: ${ownersBefore.join(',')}. Nenhum processo foi morto.`);
  }
  if (ownersBefore.length === 1 && ownersBefore[0] !== currentBefore && ownersBefore[0] !== EXPECTED_ORPHAN_PID) {
    throw new Error(`Dono inesperado da ${PORT}: ${ownersBefore[0]}. Esperado órfão comprovado ${EXPECTED_ORPHAN_PID}. Nenhum processo foi morto.`);
  }

  // O processo atual ainda roda o código ANTIGO que ignora SIGTERM. Parar no
  // PM2 impede autorestart durante a limpeza; depois removemos os dois PIDs
  // comprovados (o listener órfão e o ex-PM2 sem porta) antes de subir um só.
  console.log('[RUNTIME] Parando luna-kernel no PM2 para impedir autorestart durante a limpeza...');
  run('pm2', ['stop', 'luna-kernel'], 60000);
  const oldPids = [...new Set([...ownersBefore, currentBefore])];
  for (const pid of oldPids) killOldPid(pid);

  console.log('[RUNTIME] Subindo uma única instância com o código corrigido...');
  run('pm2', ['start', 'luna-kernel'], 60000);

  const deadline = Date.now() + 60000;
  let lastOwners = [];
  let current = 0;
  while (Date.now() < deadline) {
    await sleep(2000);
    try {
      current = pm2KernelPid();
      lastOwners = listenerPid();
      if (lastOwners.length === 1 && lastOwners[0] === current && await httpHealthy()) {
        const survivors = oldPids.filter(pidAlive);
        if (survivors.length) throw new Error(`PID(s) antigo(s) ainda vivo(s): ${survivors.join(',')}.`);
        console.log(`[OK] Dono único confirmado: PM2/PID ${current} escuta a ${PORT} e responde HTTP.`);
        console.log(`[OK] Fantasmas eliminados: ${oldPids.join(', ')} não estão mais vivos.`);
        return;
      }
    } catch {}
  }
  throw new Error(`Validação runtime expirou. PM2=${current || '?'}; listener(s)=${lastOwners.join(',') || 'nenhum'}.`);
}

(async () => {
  if (!fs.existsSync(target)) throw new Error(`Arquivo não encontrado: ${target}`);

  const original = fs.readFileSync(target, 'utf8');
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const normalized = original.replace(/\r\n/g, '\n');

  if (normalized.includes(MARKER)) {
    syntaxCheck(target);
    if (!isPatchOnly && process.platform === 'win32') {
      if (await runtimeSingleOwnerHealthy()) {
        console.log('[OK] v16.66 e runtime já estão íntegros — idempotente; nada alterado.');
      } else {
        console.log('[OK] Código v16.66 já aplicado; retomando somente a recuperação do runtime...');
        await recoverRuntime();
        console.log('[NEXT] Recarregue a extensão em chrome://extensions e teste listTools novamente.');
      }
    } else {
      console.log('[OK] v16.66 já aplicada — idempotente; nenhum arquivo ou processo alterado.');
    }
    return;
  }

  const topCount = count(normalized, topAnchor);
  const listenCount = count(normalized, listenAnchor);
  if (topCount !== 1 || listenCount !== 1) {
    throw new Error(`Âncoras inválidas: keepalive=${topCount}x, listen=${listenCount}x (esperado 1x cada). NADA foi alterado.`);
  }

  const patched = normalized.replace(topAnchor, topReplacement).replace(listenAnchor, listenReplacement);
  if (count(patched, MARKER) !== 2 || patched.includes('SIGTERM received — ignoring') || patched.includes('server.listen(PORT, () => {')) {
    throw new Error('Validação estrutural pós-patch falhou. NADA foi alterado.');
  }

  const backup = `${target}.bak-port3458-${Date.now()}`;
  const temp = `${target}.tmp-port3458-${process.pid}${path.extname(target) || '.js'}`;
  let substituted = false;

  try {
    fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
    fs.writeFileSync(temp, restoreEol(patched, eol), 'utf8');
    syntaxCheck(temp);
    fs.renameSync(temp, target);
    substituted = true;
    syntaxCheck(target);
  } catch (error) {
    try { if (fs.existsSync(temp)) fs.unlinkSync(temp); } catch {}
    if (substituted) fs.copyFileSync(backup, target);
    throw error;
  }

  console.log(`[OK] v16.66 aplicada e sintaxe validada: ${target}`);
  console.log(`[BACKUP] ${backup}`);

  if (!isPatchOnly) {
    if (process.platform !== 'win32') throw new Error('Recuperação runtime automática só é permitida no Windows.');
    await recoverRuntime();
    console.log('[NEXT] Recarregue a extensão em chrome://extensions e teste listTools novamente.');
  }
  console.log(`[ROLLBACK-CODIGO] cp "${backup}" "${target}" && pm2 restart luna-kernel`);
})().catch((error) => {
  console.error(`[FAIL] ${error.message}`);
  process.exit(1);
});
