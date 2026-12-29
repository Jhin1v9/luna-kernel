# 🌙 Luna Installer — Nexo Digital

Instalação one-click da stack Luna completa: kernel + dashboard + ponte + túnel Cloudflare.

## O que instala

| Componente | Descrição |
|---|---|
| **luna-kernel** | Núcleo autônomo da Luna (796 arquivos) |
| **nexo-dashboard** | Dashboard web (porta 3456) |
| **luna-server** | Servidor principal (porta 3458) |
| **luna-bridge** | Ponte HTTP que expõe 171+ tools do kernel via POST /tool (porta 8791) |
| **Cloudflare Tunnel** | Túnel quick que expõe a ponte na internet (URL temporária) |
| **PM2** | Gerenciador de processos (auto-restart) |

## Instalação

### Windows
1. Baixe este repo (Code → Download ZIP) ou `git clone`
2. Clique direito em `install.bat` → **Executar como administrador**
3. Siga as instruções na tela
4. No final, anote a **URL do túnel** e o **token** (estão no `.env`)

### Linux / WSL
```bash
chmod +x install.sh
./install.sh
```

## Pós-instalação

### Verificar se tá tudo rodando
```bash
# Windows
ponte-status.bat

# Linux
~/.luna-bridge/ponte-status.sh
```

### Testar a ponte
```bash
curl http://localhost:8791/health
# {"ok":true,"version":"5.0.0","tools":171,...}
```

### Usar a ponte de fora (Kimi Cloud, outra IA)
```bash
curl -X POST https://<URL-DO-TUNEL>.trycloudflare.com/tool \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"name": "executeShell", "args": {"command": "echo oi"}}'
```

### Relançar o túnel (se a URL morreu)
```bash
# Windows
ponte-status.bat

# Linux
~/.luna-bridge/ponte-status.sh
```

## Estrutura

```
luna-installer/
├── install.bat          # Instalador Windows
├── install.sh           # Instalador Linux/WSL
├── bridge/
│   ├── bridge.js        # Ponte HTTP v5.0.0 (tools do kernel via /tool)
│   ├── ponte-status.bat # Verificador Windows
│   └── ponte-status.sh  # Verificador Linux
└── docs/
    └── KIT-PONTE.txt    # Prompt portátil pra qualquer IA usar a ponte
```

## Requisitos

- **Node.js 22+** (instalador baixa se não tiver)
- **pnpm** (via corepack)
- **PM2** (instalador baixa se não tiver)
- **Cloudflared** (instalador baixa se não tiver)
- **Chrome/Chromium** (recomendado pro login Kimi)
- **Git**

## ⚠️ Importante

- O **túnel quick é efêmero** — a URL muda a cada reinicio. Pra URL permanente, configure um named tunnel no Cloudflare.
- O **token** fica em `.env` na pasta da ponte. Não compartilhe.
- O instalador detecta SO e instala dependências automaticamente.
