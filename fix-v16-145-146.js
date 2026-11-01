const fs = require("fs");
const { execSync } = require("child_process");

// ===== v16.145: grep com instrução de uso exato =====
const TOOLS = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\luna-tools.cjs";
let t = fs.readFileSync(TOOLS, "utf8");
if (!t.includes("v16.145")) {
  const OLD145 = "      text: `Encontrados ${lines.length} resultado(s) para \"${pattern}\" em ${cwd}:\\n${shown.join('\\n')}${lines.length > shown.length ? `\\n... +${lines.length - shown.length} (truncado)` : ''}`,";
  if (t.split(OLD145).length - 1 === 1) {
    const NEW145 = "      text: `📋 ${lines.length} ocorrencia(s) — formato \"caminho:linha:conteudo\" (v16.145). Copie o conteudo EXATO da linha como 'old' do replaceInFile (SEM o prefixo caminho:linha:).\\n${shown.join('\\n')}${lines.length > shown.length ? `\\n... +${lines.length - shown.length} (truncado)` : ''}`,";
    t = t.replace(OLD145, NEW145);
    fs.writeFileSync(TOOLS, t);
    console.log("[OK] v16.145: grep instrui copia exata do old");
  } else { console.error("[FAIL] anchor grep 145"); process.exit(1); }
}

// ===== v16.146a: detect-ui-state retorna outputStopped (page side) =====
const DUS = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\bridge-libs\\dom-scripts\\detect-ui-state.js";
let d = fs.readFileSync(DUS, "utf8");
if (!d.includes("v16.146")) {
  const NLd = d.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
  const A146 = "  return { canSteer, isGenerating };";
  if (d.split(A146).length - 1 === 1) {
    const B146 = [
      "  // v16.146: detecta 'Output stopped' da UI do Kimi — edge trigger (1 disparo por parada)",
      "  let outputStopped = false;",
      "  try { outputStopped = (document.body.innerText || '').indexOf('Output stopped') !== -1; } catch (e) {}",
      "  const _prevOutStopped = window.__lunaOutStopped === true;",
      "  window.__lunaOutStopped = outputStopped;",
      "  const outputStoppedEdge = outputStopped && !_prevOutStopped;",
      "",
      A146.replace("return { canSteer, isGenerating };", "return { canSteer, isGenerating, outputStopped, outputStoppedEdge };")
    ].join(NLd);
    d = d.replace(A146, B146);
    fs.writeFileSync(DUS, d);
    console.log("[OK] v16.146a: detect-ui-state detecta Output stopped (edge)");
  } else { console.error("[FAIL] anchor 146a"); process.exit(1); }
}

// ===== v16.146b: bridge reage com auto-continuar =====
const BRIDGE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\kimi-bridge.cjs";
let b = fs.readFileSync(BRIDGE, "utf8");
if (!b.includes("v16.146b")) {
  const NLb = b.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
  const A146b = "          let uiState = await this._detectUiState(page, provider);";
  if (b.split(A146b).length - 1 === 1) {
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
    try { execSync("node --check \"" + BRIDGE + "\"", { stdio: "pipe" }); console.log("[OK] v16.146b: auto-continuar no bridge + sintaxe validada"); }
    catch (e) { fs.copyFileSync(BAKb, BRIDGE); console.error("[FAIL] bridge sintaxe — restaurado"); process.exit(1); }
  } else { console.error("[FAIL] anchor 146b (pode haver varios consumidores)"); }
}
console.log("[NEXT] pm2 restart luna-kernel");
