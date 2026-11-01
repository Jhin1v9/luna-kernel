const fs = require("fs");
const { execSync } = require("child_process");
const FILE = "C:\\Users\\Abner\\Documents\\luna-kernel\\packages\\kernel\\bridge-libs\\dom-scripts\\detect-ui-state.js";
let src = fs.readFileSync(FILE, "utf8");
if (src.includes("v16.144")) { console.log("[OK] JA aplicado"); process.exit(0); }
const NL = src.indexOf("\r\n") !== -1 ? "\r\n" : String.fromCharCode(10);
const ANCHOR = "  return { canSteer, isGenerating };";
if (src.split(ANCHOR).length - 1 !== 1) { console.error("[FAIL] anchor return"); process.exit(1); }
const VETO = [
  "  // v16.144: decreto isgen — isgen:false no ultimo OU penultimo segmento,",
  "  // ESTAVEL por >4s (segmento parou de mudar) = geracao ENCERRADA.",
  "  // Veta stop-button fantasma / seletor ambiguo / fallback sem send btn.",
  "  // Guarda anti-falso-positivo: segmento mudando = geracao ativa = sem veto.",
  "  try {",
  "    const _segs = Array.from(document.querySelectorAll('.segment-container'));",
  "    const _last = _segs[_segs.length - 1];",
  "    const _prev = _segs[_segs.length - 2];",
  "    const _lt = _last ? String(_last.innerText || '') : '';",
  "    if (window.__lunaLastSegText !== _lt) { window.__lunaLastSegText = _lt; window.__lunaIsgenSeenAt = 0; }",
  "    const _hit = function (s) { return s && ((s.innerText || '').indexOf('isgen:false') !== -1); };",
  "    if (_hit(_last) || _hit(_prev)) {",
  "      const _now = Date.now();",
  "      if (!window.__lunaIsgenSeenAt) window.__lunaIsgenSeenAt = _now;",
  "      if (_now - window.__lunaIsgenSeenAt > 4000) isGenerating = false;",
  "    }",
  "  } catch (e) {}",
  "",
  ANCHOR
].join(NL);
src = src.replace(ANCHOR, VETO);
const BAK = FILE + ".bak-v16144-" + Date.now();
fs.copyFileSync(FILE, BAK);
fs.writeFileSync(FILE, src);
console.log("[OK] v16.144: veto isgen com guarda de estabilidade (4s) instalado");
console.log("[NEXT] pm2 restart luna-kernel (recarrega o dom-script nas injecoes)");
