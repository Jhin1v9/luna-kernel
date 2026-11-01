require('dotenv').config();
const { Client } = require('pg');
const c = new Client({ connectionString: process.env.DATABASE_URL });
c.connect()
  .then(() => c.query("SELECT send_state, count(*)::int AS n FROM messages WHERE direction='outbound' GROUP BY send_state ORDER BY 2 DESC"))
  .then(r => { console.log('ESTADOS:' + JSON.stringify(r.rows)); return c.query("SELECT id, left(body,50) AS previa, created_at::text AS criada FROM messages WHERE direction='outbound' AND send_state='queued' ORDER BY id DESC LIMIT 12"); })
  .then(r => { console.log('FILA:' + JSON.stringify(r.rows)); return c.end(); })
  .catch(e => { console.error('ERR:' + e.message); process.exit(1); });
