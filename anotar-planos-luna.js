#!/usr/bin/env node
/* anotar-planos-luna.js — grava os planos aprovados da Luna no PC do owner.
 * Cria ~/Documents/luna-planos/ com os documentos vivos. Idempotente
 * (regravar eh seguro), relatorio final do que foi escrito. */
const fs = require('fs'), path = require('path');
const HOME = process.env.USERPROFILE || process.env.HOME;
const DIR = path.join(HOME, 'Documents', 'luna-planos');
fs.mkdirSync(DIR, { recursive: true });
const W = (name, content) => { fs.writeFileSync(path.join(DIR, name), content); console.log('[OK] ' + name + ' (' + content.length + ' chars)'); };

W('00-TODO.md', `# TODO — Luna (atualizado 27/10)
LEGENDA: [x] fechado | [ ] pendente | [!] em andamento

## Fase NUCLEO (estabilidade)
- [x] whatsappClearQueue executavel (funcao+export+catalog+registry+case+fallback)
- [x] Guardrail do grupo (registryAllows clean-room v16.46)
- [x] Slug 'group:' reconhecido (v16.52)
- [x] Busca WA robusta (v16.51, metade esquerda da tela)
- [x] Fire-and-forget — sem retry automatico (v16.59)
- [x] Entrega honesta (poll 60s, v16.43)
- [x] History-slim no prompt (AGORA/ANTES DESSA/ANTIGAS, v16.58)
- [x] Extensao MV3 imortal (heartbeat Port + poll-on-restore, 2.11.0)
- [x] Fallback de sessao da extensao (v16.60)
- [x] DATABASE_URL no pm2 (--update-env + save)
- [x] Fila com dono (metadata.owner LUNA/VENUS)
- [x] Voice boot imune a key ausente (lazy adapter + kimiwork)

## Pendencias do nucleo
- [ ] setThinkingMode — wrapper do bridge.setMode (ja existe a capacidade)
- [ ] Protocolo TOOL/CHAT v1 — separacao de filas + RESULTADO DA TOOL AGORA (id) + entrega 1x por toolInstanceId
- [ ] Truncar resultados de tool no prompt (max ~800 chars) — fim dos dumps gigantes
- [ ] Listen dashboard :3458 (corrida de porta, retry spam)
- [ ] Anti-fold do orchestrator (janela anti-duplicacao de entrada)

## NOVO — Card de atividade da tool no Zap
- [ ] Hook no kernel: ao detectar/executar tool -> formatar card -> enviar WA
- [ ] Regra anti-spam: tool rapida (<5s) = so card de conclusao; lenta = card de inicio + conclusao
- [ ] Card usa formatacao nativa WA (*bold*, _italico_, listas, > quote, inline code)
- [ ] metadata.notify_only=true (nao reentra no contexto da Kimi)

## VENUS (voz)
- [ ] Audio-driver: play/progresso/modo voz (reusa preflight + captureTranscript)
- [ ] sendAudio: roteiro -> fila 1-por-1 -> isvoice:end; marca venus=true
- [ ] brainWrite/readAudio + venus_audio_log com titulo automatico
- [ ] VENUS_PROMPT.md (persona, protocolo de silencio, assinatura -Venus estrela+laranja no texto interno)
- [ ] Regra: audio->Venus (ouve qualquer um); resposta so allowed; texto=Luna, audio=Venus, interno entre elas = texto
- [ ] Quota morta = rota desligada ate voltar
- [ ] listTools com exemplos de cada tool (parametros prontos)
`);

