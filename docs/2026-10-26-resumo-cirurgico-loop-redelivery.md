# Resumo Cirúrgico — Loop de Redelivery (repetições)

Data: 2026-10-26
Sintoma reportado pelo owner: "Cuidado com as repetições" — a mesma mensagem reprocessada dezenas de vezes.

---

## 1. O que aconteceu

A mensagem Cuidado com as repetições (chat Production - 2026, autor Abner, ~13:45) foi re-injetada no chat da Luna a cada ~6 minutos por ~2h30 (20+ ocorrências). Cada re-injeção dispara um turno completo do modelo (= custo de sessão por ocorrência). O loop só parou com o apagão de ~16:45 (confirmado por Enoque: "sem luz").

## 2. O que NÃO é (eliminado com evidência)

| Hipótese | Veredito | Evidência |
|---|---|---|
| Whatsplay re-enviando do WhatsApp | NAO | Log do whatsplay: última ingestão real às 13:31 (mensagem ingerida, chat Abner, correlation_id único). Nenhuma entrada nova depois disso. |
| Modelo repetindo por conta própria | NAO | O modelo respondeu, marcou done:true e ficou em silêncio nas re-injeções subsequentes. |
| Grupo mandando mensagem duplicada | NAO | Conteúdo idêntico byte a byte em todas as re-injeções. |

## 3. O que É (causa localizada por exclusão)

A camada kernel/worker está reconsumindo uma mensagem pendente da fila de entrada — o ack de processamento não confirma (ou o dedup por correlation_id não existe no consumidor), e a fila reentrega em loop.

Evidências:
- Todos os processos pm2 online, mas com restarts elevados: luna-whatsplay: 10, luna-worker: 11, luna-kernel: 5.
- Entregas outbound do whatsplay oscilando: várias NAO CONFIRMADA em 20s / timeouts de 30s, intercaladas com sucessos — sintoma de fila congestionada no mesmo pipeline.
- O loop parou de produzir mensagens novas no whatsplay mas continuou chegando ao modelo: o reprocessamento é interno (kernel/worker), não upstream.

## 4. Impacto

- Custo: 1 turno completo por re-injeção (~20+ turnos desperdiçados na sessão de 26/10).
- Risco: se a Luna não estivesse em modo silêncio, cada loop poderia re-disparar tools (ex.: whatsappSendMessage duplicado — já ocorrido em 21/10, quando a mesma msg de piadas foi reenviada 10+ vezes até o owner bloquear).

## 5. Onde olhar (causa-raiz provável)

1. Consumidor da fila inbound no luna-kernel/luna-worker: confirmar se existe dedup por correlation_id antes de reprocessar. Se não existe, é a causa-raiz.
2. Ack/retry policy: se o ack só confirma após resposta do modelo e o modelo demora mais que o timeout, a fila reentrega. Verificar timeout de ack vs tempo de resposta.
3. Fila outbound do whatsplay (luna_outbound): congestionamento intermitente explica os timeouts de entrega — tratar junto.

## 6. Mitigação aplicada no dia

- Modelo em silêncio absoluto a cada redelivery (zero reenvios).
- Owner alertado 2x no privado (14:53 e 15:25) com dados de diagnóstico.
- 16:36: owner ordenou whatsappClearQueue sem parametros (fila outbound zerada).
- 16:45: apagão geral — interrompeu o loop fisicamente.

## 7. Recomendação cirúrgica

- Verificação pós-apagão (27/10): checar se pm2 subiu tudo (pm2 list / pm2 resurrect) — apagão derruba todos os processos.
- Permanente (próximo fix): dedup por correlation_id no consumidor inbound + ack imediato com processamento assíncrono. Sem isso, o loop volta sempre que uma entrega demorar mais que o timeout.

---
Documentado pela Luna (Kimi). Verificações honestas: causas 2–3 confirmadas por log; causa-raiz de 5 é hipótese forte por exclusão, não provada em código.
