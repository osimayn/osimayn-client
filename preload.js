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
        otoRec: () => ipcRenderer.send('kic-otorec'), odaAdi: a => ipcRenderer.send('kic-oda', a), odaLink: l => ipcRenderer.send('kic-oda-link', l), dcAl: () => ipcRenderer.sendSync('kic-dc-al'), dcYaz: (k, v) => ipcRenderer.send('kic-dc-yaz', k, v),
        indirildi: f => ipcRenderer.on('kic-indi', (e, b) => f(b)),
        kapaniyor: f => ipcRenderer.on('kic-kapaniyor', () => f()),
        guncelAl: () => ipcRenderer.sendSync('kic-guncel-al'), guncelYaz: v => ipcRenderer.send('kic-guncel-yaz', v),
        resimKopyala: u => ipcRenderer.invoke('kic-resim', u),
        sekmeAl: () => ipcRenderer.invoke('kic-sekme-al'), sekmeGec: n => ipcRenderer.send('kic-sekme-gec', n), sekmeYeni: () => ipcRenderer.send('kic-sekme-yeni'), sekmeKapat: n => ipcRenderer.send('kic-sekme-kapat', n),
        sekmeDegisti: f => ipcRenderer.on('kic-sekme', (e, d) => f(d)),
        dilYaz: d => ipcRenderer.send('kic-dil', d) };      // ana süreç menü ve kutuları aynı dilde göstersin
    } catch (e) {}
    try { arkaSekmeKisici(); } catch (e) { console.error('[Iced Client] sekme kısıcı hatası:', e); }   // scriptlerden önce kurulmalı
    yukle(process.env.KIC_SCRIPT, 'script');                 // takım renkleri / FPS / menü
    yukle(path.join(__dirname, 'oda.js'), 'oda');            // oda yardımcısı (otomatik giriş)
    try { require(path.join(__dirname, 'istatistik.js'))(); }   // rec istatistikleri
    catch (e) { console.error('[Iced Client] istatistik hatası:', e); }
  }
} catch (e) { console.error('[Iced Client] yükleme hatası:', e); }

// Arkadaki sekme ekranda görünmediği halde tam hızda çizmesin: kareleri saniyede 1'e iner, sekmeye dönünce normale döner.
// Bağlantı ve zamanlayıcılara dokunulmaz, odadan düşürmez.
function arkaSekmeKisici() {
  const { ipcRenderer } = require('electron');
  const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  const bekleyen = new Map(); let arka = false, no = 0, saat = 0;
  const bosalt = () => { const l = [...bekleyen.values()]; bekleyen.clear(); const t = performance.now(); for (const f of l) { try { f(t); } catch (e) { console.error(e); } } };
  window.requestAnimationFrame = f => {
    if (!arka) return raf(t => { if (arka) window.requestAnimationFrame(f); else f(t); });
    bekleyen.set(--no, f); return no;                       // bekletilenlerin numarası eksi: gerçek kare numaralarıyla karışmaz
  };
  window.cancelAnimationFrame = n => { if (n < 0) bekleyen.delete(n); else caf(n); };
  const ayarla = v => {
    if (!!v === arka) return;
    arka = !!v;
    if (arka) saat = setInterval(bosalt, 1000);
    else { clearInterval(saat); const l = [...bekleyen.values()]; bekleyen.clear(); for (const f of l) raf(f); }
  };
  ipcRenderer.on('kic-arka', (e, v) => ayarla(v));
  ipcRenderer.invoke('kic-arka-al').then(ayarla).catch(() => {});
}
