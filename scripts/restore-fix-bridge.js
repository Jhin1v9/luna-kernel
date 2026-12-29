#!/usr/bin/env node
/**
 * RESTORE + FIX BRIDGE v5.1.0
 * Restaura do backup e aplica patches corretamente
 */

const fs = require("fs");
const path = require("path");

const BRIDGE_PATH = "C:/luna-bridge/bridge.js";
const BACKUP_PATH = "C:/luna-bridge/bridge.js.bak-20261215";

console.log("=== RESTORE + FIX BRIDGE v5.1.0 ===\n");

// 1. Verificar backup existe
if (!fs.existsSync(BACKUP_PATH)) {
    console.error("❌ Backup nao encontrado:", BACKUP_PATH);
    console.log("Backups disponiveis:");
    const files = fs.readdirSync("C:/luna-bridge");
    files.filter(f => f.includes("bridge.js.bak")).forEach(f => console.log("  " + f));
    process.exit(1);
}

// 2. Ler backup
const backup = fs.readFileSync(BACKUP_PATH, "utf8");
console.log("✅ Backup lido:", backup.length, "chars");

// 3. Verificar se backup tem const srv
if (!backup.includes("const srv = http.createServer")) {
    console.error("❌ Backup nao tem const srv — backup corrompido");
    process.exit(1);
}
console.log("✅ Backup tem const srv");

// 4. Aplicar patches no backup
let updated = backup;

// PATCH 1: WHITELIST expandida
const whitelistRegex = /const WHITELIST = \[[^\]]+\];/;
const newWhitelist = `const WHITELIST = [
    'node -v','ffmpeg -version','npm -v','git --version','dir','node ','npm ','npx ','ffmpeg ','git ','type ','echo ','mkdir ','cd ',
    'pm2 ','tasklist','taskkill ','netstat ','ipconfig','systeminfo','powershell ','bash ','wmic ',
    'curl ','wget ','tar ','zip ','unzip ','whoami','hostname','ping ','tracert ','nslookup ',
    'arp ','route ','driverquery','getmac','more ','find ','findstr ','sort ','tree ',
    'copy ','move ','del ','ren ','attrib ','start ','call ','cmd ','path','set ','setx ',
    'date /t','time /t','ver','vol','help','exit'
];`;

if (whitelistRegex.test(updated)) {
    updated = updated.replace(whitelistRegex, newWhitelist);
    console.log("✅ PATCH 1: WHITELIST expandida");
}

// PATCH 2: VERSION
updated = updated.replace(/const VERSION = 'v5\.0\.0';/, "const VERSION = 'v5.1.0';");
console.log("✅ PATCH 2: VERSION v5.1.0");

// PATCH 3: Adicionar killProcessOnPort antes de startServer
const killFunc = `
// v5.1.0: mata processo zumbi na porta
function killProcessOnPort(port) {
    try {
        const out = require('child_process').execSync('netstat -ano | findstr :' + port + ' | findstr LISTENING', {encoding: 'utf8'});
        const lines = out.trim().split('\n');
        for (const line of lines) {
            const parts = line.trim().split(/\s+/);
            const pid = parts[parts.length - 1];
            if (pid && pid !== '0') {
                console.log('Matando processo ' + pid + ' na porta ' + port);
                require('child_process').execSync('taskkill /F /PID ' + pid);
                return true;
            }
        }
    } catch (e) {}
    return false;
}
`;

if (!updated.includes("killProcessOnPort")) {
    // Inserir antes da função startServer
    const startServerRegex = /function startServer\(/;
    if (startServerRegex.test(updated)) {
        updated = updated.replace(startServerRegex, killFunc + "\nfunction startServer(");
        console.log("✅ PATCH 3: killProcessOnPort adicionada");
    }
}

// PATCH 4: Substituir startServer por versão com auto-increment
const oldStartServer = /function startServer\([^)]*\)\s*\{[\s\S]*?
\}/;
const newStartServer = `function startServer(port, attempt) {
    port = port || 8791;
    attempt = attempt || 1;

    // v5.1.0: mata zumbi na primeira tentativa
    if (attempt === 1 && killProcessOnPort(port)) {
        console.log('Porta ' + port + ' liberada, aguardando 1s...');
        setTimeout(function() { startServer(port, 1); }, 1000);
        return;
    }

    srv.once('error', function(e) {
        if (e.code === 'EADDRINUSE') {
            if (port < 8799) {
                console.log('EADDRINUSE :' + port + ' — tentando porta ' + (port + 1));
                setTimeout(function() { startServer(port + 1, 1); }, 1000);
            } else {
                console.error('FATAL: nenhuma porta disponivel 8791-8799');
                process.exit(1);
            }
        } else {
            console.error('FATAL bind:', e.code || e);
            process.exit(1);
        }
    });

    srv.listen(port, '127.0.0.1', function() {
        console.log('luna-bridge v5.1.0 on :' + port);
        try { fs.writeFileSync(path.join(__dirname, 'port.txt'), String(port)); } catch(e) {}
    });
}`;

if (oldStartServer.test(updated)) {
    updated = updated.replace(oldStartServer, newStartServer);
    console.log("✅ PATCH 4: startServer com auto-increment");
}

// PATCH 5: Garantir que startServer(8791) é chamado no FINAL
// Remover qualquer chamada existente
updated = updated.replace(/startServer\(8791[^)]*\);?\s*/g, "");

// Adicionar no final (antes dos process.on se existir)
const sigintIdx = updated.indexOf("process.on");
if (sigintIdx !== -1) {
    updated = updated.slice(0, sigintIdx) + "startServer(8791, 1);\n\n" + updated.slice(sigintIdx);
} else {
    updated += "\nstartServer(8791, 1);\n";
}
console.log("✅ PATCH 5: startServer(8791) no final");

// 5. Salvar
fs.writeFileSync(BRIDGE_PATH, updated);
console.log("\n✅ bridge.js restaurado e atualizado:", updated.length, "chars");

// 6. Verificar
const check = fs.readFileSync(BRIDGE_PATH, "utf8");
const hasSrv = check.includes("const srv = http.createServer");
const hasStart = check.includes("startServer(8791");
const hasKill = check.includes("killProcessOnPort");
const srvBeforeStart = check.indexOf("const srv") < check.indexOf("startServer(8791");

console.log("\n=== VERIFICACAO ===");
console.log("Tem const srv:", hasSrv ? "SIM" : "NAO");
console.log("Tem startServer:", hasStart ? "SIM" : "NAO");
console.log("Tem killProcessOnPort:", hasKill ? "SIM" : "NAO");
console.log("Ordem correta (srv antes de startServer):", srvBeforeStart ? "SIM" : "NAO");

if (hasSrv && hasStart && hasKill && srvBeforeStart) {
    console.log("\n✅ TUDO OK! Reinicie:");
    console.log("pm2 restart luna-bridge");
    console.log("pm2 logs luna-bridge --lines 10");
} else {
    console.log("\n❌ Algo errado — verifique manualmente");
}
