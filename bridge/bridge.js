#!/usr/bin/env node
/**
 * luna-bridge v5.0.0 — HTTP bridge expõe tools do kernel via POST /tool
 * Deploy: C:\luna-bridge\bridge.js (Windows) ou ~/.luna-bridge/bridge.js (Linux)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec, execSync, spawn } = require('child_process');
// Carrega .env se existir
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const c = fs.readFileSync(envPath, 'utf8');
    c.split('\n').forEach(l => {
      const m = l.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    });
  }
} catch(e) {}



// ============ CONFIG ============
const PORT = parseInt(process.env.BRIDGE_PORT || '8791', 10);
const TOKEN = process.env.BRIDGE_TOKEN || 'TROCA-ESTE-TOKEN';
const KERNEL_TOOLS_PATH = process.env.LUNA_TOOLS_PATH
  || 'C:\\Users\\Abner\\Documents\\luna-kernel\\apps\\dashboard\\node_modules\\@luna\\kernel\\luna-tools.cjs';
const MAX_PAYLOAD = 1536 * 1024; // 1.5MB resposta
const MAX_REQUEST = 64 * 1024;   // 64KB request (Fase 1.2)
const EXEC_TIMEOUT = 30000;      // 30s timeout hard (Fase 1.3)

const VERSION = '5.0.0';
const LOG_FILE = path.join(__dirname, 'logs', 'bridge.log');

// ============ LOG ============
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    fs.appendFileSync(LOG_FILE, line);
  } catch (e) {}
  process.stdout.write(line);
}

// ============ PATH TOOLS (adapter v5) ============
const PATH_TOOLS = new Set(['readFile', 'writeFile', 'appendFile', 'copyFile', 'moveFile', 'deleteFile', 'viewDirectory', 'createDirectory']);
function normalizeArgs(toolName, args) {
  if (PATH_TOOLS.has(toolName) && args && typeof args === 'object' && !Array.isArray(args)) {
    if (args.path && typeof args.path !== 'string') args.path = String(args.path);
    if (args.file && typeof args.file !== 'string') args.file = String(args.file);
    if (args.dir && typeof args.dir !== 'string') args.dir = String(args.dir);
  }
  return args;
}

// ============ TOOL REGISTRY ============
let toolRegistry = {};
let toolList = [];

function loadTools() {
  try {
    // Adiciona NODE_PATH ao module.paths se definido (resolve pg e outras deps do pnpm)
    if (process.env.NODE_PATH) {
      process.env.NODE_PATH.split(':).forEach(p => {
        if (p && !module.paths.includes(p)) module.paths.unshift(p);
      });
    }
    // limpa cache pra pegar versao nova
    try { delete require.cache[require.resolve(KERNEL_TOOLS_PATH)]; } catch (e) {}
    const lt = require(KERNEL_TOOLS_PATH) || {};
    toolRegistry = lt.tools || lt;
    toolList = Object.keys(toolRegistry);
    log(`TOOLS CARREGADAS: ${toolList.length}`);
  } catch (e) {
    log(`ERRO AO CARREGAR TOOLS: ${e.message}`);
    toolRegistry = {};
    toolList = [];
  }
}

// ============ FILA SERIAL (1 por vez) ============
let queue = [];
let processing = false;

function enqueue(job) {
  return new Promise((resolve, reject) => {
    queue.push({ job, resolve, reject });
    if (!processing) processNext();
  });
}

async function processNext() {
  if (queue.length === 0) { processing = false; return; }
  processing = true;
  const { job, resolve, reject } = queue.shift();
  try {
    const result = await job();
    resolve(result);
  } catch (e) {
    reject(e);
  } finally {
    setImmediate(processNext);
  }
}

// ============ EXECUTOR COM TIMEOUT HARD (Fase 1.3) ============
function execWithTimeout(cmd, timeoutMs = EXEC_TIMEOUT) {
  return new Promise((resolve) => {
    const child = spawn('bash', ['-c', cmd], {
      cwd: process.cwd(),
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true, // permite matar a arvore
    });
    let stdout = '', stderr = '';
    const timer = setTimeout(() => {
      try {
        // mata a arvore de processos (Windows + Linux)
        if (process.platform === 'win32') {
          spawn('taskkill', ['/pid', String(child.pid), '/T', '/F']);
        } else {
          process.kill(-child.pid, 'SIGKILL');
        }
      } catch (e) {}
      resolve({ stdout, stderr: stderr + '\n[TIMEOUT]', exitCode: -1, timedOut: true });
    }, timeoutMs);

    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode: code });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ stdout, stderr: String(err), exitCode: -1 });
    });
  });
}

// ============ INVOCADOR DE TOOLS (async boundary v5) ============
async function invokeTool(name, args) {
  return Promise.resolve().then(async () => {
    if (name === 'executeShell') {
      const cmd = args.command || args.cmd || '';
      if (!cmd) throw new Error('executeShell: command obrigatorio');
      log(`EXEC: ${cmd.slice(0, 100)}`);
      const r = await execWithTimeout(cmd, args.timeout_ms || EXEC_TIMEOUT);
      return {
        success: true,
        command: cmd,
        stdout: r.stdout.slice(0, MAX_PAYLOAD),
        stderr: r.stderr.slice(0, 2000),
        exitCode: r.exitCode,
        timedOut: !!r.timedOut,
      };
    }
    if (name === 'batchExecute') {
      const calls = args.calls || [];
      if (!Array.isArray(calls)) throw new Error('batchExecute: calls deve ser array');
      if (calls.length > 50) throw new Error('batchExecute: max 50 calls');
      const results = [];
      // leituras em paralelo, escritas seriadas
      const shellCalls = calls.filter(c => c.name === 'executeShell');
      const nonShell = calls.filter(c => c.name !== 'executeShell');
      const reads = nonShell.filter(c => !PATH_TOOLS.has(c.name) && c.name !== 'writeFile' && c.name !== 'appendFile');
      const writes = nonShell.filter(c => PATH_TOOLS.has(c.name) || c.name === 'writeFile' || c.name === 'appendFile');
      const shellResults = await Promise.all(shellCalls.map(async (c) => {
        try { return { name: c.name, ok: true, result: await invokeTool(c.name, c.args) }; }
        catch (e) { return { name: c.name, ok: false, error: String(e).slice(0, 200) }; }
      }));
      const readResults = await Promise.all(reads.map(async (c) => {
        try { return { name: c.name, ok: true, result: await invokeToolSingle(c.name, c.args) }; }
        catch (e) { return { name: c.name, ok: false, error: String(e).slice(0, 200) }; }
      }));
      for (const c of writes) {
        try { results.push({ name: c.name, ok: true, result: await invokeToolSingle(c.name, c.args) }); }
        catch (e) { results.push({ name: c.name, ok: false, error: String(e).slice(0, 200) }); }
      }
      const allResults = [...shellResults, ...readResults, ...results];
      const okCount = allResults.filter(r => r.ok).length;
      return { success: true, results: allResults, summary: { total: calls.length, ok: okCount } };
    }
    return await invokeToolSingle(name, args);
  });
}

async function invokeToolSingle(name, args) {
  const fn = toolRegistry[name];
  if (!fn) {
    const err = new Error(`tool nao existe: ${name}`);
    err.code = 'TOOL_NOT_FOUND';
    throw err;
  }
  const normalized = normalizeArgs(name, args);
  log(`TOOL: ${name}`);
  // tools do kernel podem ser async ou sync
  const result = await Promise.resolve(fn(normalized));
  return result;
}

// ============ AUTH ============
function checkAuth(req) {
  const auth = req.headers['authorization'] || '';
  const token = auth.replace('Bearer ', '').trim();
  return token === TOKEN;
}

// ============ SERVER ============
const server = http.createServer(async (req, res) => {
  const url = req.url || '';
  const method = req.method || '';

  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (method === 'OPTIONS') { res.writeHead(200); res.end(); return; }

  // /health — publico (sem auth)
  if (url === '/health' && method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, version: VERSION, tools: toolList.length, uptime: process.uptime() }));
    return;
  }

  // /status — publico
  if (url === '/status' && method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, version: VERSION, queue: queue.length, processing }));
    return;
  }

  // auth pra todo o resto
  if (!checkAuth(req)) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: { type: 'AUTH_FAILED', message: 'token invalido' } }));
    return;
  }

  // body parser
  let body = '';
  req.on('data', (chunk) => {
    body += chunk.toString();
    if (body.length > MAX_REQUEST) {
      req.destroy();
      res.writeHead(413, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: { type: 'PAYLOAD_TOO_LARGE', message: `limite ${MAX_REQUEST/1024}KB` } }));
    }
  });

  req.on('end', async () => {
    try {
      const parsed = JSON.parse(body || '{}');

      // POST /tool — 1 tool
      if (url === '/tool' && method === 'POST') {
        const name = parsed.name || parsed.tool;
        const args = parsed.args || parsed.params || {};
        if (!name) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: { type: 'INVALID_ARGS', message: 'name obrigatorio' } }));
          return;
        }
        try {
          const result = await enqueue(() => invokeTool(name, args));
          const payload = JSON.stringify(result);
          if (payload.length > MAX_PAYLOAD) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, PayloadTooLarge: true, size: payload.length }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(payload);
        } catch (e) {
          const code = e.code === 'TOOL_NOT_FOUND' ? 404 : 500;
          res.writeHead(code, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: { tool: name, type: e.code || 'INTERNAL', message: e.message } }));
        }
        return;
      }

      // POST /tools — batch (alias)
      if (url === '/tools' && method === 'POST') {
        const calls = parsed.calls || [];
        try {
          const result = await enqueue(() => invokeTool('batchExecute', { calls }));
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result));
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: { type: 'INTERNAL', message: e.message } }));
        }
        return;
      }

      // GET /tools — lista tools
      if (url === '/tools' && method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, version: VERSION, tools: toolList }));
        return;
      }

      // 404
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: { type: 'NOT_FOUND', message: url } }));

    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: { type: 'PARSE_ERROR', message: e.message } }));
    }
  });
});

// ============ BOOT ============
process.on('uncaughtException', (err) => {
  log(`UNCAUGHT: ${err.message}`);
  process.exit(1); // PM2 restarta
});
process.on('unhandledRejection', (reason) => {
  log(`UNHANDLED: ${reason}`);
});

// garante pasta de logs
try { fs.mkdirSync(path.join(__dirname, 'logs'), { recursive: true }); } catch (e) {}

loadTools();
server.listen(PORT, '127.0.0.1', () => {
  log(`luna-bridge v${VERSION} ouvindo em 127.0.0.1:${PORT} — ${toolList.length} tools`);
});
