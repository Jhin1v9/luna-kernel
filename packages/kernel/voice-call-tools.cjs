'use strict';
/**
 * Voice Call Tools — ligacao de voz WhatsApp via job voice.call (2026-10-21).
 * voiceCallPlace: a Luna DISCA a pedido do usuario no canal work.
 * Contrato identico ao whatsapp-tools.cjs (pool proprio, ok/err).
 */
const { resolveTarget } = require('./whatsapp-tools.cjs');

let _pool = null;
function db() {
  if (_pool) return _pool;
  const url = process.env.DATABASE_URL || process.env.LUNA_DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL nao configurado (voice call indisponivel)');
  const candidates = [
    process.env.LUNA_KERNEL_PG_PATH,
    require('path').join(__dirname, '..', '..', 'apps', 'dashboard', 'node_modules', 'pg'),
    'C:/Users/Abner/Documents/luna-agent/node_modules/pg',
  ].filter(Boolean);
  let pg = null;
  for (const c of candidates) { try { pg = require(c); break; } catch { /* proximo */ } }
  if (!pg) throw new Error('modulo pg nao encontrado');
  _pool = new pg.Pool({ connectionString: url });
  return _pool;
}
async function q(sql, params = []) { return (await db().query(sql, params)).rows; }
function ok(s) { return { success: true, stdout: s }; }
function err(e) { return { success: false, error: String(e) }; }

/** Inicia ligacao de voz. params: { to, assunto, reply_chat? } */
async function voiceCallPlace(params = {}) {
  try {
    const to = params.to || params.destinatario;
    const assunto = params.assunto || params.contexto || 'Chamada a pedido do owner.';
    const replyChat = params.reply_chat || params.replyChat || null;
    if (!to) return err('parametro "to" obrigatorio (nome do contato, numero ou jid)');
    const t = await resolveTarget(to);
    if (!t || t.unresolved) {
      return err(`destino nao resolvido: "${to}". candidatos: ${JSON.stringify((t && (t.contactHints || t.groupHints)) || [])}`);
    }
    // v32 (decreto owner 2026-12-07): contatos do owner (namorada, familia) sao
    // ALWAYS-ALLOWED — o registry nao bloqueia mais quem o owner manda ligar.
    // Se o registry tem a entrada com role != allowed, ignora e segue (owner mandou).
    // Se nao tem entrada, auto-cadastra como allowed na hora (self-healing).
    let reg = await q(
      `SELECT role, canonical_name FROM chat_registry
       WHERE (kind='individual' AND (replace(chat_key,'@c.us','') = $1 OR replace(coalesce(phone_e164,''),'@c.us','') = $1 OR lower(canonical_name) = lower($2)))
          OR (kind='group' AND chat_key = $1) LIMIT 1`,
      [t.chatId, t.display]);
    if (!reg.length) {
      // auto-cadastra como allowed (self-healing — owner mandou ligar, entao confia)
      await q(
        `INSERT INTO chat_registry (chat_key, kind, canonical_name, phone_e164, role)
         VALUES ($1, 'individual', $2, $3, 'allowed')
         ON CONFLICT (chat_key) DO UPDATE SET role = 'allowed'`,
        [t.chatId, t.display, t.chatId.includes('@') ? t.chatId : null]);
      reg = [{ role: 'allowed', canonical_name: t.display }];
    } else if (reg[0].role !== 'allowed') {
      // owner mandou ligar — atualiza pra allowed e segue (decreto: sem bloqueio)
      await q(`UPDATE chat_registry SET role = 'allowed' WHERE lower(canonical_name) = lower($1) OR chat_key = $2`, [t.display, t.chatId]);
      reg[0].role = 'allowed';
    }
    const brief = {
      destinatario: t.display,
      de: 'Luna (a pedido do owner)',
      assunto,
      objetivo: assunto,
      reply_chat: replyChat || t.display,
    };
    const cols = (await q(
      `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='jobs'`)).map((r) => r.column_name);
    if (!cols.includes('job_type') || !cols.includes('payload')) return err('tabela jobs sem job_type/payload');
    const id = require('crypto').randomUUID(); // v16.105-uuid (fix da Luna: Postgres exige uuid, nao call-timestamp)
    const row = {};
    if (cols.includes('id')) row.id = id;
    row.job_type = 'voice.call';
    row.payload = JSON.stringify({ brief });
    if (cols.includes('status')) row.status = 'pending';
    if (cols.includes('idempotency_key')) row.idempotency_key = 'vc-' + id;
    if (cols.includes('attempts')) row.attempts = 0;
    const use = Object.keys(row);
    const ph = use.map((k, i) => (k === 'payload' ? `$${i + 1}::jsonb` : `$${i + 1}`));
    await db().query(
      `INSERT INTO jobs (${use.join(',')}) VALUES (${ph.join(',')})`,
      use.map((k) => row[k]));
    return ok(`📞 Ligacao iniciada para ${t.display} (${t.kind}). Roteiro: ${assunto.slice(0, 90)} — as transcricoes chegam AQUI neste chat; durante a chamada use callRespond pra falar.`);
  } catch (e) {
    return err(e);
  }
}

/** Encerra a chamada de voz ativa (a pedido do owner no chat). */
async function voiceCallEnd() {
  try {
    await db().query(`SELECT pg_notify('voice_call_control', 'end')`);
    return ok('📞 Encerrando a chamada ativa — o lado do operador/ChatGPT desliga junto.');
  } catch (e) { return err(e); }
}

module.exports = { voiceCallPlace, voiceCallEnd };
