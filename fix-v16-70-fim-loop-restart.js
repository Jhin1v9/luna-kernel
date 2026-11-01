'use strict';

/**
 * v16.70 — Remove a autorrecuperação interna que brigava com o PM2.
 * Mantém v16.69 (tool result limpo), instala restart externo seguro e exige
 * 30 segundos de estabilidade com o mesmo PID/listener.
 *
 * Uso: node fix-v16-70-fim-loop-restart.js
 * Teste sem PM2: node fix-v16-70-fim-loop-restart.js "C:\caminho\luna-server.js"
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const OLD_MARKER = '// v16.68-port-3458-self-healing:';
const MARKER = 'v16.70-external-port-lifecycle';
const patchOnly = Boolean(process.argv[2]);
const target = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(process.env.USERPROFILE || os.homedir(), 'Documents', 'luna-kernel', 'packages', 'kernel', 'luna-server.js');
const safeTarget = path.join(process.env.USERPROFILE || os.homedir(), 'Documents', 'luna-kernel', 'restart-luna-kernel-seguro.js');

const replacement = [
  `// ${MARKER}: somente o restart externo pode remover workers; kernel nunca mata.`,
  "server.on('error', (err) => {",
  '  if (shuttingDown) return;',
  "  if (err.code === 'EADDRINUSE') {",
  '    console.error(`[LUNA-LISTEN] Porta ${PORT} ocupada — encerrando sem retry e sem matar ninguem. Use restart-luna-kernel-seguro.js.`);',
  '    process.exit(1);',
  '    return;',
  '  }',
  "  console.error('[LUNA-LISTEN] Erro fatal no servidor:', err.stack || err);",
  '  process.exit(1);',
  '});',
].join('\n');

const SAFE_RESTART_SOURCE = "'use strict';\n\n/**\n * Restart externo seguro do Luna Kernel no Windows/PM2.\n * O PM2 fica STOPPED durante a limpeza; o kernel nunca mata outro processo.\n * Uso: node restart-luna-kernel-seguro.js\n */\n\nconst fs = require('fs');\nconst os = require('os');\nconst path = require('path');\nconst http = require('http');\nconst { execFileSync } = require('child_process');\n\nconst PORT = 3458;\nconst LOCK = path.join(os.tmpdir(), 'luna-kernel-safe-restart.lock');\nlet lockFd = null;\n\nfunction run(cmd, args, timeout = 30000) {\n  if (process.platform === 'win32' && cmd === 'pm2') {\n    const commandLine = ['pm2', ...args].join(' ');\n    return execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', commandLine], {\n      encoding: 'utf8', timeout, windowsHide: true,\n    }).trim();\n  }\n  return execFileSync(cmd, args, { encoding: 'utf8', timeout, windowsHide: true }).trim();\n}\n\nconst sleep = ms => new Promise(resolve => setTimeout(resolve, ms));\n\nfunction pidAlive(pid) {\n  try { process.kill(pid, 0); return true; }\n  catch (error) { return error.code !== 'ESRCH'; }\n}\n\nfunction acquireLock() {\n  if (fs.existsSync(LOCK)) {\n    try {\n      const data = JSON.parse(fs.readFileSync(LOCK, 'utf8'));\n      if (data.pid && data.pid !== process.pid && pidAlive(data.pid)) {\n        throw new Error(`Outro restart seguro esta em andamento (PID ${data.pid}).`);\n      }\n    } catch (error) {\n      if (error.message.includes('Outro restart seguro')) throw error;\n    }\n    fs.unlinkSync(LOCK);\n  }\n  lockFd = fs.openSync(LOCK, 'wx');\n  fs.writeFileSync(lockFd, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));\n}\n\nfunction releaseLock() {\n  try { if (lockFd !== null) fs.closeSync(lockFd); } catch {}\n  try { if (fs.existsSync(LOCK)) fs.unlinkSync(LOCK); } catch {}\n}\n\nfunction pm2KernelPid() {\n  const value = run('pm2', ['pid', 'luna-kernel']);\n  const pid = Number(value.split(/\\r?\\n/).pop().trim());\n  if (!Number.isInteger(pid) || pid <= 0) throw new Error(`PID invalido do PM2: ${value}`);\n  return pid;\n}\n\nfunction listenerPids() {\n  const out = run('netstat', ['-ano']);\n  const pids = out.split(/\\r?\\n/)\n    .filter(line => line.includes(`:${PORT}`) && line.includes('LISTENING'))\n    .map(line => Number(line.trim().split(/\\s+/).pop()))\n    .filter(pid => Number.isInteger(pid) && pid > 0);\n  return [...new Set(pids)];\n}\n\nfunction processIdentity(pid) {\n  const ps =\n    '$p = Get-CimInstance Win32_Process -Filter \"ProcessId=' + pid + '\"; ' +\n    'if ($null -eq $p) { exit 3 }; ' +\n    '$p | Select-Object ProcessId,ParentProcessId,CreationDate,ExecutablePath,CommandLine | ConvertTo-Json -Compress';\n  const out = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], 15000);\n  return JSON.parse(out);\n}\n\nfunction validateStaleWorker(pid) {\n  let identity;\n  try { identity = processIdentity(pid); }\n  catch (error) {\n    if (error.status === 3) return null;\n    throw error;\n  }\n  const commandLine = String(identity.CommandLine || '');\n  const normalized = commandLine.toLowerCase();\n  const executable = String(identity.ExecutablePath || '').trim();\n  const isNode = /(?:^|[\\\\/])node\\.exe$/i.test(executable);\n  const isPm2Worker = normalized.includes('processcontainerfork.js');\n  const isLunaServer = normalized.includes('luna-server.js');\n  if (!isNode || (!isPm2Worker && !isLunaServer)) {\n    throw new Error(\n      `Ocupante desconhecido na ${PORT}; NADA foi morto. PID=${pid}; ` +\n      `ExecutablePath=${executable}; CommandLine=${commandLine}`\n    );\n  }\n  return identity;\n}\n\nasync function cleanStoppedListeners() {\n  let owners = listenerPids();\n  if (owners.length === 0) {\n    console.log('[SAFE] Nenhum listener residual na 3458.');\n    return;\n  }\n  console.log(`[SAFE] PM2 parado; listener(s) residual(is): ${owners.join(',')}`);\n  const validated = [];\n  for (const pid of owners) {\n    const identity = validateStaleWorker(pid);\n    if (identity) validated.push({ pid, identity });\n  }\n  for (const { pid, identity } of validated) {\n    console.log(`[SAFE] Removendo worker residual confirmado PID=${pid}; ParentPID=${identity.ParentProcessId}`);\n    try { run('taskkill', ['/PID', String(pid), '/T', '/F'], 15000); }\n    catch (error) {\n      if (listenerPids().includes(pid)) throw error;\n    }\n  }\n\n  const deadline = Date.now() + 15000;\n  while (Date.now() < deadline) {\n    owners = listenerPids();\n    if (owners.length === 0) {\n      console.log('[SAFE] Porta 3458 livre.');\n      return;\n    }\n    await sleep(250);\n  }\n  throw new Error(`A porta continua ocupada apos a limpeza: ${owners.join(',')}`);\n}\n\nfunction httpHealthy() {\n  return new Promise(resolve => {\n    const req = http.get({ hostname: '127.0.0.1', port: PORT, path: '/health', timeout: 3000 }, res => {\n      let body = '';\n      res.setEncoding('utf8');\n      res.on('data', chunk => { body += chunk; });\n      res.on('end', () => {\n        try {\n          const data = JSON.parse(body);\n          resolve(res.statusCode === 200 && data.status === 'ok');\n        } catch { resolve(false); }\n      });\n    });\n    req.on('timeout', () => { req.destroy(); resolve(false); });\n    req.on('error', () => resolve(false));\n  });\n}\n\nasync function waitHealthy() {\n  const deadline = Date.now() + 75000;\n  let current = 0;\n  let owners = [];\n  while (Date.now() < deadline) {\n    await sleep(2000);\n    try {\n      current = pm2KernelPid();\n      owners = listenerPids();\n      if (owners.length === 1 && owners[0] === current && await httpHealthy()) return current;\n    } catch {}\n  }\n  throw new Error(`Boot nao aceito: PM2 PID=${current}; listeners=${owners.join(',') || 'nenhum'}; /health nao estabilizou.`);\n}\n\nasync function requireStable(pid, seconds = 30) {\n  const deadline = Date.now() + seconds * 1000;\n  while (Date.now() < deadline) {\n    await sleep(2500);\n    const current = pm2KernelPid();\n    const owners = listenerPids();\n    if (current !== pid || owners.length !== 1 || owners[0] !== pid || !(await httpHealthy())) {\n      throw new Error(`Instabilidade: PID esperado=${pid}; PM2 atual=${current}; listeners=${owners.join(',') || 'nenhum'}.`);\n    }\n  }\n  console.log(`[SAFE] ESTAVEL por ${seconds}s: PID=${pid}, listener unico, /health OK.`);\n}\n\nasync function main() {\n  if (process.platform !== 'win32') throw new Error('Este restart seguro foi feito para o Windows/PM2 do Abner.');\n  acquireLock();\n  try {\n    console.log('[SAFE] Parando luna-kernel; autorestart fica fora da limpeza.');\n    run('pm2', ['stop', 'luna-kernel'], 60000);\n    await cleanStoppedListeners();\n    console.log('[SAFE] Iniciando uma unica instancia...');\n    run('pm2', ['start', 'luna-kernel'], 60000);\n    const pid = await waitHealthy();\n    console.log(`[SAFE] Boot aceito: PM2 PID=${pid}, dono unico da 3458.`);\n    await requireStable(pid, 30);\n    console.log('[OK] RESTART SEGURO CONCLUIDO.');\n  } catch (error) {\n    try { run('pm2', ['stop', 'luna-kernel'], 60000); } catch {}\n    throw error;\n  } finally {\n    releaseLock();\n  }\n}\n\nmain().catch(error => {\n  console.error(`[FAIL] ${error.stack || error.message || error}`);\n  process.exitCode = 1;\n});\n";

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

function main() {
  if (!fs.existsSync(target)) throw new Error(`Arquivo nao encontrado: ${target}`);

  // Primeira acao operacional: interrompe o loop ANTES de editar/reiniciar.
  if (!patchOnly) {
    console.log('[SAFE] Parando luna-kernel para interromper o loop...');
    run('pm2', ['stop', 'luna-kernel'], 60000);
  }

  const originalRaw = fs.readFileSync(target, 'utf8');
  const eol = originalRaw.includes('\r\n') ? '\r\n' : '\n';
  const original = originalRaw.replace(/\r\n/g, '\n');
  let backup = null;

  if (original.includes(MARKER) && !original.includes(OLD_MARKER)) {
    console.log('[OK] v16.70 ja aplicada — codigo idempotente.');
  } else {
    const start = original.indexOf(OLD_MARKER);
    const endAnchor = '\n\nserver.listen(PORT, onLunaListening);';
    const end = start >= 0 ? original.indexOf(endAnchor, start) : -1;
    if (start < 0 || end < 0 || original.indexOf(OLD_MARKER, start + 1) >= 0) {
      throw new Error('Regiao v16.68 nao encontrada de forma unica. Nenhum arquivo foi alterado.');
    }

    const updated = original.slice(0, start) + replacement + original.slice(end);
    if (!updated.includes(MARKER) || updated.includes(OLD_MARKER) || updated.includes('reclaimStaleLunaPort')) {
      throw new Error('Validacao interna do rollback v16.70 falhou.');
    }

    backup = `${target}.bak-external-lifecycle-${Date.now()}`;
    fs.writeFileSync(backup, originalRaw, 'utf8');
    const temp = `${target}.tmp-v16-70-${process.pid}.js`;
    try {
      fs.writeFileSync(temp, updated.replace(/\n/g, eol), 'utf8');
      syntaxCheck(temp);
      fs.renameSync(temp, target);
    } finally {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
    syntaxCheck(target);
    console.log(`[OK] Guard interno removido; sintaxe validada. Backup: ${backup}`);
  }

  if (patchOnly) {
    console.log('[OK] Modo de teste: instalacao/restart externos ignorados.');
    return;
  }

  const currentSafe = fs.existsSync(safeTarget) ? fs.readFileSync(safeTarget, 'utf8') : null;
  if (currentSafe !== SAFE_RESTART_SOURCE) {
    if (currentSafe !== null) {
      const safeBackup = `${safeTarget}.bak-${Date.now()}`;
      fs.writeFileSync(safeBackup, currentSafe, 'utf8');
      console.log(`[BACKUP] restart externo anterior: ${safeBackup}`);
    }
    const tempSafe = `${safeTarget}.tmp-${process.pid}.js`;
    try {
      fs.writeFileSync(tempSafe, SAFE_RESTART_SOURCE, 'utf8');
      syntaxCheck(tempSafe);
      fs.renameSync(tempSafe, safeTarget);
    } finally {
      if (fs.existsSync(tempSafe)) fs.unlinkSync(tempSafe);
    }
  }
  syntaxCheck(safeTarget);
  console.log(`[OK] Restart externo instalado: ${safeTarget}`);

  execFileSync(process.execPath, [safeTarget], { stdio: 'inherit', windowsHide: false });

  console.log('[OK] LOOP ENCERRADO E INSTANCIA ESTAVEL.');
  console.log('[REGRA] Nao use mais "pm2 restart luna-kernel".');
  console.log('[REGRA] Para reiniciar: node restart-luna-kernel-seguro.js');
  if (backup) console.log(`[ROLLBACK-CODIGO] copy /Y "${backup}" "${target}"`);
}

try { main(); }
catch (error) {
  console.error(`[FAIL] ${error.stack || error.message || error}`);
  process.exitCode = 1;
}
