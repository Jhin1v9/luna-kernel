// subject-tools.cjs — Quadro de Assuntos da Luna (decreto owner 2026-12-08)
// Todo chat tem: assunto atual (titulo) + historico de turnos. Editavel via "P".
// Niveis: dono (ve tudo) | cliente (so o seu) | luna (sistema).
const { Pool } = require('C:/Users/Abner/Documents/Luna cto/luna-agent/node_modules/pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgres://luna:luna@localhost:5433/luna' });

async function subjectSet(a, b, c) {
  // aceita ({convRef, subject, by}) [formato {tool, params} da ponte] OU (convRef, subject, by)
  const convRef = (a && typeof a === 'object') ? (a.convRef || a.conversation_id) : a;
  const subject = (a && typeof a === 'object') ? a.subject : b;
  const by = (a && typeof a === 'object') ? (a.by || 'luna') : c;
  const conv = String(convRef || '').trim();
  const titulo = String(subject || '').trim().slice(0, 120);
  if (!conv) return { success: false, error: 'convRef obrigatorio (conversation_id ou chat_key)' };
  if (!titulo) return { success: false, error: 'subject vazio' };
  const client = await pool.connect();
  try {
    let convId = conv;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(conv)) {
      const r = await client.query('SELECT id FROM conversations WHERE contact_id IN (SELECT id FROM contacts WHERE address = $1) ORDER BY updated_at DESC LIMIT 1', [conv]);
      if (!r.rows.length) {
        const r2 = await client.query('SELECT id FROM conversations WHERE id::text = $1 LIMIT 1', [conv]);
        if (!r2.rows.length) return { success: false, error: 'conversa nao achada: ' + conv };
        convId = r2.rows[0].id;
      } else convId = r.rows[0].id;
    }
    const old = await client.query('SELECT subject, history, level FROM chat_subjects WHERE conversation_id = $1', [convId]);
    let history = [];
    let level = 'cliente';
    if (old.rows.length) {
      history = old.rows[0].history || [];
      level = old.rows[0].level || 'cliente';
      if (old.rows[0].subject) history.push({ subject: old.rows[0].subject, ate: new Date().toISOString(), por: by || 'luna' });
    }
    await client.query(`INSERT INTO chat_subjects (conversation_id, chat_key, subject, level, history, updated_at)
      VALUES ($1, $2, $3, $4, $5::jsonb, now())
      ON CONFLICT (conversation_id) DO UPDATE SET subject = $3, history = $5::jsonb, updated_at = now()`,
      [convId, conv, titulo, level, JSON.stringify(history.slice(-50))]);
    return { success: true, conversation_id: convId, subject: titulo, historico: history.length, level };
  } finally { client.release(); }
}

async function subjectGet(a) {
  const convRef = (a && typeof a === 'object') ? (a.convRef || a.conversation_id) : a;
  const conv = String(convRef || '').trim();
  if (!conv) return { success: false, error: 'convRef obrigatorio' };
  const client = await pool.connect();
  try {
    const r = await client.query(`SELECT s.*, ct.name AS contact_name FROM chat_subjects s
      LEFT JOIN conversations cv ON cv.id = s.conversation_id
      LEFT JOIN contacts ct ON ct.id = cv.contact_id
      WHERE s.conversation_id::text = $1 OR s.chat_key = $1 LIMIT 1`, [conv]);
    if (!r.rows.length) return { success: true, subject: null, historico: [], level: 'cliente', novo: true };
    const row = r.rows[0];
    return { success: true, subject: row.subject, historico: row.history || [], level: row.level, contact: row.contact_name, atualizado_em: row.updated_at, novo: false };
  } finally { client.release(); }
}

async function subjectList(level) {
  const client = await pool.connect();
  try {
    const r = await client.query(`SELECT s.subject, s.level, s.updated_at, ct.name AS contact, ct.address
      FROM chat_subjects s
      LEFT JOIN conversations cv ON cv.id = s.conversation_id
      LEFT JOIN contacts ct ON ct.id = cv.contact_id
      WHERE s.subject <> '' ORDER BY s.updated_at DESC LIMIT 30`);
    return { success: true, nivel: level || 'dono', quadro: r.rows };
  } finally { client.release(); }
}

module.exports = { subjectSet, subjectGet, subjectList };
