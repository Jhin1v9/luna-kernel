# HANDOVER TÉCNICO — Luna Kernel + Agent
**Data:** 2026-10-27 | **Autor:** engenharia (Kimi) + owner (Abner)
**Para:** qualquer engenheiro (ou chat novo) continuar o trabalho sem contexto.

---

## 1. O SISTEMA
Luna = agente autônomo de WhatsApp da Nexo Digital. Arquitetura:
- **Cérebro:** Kimi Web (kimi.ai) via CDP/Playwright — a extensão Chrome espelha json-blocks de tools do chat pra o kernel (`:3458/ext`).
- **Kernel (luna-kernel):** Node.js — soul (turnos/dispatch), bridge (Kimi Web), tools (~166), extensão MV3.
- **Agent (luna-agent):** whatsplay (watcher de msgs + entrega outbound no WA Web), orchestrator (batch pro kernel), worker (jobs), painel.
- **DB:** Postgres local (docker, `localhost:5433`), tabelas: messages (fila), chat_registry (guardrail), venus_audio_log.

## 2. REPOSITÓRIOS
- https://github.com/Jhin1v9/luna-kernel
- https://github.com/Jhin1v9/luna-agent

## 3. ESTADO ATUAL (27/10)
### Funcionando (verificado E2E)
- Guardrail registryAllows reescrito clean-room (v16.46) — rows=1 em privado/grupos
- Entrega em grupo: slug `group:` reconhecido (v16.52) + busca WA por metade esquerda da tela (v16.51)
- Fire-and-forget (v16.59): falha = marca failed, ZERO retry automático (fim do flood)
- Entrega honesta (v16.43): poll 60s confirma entrega real (fim do status=ok falso)
- History-slim (v16.58): prompt = ANTIGAS / MENSAGEM ANTES DESSA / MENSAGEM DE AGORA
- Extensão MV3 imortal (v13): heartbeat Port 15s + poll-on-restore; versão 2.11.0 visível; manifest all_urls
- whatsappClearQueue executável (função+export+catalog+registry+case+fallback genérico v16.61)
- DATABASE_URL persistido no pm2 (--update-env + save)
- Voice boot imune a key ausente (lazy adapter v16.44 + KIMI_ADAPTER_MODE=kimiwork)

### Aplicado, em validação
- v16.62 replay-guard: input repetido na sessão em 10min = replay ignorado, zero ação
- v16.63 prompt de tool focado ("RESULTADO DA TOOL" sem rótulo de chat)
- v16.64 remoção de truncamento — DECRETO: resultado de tool NUNCA é truncado

## 4. PROBLEMAS CONHECIDOS (dívida técnica)
1. **Kernel listen :3458 sem retry** (luna-server.js:435) — EADDRINUSE mata o boot; órfãos (não-pm2) seguram a porta e servem código velho. Fix: retry tolerante como o do dashboard. **Prioridade alta.**
2. **Reprocessamento parcial** — v16.62 cobre replay na soul; PENDENTE dedup por messageId no orchestrator (batch folded reenvia acumuladas).
3. "0 sessoes conectadas" intermitente pós-restart (fallback v16.60 garante entrega via CDP; lastPing cosmético).
4. Emoji mangled no extrator do kernel (🏆→⛔ no `to`) — contornado por normalização; fix raiz pendente.
5. DB pool do kernel: timeout ocasional (retry 1/4 se recupera) — cosmético.

## 5. TODO PRIORIZADO
- [ ] **listTools v2** — índice com params + demo JSON por tool (EM ANDAMENTO: aguardando trecho do listTools em luna-tools.cjs)
- [ ] **Card de tool no Zap** — ⚙️/✅/❌ com formato nativo WA (*bold*, listas, > citação); hook na execução; metadata.notify_only=true; anti-spam: tool <5s só card de fim
- [ ] **Fix listen 3458 com retry** (mata órfãos)
- [ ] **Protocolo TOOL/CHAT v1** — separação de filas + resultado 1x por toolInstanceId
- [ ] setThinkingMode (wrapper do bridge.setMode que já existe)
- [ ] **VÊNUS (voz)** — blueprint completo: `~/Documents/luna-planos/03-venus-voz.md`
- [ ] Dedup por messageId no orchestrator
- [ ] Commit-push diário (script commit-hoje.js)

