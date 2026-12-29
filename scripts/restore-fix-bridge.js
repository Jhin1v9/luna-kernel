#!/usr/bin/env node
/**
 * RESTORE + FIX BRIDGE v5.1.0 — v2 (sem regex complexo)
 */

const fs = require("fs");
const path = require("path");

const BRIDGE_PATH = "C:/luna-bridge/bridge.js";
const BACKUP_PATH = "C:/luna-bridge/bridge.js.bak-20261215";

console.log("=== RESTORE + FIX BRIDGE v5.1.0 v2 ===\n");

// 1. Ler backup
if (!fs.existsSync(BACKUP_PATH)) {
    console.error("Backup nao encontrado: " + BACKUP_PATH);
    process.exit(1);
}

const backup = fs.readFileSync(BACKUP_PATH, "utf8");
console.log("Backup: " + backup.length + " chars");

if (!backup.includes("const srv = http.createServer")) {
    console.error("Backup nao tem const srv!");
    process.exit(1);
}

let code = backup;

// 2. WHITELIST expandida — substituir linha inteira
const wlStart = code.indexOf("const WHITELIST = [");
const wlEnd = code.indexOf("];", wlStart) + 2;

if (wlStart !== -1 && wlEnd !== -1) {
    const newWL = "const WHITELIST = [\n" +
        "    'node -v','ffmpeg -version','npm -v','git --version','dir','node ','npm ','npx ','ffmpeg ','git ','type ','echo ','mkdir ','cd ',\n" +
        "    'pm2 ','tasklist','taskkill ','netstat ','ipconfig','systeminfo','powershell ','bash ','wmic ',\n" +
        "    'curl ','wget ','tar ','zip ','unzip ','whoami','hostname','ping ','tracert ','nslookup ',\n" +
        "    'arp ','route ','driverquery','getmac','more ','find ','findstr ','sort ','tree ',\n" +
        "    'copy ','move ','del ','ren ','attrib ','start ','call ','cmd ','path','set ','setx ',\n" +
        "    'date /t','time /t','ver','vol','help','exit'\n" +
        "];";
    code = code.slice(0, wlStart) + newWL + code.slice(wlEnd);
    console.log("PATCH 1: WHITELIST OK");
}

// 3. VERSION
code = code.replace("const VERSION = 'v5.0.0';", "const VERSION = 'v5.1.0';");
console.log("PATCH 2: VERSION OK");

// 4. killProcessOnPort — adicionar antes de startServer
const killCode = [
    "",
    "// v5.1.0: mata processo zumbi na porta",
    "function killProcessOnPort(port) {",
    "    try {",
    "        const out = require('child_process').execSync('netstat -ano | findstr :' + port + ' | findstr LISTENING', {encoding: 'utf8'});",
    "        const lines = out.trim().split('\\n');",
    "        for (const line of lines) {",
    "            const parts = line.trim().split(/\\s+/);",
    "            const pid = parts[parts.length - 1];",
    "            if (pid && pid !== '0') {",
    "                console.log('Matando processo ' + pid + ' na porta ' + port);",
    "                require('child_process').execSync('taskkill /F /PID ' + pid);",
    "                return true;",
    "            }",
    "        }",
    "    } catch (e) {}",
    "    return false;",
    "}",
    ""
].join("\n");

const startServerIdx = code.indexOf("function startServer(");
if (startServerIdx !== -1 && !code.includes("killProcessOnPort")) {
    code = code.slice(0, startServerIdx) + killCode + "\n" + code.slice(startServerIdx);
    console.log("PATCH 3: killProcessOnPort OK");
}

// 5. Substituir startServer — encontrar inicio e fim da funcao
const startIdx = code.indexOf("function startServer(");
if (startIdx !== -1) {
    // Encontrar fim da funcao (proxima "}" sozinha na linha apos o inicio)
    let braceCount = 0;
    let endIdx = startIdx;
    let found = false;

    for (let i = startIdx; i < code.length; i++) {
        if (code[i] === '{') braceCount++;
        if (code[i] === '}') {
            braceCount--;
            if (braceCount === 0) {
                endIdx = i + 1;
                found = true;
                break;
            }
        }
    }

    if (found) {
        const newStart = [
            "function startServer(port, attempt) {",
            "    port = port || 8791;",
            "    attempt = attempt || 1;",
            "    ",
            "    if (attempt === 1 && killProcessOnPort(port)) {",
            "        console.log('Porta ' + port + ' liberada, aguardando 1s...');",
            "        setTimeout(function() { startServer(port, 1); }, 1000);",
            "        return;",
            "    }",
            "    ",
            "    srv.once('error', function(e) {",
            "        if (e.code === 'EADDRINUSE') {",
            "            if (port < 8799) {",
            "                console.log('EADDRINUSE :' + port + ' - tentando porta ' + (port + 1));",
            "                setTimeout(function() { startServer(port + 1, 1); }, 1000);",
            "            } else {",
            "                console.error('FATAL: nenhuma porta 8791-8799');",
            "                process.exit(1);",
            "            }",
            "        } else {",
            "            console.error('FATAL bind:', e.code || e);",
            "            process.exit(1);",
            "        }",
            "    });",
            "    ",
            "    srv.listen(port, '127.0.0.1', function() {",
            "        console.log('luna-bridge v5.1.0 on :' + port);",
            "        try { fs.writeFileSync(path.join(__dirname, 'port.txt'), String(port)); } catch(e) {}",
            "    });",
            "}"
        ].join("\n");

        code = code.slice(0, startIdx) + newStart + code.slice(endIdx);
        console.log("PATCH 4: startServer OK");
    }
}

// 6. Remover chamadas antigas de startServer e adicionar no final
code = code.replace(/startServer\(8791[^)]*\);?/g, "");

const sigintIdx = code.indexOf("process.on");
if (sigintIdx !== -1) {
    code = code.slice(0, sigintIdx) + "startServer(8791, 1);\n\n" + code.slice(sigintIdx);
} else {
    code += "\nstartServer(8791, 1);\n";
}
console.log("PATCH 5: startServer(8791) no final OK");

// 7. Salvar
fs.writeFileSync(BRIDGE_PATH, code);
console.log("\nSalvo: " + code.length + " chars");

// 8. Verificar
const check = fs.readFileSync(BRIDGE_PATH, "utf8");
const hasSrv = check.includes("const srv = http.createServer");
const hasStart = check.includes("startServer(8791");
const hasKill = check.includes("killProcessOnPort");
const srvBeforeStart = check.indexOf("const srv") < check.lastIndexOf("startServer(8791");

console.log("\n=== VERIFICACAO ===");
console.log("const srv: " + (hasSrv ? "SIM" : "NAO"));
console.log("startServer(8791): " + (hasStart ? "SIM" : "NAO"));
console.log("killProcessOnPort: " + (hasKill ? "SIM" : "NAO"));
console.log("Ordem srv->startServer: " + (srvBeforeStart ? "SIM" : "NAO"));

if (hasSrv && hasStart && hasKill && srvBeforeStart) {
    console.log("\nOK! Rode: pm2 restart luna-bridge");
} else {
    console.log("\nERRO — verifique manualmente");
}
