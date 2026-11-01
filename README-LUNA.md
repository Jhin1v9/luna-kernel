# 🌙 LUNA — Agentes Autônomos WhatsApp & Web

> Assistente autônoma de classe produção: atende WhatsApp, trabalha com ferramentas reais, lembra de tudo — e atende por voz.

![Node.js](https://img.shields.io/badge/Node.js-≥18-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)
![PM2](https://img.shields.io/badge/PM2-process%20manager-2B037A?logo=pm2&logoColor=white)
![Chrome Extension](https://img.shields.io/badge/Chrome-MV3%20Extension-4285F4?logo=googlechrome&logoColor=white)
![Status](https://img.shields.io/badge/production-ready-brightgreen)

**English TL;DR** — Luna is a production-grade autonomous assistant: a WhatsApp agent that reads groups and DMs, executes real tools (shell, files, browser, dashboards, voice calls), keeps institutional memory ("brain"), and replies by text or voice. Built on Node.js + PostgreSQL + PM2, driven by LLM providers through an automation runtime. Headless multi-account support is on the roadmap.

---

## ✨ O que a Luna faz

| | |
|---|---|
| 💬 **Agente WhatsApp** | Lê privados e grupos, entende quem fala o quê (citações, menções, horários reais), responde no chat certo — texto puro quando basta, tool quando precisa agir |
| 🧰 **Tools de verdade** | ~250 ferramentas com schema validado: shell, arquivos, git, busca, dashboards, WhatsApp, e-mail, voz |
| 🧠 **Memória institucional** | Brain persistente: aprendizados, incidentes, decisões — pesquisável por qualquer sessão |
| 📞 **Voz** | Liga e atende chamadas WhatsApp; transcrição volta no chat; *ouvir/enviar áudio (roadmap v2)* |
| 🌐 **Luna Web** | A mesma mente no painel web: chat, tool cards, histórico |
| 🛡️ **Confiável** | Anti-loop, anti-duplicata, circuit breaker que ensina, watchdogs de stream, entrega confirmada de fato |

## 🏗️ Arquitetura (visão de alto nível)

```
WhatsApp Web ◄─► whatsplay (watcher/entrega)
                      │
                Orchestrator (roteamento, batch, contexto)
                      │
   ┌──────────────────┼───────────────────┐
   │                  │                   │
 Kernel          Luna Web           Extensão Chrome
 (tools, brain,   (painel, chat)     (ponte do runtime
  sessões, voz)                        de automação)
   │                  │                   │
   └──────── LLM providers (Kimi/Moonshot e outros)
                      │
              PostgreSQL (fila, registry, brain)
```

- **Multi-runtime de LLM**: a orquestração é provider-agnostic — o runtime de automação conecta a página do modelo; cada instância pode rodar com a conta própria do usuário (roadmap *headless multi-account*: login individual, respeitando a cota pessoal, e o browser fecha).
- **Extensão Chrome (MV3)**: ponte nativa entre a aba do modelo e o kernel — tool calls espelhados, resultados entregues em milissegundos, watchdog de sessão.
- **Tudo versionado, tudo observável**: logs estruturados por processo, métricas PM2, trilha de auditoria no banco.

## 🚀 Quickstart

```bash
# 1. Clone os dois repositórios
git clone https://github.com/Jhin1v9/luna-kernel
git clone https://github.com/Jhin1v9/luna-agent

# 2. Configure os .env (exemplos em cada repo)
cp .env.example .env   # DATABASE_URL, LUNA_OWNER_CHAT, tokens...

# 3. Suba a stack
cd luna-kernel && npm i && pm2 start ecosystem.config.js
cd ../luna-agent && npm i && pm2 start ecosystem.config.js

# 4. Instale a extensão (chrome://extensions → modo dev → load unpacked)
#    packages/kernel/luna-extension

# 5. Verifique
pm2 list
curl -s http://127.0.0.1:3458/health
```

## 🗺️ Roadmap

- [x] Agente WhatsApp E2E (texto + tools + confirmação real de entrega)
- [x] Brain institucional + auditoria
- [x] Ligações WhatsApp com transcrição
- [x] Anti-loop / anti-duplicata / watchdogs
- [ ] **Headless multi-account** — login individual por usuário, browser fecha após auth
- [ ] **Áudio bidirecional** — ouvir áudio recebido, responder em voz
- [ ] **Schemas completos** das ~250 tools (validação estrita em todas)
- [ ] Dedup de diretório, Tab Manager, foto inbound/outbound

## 📜 Licença

Proprietário — Nexo Digital. Uso interno e licenciado.

---
*Luna — a sistemas lembra, para pessoas entrega.* 🌙✨🟠
