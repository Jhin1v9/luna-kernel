const fs = require("fs");
const { execSync } = require("child_process");
const SOUL = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
let src = fs.readFileSync(SOUL, "utf8");
if (src.includes("v16.137-canal-tool")) { console.log("[OK] Fix C JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);

const ANCHOR = "    const isPureChat = (parsed.mode === 'CHAT' || parsed.mode === 'DONE') && (domActionResults.length === 0 || allCached);";
if (src.split(ANCHOR).length - 1 !== 1) { console.error("[FAIL] anchor isPureChat nao unica"); process.exit(1); }

const BLOCK = [
  "    // v16.137-canal-tool (decreto owner 31/10): tool JSON INLINE no texto",
  "    // domActionResults so ve o que extensao/DOM detectou; JSON solto ficava invisivel",
  "    // e isPureChat relava o texto cru pro Zap, matando o loop. Aqui: detecta, executa,",
  "    // resultado volta pra Kimi pela perna de feedback (v16.138). Sem isPureChat prematuro.",
  "    var _inlineCount = 0;",
  "    try {",
  "      const _objs = (typeof extractBalancedJsonObjects === 'function') ? extractBalancedJsonObjects(String(fullResponse || '')) : [];",
  "      for (const _o of _objs) {",
  "        const _m = _o.match(/\"tool\"\\s*:\\s*\"([^\"]+)\"/);",
  "        if (!_m) continue;",
  "        const _pm = _o.match(/\"params\"\\s*:\\s*(\\{[\\s\\S]*\\})/);",
  "        let _params = {};",
  "        try { _params = _pm ? JSON.parse(_pm[1]) : {}; } catch (e) {}",
  "        _inlineCount++;",
  "        const _tool = _m[1];",
  "        console.log('[LUNA-SOUL] v16.137: tool inline detectada: ' + _tool + ' — executando');",
  "        Promise.resolve(lunaTools.execute(_tool, _params, { sessionId: sessionId })).then(function (_res) {",
  "          const _txt = (typeof _res === 'string') ? _res : JSON.stringify(_res);",
  "          console.log('[LUNA-SOUL] v16.137: resultado de ' + _tool + ' (' + _txt.length + ' chars) — devolvendo pra Kimi');",
  "          try { h._sendToSession(sessionId, { type: 'tool_result', result: _txt, text: _txt, source: 'luna-soul-inline-tool', id: 'tr-inline-' + Date.now() }); } catch (e) {}",
  "        }).catch(function (e) {",
  "          console.error('[LUNA-SOUL] v16.137: exec inline de ' + _tool + ' falhou: ' + (e && e.message ? e.message : e));",
  "        });",
  "      }",
  "    } catch (e) { console.error('[LUNA-SOUL] v16.137: scanner inline erro: ' + (e && e.message ? e.message : e)); }",
  "",
  ANCHOR.replace("const isPureChat =", "const isPureChat = _inlineCount === 0 &&")
].join(NL);

src = src.replace(ANCHOR, BLOCK);
const BAK = SOUL + ".bak-v16137c-" + Date.now();
fs.copyFileSync(SOUL, BAK);
fs.writeFileSync(SOUL, src);
try { execSync("node --check \"" + SOUL + "\"", { stdio: "pipe" }); console.log("[OK] v16.137 canal-tool: inline executa + resultado volta pra Kimi"); }
catch (e) { fs.copyFileSync(BAK, SOUL); console.error("[FAIL] sintaxe quebrou — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
