const fs = require("fs");
const { execSync } = require("child_process");
const SOUL = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-soul.cjs";
let src = fs.readFileSync(SOUL, "utf8");
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
let patches = 0;

// ===== v16.147: GUARD anti-redelivery na injecao (anchora na definicao, unica) =====
if (!src.includes("v16.147")) {
  const A = "  _sendToolResultViaExtension(text) {";
  if (src.split(A).length - 1 !== 1) { console.error("[FAIL] anchor 147"); process.exit(1); }
  const BLOCK = [
    A,
    "    // v16.147: dedup anti-redelivery — mesmo conteudo (hash) nao re-injeta.",
    "    // Cada retry/reconexao da extensao re-injetava o MESMO bloco (8x-10x na pagina).",
    "    try {",
    "      const _hkey = require('crypto').createHash('md5').update(String(text)).digest('hex');",
    "      if (!global.__lunaTrSent) global.__lunaTrSent = new Map();",
    "      const _prevSent = global.__lunaTrSent.get(_hkey);",
    "      if (_prevSent && Date.now() - _prevSent < 120000) {",
    "        console.log('[LUNA-SOUL] v16.147: resultado JA injetado (hash ' + _hkey.slice(0, 8) + ', ha ' + Math.round((Date.now() - _prevSent) / 1000) + 's) — skip redelivery');",
    "        return 1;",
    "      }",
    "      global.__lunaTrSent.set(_hkey, Date.now());",
    "      if (global.__lunaTrSent.size > 200) {",
    "        const _ks = Array.from(global.__lunaTrSent.entries()).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 100);",
    "        global.__lunaTrSent = new Map(_ks);",
    "      }",
    "    } catch (e) {}"
  ].join(NL);
  src = src.replace(A, BLOCK);
  patches++;
  console.log("[OK] v16.147: guard anti-redelivery na injecao");
} else { console.log("[OK] 147 JA aplicado"); }

// ===== v16.148: BLOQUEIO so conta EXECUCAO REAL (schema-falha nao e try) =====
if (!src.includes("v16.148")) {
  const B1 = "        const cbCount = (emittedToolCalls.get(cbKey) || 0) + 1;" + NL + "        emittedToolCalls.set(cbKey, cbCount);";
  const B2 = "        const _toCount = (emittedToolCalls.get('tool:' + _toolOnly) || 0) + 1;" + NL + "        emittedToolCalls.set('tool:' + _toCount, _toCount);";
  // B2 com chave correta (tool: + _toolOnly)
  const B2b = "        const _toCount = (emittedToolCalls.get('tool:' + _toolOnly) || 0) + 1;" + NL + "        emittedToolCalls.set('tool:' + _toolOnly, _toCount);";
  const GATE = NL + "        // v16.148: so conta EXECUCAO REAL — tentativa que morreu no schema" + NL + "        // (nunca executou) nao e 'try'. Sem isso, 2 falhas de schema viravam" + NL + "        // 'voce ja tentou 2x' e o modelo desistia de tool que nunca rodou." + NL + "        const _execReal = (domActionResults || []).some(function (d) { return d && String(d.tool) === String(parsed.mode === 'SCRIPT' ? 'executeScript' : (parsed.tool || '?')); });";
  if (src.split(B1).length - 1 === 1) {
    src = src.replace(B1, "        const cbCount = _execReal ? (emittedToolCalls.get(cbKey) || 0) + 1 : (emittedToolCalls.get(cbKey) || 0); // v16.148" + NL + "        if (_execReal) emittedToolCalls.set(cbKey, cbCount);");
    patches++;
  } else { console.error("[FAIL] anchor 148-B1"); process.exit(1); }
  if (src.split(B2b).length - 1 === 1) {
    src = src.replace(B2b, "        const _toCount = _execReal ? (emittedToolCalls.get('tool:' + _toolOnly) || 0) + 1 : (emittedToolCalls.get('tool:' + _toolOnly) || 0); // v16.148" + NL + "        if (_execReal) emittedToolCalls.set('tool:' + _toolOnly, _toCount);");
    patches++;
  } else { console.error("[FAIL] anchor 148-B2 (real: " + (src.split(B2b).length - 1) + ")"); process.exit(1); }
  // insere o GATE antes do cbCount (apos o bloco _toolOnly/emittedToolCalls.set — colocar antes de B1 original)
  const GATE_ANCHOR = "        const cbCount = _execReal ?";
  const GATE_POS = src.indexOf(GATE_ANCHOR);
  if (GATE_POS >= 0) {
    const before = src.slice(0, GATE_POS);
    const after = src.slice(GATE_POS);
    // o GATE precisa vir ANTES do primeiro uso de _execReal: acha a linha do cbCount e injeta antes
    src = before + GATE.trim() + NL + after;
    patches++;
  }
  console.log("[OK] v16.148: BLOQUEIO so conta execucao real");
} else { console.log("[OK] 148 JA aplicado"); }

const BAK = SOUL + ".bak-v16147-" + Date.now();
fs.copyFileSync(SOUL, BAK);
fs.writeFileSync(SOUL, src);
try { execSync("node --check \"" + SOUL + "\"", { stdio: "pipe" }); console.log("[OK] v16.147+148 aplicados (" + patches + " patches) + sintaxe validada"); }
catch (e) { fs.copyFileSync(BAK, SOUL); console.error("[FAIL] sintaxe — restaurado"); process.exit(1); }
console.log("[NEXT] pm2 restart luna-kernel");
