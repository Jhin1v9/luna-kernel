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
    await c.query("CREATE INDEX IF NOT EXISTS idx_messages_external ON messages (md5(external_id)) WHERE external_id IS NOT NULL");
    console.log("[OK] recriado: md5(external_id) — imune a valor grande");
  } finally { await c.end(); }
})().catch(e => { console.error("[FAIL]", e.message); process.exit(1); });
