const fs = require("fs");
const { execSync } = require("child_process");

// ============ A) v16.131 — TAB MANAGER (max 3 abas) ============
const BRIDGE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\kimi-bridge.cjs";
let b = fs.readFileSync(BRIDGE, "utf8");
if (b.includes("v16.131")) { console.log("[OK] v16.131 JA aplicado no bridge"); }
else {
  const ANCHOR = "      await this._closeStaleProviderTabs(context, newPage, provider);";
  const NLb = b.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
  if (b.split(ANCHOR).length - 1 !== 1) { console.error("[FAIL] anchor bridge"); process.exit(1); }
  const TABMGR = [
    ANCHOR,
    "      // v16.131 — tab manager (decreto owner 31/10): MAX 3 abas kimi.ai/chat.",
    "      // Quando uma 4a abre, as mais velhas SEM sessao ativa fecham sozinhas.",
    "      try {",
    "        const _kp = context.pages().filter(p => { try { return p.url().includes('kimi.ai/chat/'); } catch (e) { return false; } });",
    "        const _inUse = new Set();",
    "        for (const _s of (this.sessions ? this.sessions.values() : [])) { if (_s && _s.page) _inUse.add(_s.page); }",
    "        let _excesso = _kp.length - 3;",
    "        for (const _p of _kp) {",
    "          if (_excesso <= 0) break;",
    "          if (_p === newPage) continue; // a aba nova fica",
    "          if (_inUse.has(_p)) continue; // sessao ativa fica",
    "          try { await _p.close(); console.log('[v16.131] aba morta fechada: ' + _p.url().slice(0, 60)); } catch (e) {}",
    "          _excesso--;",
    "        }",
    "      } catch (e) { console.log('[v16.131] erro: ' + e.message); }"
  ].join(NLb);
  b = b.replace(ANCHOR, TABMGR);
  const BAKb = BRIDGE + ".bak-v16131-" + Date.now();
  fs.copyFileSync(BRIDGE, BAKb);
  fs.writeFileSync(BRIDGE, b);
  try { execSync("node --check \"" + BRIDGE + "\"", { stdio: "pipe" }); console.log("[OK] v16.131 tab manager no ar (max 3 abas)"); }
  catch (e) { fs.copyFileSync(BAKb, BRIDGE); console.error("[FAIL] bridge sintaxe — restaurado"); process.exit(1); }
}

// ============ B) v16.135 — CLAREZA DE FERRAMENTAS NO CATÁLOGO ============
const CATALOG = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\tool-catalog.cjs";
let c = fs.readFileSync(CATALOG, "utf8");
if (c.includes("v16.135")) { console.log("[OK] v16.135 JA aplicado no catalogo"); }
else {
  const NLc = c.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
  const C_OLD = '    ? `${out.length} tools disponíveis (índice completo — use toolInfo {"name": "..."} pra docs de qualquer uma):`';
  if (c.split(C_OLD).length - 1 !== 1) { console.error("[FAIL] anchor catalogo"); process.exit(1); }
  const C_NEW = [
    "    ? [",
    "        'VOCÊ TEM ' + out.length + ' FERRAMENTAS E TODAS FUNCIONAM (decreto v16.135).',",
    "        'Se não souber qual usar: chame {\"tool\":\"listTools\",\"params\":{}} PRIMEIRO.',",
    "        'PROIBIDO dizer \"não tenho tools\" — você TEM. Dúvida = listTools.',",
    "        'Respostas CURTAS. Nada de texto longo nem JSON cru no chat (vira tool falsa e quebra o pipeline). Material interno (resumo/classificação) NUNCA vai pra chat de cliente.',",
    "        out.length + ' tools disponíveis (índice completo — use toolInfo {\"name\": \"...\"} pra docs de qualquer uma):',",
    "      ].join(String.fromCharCode(10))"
  ].join(NLc);
  c = c.replace(C_OLD, C_NEW);
  const BAKc = CATALOG + ".bak-v16135-" + Date.now();
  fs.copyFileSync(CATALOG, BAKc);
  fs.writeFileSync(CATALOG, c);
  try { execSync("node --check \"" + CATALOG + "\"", { stdio: "pipe" }); console.log("[OK] v16.135 clareza de tools no catalogo"); }
  catch (e) { fs.copyFileSync(BAKc, CATALOG); console.error("[FAIL] catalogo sintaxe — restaurado"); process.exit(1); }
}
console.log("[NEXT] pm2 restart luna-kernel");
