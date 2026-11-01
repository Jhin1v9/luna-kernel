const fs = require("fs");
const envFile = "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\.env";
for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([^#=]+?)\s*=\s*(.*?)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
let pg = null;
for (const p of [
  "C:/Users/Abner/Documents/luna-kernel/node_modules/pg",
  "C:/Users/Abner/Documents/luna-kernel/packages/kernel/node_modules/pg",
  "C:/Users/Abner/Documents/Luna cto/luna-agent/node_modules/pg"
]) { try { pg = require(p); break; } catch (e) {} }
if (!pg) { console.error("[FAIL] pg nao encontrado"); process.exit(1); }
if (!process.env.DATABASE_URL) { console.error("[FAIL] DATABASE_URL nao carregada"); process.exit(1); }
(async () => {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    const b = await c.query("SELECT count(*)::int AS n FROM messages WHERE channel='whatsapp'");
    console.log("[OK] msgs whatsapp antes:", b.rows[0].n);
    const idx = await c.query("SELECT indexdef FROM pg_indexes WHERE tablename='messages' AND indexname='idx_messages_external'");
    if (!idx.rows.length) { console.log("[OK] idx nao existe — nada a fazer"); }
    else {
      console.log("[OK] idx atual:", idx.rows[0].indexdef);
      const col = (idx.rows[0].indexdef.match(/\(([^)]+)\)/) || [])[1];
      await c.query("DROP INDEX IF EXISTS idx_messages_external");
      console.log("[OK] index dropado");
      if (col) {
        const safe = String(col).replace(/[^a-zA-Z0-9_]/g, "");
        await c.query("CREATE INDEX idx_messages_external ON messages (md5(" + safe + "))");
        console.log("[OK] recriado funcional: md5(" + safe + ")");
      }
    }
    console.log("[NEXT] pm2 restart luna-whatsplay");
  } finally { await c.end(); }
})().catch(e => { console.error("[FAIL]", e.message); process.exit(1); });
