const { app, BrowserWindow, Menu, net, dialog, shell, clipboard, session, ipcMain, nativeImage, ClipboardItem, WebContentsView, View, nativeTheme } = require('electron');
const fs = require('fs'), path = require('path');

app.setPath('userData', path.join(app.getPath('appData'), 'Osimayn Client'));   // uygulama adı değişse de ayarlar/kayıtlar aynı klasörde kalsın

// Aynı anda iki client açılırsa ikisi aynı kayıt dosyalarını (ayarlar, formalar, temalar) kullanıp birbirini bozuyordu.
// Tek kopya çalışsın: ikincisi açılınca birincinin penceresi öne gelir, ikincisi kapanır.
if (!app.requestSingleInstanceLock()) { app.exit(0); process.exit(0); }
let anaPencere = null;
// haxball2client://join?c=KOD linkleri (Discord "Odaya Katıl" düğmesi, katil.html sayfası) client'ı açar ve odaya sokar
const PROTO = 'haxball2client';
try { if (process.defaultApp && process.argv[1]) app.setAsDefaultProtocolClient(PROTO, process.execPath, [path.resolve(process.argv[1])]); else app.setAsDefaultProtocolClient(PROTO); } catch (e) {}
const katilKodu = l => { try { const u = new URL(l); if (u.protocol !== PROTO + ':') return ''; const c = u.searchParams.get('c') || ''; return /^[\w-]{4,40}$/.test(c) ? c : ''; } catch (e) { return ''; } };
const argvKatil = argv => katilKodu((argv || []).find(a => typeof a === 'string' && a.startsWith(PROTO + '://')) || '');
let bekleyenKatil = argvKatil(process.argv);       // client linkle açıldıysa ilk sekme doğrudan o odaya gider
let katilAc = c => { bekleyenKatil = c; };          // pencere kurulunca gerçek işlevle değişir
app.on('second-instance', (e, argv) => {
  if (anaPencere) { if (anaPencere.isMinimized()) anaPencere.restore(); anaPencere.show(); anaPencere.focus(); }
  const c = argvKatil(argv); if (c) katilAc(c);
});
// Günlük yedek: kayıtlar (nick, ayarlar, formalar, temalar) bozulursa userData\yedek\<tarih> klasöründen geri konabilir, son 3 gün tutulur
try {
  const ls = path.join(app.getPath('userData'), 'Local Storage');
  if (fs.existsSync(ls)) {
    const kok = path.join(app.getPath('userData'), 'yedek'), hedef = path.join(kok, new Date().toISOString().slice(0, 10));
    if (!fs.existsSync(hedef)) {
      fs.mkdirSync(hedef, { recursive: true }); fs.cpSync(ls, path.join(hedef, 'Local Storage'), { recursive: true });
      for (const d of fs.readdirSync(kok).sort().slice(0, -3)) fs.rmSync(path.join(kok, d), { recursive: true, force: true });
    }
  }
} catch (e) {}
const cfgYol = path.join(app.getPath('userData'), 'config.json');
const varsayilan = { dil: '', scriptUrl: '', performans: true, tamEkran: false, sayfaZoom: 1, ayarZoom: 1, recKlasor: '', klipKlasor: '' };  // otoGuncelleme: ilk açılışta sorulur (true/false)
let cfg = { ...varsayilan };
try { cfg = { ...varsayilan, ...JSON.parse(fs.readFileSync(cfgYol, 'utf8')) }; } catch (e) {}
// Dil: 'tr' | 'en' (ilk açılışta sistem diline göre; Client'taki 🌐 ile değişir)
const dilAl = () => cfg.dil === 'tr' || cfg.dil === 'en' ? cfg.dil : (/^tr/i.test(app.getLocale() || '') ? 'tr' : 'en');
const M = (tr, en) => dilAl() === 'en' ? en : tr;
const kaydet = () => { try { fs.writeFileSync(cfgYol, JSON.stringify(cfg, null, 2)); } catch (e) {} };

// Performans modu: kare sınırı ve V-sync kapalı, arka planda yavaşlatma yok
if (cfg.performans) {
  app.commandLine.appendSwitch('disable-frame-rate-limit');
  app.commandLine.appendSwitch('disable-gpu-vsync');
  app.commandLine.appendSwitch('disable-background-timer-throttling');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');   // pencere kısmen örtülünce Windows'un çizimi kısmasını engeller
}
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
try { nativeTheme.themeSource = 'dark'; } catch (e) {}      // pencere başlık çubuğu beyaz yerine koyu olsun (göz yormasın)

const varsayilanKlasor = tur => path.join(app.getPath('downloads'), tur === 'klip' ? 'Haxball Klipler' : tur === 'harita' ? 'Haxball Haritalar' : 'Haxball Recs');
const klasorAl = tur => { if (tur === 'harita') return varsayilanKlasor(tur); const k = tur === 'klip' ? cfg.klipKlasor : cfg.recKlasor; return typeof k === 'string' && k ? k : varsayilanKlasor(tur); };

let inenRec = 0;            // şu an diske yazılan rec sayısı (kapanırken beklenir)
let odaLinki = '';            // oyuncunun girdiği odanın linki (Discord'daki "Odaya Katıl" düğmesi için)
let odaAdi = '';             // son girilen odanın adı (rec dosya adı için)

