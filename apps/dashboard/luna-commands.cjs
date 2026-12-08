// BASE DE COMANDOS LUNA — v16.215 (decreto owner 2026-12-08)
// Msg comecando com '/' NUNCA vai pro LLM: rota /api/chat (area 'work')
// consulta ESTA tabela, executa a tool direto e responde texto humanizado.
// Fonte da verdade dos comandos: COMMANDS abaixo. /help e /ajuda listam daqui.
// Niveis: /quadro e /liga sao dono. Cliente so ve /help, /ajuda, /print.

const COMMANDS = {
  '/help': {
    desc: 'esta lista de comandos',
    exec: async () => helpText(),
  },
  '/ajuda': {
    desc: 'idem /help',
    exec: async () => helpText(),
  },
  '/monitoroff': {
    tool: 'monitorOff',
    desc: 'apaga a tela (PC segue ligado)',
    resposta: () => '🌙 Tela apagada, chefe. O PC segue trabalhando de boa.',
  },
  '/monitoron': {
    tool: 'monitorOn',
    desc: 'acende a tela de volta',
    resposta: () => '☀️ Tela de volta, chefe. Pode usar.',
  },
  '/liga': {
    desc: '<contato> [motivo] — liga em voz com contexto (ex: /liga Ana Paula pra ver como ela ta). No fim, a Luna te conta o que rolou.',
    exec: async (tools, rest) => {
      const linha = String(rest || '').trim();
      if (!linha) return '📞 Me fala pra quem: /liga Ana Paula';
      // separa contato do motivo: prefixo mais longo que casa com nome do registry
      let alvo = linha, motivo = '';
      try {
        const { Pool } = require('C:/Users/Abner/Documents/Luna cto/luna-agent/node_modules/pg');
        const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgres://luna:luna@localhost:5433/luna' });
        const nomes = await pool.query(`SELECT canonical_name FROM chat_registry WHERE kind='individual' AND canonical_name IS NOT NULL`);
        await pool.end();
        const lower = linha.toLowerCase();
        let melhor = '';
        for (const n of nomes.rows) {
          const nome = String(n.canonical_name).toLowerCase();
          if (nome.length > melhor.length && lower.startsWith(nome)) melhor = nome;
        }
        if (melhor) {
          alvo = linha.slice(0, melhor.length).trim();
          motivo = linha.slice(melhor.length).trim().replace(/^[\s?\!\.]+/, '');
        }
      } catch { /* sem registry: linha inteira e o contato */ }
      const assunto = motivo
        ? 'Ligacao pedida pelo Abner. MOTIVO: ' + motivo
        : 'Ligacao pedida pelo Abner.';
      const r = await tools.voiceCallPlace({ to: alvo, assunto, reply_chat: 'Abner' });
      if (r && r.success === false) return '📞 Nao rolou: ' + (r.error || 'erro desconhecido');
      return '📞 Ligando pra ' + alvo + (motivo ? ' (' + motivo + ')' : '') +
        '! Apos a call, te mando aqui um resumo do que ela falou.';
    },
  },
  '/print': {
    desc: 'tira print da tela do PC e manda aqui',
    exec: async (tools) => {
      const r = await tools.sendPrint();
      return r && r.success === false
        ? '🖨️ Print falhou: ' + (r.error || 'erro desconhecido')
        : '🖨️ Print na tela, chefe. Confere a imagem.';
    },
  },
  '/quadro': {
    desc: 'assunto atual de TODOS os chats (quadro da Luna)',
    exec: async (tools) => {
      const r = await tools.subjectList({ level: 'dono' });
      if (!r || r.success === false) return '⚠️ Quadro indisponivel: ' + (r && r.error);
      const linhas = (r.quadro || []).map(x => '• ' + (x.contact || '?') + ' — ' + (x.subject || '(sem assunto)'));
      return ['📋 Quadro de assuntos:', ...linhas.slice(0, 15)].join('\n') || '📋 Quadro vazio.';
    },
  },
};

function lookup(trimmed) {
  const m = typeof trimmed === 'string' ? trimmed.match(/^\/(\w+)\b/i) : null;
  if (!m) return null;
  const name = '/' + m[1].toLowerCase();
  if (!COMMANDS[name]) return null;
  return { name, ...COMMANDS[name], rest: trimmed.slice(m[0].length).trim() };
}

function helpText() {
  const itens = Object.entries(COMMANDS).map(([cmd, d]) => '• ' + cmd + ' — ' + d.desc);
  return [
    '🌙 COMANDOS DA LUNA',
    '',
    itens.join('\n'),
    '',
    '📋 ASSUNTOS (quadro de contexto)',
    '• P <título> — muda o assunto deste chat (o antigo vai pro histórico)',
    '• P? — mostra o assunto atual deste chat',
    '• P - — limpa o assunto',
    '',
    'ℹ️ /help ou /ajuda mostram esta lista.',
  ].join('\n');
}

// Sempre resolve — nunca rejeita.
async function execute(name, def, tools) {
  try {
    if (typeof def.exec === 'function') {
      const out = await def.exec(tools, def.rest || '');
      return { resposta: typeof out === 'string' ? out : JSON.stringify(out) };
    }
    const fn = tools && tools[def.tool];
    if (typeof fn !== 'function') {
      return { resposta: '⚠️ ' + name + ": tool '" + def.tool + "' nao registrada no kernel." };
    }
    await fn();
    return { resposta: def.resposta() };
  } catch (e) {
    return { resposta: '⚠️ ' + name + ' falhou: ' + (e && e.message ? e.message : e) };
  }
}

module.exports = { COMMANDS, lookup, helpText, execute };
