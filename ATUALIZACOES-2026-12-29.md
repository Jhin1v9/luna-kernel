# LUNA KERNEL — Atualizações 2026-12-29

## Novidades

| Componente | Versão | Descrição |
|------------|--------|-----------|
| `scripts/update-bridge-v510.js` | v5.1.0 | Script de atualização do bridge |
| `painel-admin/index.html` | v4.0 | Painel PRO — design system, cores de IA |
| `packages/kernel/shell-guard.js` | v1.0 | Proteção executeShell |

---

## Instalação Rápida

### 1. Atualizar Bridge (v5.0.0 → v5.1.0)

```bash
# No PC da Luna:
cd C:\luna-bridge
node C:\Users\Abner\Documents\luna-kernel\scripts\update-bridge-v510.js

# Depois:
pm2 restart luna-bridge
pm2 logs luna-bridge --lines 20
```

**O que muda no bridge:**
- WHITELIST expandida: pm2, tasklist, netstat, powershell, bash, curl, etc.
- KILL ZUMBIE: mata processo travado na porta antes de bind
- PORT AUTO-INCREMENT: se 8791 ocupada, tenta 8792-8799

### 2. Painel Admin PRO

```bash
# Abrir direto no navegador:
start C:\Users\Abner\Documents\luna-kernel\painel-admin\index.html

# Ou servir via HTTP:
cd C:\Users\Abner\Documents\luna-kernel\painel-admin
npx serve -p 7700
```

**Features:**
- Design system com tokens CSS
- Cores de IA: cyan, violet, green, amber, red
- Zero emojis — SVG icons
- Grid 3 colunas: sidebar | main | info
- Tool cards com expand/collapse
- Real-time ready (SSE)
- Demo mode incluído

### 3. Shell Guard (integrar no kernel)

```javascript
// No kernel, antes de executar tools:
const SHELL_GUARD = require('./shell-guard.js');

// Wrap executeShell:
const resultado = await SHELL_GUARD.executarComProtecao('executeShell', {
    command: 'sed -i "s/foo/bar/" arquivo.txt'
});
// Output: diff preview + confirmacao antes/depois
```

---

## Commits

| SHA | Descrição |
|-----|-----------|
| `75d1a934` | bridge v5.1.0 — whitelist + kill zumbie + port auto-increment |
| `1602e22d` | painel admin PRO v4.0 |
| `06e9f537` | shell-guard v1.0 |

---

## Próximos Passos

- [ ] Testar bridge v5.1.0 ao vivo
- [ ] Conectar painel ao server.js (SSE real)
- [ ] Integrar shell-guard no kernel
- [ ] Fix mensagens atrasadas (dedup + idempotency)