// Discord Rich Presence: "Haxball oynuyor / Odada: ..." (Discord açık değilse sessizce bekler, açılınca bağlanır)
const DC_ID = '1582760828451692626';            // discord.com/developers/applications → New Application → "Application ID" buraya yapıştırılır
let dcClient = null, dcHazir = false, dcZaman = null, dcSon = '';
const dcBasla = Date.now();
// Discord etkinliğindeki "Download" düğmesinin açtığı adres: indirme linkin başka yerdeyse burayı değiştir
const INDIRME_LINKI = 'https://drive.google.com/file/d/1HM51UVSGhXLcQKiVovhBBNFQ3rD7W-Le/view';
// Düğme önce bu sayfaya gider: client kuruluysa client açılır, değilse tarayıcıda Haxball açılır. Sayfa yoksa (GitHub Pages kapalıysa) düğme doğrudan Haxball linkine gider.
const KATIL_SAYFASI = 'https://osimayn.github.io/osimayn-client/katil.html';
let katilSayfaVar = false;
async function katilSayfasiniKontrolEt() {
  try { const r = await net.fetch(KATIL_SAYFASI + '?t=' + Date.now(), { signal: AbortSignal.timeout(8000), cache: 'no-store' }); katilSayfaVar = r.ok; } catch (e) { katilSayfaVar = false; }
  dcSon = ''; rpcGuncelle();
}
function rpcGuncelle() {
  if (!dcHazir || !dcClient || !dcClient.user) return;
  const oda = Array.from(odaAdi).slice(0, 60).join('');
  const durum = oda && cfg.discordOdaAdi !== false ? M('Odada: ', 'In room: ') + oda : (oda ? M('Bir odada', 'In a room') : M('Oda listesinde', 'In the room list'));
  const imza = durum + '|' + odaLinki;
  if (imza === dcSon) return;
  dcSon = imza;
  const dugmeler = [];
  if (oda && cfg.discordLink !== false && odaLinki) {
    const kod = (/[?&]c=([\w-]+)/.exec(odaLinki) || [])[1];
    dugmeler.push({ label: M('Odaya Katıl', 'Join Room'), url: katilSayfaVar && kod ? KATIL_SAYFASI + '?c=' + kod : odaLinki });
  }
  dugmeler.push({ label: 'Download', url: INDIRME_LINKI });
  dcClient.user.setActivity({ details: M('Haxball oynuyor', 'Playing Haxball'), state: durum, startTimestamp: dcBasla, instance: false, buttons: dugmeler }).catch(() => {});
}
function rpcBaslat() {
  if (!DC_ID || cfg.discordRpc === false) return;
  let Client; try { ({ Client } = require('@xhayper/discord-rpc')); } catch (e) { console.error('[Iced Client] discord-rpc yok:', e.message); return; }
  const tekrar = () => { if (cfg.discordRpc === false) return; if (!dcZaman) dcZaman = setTimeout(() => { dcZaman = null; baglan(); }, 30000); };   // Discord kapalıysa 30 sn'de bir dener
  const baglan = () => {
    if (cfg.discordRpc === false) return;
    dcHazir = false; dcSon = '';
    try { if (dcClient) dcClient.destroy(); } catch (e) {}
    dcClient = new Client({ clientId: DC_ID });
    dcClient.on('ready', () => { dcHazir = true; rpcGuncelle(); });
    dcClient.on('disconnected', () => { dcHazir = false; tekrar(); });
    dcClient.login().catch(tekrar);
  };
  baglan();
}
let otoZaman = 0;           // renderer, otomatik rec'i indirmeden hemen önce haber verir ("Oto Rec" klasörüne gitsin)

const scriptYol = path.join(app.getPath('userData'), 'script.js');