W('01-protocolo-tool-chat.md', `# Protocolo de Separacao TOOL/CHAT v1

PROBLEMA (visto no clipboard): resultado de tool repetido 3x, dump de 4k chars
virando 'MENSAGEM ANTES DESSA', chat entrando no meio do tool-loop.

REGRAS:
R1 TOOL TEM PRIORIDADE — se ha tool pedida sem resultado entregue, o resultado
    entra ANTES de msg nova de chat (rotulo AGORA). Chat aguarda na fila (limite
    30s, depois passa com nota 'tool ainda processando').
R2 CHAT EM CURSO TEM PRIORIDADE — sem tool pendente, msg de chat entra normal;
    resultado que chegar durante a geracao ESPERA o turno acabar.
R3 ENTREGA EXATAMENTE UMA VEZ — cada toolInstanceId entrega resultado 1x so.

FORMATO DO PROMPT:
  [ROTEAMENTO ...] (uma vez)
  MENSAGEM DO USUARIO AGORA: [chat: X | autor: Y]: <texto>
  RESULTADO DA TOOL EXECUTADA AGORA:
    id: tool-...-33 (voce pediu ha 12s)
    tool: whatsappClearQueue
    status: ok / ERRO
    resultado: <conteudo, truncado em ~800 chars>
  TOOLS ANTERIORES (so registro): tool-...-31 whatsappSendMessage ok - tool-...-30 executeShell ok

DECISOES PENDENTES DO OWNER:
1. limite de espera do chat: 30s? (recomendado)
2. registro de tools antigas: mantem linha-minima ou zera?
`);

W('02-tool-card-zap.md', `# Card de Atividade da Tool no WhatsApp

PESQUISA (FAQ oficial WhatsApp): formatacao nativa de msg = *negrito*, _italico_,
~tachado~, bloco monospace (3 backticks), listas com - ou *, citacao com > no
inicio da linha, codigo inline com 1 backtick. SEM cores nativas (cor so via
unicode, inconsistente). Monospace nao combina com outras formatacoes.
CONCLUSAO: nenhuma dependencia nova — o card eh funcao pura de formatacao de
texto (chalk/cli-table sao para terminal/painel, NAO renderizam no WhatsApp).

EXEMPLOS DE CARD:

Inicio (so tool lenta, >5s):
  ⚙️ *Luna executando*
  ▸ *tool:* executeShell
  ▸ *acao:* listando processos pm2
  ⏳ rodando...

Conclusao rapida (<5s — unica msg):
  ✅ *executeShell* — 3.2s
  ▸ listou 8 processos (todos online)

Erro:
  ❌ *dashboardGetSystemStatus*
  ▸ Dashboard API /system/status: fetch failed

IMPLEMENTACAO:
- hook no ponto de execucao de tools da soul (ja tem toolInstanceId, nome,
  params, timing)
- envio pelo caminho interno de INSERT (owner=luna, metadata.notify_only=true)
  para NAO reentrar no contexto da Kimi e NAO disparar loop de tools
- destino: privado do owner (configuravel por chat depois)

TRAVA ANTI-SPAM: max 1 card de inicio + 1 de fim por tool; tools <5s so o fim.
`);

W('03-venus-voz.md', `# VENUS — blueprint (congelado)

PAPEIS: Venus = boca e ouvidos (audio). Luna = olhos e bracos (texto/acoes).

FLUXO AUDIO ENTRANDO:
1. watcher detecta audio (QUALQUER chat) — nunca vai pra Luna
2. kernel manda PROMPT DE CHEGADA pro ChatGPT: audio_id, autor, chat, duracao,
   instrucao (classificar -> salvar brain com titulo -> decidir esperar/responder)
3. audio toca pelo loopback (VoiceMeeter) — Venus em modo voz escuta
4. Venus CLASSIFICA + propoe TITULO automatico -> tool brainWrite
   (kernel persiste: venus_audio_log + .brain/<cliente>/)
5. Venus DECIDE: esperar proximo audio / responder agora / silencio
6. responder -> ROTEIRO (alvos + audio_ids respondidos) -> sendAudio ->
   fila grava 1-por-1 -> isvoice:end -> kernel marca audio_ids respondidos

REGRAS DE OURO:
- resposta so pra allowed (escuta eh universal, privado incluido)
- audio p/ humano SEM assinatura falada (o formato ja identifica); texto interno
  Venus->Luna leva assinatura '-Venus' + estrela + bolinha laranja
- protocolo de silencio: despedida/encerrou = silencio; so age se chamada pelo
  nome ou se o conteudo exige resposta
- quota morta = rota desligada silenciosamente ate voltar
- readAudio {id} leve transcrição por id pra citar audios antigos

DEPENDE DE: protocolo TOOL/CHAT (o card de tool avisa a atividade no zap).
`);
console.log('\n=== planos gravados em ' + DIR + ' ===');
