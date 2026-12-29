#!/usr/bin/env node
/**
 * FIX BRIDGE v5.1.0 — corrige ordem srv/startServer
 * O script anterior inseriu startServer antes de srv existir
 */

const fs = require('fs');
const BRIDGE_PATH = 'C:/luna-bridge/bridge.js';

console.log('=== FIX BRIDGE v5.1.0 ===\n');

let content = fs.readFileSync(BRIDGE_PATH, 'utf8');
console.log('Tamanho atual:', content.length, 'chars');

// Verificar o erro
if (!content.includes('srv is not defined') && content.includes('startServer')) {
    // O problema: startServer foi inserido antes de const srv = ...
    // Preciso mover a chamada startServer() para depois da definição de srv

    // 1. Remover a chamada startServer() que está no lugar errado
    // 2. Adicionar depois de const srv = http.createServer(...)

    // Estratégia: encontrar onde startServer está sendo chamada cedo demais
    // e mover para o final do arquivo

    // Verificar se tem startServer no início (antes de srv)
    const srvIndex = content.indexOf('const srv = http.createServer');
    const startServerCallIndex = content.indexOf('startServer(8791');

    if (srvIndex === -1) {
        console.error('❌ const srv não encontrado!');
        process.exit(1);
    }

    if (startServerCallIndex !== -1 && startServerCallIndex < srvIndex) {
        console.log('⚠️  startServer está antes de srv — movendo para o final');

        // Remover a chamada startServer cedo
        content = content.replace(/startServer\(8791[^)]*\);?\s*/, '');

        // Adicionar no final (antes dos handlers de shutdown)
        const shutdownIndex = content.indexOf('process.on('SIGINT'');
        if (shutdownIndex !== -1) {
            content = content.slice(0, shutdownIndex) + 
                'startServer(8791, 1);

' +
                content.slice(shutdownIndex);
        } else {
            content += '
startServer(8791, 1);
';
        }

        fs.writeFileSync(BRIDGE_PATH, content);
        console.log('✅ startServer movido para o final');
    } else {
        console.log('✅ Ordem já está correta ou startServer não encontrado no início');
    }

    // Verificar se killProcessOnPort está definida antes de startServer
    const killIndex = content.indexOf('function killProcessOnPort');
    const startDefIndex = content.indexOf('function startServer');

    if (killIndex !== -1 && startDefIndex !== -1 && killIndex > startDefIndex) {
        console.log('⚠️  killProcessOnPort está depois de startServer — movendo');

        // Extrair a função killProcessOnPort
        const killMatch = content.match(/function killProcessOnPort[\s\S]*?
\}/);
        if (killMatch) {
            const killFunc = killMatch[0];
            content = content.replace(killFunc, '');
            content = content.replace(/function startServer/, killFunc + '

function startServer');
            fs.writeFileSync(BRIDGE_PATH, content);
            console.log('✅ killProcessOnPort movido para antes de startServer');
        }
    }

    console.log('\n✅ Fix aplicado!');
    console.log('Tamanho final:', content.length, 'chars');
    console.log('\nPróximo passo:');
    console.log('  pm2 restart luna-bridge');
    console.log('  pm2 logs luna-bridge --lines 10');

} else {
    console.log('⚠️  Não detectei o problema específico — verificando estrutura...');

    // Listar as primeiras linhas para debug
    const lines = content.split('\n');
    console.log('\nPrimeiras 50 linhas:');
    lines.slice(0, 50).forEach((l, i) => console.log((i+1).toString().padStart(3) + ': ' + l));
}
