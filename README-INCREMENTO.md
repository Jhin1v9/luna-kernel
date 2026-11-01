# 📄 SEÇÕES PARA INCREMENTAR O README ATUAL (colar nos pontos indicados)
# REGRA: so features que EXISTEM. Nada de roadmap/dicas — futuro fica no TODO interno.

---

## ▶️ PARA COLAR DEPOIS DE "## ✨ O que é a Luna" (nova sessão):

### 💬 Agente WhatsApp (luna-agent)

A Luna também roda como **agente autônomo de WhatsApp** (repo [`luna-agent`](https://github.com/Jhin1v9/luna-agent)):

- **Entrada**: privados e grupos com identidade por mensagem — autor, horário real, citação (`RESPONDEU X «texto citado»`) e menções estruturadas no prompt
- **Saída**: dois caminhos — texto puro entregue automaticamente ao chat de origem (MODO CONVERSA), ou `whatsappSendMessage` quando o destino é outro chat
- **Confirmação real**: entrega só é `success` quando a mensagem consta como enviada (poll de confirmação) — sem "ok" falso
- **Confiabilidade**: dedup de mensagens, replay-guard por sessão, anti-loop, circuit breaker, watchdogs de stream (bridge e extensão) que aposentam turnos travados
- **Fila com dono**: toda mensagem outbound carrega `metadata.owner` (LUNA/VENUS) — rotulada pra depuração e multi-agente

---

## ▶️ PARA ATUALIZAR A TABELA DE PROCESSOS (seção Rodando):

| Processo | O que é | Porta |
|---|---|---|
| `luna-kernel` | Kernel (soul + bridges + tools + brain) | 3458 |
| `luna-orchestrator` | Roteamento WhatsApp: batch por autor, contexto, dispatch pro work session | — |
| `luna-whatsplay` | Watcher/entrega WhatsApp Web (captura por mutação de DOM, zero polling) | — |
| `luna-worker` | Tarefas em background, brain.watch, auto-heal | — |
| `nexo-dashboard` | API/dashboard Nexo | 3456 |

---

## ▶️ PARA COLAR NO TROUBLESHOOTING (novas linhas):

| Sintoma | Causa provável | Resolução |
|---|---|---|
| "catálogo indisponível: HTTP 200" | (resolvido) — rota `/api/luna-web-catalog` agora existe no kernel | `curl -s :3458/api/luna-web-catalog` deve retornar `{ok:true,...}` |
| `[TOOL RESULT]` colado/mutilado | (resolvido) — serializer reescrito: stdout/stderr rotulados e completos | resultado limpo e estruturado em toda tool |
| Stream travado `isStreaming=true` | (resolvido) — watchdogs aposentam thinking-congelado em 45s (bridge e extensão) | log `[WATCHDOG-THINK]` ou `[LunaExt] v16.94 watchdog` |
| Kernel crasha no restart (EADDRINUSE) | (resolvido) — guard polar-a-porta aguarda a porta liberar | log `[LUNA-LISTEN] porta liberada` |
| Resposta repetida em loop | (resolvido) — replay-guard nas duas portas + anti-snowball no followUp | log `replay ignorado` / `anti-snowball` |

---

## ▶️ NÚMEROS A ATUALIZAR no texto:

- "200+ ferramentas" → **~250 tools despachadas** (switch da soul), 118 documentadas no catálogo
- "161 tools (fonte deste README)" → tool-catalog.cjs cobre 118 com descrição + params + exemplo
- Seção "Como funciona um turno" — acrescentar: resultados de tool via extensão Chrome chegam em ~0ms (injetados direto na aba), envelope `[TOOL RESULT] {status, tool, result}` com stdout/stderr rotulados

---

<sub>Incremento pro README existente — so o que já existe e funciona. 🌙</sub>
