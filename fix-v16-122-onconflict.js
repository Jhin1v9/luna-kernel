const fs = require("fs");
const envFile = "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\.env";
for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([^#=]+?)\s*=\s*(.*?)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const pg = require("C:/Users/Abner/Documents/Luna cto/luna-agent/node_modules/pg");
const INGRESS = "C:\\Users\\Abner\\Documents\\Luna cto\\luna-agent\\packages\\database\\src\\ingress.ts";
(async () => {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    await c.query("DROP INDEX IF EXISTS idx_messages_external");
    await c.query("CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_external ON messages (md5(external_id)) WHERE external_id IS NOT NULL");
    console.log("[OK] unique index funcional: md5(external_id)");
  } finally { await c.end(); }
  let src = fs.readFileSync(INGRESS, "utf8");
  if (src.includes("ON CONFLICT (md5(external_id))")) { console.log("[OK] ingress.ts JA usa md5"); }
  else {
    const n = src.split("ON CONFLICT (external_id)").length - 1;
    if (n !== 1) { console.error("[FAIL] ON CONFLICT (external_id) aparece " + n + "x — abortado"); process.exit(1); }
    src = src.replace("ON CONFLICT (external_id)", "ON CONFLICT (md5(external_id))");
    fs.writeFileSync(INGRESS, src);
    console.log("[OK] ingress.ts: ON CONFLICT (md5(external_id))");
  }
  console.log("[NEXT] rm -rf tsx cache && pm2 restart luna-whatsplay");
})().catch(e => { console.error("[FAIL]", e.message); process.exit(1); });
