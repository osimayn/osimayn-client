// Haxball sayfalarında (ana sayfa + oyun iframe'i) scriptleri sayfadan önce çalıştırır
const fs = require('fs'), path = require('path');
try {
  if (/(^|\.)haxball\.com$/.test(location.hostname)) {
    const yukle = (yol, ad) => {
      try { new Function('GM_info', fs.readFileSync(yol, 'utf8'))({ script: { version: 'client' } }); }
      catch (e) { console.error('[Iced Client] ' + ad + ' hatası:', e); }
    };
    try {                                                   // sayfa zoomu için ana sürece köprü (oda.js ayarlardan kullanır)
      const { ipcRenderer } = require('electron');
      window.__kicIpc = { zoomAl: () => ipcRenderer.sendSync('kic-zoom-al'), zoomYaz: v => ipcRenderer.send('kic-zoom', v),
        klasorAl: () => ipcRenderer.sendSync('kic-klasor-al'), klasorSec: t => ipcRenderer.invoke('kic-klasor-sec', t), klasorSifirla: t => ipcRenderer.invoke('kic-klasor-sifirla', t),
        otoRec: () => ipcRenderer.send('kic-otorec'), odaAdi: a => ipcRenderer.send('kic-oda', a),
        indirildi: f => ipcRenderer.on('kic-indi', (e, b) => f(b)),
        kapaniyor: f => ipcRenderer.on('kic-kapaniyor', () => f()),
        guncelAl: () => ipcRenderer.sendSync('kic-guncel-al'), guncelYaz: v => ipcRenderer.send('kic-guncel-yaz', v),
        resimKopyala: u => ipcRenderer.invoke('kic-resim', u),
        dilYaz: d => ipcRenderer.send('kic-dil', d) };      // ana süreç menü ve kutuları aynı dilde göstersin
    } catch (e) {}
    yukle(process.env.KIC_SCRIPT, 'script');                 // takım renkleri / FPS / menü
    yukle(path.join(__dirname, 'oda.js'), 'oda');            // oda yardımcısı (otomatik giriş)
    try { require(path.join(__dirname, 'istatistik.js'))(); }   // rec istatistikleri
    catch (e) { console.error('[Iced Client] istatistik hatası:', e); }
  }
} catch (e) { console.error('[Iced Client] yükleme hatası:', e); }
