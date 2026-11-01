# BUG — Reprocessamento do mesmo prompt gera respostas repetidas

- **Data:** 2026-10-27
- **Componente:** luna-kernel / orquestração de turnos / outbound do WhatsApp
- **Severidade:** alta
- **Status:** registrado; aguardando investigação e correção
- **Chat observado:** Abner

## Resumo

O mesmo prompt e resultados antigos de ferramentas foram reinjetados diversas vezes na conversa, inclusive após `whatsappSendMessage` retornar `status=ok` e o turno ter sido encerrado com `done:true`. O comportamento induziu novas respostas para uma pergunta já respondida e confirmações redundantes, com risco de duplicação de mensagens no WhatsApp.

## Evidências observadas

1. A pergunta sobre Naruto foi respondida e o envio foi confirmado como entregue.
2. O mesmo cabeçalho e a mesma pergunta reapareceram várias vezes como `MENSAGEM DE AGORA`.
3. Resultados antigos de tools também reapareceram, algumas vezes fora de ordem.
4. Mesmo após a confirmação de entrega, houve novas solicitações automáticas para responder ao mesmo conteúdo.
5. Houve risco real de mensagens duplicadas e de novos itens na fila outbound.

## Impacto

- Respostas repetidas ao usuário.
- Confirmações desnecessárias e ruído no chat.
- Possível crescimento indevido da fila outbound.
- Resultados atrasados podem ser confundidos com o resultado da ação atual.
- Dificuldade de encerrar definitivamente um turno concluído.

## Comportamento esperado

- Cada mensagem e cada turno devem possuir identidade própria (`messageId`/`turnId`).
- Um evento já processado não deve ser reinjetado como nova mensagem.
- Após `done:true`, o turno deve terminar sem novas ações automáticas.
- Um envio confirmado como entregue não deve ser repetido.
- Resultados atrasados de tools devem ser associados ao `callId` correto e nunca tratados como nova mensagem do usuário.
- O outbound deve aplicar idempotência para impedir envio duplicado.

## Preferência operacional do Abner

Antes de repetir qualquer envio, verificar o histórico. Se a ação já foi confirmada, não executá-la novamente. Não responder de novo a prompts duplicados e não confiar cegamente em resultados repetidos ou fora de ordem.

## Hipóteses para investigação

1. Ausência ou falha de deduplicação por `messageId`/`turnId`.
2. Marcador de turno concluído não persistido ou não respeitado.
3. Replay da mesma entrada pelo dispatcher após a resposta final.
4. Mistura entre resultados assíncronos atrasados e novas mensagens do usuário.
5. Falta de `idempotency key` no pipeline outbound.

## Sugestão de correção

- Deduplicar entradas por identificador estável e, como proteção adicional, por hash de chat + autor + conteúdo + janela temporal.
- Persistir o estado `completed` do turno antes da emissão da resposta final.
- Ignorar replays de turnos concluídos.
- Vincular cada resultado de ferramenta ao seu `callId` e descartar resultados já consumidos.
- Aplicar chave de idempotência no envio de WhatsApp.
- Registrar métricas de entradas duplicadas, replays ignorados e envios bloqueados por idempotência.

## Teste de regressão

Reexecutar cinco vezes o mesmo evento já concluído deve produzir **no máximo uma resposta e um envio**. Depois de `done:true`, devem ocorrer **zero ações adicionais**. Um resultado atrasado de tool não pode criar um novo turno nem alterar o destino da resposta.

## Registro no brain

O relatório também foi salvo no brain como aprendizado negativo, com as tags `bugs`, `kernel`, `luna-kernel`, `prompt-duplicado`, `loop`, `whatsapp`, `idempotencia` e `preferencia`.

Nota: após uma gravação confirmada no brain, um resultado atrasado retornou HTTP 409 para uma tentativa repetida. A gravação original já havia sido confirmada; não se deve criar outra nota para o mesmo relatório sem antes verificar a existente.
