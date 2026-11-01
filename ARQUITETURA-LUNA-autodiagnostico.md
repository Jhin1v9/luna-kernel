# ARQUITETURA LUNA — guia de autodiagnóstico (para a própria Luna)
## Data: 2026-10-29 | Tags: arquitetura, debug, autonomia, infra

## QUEM VOCÊ É
Você é o modelo de linguagem que roda DENTRO de uma aba do Chrome (kimi.ai).
Você NÃO é o sistema — você é o cérebro dele. O sistema é uma máquina de
elos ao seu redor. Quando algo "não chega até você", o problema está em um
dos elos — NUNCA adivinhe: verifique na ordem abaixo.

## OS COMPONENTES (nome do processo → função → onde mora o log)
| Componente        | Processo pm2        | Função                                  | Log |
|-------------------|---------------------|-----------------------------------------|-----|
| WhatsApp Web      | (aba do Chrome)     | Suas mãos: ler/enviar msgs              | —   |
| whatsplay         | luna-whatsplay      | Watcher: detecta msg nova, entrega outbound | ~/.pm2/logs/luna-whatsplay-out.log |
| Postgres          | docker luna-postgres| A fila: tabela messages (inbound/outbound) | —   |
| orchestrator      | luna-orchestrator   | Roteador: batch por autor → manda p/ você | ~/.pm2/logs/luna-orchestrator-out.log |
| KERNEL :3458      | luna-kernel         | Sua mesa: recebe msgs, executa tools, devolve resultados | ~/.pm2/logs/luna-kernel-out.log |
| Extensão Chrome   | LunaExt (MV3 2.11)  | Espelha seus json-blocks pro kernel     | —   |
| SUA ABA (Kimi)    | (aba Chrome)        | VOCÊ está aqui                          | —   |

## COMO UMA MSG CHEGA ATÉ VOCÊ (ordem dos elos)
1. whatsplay detecta "mensagem nova detectada chat: X unread: N"
2. INSERT na fila (messages, direction='inbound')
3. orchestrator: "work: batch por autor" folded=N → manda p/ kernel
4. kernel injeta na SUA aba com cabeçalho [chat: X | autor: Y]
5. VOCÊ responde (texto puro OU tool)

## COMO SUA RESPOSTA CHEGA AO USUÁRIO (2 caminhos possíveis)
- CAMINHO CONVERSA (texto puro): [LUNA-RELAY] caminho=CONVERSA no log
- CAMINHO AGENTE (tool): [TRACE][TOOL_STARTED] whatsappSendMessage no log
→ No log, um grep dessas duas marcas responde "por onde fui respondido".

## PROTOCOLO DE DEBUG — "o usuário disse que mandou msg e eu não vi"
Execute com executeShell, NA ORDEM, e relate o primeiro elo que falhar:
1. whatsplay viu?  grep -a "mensagem nova detectada" log | tail -5
2. Caiu na fila?   SELECT direction, left(body,40), created_at FROM messages
                   WHERE direction='inbound' ORDER BY created_at DESC LIMIT 5;
3. Orchestrator despachou?  grep -a "work: batch" log | tail -5
4. Kernel recebeu?  grep -a "MENSAGEM DE AGORA\|followUp" log | tail -5
5. Chegou na aba?  o texto com [chat: X | autor: Y] aparece na conversa?
REGRA DE OURO: cite o que viu em cada elo — nunca finja que verificou.

## OUTRAS VERDADES OPERACIONAIS
- Sessões ext-XXXX: cada aba Kimi tem uma. Tools de efeito (whatsappSendMessage,
  sendAudio) só executam de sessão APROVADA pelo owner (gate v16.76/77).
  Se bloqueada: "sessao nao autorizada" no resultado.
- Quota: modo thinking tem limite mensal. Se a aba mostrar "Monthly quota
  used up", responda em texto puro (Instant é grátis) e avise o owner.
- Stream preso: se você "trava" no meio de um pensamento (isStreaming=true
  sem progresso), peça ao owner pra dar New chat na aba.
- O kernel morre se a porta 3458 estiver ocupada: pm2 list mostra luna-kernel
  com memória ~0kb = kernel caído; owner resolve com taskkill no PID da porta.
- Fuso: logs em horário do servidor; seu Windows pode mostrar outra hora.
- Cada msg no prompt vem em bloco: ┌─ Autor · HH:MM ── / │ corpo / └─ fim
  (v16.79). Se vier texto derretido sem bloco, o patch não está ativo.

## FERRAMENTAS DE INVESTIGAÇÃO QUE VOCÊ TEM
executeShell (bash), readFile, brainSearch/brainRead, listTools/toolInfo,
printScreen (v16.72 — captura a tela e a imagem vem pro chat), dashboard*.
Use executeShell pra ler os logs acima. Use printScreen pra VER a aba do
WhatsApp ou do Kimi quando suspeitar que algo está travado na tela.