// ---- GitHub üzerinden otomatik güncelleme (yalnızca kullanıcı izin verirse) ----
// Güncellenebilen dosyalar sabit listedir; main.js ve package.json bu yolla değişmez.
const GH_TABAN = 'https://raw.githubusercontent.com/osimayn/osimayn-client/main/';
const GUNCEL_DOSYALAR = ['preload.js', 'oda.js', 'istatistik.js', 'script.js'];
const guncelDir = path.join(app.getPath('userData'), 'guncel');
let gomuluSurum = 0;
try { gomuluSurum = Number(JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).dosyaSurum) || 0; } catch (e) {}
const okuSurum = d => { try { return Number(JSON.parse(fs.readFileSync(path.join(d, 'surum.json'), 'utf8')).surum) || 0; } catch (e) { return 0; } };
const sozdizimiTamam = kod => { try { new Function(kod); return true; } catch (e) { return false; } };
// guncel klasörü bütünse, bozuk değilse ve gömülü sürümden yeniyse kullanılır
function guncelGecerli() {
  try {
    const s = okuSurum(guncelDir);
    if (s <= gomuluSurum) return false;
    return GUNCEL_DOSYALAR.every(f => sozdizimiTamam(fs.readFileSync(path.join(guncelDir, f), 'utf8')));
  } catch (e) { return false; }
}
const guncelKullan = cfg.otoGuncelleme !== false && guncelGecerli();
const kod_dizin = guncelKullan ? guncelDir : __dirname;
process.env.KIC_SCRIPT = fs.existsSync(scriptYol) ? scriptYol : path.join(kod_dizin, 'script.js');
const sha256 = b => require('crypto').createHash('sha256').update(b).digest('hex');
const getir = async (ad, ms = 15000) => {
  const r = await net.fetch(GH_TABAN + ad + '?t=' + Date.now(), { signal: AbortSignal.timeout(ms), cache: 'no-store' });
  if (!r.ok) throw new Error(ad + ' ' + r.status);
  return Buffer.from(await r.arrayBuffer());
};
// döner: 'yok' (güncel), 'indirildi', 'hata'
async function guncellemeKontrol() {
  try {
    const v = JSON.parse((await getir('version.json')).toString('utf8'));
    const uzak = Number(v.surum), mevcut = Math.max(guncelGecerli() ? okuSurum(guncelDir) : 0, gomuluSurum);
    if (!(uzak > mevcut)) return 'yok';
    const gecici = guncelDir + '.yeni';
    fs.rmSync(gecici, { recursive: true, force: true }); fs.mkdirSync(gecici, { recursive: true });
    for (const f of GUNCEL_DOSYALAR) {
      const hash = v.dosyalar && v.dosyalar[f];
      if (!/^[0-9a-f]{64}$/.test(hash || '')) throw new Error('hash yok: ' + f);
      const b = await getir(f, 60000);
      if (b.length < 100 || b.length > 20 * 1024 * 1024) throw new Error('boyut: ' + f);
      if (sha256(b) !== hash) throw new Error('hash uyuşmadı: ' + f);   // GitHub önbelleği eski olabilir; sonra tekrar denenir
      if (!sozdizimiTamam(b.toString('utf8'))) throw new Error('sözdizimi: ' + f);
      fs.writeFileSync(path.join(gecici, f), b);
    }
    fs.writeFileSync(path.join(gecici, 'surum.json'), JSON.stringify({ surum: uzak }));
    fs.rmSync(guncelDir, { recursive: true, force: true });
    fs.renameSync(gecici, guncelDir);
    return 'indirildi';
  } catch (e) { console.error('[Güncelleme]', e.message); return 'hata'; }
}

