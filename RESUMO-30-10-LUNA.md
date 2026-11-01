# RESUMO 30/10 — LUNA | estado + visao (continuar daqui)

## 🎯 VISAO DO OWNER (prioridade alta, proxima sessao)
**Pagina "LUNA AGENT"** (painel, localhost:3101) com TODAS as configs dela editaveis:
- as que ja existem (roda de providers, transporte, modo, envs)
- **NOVA — o coracao da visao: PROVIDER SITE configuravel**
  qual SITE o Chrome abre pra rodar o cerebro com a extensao.
  Kimi morreu? troca p/ DeepSeek. DeepSeek ruim? ChatGPT.
  A extensao vigia o site configurado e espelha pro kernel.
  Fail-over de CEREBRO por URL de config — zero codigo por provider.
  (extensao ja e all_urls — so falta: url-base configuravel no
  content.js + kernel saber rotear por sessao de site)

## ✅ FECHADO 30/10 (15 patches)
v16.97 resultado limpo | v16.98a catálogo endpoint | v16.98b/c schemas (99 estritos)
v16.99a anti-truncamento (slice 900 morto) | v16.99b insertText | v16.100/101/106
tool cards no Zap (params + erro real + bloco mono) | v16.104 stack log
v16.105 voiceCallPlace UUID (receita da propria Luna) | v16.106 foto transporte
(orchestrator) | v16.107 polar mata fantasma | race exec (LUNA_EXT_DIRECT_EXEC=1)
v16.109/110 anexo de arquivos | v16.111 foto via CLIPBOARD (Set-Clipboard +
pasteClipboardImage) | v16.112 ISGEN ABSOLUTO (kernel escrevendo = sem geracao)
v16.113 mutex de launch do Chrome (fim do double-launch)

## 🔥 CRASH LOOP (em aberto — causa remanescente)
Mutex (113) parou o double-launch, mas CDP disconnects CONTINUAM.
Boot log: "WebBridge not healthy -> fallback Playwright CDP" recorrente.
Proxima leitura pra v16.114: por que o CDP cai (browser.on disconnected)
e fazer RECONNECT sem restart de kernel. Guardrails ja existem
(uncaughtException keep-alive nos 2 arquivos; polar; watchdogs 45s).
Sintoma correlato: aba do Kimi vai a BRANCO (renderer) sob carga do dia.

## 📋 FILA (ordem)
1. v16.114: reconnect-CDP sem restart (ler o fluxo de disconnect + WebBridge)
2. FOTO-INBOUND: retestar v16.111 numa janela CALMA (New chat + sem restart
   por 5min). Log da vitoria: "v16.111: imagem COLADA via clipboard"
3. PAGINA LUNA AGENT + provider-site configuravel (a VISAO acima)
4. v16.90: executeShell perde aspas internas ("-e requires an argument")
5. v16.95: blocos RESPONDEU «citacao» (quoted_text ja existe no capture)
6. v16.94: dedup whatsplay por msgid real (hoje: base64 do texto)
7. v16.112-vault: downloads de midia organizados por chat/usuario no banco
8. brain :4321 — subir (painel mostra Brain remoto HTTP 200 no vps; local morto)
9. commit-push de 2 dias de patches (prioridade maxima)
10. tab manager (max 3 abas, isgen guard)

## 📜 DECRETOS DO DIA (owner)
- resultado de tool: INTEIRO, limpo, stdout/stderr rotulados, zero limite
- mesmo chat = ESCREVA LIVRE (sem tool); tool so p/ outro chat
- cards de tool: kernel-direct, notify_only, nunca competem com a fila
- card de falha: params (o que tentou) + erro real (qualquer profundidade)
- ISGEN ABSOLUTO: kernel escrevendo = sem geracao (KERNEL > UI > nada)
- anexo: aceita TUDO (pdf/png/html/...) — imagem via CLIPBOARD
- race execution: quem detectar a tool primeiro executa
- polar resolve sozinho: mata ocupante, nao pede taskkill
- dedup por identidade de msg (hash de conteudo engole "oi" repetido)
- nunca truncar; nunca inventar ancora — LER antes de patchar
- scripts: arquivo criado ANTES da tag de download

## 🗺️ MAPA RAPIDO
kernel: luna-soul.cjs (soul/loop/cards), kimi-bridge.cjs (poll/launch/arquivos),
luna-server.js (porta 3458), lib/tool-registry.cjs (schemas), luna-extension-handler.cjs
agent: orchestrator handler.ts (batch/originTag/foto), whatsplay browser.ts (dedup/captura)
ext: luna-extension (content.js = poll da pagina; manifest all_urls)
brain: :4321 morto local | remoto vps ok | painel: localhost:3101
