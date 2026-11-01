'use strict';
// v16.72-printscreen (owner 28/10): captura de tela Windows + clipboard.
// Auto-diagnostico: a Luna enxerga a tela (quota, erros, WA) via imagem.
const { execFileSync } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const DIR = path.join(os.tmpdir(), 'luna-screenshots');
fs.mkdirSync(DIR, { recursive: true });

async function printScreen(params = {}) {
  try {
    const ts = Date.now();
    const file = path.join(DIR, 'print-' + ts + '.png');
    const q = (s) => String(s).replace(/'/g, "''");
    const ps =
      'Add-Type -AssemblyName System.Windows.Forms,System.Drawing; ' +
      '$b=[System.Windows.Forms.SystemInformation]::VirtualScreen; ' +
      '$bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; ' +
      '$g=[System.Drawing.Graphics]::FromImage($bmp); ' +
      '$g.CopyFromScreen($b.Left,$b.Top,0,0,$bmp.Size); ' +
      '$bmp.Save(\'' + q(file) + '\',[System.Drawing.Imaging.ImageFormat]::Png); ' +
      '$g.Dispose(); $bmp.Dispose(); ' +
      'Set-Clipboard -Path \'' + q(file) + '\'';
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 20000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
    if (!fs.existsSync(file)) return { success: false, error: 'printScreen: arquivo nao foi criado (falha na captura)' };
    const kb = Math.round(fs.statSync(file).size / 1024);
    return { success: true, stdout: '[printScreen] OK — captura em ' + file + ' (' + kb + ' KB). IMAGEM COPIADA pro clipboard e sera colada no chat a seguir. ANALISE O PRINT: o que a tela mostra? (quota esgotada? erro? tela branca? WA desconectado?)' };
  } catch (e) {
    return { success: false, error: 'printScreen falhou: ' + (e && e.message ? e.message : e) };
  }
}

module.exports = { printScreen };
