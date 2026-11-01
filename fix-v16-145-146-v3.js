const fs = require("fs");
const { execSync } = require("child_process");

const TOOLS = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-tools.cjs";
let t = fs.readFileSync(TOOLS, "utf8");

// diagnostico: mostra os bytes reais em volta de 'Encontrados'
const ix = t.indexOf("Encontrados");
console.log("--- diagnostico grep (bytes reais) ---");
console.log(ix >= 0 ? JSON.stringify(t.slice(Math.max(0, ix - 60), ix + 160)) : "PALAVRA 'Encontrados' NAO EXISTE no arquivo");
console.log("--- fim diagnostico ---");

if (!t.includes("v16.145")) {
  const FRAG = "Encontrados ${lines.length}";
  const n = t.split(FRAG).length - 1;
  if (n !== 1) { console.error("[FAIL] fragmento 'Encontrados ${lines.length}' ocorre " + n + "x"); process.exit(1); }
  t = t.replace(FRAG, "📋 (v16.145: formato caminho:linha:conteudo — copie o conteúdo EXATO da linha como old do replaceInFile, SEM o prefixo) Encontrados ${lines.length}");
  fs.writeFileSync(TOOLS, t);
  try { execSync("node --check \"" + TOOLS + "\"", { stdio: "pipe" }); console.log("[OK] v16.145 aplicado"); }
  catch (e) { console.error("[FAIL] sintaxe luna-tools — verificar"); process.exit(1); }
} else { console.log("[OK] 145 JA aplicado"); }

const DUS = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\bridge-libs\\dom-scripts\\detect-ui-state.js";
let d = fs.readFileSync(DUS, "utf8");
if (!d.includes("v16.146")) {
  const NLd = d.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
  const A146 = "  return { canSteer, isGenerating };";
  if (d.split(A146).length - 1 !== 1) { console.error("[FAIL] anchor 146a"); process.exit(1); }
  const B146 = [
    "  // v16.146: detecta 'Output stopped' da UI do Kimi — edge trigger (1 disparo por parada)",
    "  let outputStopped = false;",
    "  try { outputStopped = (document.body.innerText || '').indexOf('Output stopped') !== -1; } catch (e) {}",
    "  const _prevOutStopped = window.__lunaOutStopped === true;",
    "  window.__lunaOutStopped = outputStopped;",
    "  const outputStoppedEdge = outputStopped && !_prevOutStopped;",
    "",
    "  return { canSteer, isGenerating, outputStopped, outputStoppedEdge };"
  ].join(NLd);
  d = d.replace(A146, B146);
  fs.writeFileSync(DUS, d);
  console.log("[OK] v16.146a aplicado");
} else { console.log("[OK] 146a JA aplicado"); }

const BRIDGE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\kimi-bridge.cjs";
let b = fs.readFileSync(BRIDGE, "utf8");
if (!b.includes("v16.146b")) {
  const NLb = b.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
  const A146b = "          let uiState = await this._detectUiState(page, provider);";
  if (b.split(A146b).length - 1 !== 1) { console.error("[FAIL] anchor 146b"); process.exit(1); }
  const B146b = [
    A146b,
    "          // v16.146b: Output stopped detectado -> auto-'continuar' (uma vez por parada)",
    "          if (uiState && uiState.outputStoppedEdge) {",
    "            console.log('[v16.146] Output stopped — auto-continuar');",
    "            try { if (typeof this._steerInput === 'function') { this._steerInput(userId, 'continuar').catch(function () {}); } } catch (e) {}",
    "          }"
  ].join(NLb);
  b = b.replace(A146b, B146b);
  const BAKb = BRIDGE + ".bak-v16146-" + Date.now();
  fs.copyFileSync(BRIDGE, BAKb);
  fs.writeFileSync(BRIDGE, b);
  try { execSync("node --check \"" + BRIDGE + "\"", { stdio: "pipe" }); console.log("[OK] v16.146b aplicado + sintaxe validada"); }
  catch (e) { fs.copyFileSync(BAKb, BRIDGE); console.error("[FAIL] sintaxe bridge — restaurado"); process.exit(1); }
} else { console.log("[OK] 146b JA aplicado"); }
console.log("[NEXT] pm2 restart luna-kernel");
