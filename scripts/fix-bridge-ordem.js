#!/usr/bin/env node
/**
 * FIX BRIDGE v5.1.0 — corrige ordem srv/startServer
 * O script anterior inseriu startServer antes de srv existir
 */

const fs = require("fs");
const BRIDGE_PATH = "C:/luna-bridge/bridge.js";

console.log("=== FIX BRIDGE v5.1.0 ===\n");

let content = fs.readFileSync(BRIDGE_PATH, "utf8");
console.log("Tamanho atual:", content.length, "chars");

// Verificar estrutura
const srvIndex = content.indexOf("const srv = http.createServer");
const startServerCall = content.indexOf("startServer(8791");

if (srvIndex === -1) {
    console.error("❌ const srv nao encontrado!");
    process.exit(1);
}

console.log("Posicao srv:", srvIndex);
console.log("Posicao startServer call:", startServerCall);

if (startServerCall !== -1 && startServerCall < srvIndex) {
    console.log("⚠️  startServer esta ANTES de srv — corrigindo...");

    // Remover a chamada startServer(8791) do lugar errado
    content = content.replace(/startServer\(8791[^)]*\);?/g, "");

    // Adicionar no final, antes dos process.on
    const sigintIndex = content.indexOf("process.on");
    if (sigintIndex !== -1) {
        content = content.slice(0, sigintIndex) + 
            "startServer(8791, 1);\n\n" +
            content.slice(sigintIndex);
    } else {
        content += "\nstartServer(8791, 1);\n";
    }

    fs.writeFileSync(BRIDGE_PATH, content);
    console.log("✅ startServer movido para o final");
} else {
    console.log("✅ Ordem ja esta correta");
}

// Verificar killProcessOnPort
const killIdx = content.indexOf("function killProcessOnPort");
const startDefIdx = content.indexOf("function startServer");

if (killIdx !== -1 && startDefIdx !== -1 && killIdx > startDefIdx) {
    console.log("⚠️  killProcessOnPort esta DEPOIS de startServer — corrigindo...");

    // Extrair killProcessOnPort
    const killMatch = content.match(/function killProcessOnPort[\s\S]*?\n\}/);
    if (killMatch) {
        const killFunc = killMatch[0];
        content = content.replace(killFunc, "");
        content = content.replace(/function startServer/, killFunc + "\n\nfunction startServer");
        fs.writeFileSync(BRIDGE_PATH, content);
        console.log("✅ killProcessOnPort movido para antes de startServer");
    }
}

console.log("\n✅ Fix aplicado!");
console.log("Tamanho final:", content.length, "chars");
console.log("\n=== PROXIMOS PASSOS ===");
console.log("pm2 restart luna-bridge");
console.log("pm2 logs luna-bridge --lines 10");
