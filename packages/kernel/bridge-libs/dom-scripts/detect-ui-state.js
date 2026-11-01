/**
 * Detect UI state: canSteer and isGenerating from DOM buttons.
 */
(function detectUiState() {
  const sendBtnSelectors = ['.send-button-container', '[class*="send"]', 'button[type="submit"]', '[aria-label*="send" i]'];
  let canSteer = false;
  for (const sel of sendBtnSelectors) {
    const btn = document.querySelector(sel);
    if (btn) {
      canSteer = !btn.disabled && !btn.className.includes('disabled') && btn.offsetParent !== null;
      if (canSteer) break;
    }
  }

  const stopBtnSelectors = ['.stop-button-container', '[class*="stop"]', '[class*="cancel"]', '[aria-label*="stop" i]'];
  let isGenerating = false;
  for (const sel of stopBtnSelectors) {
    const btn = document.querySelector(sel);
    if (btn && btn.offsetParent !== null) {
      isGenerating = true;
      break;
    }
  }
  if (!isGenerating && !canSteer) {
    const anySend = document.querySelector('.send-button-container, [class*="send"]');
    if (!anySend || anySend.offsetParent === null) isGenerating = true;
  }
  // v16.144: decreto isgen — isgen:false no ultimo OU penultimo segmento,
  // ESTAVEL por >4s (segmento parou de mudar) = geracao ENCERRADA.
  // Veta stop-button fantasma / seletor ambiguo / fallback sem send btn.
  // Guarda anti-falso-positivo: segmento mudando = geracao ativa = sem veto.
  try {
    const _segs = Array.from(document.querySelectorAll('.segment-container'));
    const _last = _segs[_segs.length - 1];
    const _prev = _segs[_segs.length - 2];
    const _lt = _last ? String(_last.innerText || '') : '';
    if (window.__lunaLastSegText !== _lt) { window.__lunaLastSegText = _lt; window.__lunaIsgenSeenAt = 0; }
    const _hit = function (s) { return s && ((s.innerText || '').indexOf('isgen:false') !== -1); };
    if (_hit(_last) || _hit(_prev)) {
      const _now = Date.now();
      if (!window.__lunaIsgenSeenAt) window.__lunaIsgenSeenAt = _now;
      if (_now - window.__lunaIsgenSeenAt > 4000) isGenerating = false;
    }
  } catch (e) {}

  // v16.146: detecta 'Output stopped' da UI do Kimi — edge trigger (1 disparo por parada)
  let outputStopped = false;
  try { outputStopped = (document.body.innerText || '').indexOf('Output stopped') !== -1; } catch (e) {}
  const _prevOutStopped = window.__lunaOutStopped === true;
  window.__lunaOutStopped = outputStopped;
  const outputStoppedEdge = outputStopped && !_prevOutStopped;

  return { canSteer, isGenerating, outputStopped, outputStoppedEdge };
})();