// Client temalı küçük bildirim penceresi (sistem diyaloğu yerine)
function kutu(ana, { baslik, mesaj, detay = '', dugmeler = [M('Tamam', 'OK')] }) {
  return new Promise(res => {
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const html = `<!doctype html><meta charset="utf-8"><style>
      *{box-sizing:border-box;margin:0}html,body{height:100%;overflow:hidden}
      body{background:#0f1218;color:#e8ebf2;font:14px "Segoe UI",system-ui,sans-serif;border:1px solid #2a3040;display:flex;flex-direction:column;-webkit-app-region:drag;user-select:none}
      .ust{height:3px;background:linear-gradient(90deg,#e5484d,#ff7a59)}
      .ic{padding:20px 22px 0;flex:1}
      h1{font-size:16px;font-weight:600;margin-bottom:8px;display:flex;align-items:center;gap:8px}
      h1:before{content:"";width:8px;height:8px;border-radius:50%;background:#e5484d;box-shadow:0 0 8px #e5484d88}
      p{color:#9aa3b5;line-height:1.5;font-size:13px}
      .alt{display:flex;gap:10px;justify-content:flex-end;padding:16px 22px 20px;-webkit-app-region:no-drag}
      a{text-decoration:none;color:#cfd5e3;background:#1a1f2b;border:1px solid #2a3040;padding:8px 16px;border-radius:7px;font-size:13px;transition:.12s}
      a:hover{background:#232a3a}a.ana{background:#e5484d;border-color:#e5484d;color:#fff}a.ana:hover{background:#f05a5f}
    </style><div class="ust"></div><div class="ic"><h1>${esc(baslik)}</h1><p>${esc(mesaj)}</p>${detay ? '<p style="margin-top:8px;font-size:12px;opacity:.8">' + esc(detay) + '</p>' : ''}</div>
    <div class="alt">${dugmeler.map((d, i) => `<a href="kic://${i}" class="${i === 0 ? 'ana' : ''}">${esc(d)}</a>`).join('')}</div>`;
    const k = new BrowserWindow({ width: 440, height: detay ? 250 : 190, parent: ana && !ana.isDestroyed() ? ana : undefined, modal: false, frame: false, resizable: false, minimizable: false, maximizable: false, show: false, alwaysOnTop: true, backgroundColor: '#0f1218',
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
    let bitti = false;
    const son = i => { if (bitti) return; bitti = true; res(i); if (!k.isDestroyed()) k.destroy(); };
    k.webContents.on('will-navigate', (e, u) => { e.preventDefault(); const m = /^kic:\/\/(\d+)/.exec(u); if (m) son(+m[1]); });
    k.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    k.webContents.on('before-input-event', (e, inp) => { if (inp.type === 'keyDown' && inp.key === 'Escape') son(dugmeler.length > 1 ? dugmeler.length - 1 : 0); });
    k.on('closed', () => son(dugmeler.length > 1 ? dugmeler.length - 1 : 0));
    k.once('ready-to-show', () => k.show());
    k.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  });
}
async function guncelleVeSor(w, elle) {
  const s = await guncellemeKontrol();
  if (s === 'indirildi') {
    const r = await kutu(w, { baslik: M('Güncelleme hazır', 'Update ready'), mesaj: M('Yeni sürüm indirildi. Yeniden başlatınca kullanılacak.', 'A new version was downloaded. It will be used after a restart.'), dugmeler: [M('Şimdi yeniden başlat', 'Restart now'), M('Sonra', 'Later')] });
    if (r === 0) { app.relaunch(); app.exit(); }
  } else if (elle) kutu(w, { baslik: s === 'yok' ? M('Zaten güncel', 'Already up to date') : M('Kontrol edilemedi', 'Could not check'), mesaj: s === 'yok' ? M('Client\'ın son sürümünü kullanıyorsun.', 'You are using the latest version of the client.') : M('İnternet veya GitHub sorunu olabilir, biraz sonra tekrar dene.', 'There may be an internet or GitHub problem, try again in a moment.') });
}

// Uzaktan güncelleme: scriptUrl'deki dosya geçerliyse indirilip kaydedilir
async function scriptiGuncelle(sessiz) {
  if (!cfg.scriptUrl) { if (!sessiz) dialog.showMessageBox({ message: 'Güncelleme adresi ayarlı değil.\nconfig.json içindeki "scriptUrl" alanına scriptin ham (raw) adresini yaz.\n\nKonum: ' + cfgYol }); return false; }
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
    const res = await net.fetch(cfg.scriptUrl + (cfg.scriptUrl.includes('?') ? '&' : '?') + 't=' + Date.now(), { signal: ctl.signal });
    clearTimeout(t);
    const kod = await res.text();
    if (!res.ok || !kod.includes('==UserScript==')) throw new Error('Geçersiz dosya');
    new Function(kod);                       // sözdizimi hatası varsa fırlatır
    const eski = fs.existsSync(scriptYol) ? fs.readFileSync(scriptYol, 'utf8') : '';
    fs.writeFileSync(scriptYol, kod);
    process.env.KIC_SCRIPT = scriptYol;
    if (!sessiz) dialog.showMessageBox({ message: kod === eski ? 'Zaten güncel.' : 'Script güncellendi. Sayfa yenileniyor.' });
    return kod !== eski;
  } catch (e) { if (!sessiz) dialog.showMessageBox({ type: 'error', message: 'Güncellenemedi: ' + e.message }); return false; }
}

let menuYenile = () => {};
function pencere() {
  const w = new BrowserWindow({
    width: 1280, height: 800, backgroundColor: '#1a2125', show: false, title: 'Haxball2 Client', icon: path.join(__dirname, 'logo.ico'), autoHideMenuBar: false, fullscreen: cfg.tamEkran,
    webPreferences: { preload: path.join(kod_dizin, 'preload.js'), contextIsolation: false, nodeIntegrationInSubFrames: true, sandbox: false, backgroundThrottling: false },
  });
  anaPencere = w;
  w.setTitle('Haxball2 Client');
  // Tarayıcıdaki gibi zoom: Ctrl - / Ctrl + / Ctrl 0 / Ctrl + fare tekerleği
  // Ctrl - / Ctrl + zoomu (sayfaZoom) ile Client ayarlarındaki zoom (ayarZoom) ayrı tutulur; sayfaya ikisinin çarpımı uygulanır
  const sinir = z => Math.round(Math.min(3, Math.max(0.3, z)) * 100) / 100;
  // Sekmeler: ilk sekme pencerenin kendisi, diğerleri (en fazla 3) pencerenin üstüne yerleşen görünümler.
  // Sekmeler sıralı listedir: numara sıradaki yerdir. 2'yi kapatınca 3 otomatik 2 olur, Ctrl+2 hep şu an 2. sırada duran sekmeye geçer.
  const sek = [{ c: w.webContents, v: null }]; let akt = sek[0];
  const SEK_EN = 3;
  const tumSayfalar = () => sek.map(s => s.c).filter(c => !c.isDestroyed());
  const aktif = () => akt.c;
  const aktifNo = () => sek.indexOf(akt) + 1;
  const zoomUygula = () => { for (const c of tumSayfalar()) c.setZoomFactor(cfg.sayfaZoom * cfg.ayarZoom); };
  const zoomAyarla = z => { cfg.sayfaZoom = sinir(z); zoomUygula(); kaydet(); };
  cfg.sayfaZoom = sinir(+cfg.sayfaZoom || 1); cfg.ayarZoom = sinir(+cfg.ayarZoom || 1);
  // Client ayarlarındaki zoom Ctrl - zoomundan bağımsızdır
  ipcMain.removeAllListeners('kic-zoom'); ipcMain.removeAllListeners('kic-zoom-al');
  ipcMain.on('kic-zoom', (e, v) => { if (typeof v === 'number' && isFinite(v)) { cfg.ayarZoom = sinir(v); zoomUygula(); kaydet(); } });
  ipcMain.on('kic-zoom-al', e => { e.returnValue = { ctrl: cfg.sayfaZoom, ayar: cfg.ayarZoom, toplam: cfg.sayfaZoom * cfg.ayarZoom }; });
  const boyutla = () => { const [gen, yuk] = w.getContentSize(); for (const s of sek) if (s.v) { const r = { x: 0, y: 0, width: gen, height: yuk }; s.v.setBounds(r); if (s.kapak) s.kapak.setBounds(r); } };
  for (const ev of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) w.on(ev, () => setTimeout(() => { if (!w.isDestroyed()) boyutla(); }, 50));
  const sekmeYazisi = yazi => aktif().executeJavaScript(`(() => { let d = document.getElementById('kic-sekme'); if (!d) { d = document.createElement('div'); d.id = 'kic-sekme'; d.style.cssText = 'position:fixed;left:50%;bottom:70px;transform:translateX(-50%);z-index:2147483647;background:#000c;color:#fff;padding:6px 14px;border-radius:6px;font:bold 14px sans-serif;pointer-events:none'; document.body.appendChild(d); } d.textContent = ${JSON.stringify(yazi)}; clearTimeout(d.z); d.z = setTimeout(() => d.remove(), 1200); })()`).catch(() => {});
  // Skorborddaki + 1 2 3 kutucukları
  const sekmeDurumu = () => ({ acik: sek.map((s, i) => i + 1), aktif: aktifNo() });
  const sekmeBildir = () => { for (const c of tumSayfalar()) { try { for (const f of c.mainFrame.framesInSubtree) { f.send('kic-sekme', sekmeDurumu()); f.send('kic-arka', c !== aktif()); } } catch (e) {} } };
  ipcMain.removeHandler('kic-sekme-al'); ipcMain.removeAllListeners('kic-sekme-gec'); ipcMain.removeAllListeners('kic-sekme-yeni'); ipcMain.removeAllListeners('kic-sekme-kapat');
  ipcMain.on('kic-sekme-kapat', (e, n) => sekmeKapat(n));
  ipcMain.handle('kic-sekme-al', sekmeDurumu);
  ipcMain.removeHandler('kic-arka-al'); ipcMain.handle('kic-arka-al', e => e.sender !== aktif());
  ipcMain.on('kic-sekme-gec', (e, n) => { if (n >= 1 && n <= sek.length) sekmeGec(n); });
  ipcMain.on('kic-sekme-yeni', () => { if (sek.length < SEK_EN) sekmeGec(sek.length + 1); });
  function sekmeGoster() {
    for (const s of sek) if (s.v) { s.v.setVisible(s === akt); if (s.kapak) s.kapak.setVisible(s === akt); }
    boyutla();
    for (const c of tumSayfalar()) c.setAudioMuted(c !== aktif());      // sadece açık sekmenin sesi gelsin
    aktif().focus();
  }
  // Yeni sekmenin üstündeki koyu örtü: oyun iframe'inde ilk ekran (nick / oda listesi) çizilince kalkar, en geç 10 sn sonra
  // Örtü, oyun iframe'i yüklenince (kısa bir çizim payıyla) ya da en geç 10 sn sonra kalkar.
  // DİKKAT: iframe'lere executeJavaScript gönderilmez; iframe daha boş sayfadayken gönderilirse client scriptleri o iframe'e hiç yüklenmiyordu.
  function kapakBekle(k) {
    const wc = k.c;
    let bitti = false, t10 = null;
    const kaldir = () => {
      if (bitti) return; bitti = true;
      clearTimeout(t10);
      try { if (k.kapak && !w.isDestroyed()) w.contentView.removeChildView(k.kapak); } catch (e) {}
      k.kapak = null;
    };
    t10 = setTimeout(kaldir, 10000);
    wc.on('did-frame-finish-load', (e, anaMi) => { if (!anaMi && !bitti) setTimeout(kaldir, 700); });
    wc.once('destroyed', kaldir);
  }
  function sekmeGec(no, url) {
    if (no === aktifNo()) return;
    if (no === sek.length + 1 && sek.length < SEK_EN) {                 // sıradaki boş numaraya basınca yeni sekme açılır
      if (!WebContentsView) return;
      const v = new WebContentsView({ webPreferences: { preload: path.join(kod_dizin, 'preload.js'), contextIsolation: false, nodeIntegrationInSubFrames: true, sandbox: false, backgroundThrottling: false } });
      try { v.setBackgroundColor('#1a2125'); } catch (e) {}
      const kayit = { c: v.webContents, v, kapak: null };
      sek.push(kayit); w.contentView.addChildView(v);
      if (View) { try { kayit.kapak = new View(); kayit.kapak.setBackgroundColor('#1a2125'); w.contentView.addChildView(kayit.kapak); } catch (e) { kayit.kapak = null; } }   // yüklenirken Haxball'un açılış ekranı (yeşil zemin, eski logo) görünmesin
      sayfaKur(v.webContents); v.webContents.loadURL(url || 'https://www.haxball.com/play');
      if (kayit.kapak) kapakBekle(kayit);
    }
    if (no < 1 || no > sek.length) return;                              // olmayan numara (ör. 2 sekme varken Ctrl+3) bir şey yapmaz
    akt = sek[no - 1];
    sekmeGoster();
    sekmeYazisi(M('Sekme ', 'Tab ') + aktifNo());
    sekmeBildir();
  }
  function sekmeKapat(no = aktifNo()) {           // Ctrl+W ya da kutudaki çarpı: açık sekmeyi kapatır, sonrakiler öne kayar
    const i = no - 1, s = sek[i];
    if (!s || sek.length <= 1) return;           // son kalan sekme kapatılamaz
    const etkin = akt === s;
    sek.splice(i, 1);
    if (etkin) akt = sek[Math.max(0, i - 1)];
    sekmeGoster();
    try {
      if (s.kapak) { w.contentView.removeChildView(s.kapak); s.kapak = null; }
      if (s.v) { w.contentView.removeChildView(s.v); s.c.close(); }
      else s.c.loadURL('about:blank');          // ilk sekme pencerenin kendisi: yok edilemez, boşaltılır (odadan çıkar, sesi kesilir)
    } catch (e) {}
    if (etkin) sekmeYazisi(M('Sekme ', 'Tab ') + aktifNo());
    sekmeBildir();
  }
  function sayfaKur(c) {
    c.setUserAgent(c.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?\S*-client\/\S+/, ''));
    c.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
    c.on('before-input-event', (e, i) => {
      if (i.type !== 'keyDown' || !(i.control || i.meta) || i.alt) return;
      const sekme = /^(Digit|Numpad)([123])$/.exec(i.code);
      if (sekme) { if (!i.isAutoRepeat) sekmeGec(+sekme[2]); }
      else if (i.code === 'KeyW' && !i.shift) sekmeKapat();
      else if (i.code === 'KeyT' && !i.shift) { if (!i.isAutoRepeat && sek.length < SEK_EN) sekmeGec(sek.length + 1); }     // Ctrl+T: yeni sekme (en fazla 3)
      else if (i.key === '-') zoomAyarla(cfg.sayfaZoom - 0.1);
      else if (i.key === '+' || i.key === '=') zoomAyarla(cfg.sayfaZoom + 0.1);
      else if (i.key === '0') zoomAyarla(1);
      else return;
      e.preventDefault();
    });
    c.on('zoom-changed', (e, yon) => zoomAyarla(cfg.sayfaZoom + (yon === 'in' ? 0.1 : -0.1)));
    for (const ev of ['did-start-navigation', 'did-navigate', 'dom-ready', 'did-frame-navigate', 'did-finish-load']) c.on(ev, () => { try { zoomUygula(); } catch (e) {} });
    c.on('will-prevent-unload', e => e.preventDefault());   // odadayken "sayfadan ayrılsın mı" engeli kapatmayı durdurmasın
  }
  sayfaKur(w.webContents);
  try { zoomUygula(); } catch (e) {}
  // Açılışta klavye odağı sayfada olsun (Enter ile nick onaylanabilsin, önce tıklamak gerekmesin)
  const odakla = () => { try { if (!w.isDestroyed()) { aktif().focus(); } } catch (e) {} };
  w.once('show', odakla);
  w.on('focus', odakla);
  w.webContents.on('did-finish-load', odakla);
  w.webContents.on('did-frame-finish-load', odakla);
  w.on('page-title-updated', e => e.preventDefault());
  // Kapatırken (Alt+F4, X, Çıkış) açık rec varsa önce indirilir, sonra pencere kapanır (en fazla 5 sn beklenir)
  let kapanis = 0;                                    // 0: açık, 1: rec bekleniyor, 2: kapanabilir
  w.on('close', e => {
    if (kapanis === 2) return;
    e.preventDefault();
    if (kapanis === 1) return;
    kapanis = 1;
    try { for (const c of tumSayfalar()) for (const f of c.mainFrame.framesInSubtree) f.send('kic-kapaniyor'); } catch (err) {}
    const basla = Date.now();
    const bekle = setInterval(() => {
      const gecen = Date.now() - basla;
      if ((gecen > 800 && inenRec <= 0) || gecen > 5000) { clearInterval(bekle); kapanis = 2; if (!w.isDestroyed()) w.close(); }
    }, 100);
  });
  w.once('ready-to-show', () => w.show());
  setTimeout(() => { if (!w.isVisible()) w.show(); }, 4000);
  const oyunUrl = c => 'https://www.haxball.com/play' + (c ? '?c=' + encodeURIComponent(c) : '');
  katilAc = c => { try { if (sek.length < SEK_EN) sekmeGec(sek.length + 1, oyunUrl(c)); else { aktif().loadURL(oyunUrl(c)); aktif().focus(); } } catch (e) {} };   // client açıksa oda yeni sekmede açılır (3 sekme doluysa açık sekmede)
  w.loadURL(oyunUrl(bekleyenKatil)); bekleyenKatil = '';
  const menuKur = () => Menu.buildFromTemplate([{ label: M('Düzenle', 'Edit'), submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }, {
    label: 'Client', submenu: [
      { label: M('Yenile', 'Reload'), accelerator: 'F5', click: () => aktif().reload() },
      { label: M('Tam ekran', 'Full screen'), accelerator: 'F11', click: () => w.setFullScreen(!w.isFullScreen()) },
      { label: M('Otomatik güncelleme kontrolü', 'Automatic update check'), accelerator: 'CmdOrCtrl+Shift+G', type: 'checkbox', checked: cfg.otoGuncelleme !== false, click: m => { cfg.otoGuncelleme = m.checked; kaydet(); if (m.checked) guncelleVeSor(w, false); else kutu(w, { baslik: M('Otomatik güncelleme kapalı', 'Automatic updates off'), mesaj: M('Artık güncelleme kontrolü yapılmayacak. Tekrar açmak için Ctrl+Shift+G.', 'Updates will no longer be checked. Press Ctrl+Shift+G to turn it back on.') }); } },
      { label: M('Güncellemeleri şimdi kontrol et', 'Check for updates now'), accelerator: 'CmdOrCtrl+Shift+K', click: () => guncelleVeSor(w, true) },
      { label: M('Scripti güncelle', 'Update script'), accelerator: 'CmdOrCtrl+Shift+U', click: async () => { if (await scriptiGuncelle(false)) aktif().reloadIgnoringCache(); } },
      { label: M('Performans modu (yeniden başlatır)', 'Performance mode (restarts)'), accelerator: 'CmdOrCtrl+Shift+P', type: 'checkbox', checked: cfg.performans, click: m => { cfg.performans = m.checked; kaydet(); app.relaunch(); app.exit(); } },
      { label: M('Ayar bilgisini panoya kopyala (destek)', 'Copy settings info to clipboard (support)'), accelerator: 'CmdOrCtrl+Shift+C', click: async () => {
          const js = `[...document.querySelectorAll('select,input[type=range]')].map(e => (e.parentElement||e).outerHTML).join('\\n') + '\\n' + JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k]) => !/auth|key|token|pass/i.test(k))))`;
          const cikti = [];
          for (const f of aktif().mainFrame.framesInSubtree) { try { const r = await f.executeJavaScript(js); if (r && r.length > 5) cikti.push(f.url + '\\n' + r); } catch (e) {} }
          clipboard.writeText(cikti.join('\\n\\n')); dialog.showMessageBox({ message: M('Kopyalandı. Bana yapıştırabilirsin.', 'Copied. You can paste it to me.') });
        } },
      { label: M('Ayar dosyasını göster', 'Show settings file'), accelerator: 'CmdOrCtrl+Shift+O', click: () => shell.showItemInFolder(cfgYol) },
      { type: 'separator' },
      { label: M('Geliştirici araçları', 'Developer tools'), accelerator: 'F12', click: () => aktif().toggleDevTools() },
      { label: M('Çıkış', 'Quit'), role: 'quit' },
    ],
  }]);
  Menu.setApplicationMenu(menuKur());
  menuYenile = () => { Menu.setApplicationMenu(menuKur()); try { if (!w.isDestroyed()) w.setMenuBarVisibility(false); } catch (e) {} };   // menü yeniden kurulunca beyaz menü çubuğu geri gelmesin
  w.setMenuBarVisibility(false);        // Alt ile de görünmez; kısayollar çalışmaya devam eder
  w.on('leave-full-screen', () => w.setMenuBarVisibility(false));   // tam ekrandan çıkınca da çubuk gelmesin
  w.on('enter-full-screen', () => { cfg.tamEkran = true; kaydet(); });
  w.on('leave-full-screen', () => { cfg.tamEkran = false; kaydet(); });
}

