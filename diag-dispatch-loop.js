const fs = require("fs");
const envFile = "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\.env";
for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([^#=]+?)\s*=\s*(.*?)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const pg = require("C:/Users/Abner/Documents/Luna cto/luna-agent/node_modules/pg");
(async () => {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    const r = await c.query("SELECT id, send_state, metadata->>'chat_name' AS chat, left(body, 50) AS previa, created_at FROM messages WHERE direction='outbound' AND send_state <> 'delivered' ORDER BY id LIMIT 20");
    console.log("[OUTBOUND PRESAS]:", r.rows.length);
    r.rows.forEach(x => console.log(" -", x.id, x.send_state, "|", x.chat, "|", x.previa));
  } finally { await c.end(); }
})().catch(e => { console.error("[FAIL]", e.message); process.exit(1); });