## 6. VÊNUS — resumo executivo
Vênus = 2º cérebro (ChatGPT): **boca e ouvidos** (áudio). Luna = **olhos e braços** (texto/tools).
- Áudio entra (qualquer chat) → Vênus ouve via loopback (VoiceMeeter) em modo voz → classifica + título automático → brainWrite (kernel persiste venus_audio_log + .brain) → decide (esperar/responder/silêncio)
- Responder = ROTEIRO (alvos + audio_ids) → sendAudio → fila grava 1-por-1 → isvoice:end
- Regras: resposta só pra allowed; áudio p/ humano sem assinatura (formato identifica); texto interno Vênus→Luna com "-Vênus ✨🟠"; silêncio é ação válida; quota morta = rota desligada silenciosa
- Reuso: preflightOperator + captureTranscript do call-executor.ts

## 7. DECRETOS DE ENGENHARIA (owner)
1. Causa-raiz provada em log/código antes de qualquer patch — zero remendo
2. Patch cirúrgico: âncoras verificadas (sed/grep do arquivo REAL), backup, idempotente, validação antes do write, rollback documentado
3. Scripts entregues via link sandbox (nunca colar código longo no chat)
4. Node no Git Bash: usar USERPROFILE, nunca HOME (MSYS quebra path)
5. whatsplay roda via tsx: limpar `node_modules/.cache` + `$TEMP/tsx` antes de restart
6. Fire-and-forget: morreu = marca failed, sem retry
7. NUNCA truncar resultado de tool — resultados INTEIROS
8. .env nunca sobe pro git (nem .env.bak)
9. Pós-restart do kernel: recarregar extensão + conferir órfão na 3458 (netstat)
10. Um tema por commit; commits com mensagem descritiva

## 8. MAPA DOS ARQUIVOS CRÍTICOS
| Arquivo | Papel |
|---|---|
| kernel/luna-soul.cjs | dispatchers (switch ~5611, cadeia ~5819), followUp (~4757), replay-guard v16.62 no entry, tool-result-prompt (183-205), setMode (3321) |
| kernel/whatsapp-tools.cjs | whatsappSendMessage (INSERT+poll 60s), whatsappClearQueue (226), pool próprio (DATABASE_URL lazy) |
| kernel/tool-catalog.cjs | índice das tools pro modelo |
| kernel/lib/tool-registry.cjs | schemas executáveis (whatsappClearQueue v16.53) |
| kernel/luna-tools.cjs | mapa de tools (spread ~3240) + listTools (a melhorar) |
| kernel/luna-extension/ | background.js (heartbeat v13.0, poll-on-restore v13.3), content.js, manifest.json (2.11.0, all_urls), injected.js (getSelectors por host) |
| agent/whatsplay/src/outbound.ts | registryAllows (v16.46), fire-and-forget (v16.59), slug group (v16.52), re-enqueue REMOVIDO |
| agent/whatsplay/src/browser.ts | openChat, busca WA (v16.51) |
| agent/whatsplay/src/voice/call-executor.ts | preflightOperator, captureTranscript (base Vênus) |

## 9. COMO CONTINUAR (checklist do próximo engenheiro)
1. Ler `~/Documents/luna-planos/` (00-TODO, 01-protocolo-tool-chat, 02-tool-card-zap, 03-venus-voz)
2. `git pull` nos dois repos; `pm2 list`; `netstat -ano | grep :3458` (matar órfão se houver); recarregar extensão
3. Teste E2E padrão: "oi" (privado) → resposta; "manda oi pro grupo" → entrega; "usa o whatsappClearQueue sem parametros" → lista
4. Próximo item sugerido: **listTools v2** (pedir `grep -n "tools disponíveis" luna-tools.cjs` + trecho) ou **fix listen 3458**
5. Comunicação: PT-BR, direto, comandos prontos pro owner executar e colar outputs

## 10. CONTEXTO OPERACIONAL
- Owner: Abner (Sabadell, Espanha). PT-BR no chat, sem acentos, ritmo rápido.
- Máquina: Windows, Git Bash, pm2, Docker (postgres :5433), Chrome com extensão Luna.
- Decisões do owner valem como decreto — documentar e seguir.