// Reklam engelleyici: bilinen reklam alan adlarına istekleri iptal eder
const REKLAM = /(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com|googletagservices\.com|googletagmanager\.com|google-analytics\.com|2mdn\.net|cpmstar\.com|adnxs\.com|amazon-adsystem\.com|criteo\.(com|net)|pubmatic\.com|rubiconproject\.com|openx\.net|taboola\.com|outbrain\.com|adsrvr\.org|moatads\.com|adform\.net|smartadserver\.com|casalemedia\.com|indexww\.com|3lift\.com|sharethrough\.com|teads\.tv|yieldmo\.com|media\.net|adsafeprotected\.com|adinplay\.com|nitropay\.com|playwire\.com|venatus\.media|publift\.com|snigelweb\.com|fundingchoices\.google\.com|adservice\.google\.[a-z.]+)$/i;
app.whenReady().then(async () => {
  // Rec dosyaları sorulmadan İndirilenler\Haxball Recs klasörüne kaydedilir
  // Rec ve klip indirme klasörleri: ayarlardan seçilir (boşsa İndirilenler altındaki varsayılan klasör)
  session.defaultSession.on('will-download', (e, item, wc) => {
    try {
      const tur = /\.(mp4|webm)$/i.test(item.getFilename()) ? 'klip' : /\.hbs$/i.test(item.getFilename()) ? 'harita' : 'rec';       // video klipler ve dışa aktarılan haritalar (.hbs) ayrı klasöre
      const oto = tur === 'rec' && Date.now() - otoZaman < 8000;   // otomatik rec: "Oto Rec" alt klasörüne
      if (tur === 'rec') otoZaman = 0;
      const alt = k => oto ? path.join(k, 'Oto Rec') : k;
      let kl = alt(klasorAl(tur));
      try { fs.mkdirSync(kl, { recursive: true }); } catch (err) { kl = alt(varsayilanKlasor(tur)); fs.mkdirSync(kl, { recursive: true }); }   // seçilen klasör yoksa/yazılamıyorsa varsayılana dön
      // aynı isimde dosya varsa üzerine yazma: "Haxball 12-12-2026 00.35 2.webm"
      let ad = item.getFilename();
      if (tur === 'rec') {                                       // "Oda adı 13-12-2026 15.50.hbr2"
        const z = new Date(), p = n => String(n).padStart(2, '0');
        const oda = Array.from(odaAdi.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 40).join('').replace(/[. ]+$/, '') || 'Haxball';
        ad = `${oda} ${p(z.getDate())}-${p(z.getMonth() + 1)}-${z.getFullYear()} ${p(z.getHours())}.${p(z.getMinutes())}${path.extname(ad) || '.hbr2'}`;
      }
      const uz = path.extname(ad), govde = path.basename(ad, uz);
      for (let n = 2; fs.existsSync(path.join(kl, ad)); n++) ad = govde + ' ' + n + uz;
      const yol = path.join(kl, ad);
      item.setSavePath(yol);
      if (tur !== 'klip') inenRec++;
      if (tur !== 'klip') item.once('done', (ev, durum) => {     // oyun iframe'de olduğu için bütün çerçevelere haber verilir
        inenRec--;
        const bilgi = { ok: durum === 'completed', ad, oto, harita: tur === 'harita', kb: Math.ceil(item.getReceivedBytes() / 1024) };
        try { for (const f of wc.mainFrame.framesInSubtree) f.send('kic-indi', bilgi); } catch (err) {}
      });
    } catch (err) {}
  });
  ipcMain.handle('kic-resim', async (e, u) => {          // istatistik tablosunu panoya resim olarak koyar
    try {
      if (typeof u !== 'string' || !u.startsWith('data:image/png;base64,')) return false;
      if (clipboard.writeImage) clipboard.writeImage(nativeImage.createFromDataURL(u));
      else await clipboard.write([new ClipboardItem({ 'image/png': new Blob([Buffer.from(u.slice(22), 'base64')], { type: 'image/png' }) })]);   // yeni Electron
      return true;
    } catch (err) { console.error('[Iced Client] resim kopyalama:', err); return false; }
  });
  ipcMain.on('kic-dil', (e, d) => { if (d === 'tr' || d === 'en') { cfg.dil = d; kaydet(); menuYenile(); rpcGuncelle(); } });
  ipcMain.on('kic-oda', (e, ad) => { const yeni = typeof ad === 'string' ? ad : ''; if (yeni !== odaAdi) odaLinki = ''; odaAdi = yeni; rpcGuncelle(); });
  ipcMain.on('kic-dc-al', e => { e.returnValue = { rpc: cfg.discordRpc !== false, oda: cfg.discordOdaAdi !== false, link: cfg.discordLink !== false }; });
  ipcMain.on('kic-dc-yaz', (e, k, v) => {
    const anahtar = { rpc: 'discordRpc', oda: 'discordOdaAdi', link: 'discordLink' }[k];
    if (!anahtar) return;
    cfg[anahtar] = !!v; kaydet();
    if (k === 'rpc') {
      if (!v) { dcHazir = false; dcSon = ''; try { if (dcZaman) { clearTimeout(dcZaman); dcZaman = null; } if (dcClient) { if (dcClient.user) dcClient.user.clearActivity().catch(() => {}); dcClient.destroy(); } } catch (err) {} dcClient = null; }
      else rpcBaslat();
    } else { dcSon = ''; rpcGuncelle(); }
  });
  ipcMain.on('kic-oda-link', (e, l) => { odaLinki = typeof l === 'string' && /^https:\/\/www\.haxball\.com\/play\?c=[\w-]{4,40}$/.test(l.trim()) ? l.trim() : ''; rpcGuncelle(); });
  ipcMain.on('kic-guncel-al', e => { e.returnValue = cfg.otoGuncelleme !== false; });
  ipcMain.on('kic-guncel-yaz', (e, v) => { cfg.otoGuncelleme = !!v; kaydet(); if (v) guncelleVeSor(anaPencere, false); });
  ipcMain.on('kic-otorec', () => { otoZaman = Date.now(); });
  ipcMain.on('kic-klasor-al', e => { e.returnValue = { rec: klasorAl('rec'), klip: klasorAl('klip') }; });
  ipcMain.handle('kic-klasor-sec', async (e, tur) => {
    if (tur !== 'rec' && tur !== 'klip') return null;
    const r = await dialog.showOpenDialog(anaPencere, {
      title: tur === 'klip' ? M('Klip klasörünü seç', 'Choose clip folder') : M('Rec klasörünü seç', 'Choose rec folder'), defaultPath: klasorAl(tur), properties: ['openDirectory', 'createDirectory'],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    cfg[tur === 'klip' ? 'klipKlasor' : 'recKlasor'] = r.filePaths[0]; kaydet();
    return r.filePaths[0];
  });
  ipcMain.handle('kic-klasor-sifirla', (e, tur) => {
    if (tur !== 'rec' && tur !== 'klip') return null;
    cfg[tur === 'klip' ? 'klipKlasor' : 'recKlasor'] = ''; kaydet();
    return klasorAl(tur);
  });
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
    let h = ''; try { h = new URL(d.url).hostname; } catch (e) {}
    cb({ cancel: REKLAM.test(h) });
  });
  kaydet();                         // config.json yoksa oluştur
  pencere();
  if (cfg.performans) {             // oyun işlemlerini yüksek öncelikle çalıştır: arka planda başka program yüklenince takılma/gecikme azalır
    const yuksele = () => { try { const os = require('os'); for (const p of app.getAppMetrics()) { try { os.setPriority(p.pid, os.constants.priority.PRIORITY_HIGH); } catch (e) {} } } catch (e) {} };
    setTimeout(yuksele, 5000); setTimeout(yuksele, 20000);    // render/GPU işlemleri açıldıktan sonra
  }
  rpcBaslat();
  katilSayfasiniKontrolEt();
  setTimeout(async () => {          // izin sorusu (ilk açılış) ve sessiz kontrol; açılışı geciktirmez
    const w = BrowserWindow.getAllWindows()[0]; if (!w) return;
    if (cfg.otoGuncelleme !== false) guncelleVeSor(w, false);
  }, 4000);
  scriptiGuncelle(true);            // güncellemeyi arkada indir, açılışı bekletme (bir sonraki açılışta devreye girer)
});
app.on('window-all-closed', () => { try { if (dcClient) dcClient.destroy(); } catch (e) {} app.quit(); });