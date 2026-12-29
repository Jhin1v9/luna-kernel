#!/usr/bin/env node
/**
 * UPDATE BRIDGE v5.0.0 → v5.1.0
 * Aplica as melhorias: whitelist expandida + kill zumbie + port auto-increment
 * Uso: node update-bridge-v510.js
 */

const fs = require('fs');
const path = require('path');

const BRIDGE_PATH = 'C:/luna-bridge/bridge.js';
const BACKUP_PATH = 'C:/luna-bridge/bridge.js.bak-v510-' + Date.now();

console.log('=== UPDATE BRIDGE v5.0.0 → v5.1.0 ===\n');

// 1. Backup
if (!fs.existsSync(BRIDGE_PATH)) {
    console.error('❌ bridge.js não encontrado em', BRIDGE_PATH);
    process.exit(1);
}

const original = fs.readFileSync(BRIDGE_PATH, 'utf8');
fs.writeFileSync(BACKUP_PATH, original);
console.log('✅ Backup criado:', BACKUP_PATH);
console.log('   Tamanho original:', original.length, 'chars');

// 2. Verificar se já é v5.1.0
if (original.includes('v5.1.0')) {
    console.log('⚠️  bridge.js já é v5.1.0 — nada a fazer');
    process.exit(0);
}

// 3. Aplicar patches
let updated = original;

// PATCH 1: Substituir WHITELIST
const WHITELIST_OLD = /const WHITELIST = \[[^\]]+\];/;
const WHITELIST_NEW = `const WHITELIST = [
    // originais v5.0.0
    'node -v','ffmpeg -version','npm -v','git --version','dir','node ','npm ','npx ','ffmpeg ','git ','type ','echo ','mkdir ','cd ',
    // NOVAS v5.1.0 — operacional
    'pm2 ','tasklist','taskkill ','netstat ','ipconfig','systeminfo','powershell ','bash ','wmic ',
    'curl ','wget ','tar ','zip ','unzip ','whoami','hostname','ping ','tracert ','nslookup ',
    'arp ','route ','driverquery','getmac','more ','find ','findstr ','sort ','tree ',
    'copy ','move ','del ','ren ','attrib ','start ','call ','cmd ','path','set ','setx ',
    'date /t','time /t','ver','vol','help','exit'
];`;

if (WHITELIST_OLD.test(updated)) {
    updated = updated.replace(WHITELIST_OLD, WHITELIST_NEW);
    console.log('✅ PATCH 1: WHITELIST expandida');
} else {
    console.log('⚠️  PATCH 1: WHITELIST não encontrada (padrão diferente)');
}

// PATCH 2: Adicionar função killProcessOnPort antes de startServer
const KILL_FUNC = `
// v5.1.0: mata processo zumbi na porta
function killProcessOnPort(port) {
    try {
        const out = require('child_process').execSync('netstat -ano | findstr :' + port + ' | findstr LISTENING', {encoding: 'utf8'});
        const pid = out.trim().split(/\s+/).pop();
        if (pid && pid !== '0') {
            console.log('Matando processo ' + pid + ' na porta ' + port);
            require('child_process').execSync('taskkill /F /PID ' + pid);
            return true;
        }
    } catch (e) {}
    return false;
}
`;

if (!updated.includes('killProcessOnPort')) {
    // Inserir antes da função startServer
    const START_SERVER_RE = /function startServer\(/;
    if (START_SERVER_RE.test(updated)) {
        updated = updated.replace(START_SERVER_RE, KILL_FUNC + '\nfunction startServer(');
        console.log('✅ PATCH 2: killProcessOnPort adicionada');
    } else {
        console.log('⚠️  PATCH 2: startServer não encontrado');
    }
}

// PATCH 3: Substituir startServer por versão com auto-increment
const STARTSERVER_OLD = /function startServer\([^)]*\)\s*\{[\s\S]*?
\}/;
const STARTSERVER_NEW = `function startServer(port, attempt) {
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
                console.error('FATAL: nenhuma porta disponível 8791-8799');
                process.exit(1);
            }
        } else {
            console.error('FATAL bind:', e.code || e);
            process.exit(1);
        }
    });

    srv.listen(port, '127.0.0.1', function() {
        console.log('luna-bridge v5.1.0 on :' + port);
        // Salva porta usada
        try { fs.writeFileSync(path.join(__dirname, 'port.txt'), String(port)); } catch(e) {}
    });
}`;

if (STARTSERVER_OLD.test(updated)) {
    updated = updated.replace(STARTSERVER_OLD, STARTSERVER_NEW);
    console.log('✅ PATCH 3: startServer com auto-increment');
} else {
    console.log('⚠️  PATCH 3: startServer não encontrado (padrão diferente)');
}

// PATCH 4: Atualizar VERSION
updated = updated.replace(/const VERSION = 'v5\.0\.0';/, "const VERSION = 'v5.1.0';");
console.log('✅ PATCH 4: VERSION atualizada');

// 4. Salvar
fs.writeFileSync(BRIDGE_PATH, updated);
console.log('\n✅ bridge.js atualizado:', updated.length, 'chars');
console.log('\n=== PRÓXIMOS PASSOS ===');
console.log('1. pm2 restart luna-bridge');
console.log('2. pm2 logs luna-bridge --lines 20');
console.log('3. bash ponte-status.sh');
