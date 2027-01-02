// ==UserScript==
// @name         Haxball Takım Renkleri
// @namespace    hax-takim-renkleri
// @version      3.2
// @description  Odanın forma renkleri ne olursa olsun takımları kendi seçtiğin renklerde gösterir (sadece sende)
// @match        https://www.haxball.com/*
// @match        https://haxball.com/*
// @match        https://html5.haxball.com/*
// @all-frames   true
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  // ---------- Performans ölçümü (Ctrl+Shift+P ile başlat / bitir; kapalıyken maliyeti yok) ----------
  // Client'ın zamanlayıcılarını ve canvas kancalarını sayar, uzun takılmaları (long task) hangi işin yaptığıyla eşleştirir.
  const PROF = window.__kicProf = { acik: false, tablo: new Map(), halka: [], uzun: [], gozlem: null, t0: 0 };
  (() => {
    const sI = window.setInterval;
    const etiket = f => {
      let yer = '';
      try { const m = /([\w.-]+\.js|<anonymous>):(\d+)/.exec((new Error()).stack.split('\n').slice(3).join('\n')); if (m) yer = m[1] + ':' + m[2]; } catch (e) {}
      return yer + ' ' + String(f).replace(/\s+/g, ' ').slice(0, 70);
    };
    window.setInterval = function (f, ms, ...r) {
      if (typeof f !== 'function') return sI.call(window, f, ms, ...r);
      const ad = 'interval ' + (ms | 0) + 'ms ' + etiket(f);
      return sI.call(window, function () {
        if (!PROF.acik) return f.apply(this, arguments);
        const t = performance.now();
        try { return f.apply(this, arguments); } finally { PROF.kaydet(ad, t, performance.now() - t); }
      }, ms, ...r);
    };
  })();
  PROF.kaydet = (ad, t, d) => {
    let k = PROF.tablo.get(ad); if (!k) PROF.tablo.set(ad, k = { n: 0, top: 0, en: 0 });
    k.n++; k.top += d; if (d > k.en) k.en = d;
    const h = PROF.halka; h.push([ad, t, d]); if (h.length > 4000) h.splice(0, 1000);
  };
  const canvasAdlari = ['fillRect', 'fillText', 'strokeText', 'drawImage', 'fill', 'stroke', 'createPattern', 'getImageData', 'putImageData'];
  let canvasOrj = null;
  PROF.baslat = () => {
    PROF.tablo = new Map(); PROF.halka = []; PROF.uzun = []; PROF.t0 = performance.now(); PROF.kareler = [0, 0, 0];
    const P2 = CanvasRenderingContext2D.prototype; canvasOrj = {};
    for (const k of canvasAdlari) {
      const f = P2[k]; if (typeof f !== 'function') continue;
      canvasOrj[k] = f;
      const ad = 'canvas.' + k + (/\[native code\]/.test(Function.prototype.toString.call(f)) ? '' : ' (client kancalı)');
      P2[k] = function () { const t = performance.now(); try { return f.apply(this, arguments); } finally { PROF.kaydet(ad, t, performance.now() - t); } };
    }
    try {
      PROF.gozlem = new PerformanceObserver(l => { for (const e of l.getEntries()) PROF.uzun.push([e.startTime, e.duration]); });
      PROF.gozlem.observe({ entryTypes: ['longtask'] });
    } catch (e) {}
    let son = performance.now();           // kare süreleri
    const kare = t => { if (!PROF.acik) return; const d = t - son; son = t; PROF.kareler[0]++; if (d > 25) PROF.kareler[1]++; if (d > 50) PROF.kareler[2]++; requestAnimationFrame(kare); };
    PROF.acik = true; requestAnimationFrame(kare);
  };
  PROF.bitir = () => {
    PROF.acik = false;
    const P2 = CanvasRenderingContext2D.prototype; if (canvasOrj) for (const k in canvasOrj) P2[k] = canvasOrj[k]; canvasOrj = null;
    try { PROF.gozlem && PROF.gozlem.disconnect(); } catch (e) {}
    const sn = (performance.now() - PROF.t0) / 1000, y = [];
    y.push(`Ölçüm: ${sn.toFixed(0)} sn  |  kare: ${PROF.kareler[0]}  |  >25ms kare: ${PROF.kareler[1]}  |  >50ms kare: ${PROF.kareler[2]}  |  uzun görev (>50ms): ${PROF.uzun.length}`);
    y.push('', 'İş                                                                 çağrı   toplam ms  ort ms  en uzun');
    const satir = [...PROF.tablo.entries()].sort((a, b) => b[1].top - a[1].top).slice(0, 25);
    for (const [ad, k] of satir) y.push(`${ad.slice(0, 66).padEnd(66)} ${String(k.n).padStart(6)} ${k.top.toFixed(1).padStart(10)} ${(k.top / k.n).toFixed(3).padStart(7)} ${k.en.toFixed(1).padStart(8)}`);
    y.push('', 'En uzun takılmalar ve o sırada çalışan client işleri:');
    for (const [bas, sure] of PROF.uzun.slice().sort((a, b) => b[1] - a[1]).slice(0, 8)) {
      const is = PROF.halka.filter(([, t, d]) => t < bas + sure && t + d > bas - 5).sort((a, b) => b[2] - a[2]).slice(0, 3).map(([ad, , d]) => `${ad.slice(0, 50)} ${d.toFixed(1)}ms`);
      y.push(`  ${((bas - PROF.t0) / 1000).toFixed(1)}. sn  ${sure.toFixed(0)}ms  →  ${is.length ? is.join(' | ') : '(client işi bulunamadı: oyunun kendisi ya da tarayıcı)'}`);
    }
    return y.join('\n');
  };

  // ---------- Dil (Türkçe / English) ----------
  // Yazılar Türkçe yazıldığı için İngilizce seçilince sözlükten çevrilir (sayfadaki client yazıları + T() ile çağıranlar)
  const KIC_DIL_API = (() => {
    const EN = {"Discord durumu göster": "Show Discord status", "Discord oda adını göster": "Show room name on Discord", "Discord Odaya Katıl düğmesi": "Discord Join Room button", "Çizgi rengi": "Line color", "Top kimden çıkıyor göstergesi": "Show who touched the ball last", "Oda ara (link yapıştırırsan girer)": "Search rooms (paste a link to join)", "Oda kodunu yaz (ya da linki yapıştır)": "Type room code (or paste a link)", "Linke gir": "Join link", "Oda Arama ✅": "Room Search ✅", "Oda Arama ❌": "Room Search ❌", "Kamera takibi": "Camera follow", "Oyuncular": "Players", "Takım halesi": "Team halo", "Top": "Ball", "Kırmızı / mavi takım halesi ve beyaz top": "Red / blue team halo and white ball", "Kamera": "Camera", "Kamera takibi": "Camera follow", "Otomatik": "Auto", "⚽ Top": "⚽ Ball", "Durduruldu": "Stopped", "Önce listeden bir odaya tıkla": "First click a room in the list", "Döküm kopyalandı": "Dump copied", "Kopyalanamadı": "Could not copy", "● Rec başladı (bitirmek için R)": "● Rec started (press R to stop)", "■ Rec bitti": "■ Rec stopped", "Rec butonu bulunamadı": "Rec button not found", "Avatarlar gizlendi": "Avatars hidden", "Avatarlar açıldı": "Avatars shown", "Tuşu değiştir": "Change key", "Bir tuşa bas… (Esc: vazgeç)": "Press a key… (Esc: cancel)", "Avatarları gizle": "Hide avatars", "Hep şu takımda gör": "Always view as team", "Kapalı": "Off", "Klip için oyun alanı bulunamadı": "Game area not found for clip", "Bu client video kaydını desteklemiyor": "This client does not support video recording", "Klip kaydı başlatılamadı": "Could not start clip recording", "Klip boş kaldı": "Clip came out empty", "Klip kaydedildi": "Clip saved", "Gole git (5 sn öncesi)": "Go to goal (5 s before)", "Oto Giriş": "Auto Join", "Eşik": "Threshold", "Aralık (sn)": "Interval (s)", "Odaya otomatik katıl": "Auto-join room", "Durdur": "Stop", "Bir odaya tıkla": "Click a room", "Oda kodunu yaz (ya da linki yapıştır)": "Enter room code (or paste link)", "Linke gir": "Join link", "Varsayılan": "Default", "Koyu": "Dark", "Kırmızı": "Red", "Yeşil": "Green", "Mavi": "Blue", "Mor": "Purple", "Turuncu": "Orange", "Pembe": "Pink", "Sarı": "Yellow", "Turkuaz": "Teal", "Saf Siyah": "Pure Black", "Kömür": "Charcoal", "Gece": "Night", "Obsidyen": "Obsidian", "Gece Mavisi": "Midnight Blue", "Okyanus": "Ocean", "Zümrüt": "Emerald", "Orman": "Forest", "Şarap": "Wine", "Kızıl": "Crimson", "Bakır": "Copper", "Mor Gece": "Purple Night", "Gül": "Rose", "Koyu temalar": "Dark themes", "Özel zoom": "Custom zoom", "Klip kalitesi": "Clip quality", "Klip tuşuyla alınan kayıtlar bu kaliteyle kaydedilir. Yüksek kalite daha çok işlemci kullanır. Kayıt, oyunun çizdiği kare hızını geçemez (oyun 75 fps çiziyorsa 120 seçmek fark etmez).": "Clips taken with the clip key are recorded at this quality. Higher quality uses more CPU. Recording cannot exceed the game's frame rate (if the game draws 75 fps, choosing 120 makes no difference).", "İndirme klasörleri": "Download folders", "Klasör seçimi bu ortamda kullanılamıyor.": "Folder selection is not available in this environment.", "Değiştir": "Change", "Sıfırla": "Reset", "Rec klasörü": "Rec folder", "Klip klasörü": "Clip folder", "Makro": "Macro", "Bir tuşa bas…": "Press a key…", "Tetik tuşu (basılı tut)": "Trigger key (hold)", "Tuş seç": "Pick key", "Basılacak tuş": "Key to press", "✔ Kaydedildi": "✔ Saved", "Hız": "Speed", "Makroyu kapat": "Turn off macro", "Sohbet kısayolları": "Chat shortcuts", "Odadayken tuşa basınca mesaj otomatik gönderilir (sohbete yazarken çalışmaz).": "In a room, pressing the key sends the message automatically (does not work while typing in chat).", "+ Kısayol ekle": "+ Add shortcut", "Mesaj (örn. gg)": "Message (e.g. gg)", "Sil": "Delete", "✖ Rec kaydedilemedi": "✖ Could not save rec", "✔ Otomatik kaydedildi": "✔ Auto-saved", "Çizgi inceltme": "Line thinning", "Avatar kenarı inceltme": "Avatar outline thinning", "Klasik": "Classic", "Modern": "Modern", "Neon": "Neon", "Çerçeveli": "Framed", "Afiş": "Banner", "Minimal": "Minimal", "Haxball (normal)": "Haxball (default)", "Maçkolik gol": "Maçkolik goal", "Stadyum borusu": "Stadium horn", "Tribün tezahürü": "Crowd chant", "Gol zili": "Goal bell", "Fanfar": "Fanfare", "Dinle": "Play", "Gol yazısı (Red Scores!)": "Goal text (Red Scores!)", "Dil": "Language", "Orijinal": "Original", "Türkçe": "Turkish", "Renk": "Color", "Takım rengi": "Team color", "Tema rengi": "Theme color", "Boyut": "Size", "Sesler": "Sounds", "Gol sesi": "Goal sound", "Kadife": "Velvet", "Futbol vuruşu": "Football kick", "Davul vuruşu": "Drum kick", "Tok vuruş": "Thud kick", "Bas vuruşu": "Bass kick", "Vuruş sesi": "Kick sound", "Vuruş sesi bulunamadı": "Kick sound not found", "Oto rec alınmayacak map adları (virgülle)": "Map names to skip auto rec (comma separated)", "Genel": "General", "Gol": "Goal", "Tema": "Theme", "Show empty filtresini hep kapalı tut": "Always keep the Show empty filter off", "Show locked filtresini hep kapalı tut": "Always keep the Show locked filter off", "Show full filtresini hep kapalı tut": "Always keep the Show full filter off", "Maç başına otomatik rec (\"Oto Rec\" klasörüne kaydedilir)": "Automatic rec per match (saved to the \"Oto Rec\" folder)", "Rec (kayıt) tuşu": "Rec (record) key", "Klip tuşu": "Clip key", "Kamera küçült tuşu": "Camera smaller key", "Kamera büyüt tuşu": "Camera larger key", "Otomatik güncelleme": "Automatic updates", "Önce odaya tıkla": "Click a room first", "★ Favori çıkar": "★ Unfavorite", "★ Favori ekle": "★ Add favorite", "Tüm odalar": "All rooms", "dizilim, diziliş, formation, lineup, penaltı, penalty": "formation, lineup, penalty", "Düz şerit": "Plain stripe", "V yaka (chevron)": "V-neck (chevron)", "Göğüs bandı": "Chest band", "Çapraz kuşak": "Diagonal sash", "İnce çizgili": "Thin stripes", "Yatay çizgili": "Horizontal stripes", "Blok desen": "Block pattern", "Yıldırım": "Lightning", "Çift çapraz": "Double diagonal", "Üçgen": "Triangle", "Fotoğraf kaydedilemedi (yer doldu). Birkaç fotoğrafı silip tekrar dene.": "Could not save photo (storage full). Delete a few photos and try again.", "🔥 Ateş": "🔥 Fire", "💠 Neon iz": "💠 Neon trail", "🌈 Gökkuşağı": "🌈 Rainbow", "⚡ Elektrik": "⚡ Electric", "🌈 Gökkuşağı iz": "🌈 Rainbow trail", "✨ Yıldız tozu": "✨ Stardust", "💨 Duman": "💨 Smoke", "🚀 Roket": "🚀 Rocket", "🖼️ Kendi resmim": "🖼️ My own image", "☄️ Alev topu": "☄️ Fireball", "🔵 Mavi alev": "🔵 Blue flame", "🧊 Buz topu": "🧊 Ice ball", "🔮 Plazma": "🔮 Plasma", "☣️ Zehir": "☣️ Poison", "🕳️ Kara delik": "🕳️ Black hole", "🔥 Turuncu": "🔥 Orange", "❤️ Kırmızı": "❤️ Red", "💙 Mavi": "💙 Blue", "💚 Yeşil": "💚 Green", "💜 Mor": "💜 Purple", "🩷 Pembe": "🩷 Pink", "⭐ Altın": "⭐ Gold", "🤍 Beyaz": "🤍 White", "🖤 Kara alev": "🖤 Black flame", "Düz renk": "Solid color", "Bulunamadı": "Not found", "Maç ya da replay oynarken sahadaki oyuncular burada görünür": "Players on the pitch show up here during a match or replay", "Fotoğraf seç": "Choose photo", "Maç başlayınca takımlar tespit edilir": "Teams are detected when the match starts", "Henüz forma yok, yukarıdan ekle": "No kits yet, add one above", "Ana renk": "Main color", "İkinci renk": "Second color", "Üçüncü renk": "Third color", "Dördüncü renk": "Fourth color", "Beşinci renk": "Fifth color", "Forma rengi": "Kit color", "Kırmızı takım forması önizleniyor": "Previewing red team kit", "Mavi takım forması önizleniyor": "Previewing blue team kit", "💾 Kaydet": "💾 Save", "Top resmini değiştir": "Change ball image", "Topa resim seç": "Choose ball image", "Resim kaydedilemedi (yer doldu).": "Could not save image (storage full).", "Saha resmini değiştir": "Change pitch image", "Saha resmi seç": "Choose pitch image", "Menü": "Menu", "Ayarlar": "Settings", "Özel FPS (0 = sınırsız)": "Custom FPS (0 = unlimited)", "Avatar fotoğrafları": "Avatar photos", "✕ Kapat": "✕ Close", "Yeşil noktalılar şu an sahada. Fotoğraflar isme göre kaydedilir, o oyuncu her maçta ve replay'de fotoğrafıyla görünür.": "Green-dot players are on the pitch right now. Photos are saved by name; that player appears with their photo in every match and replay.", "Listede olmayan bir oyuncu için adını yaz": "Type a name for a player who is not in the list", "+ Fotoğraf seç": "+ Choose photo", "Ara...": "Search...", "Sahada": "On pitch", "Fotoğrafı kaldır": "Remove photo", "Formalar": "Kits", "Forma adı": "Kit name", "+ Ekle": "+ Add", "🛠️ Forma oluşturucu": "🛠️ Kit builder", "Renk sayısı": "Number of colors", "Şeritler": "Stripes", "Hızlı": "Quick", "Yazı rengi": "Text color", "Açı": "Angle", "Renk kodunu yapıştır": "Paste color code", "Desen rengi": "Pattern color", "Hızlı:": "Quick:", "🎨 Desenler (": "🎨 Patterns (", "↩ Silinenleri geri getir": "↩ Restore deleted", "🚫 Deseni kaldır": "🚫 Remove pattern", "🛠️ Desen oluşturucu": "🛠️ Pattern builder", "Şekil": "Shape", "Çizgi": "Line", "Nokta": "Dot", "Kare": "Square", "Halka": "Ring", "Elmas": "Diamond", "Yıldız": "Star", "Artı": "Plus", "Dalga": "Wave", "Zikzak": "Zigzag", "Kalp": "Heart", "Altıgen": "Hexagon", "Çarpı": "Cross", "Kafes": "Lattice", "Yarım ay": "Crescent", "Hedef": "Target", "Şimşek": "Lightning bolt", "Aralık": "Spacing", "Dizilim": "Layout", "Kaydırmalı (tuğla gibi)": "Offset (brick-like)", "Ad": "Name", "Desen adı": "Pattern name", "Renkleri değiştir, önizlemeyi incele; ardından deseni seçili takıma uygula.": "Change the colors, check the preview, then apply the pattern to the selected team.", "Seçili takıma uygula": "Apply to selected team", "Takım Renkleri": "Team Colors", "👕 Forma": "👕 Kit", "Kendi formalarımı kullan": "Use my own kits", "Kırmızı takım": "Red team", "Desen": "Pattern", "Mavi takım": "Blue team", "Uygula": "Apply", "Ters çevir": "Swap", "📋 Formalar (": "📋 Kits (", "🖼️ Avatar fotoğrafları (": "🖼️ Avatar photos (", "⚽ Top": "⚽ Ball", "Efekt": "Effect", "Efekt opaklığı": "Effect opacity", "(kapalıysa odanın top rengi)": "(if off, the room's ball color)", "Görünüm": "Appearance", "Görünüm opaklığı": "Appearance opacity", "Alev halesi": "Flame halo", "İz": "Trail", "Yuvarlak": "Round", "Düz (dikdörtgen)": "Flat (rectangle)", "İz uzunluğu": "Trail length", "İz kalınlığı": "Trail thickness", "(iz ayarları Neon / Gökkuşağı iz efektinde çalışır)": "(trail settings work with the Neon / Rainbow trail effect)", "Sert şutta şok dalgası ve halka izi": "Shockwave and ring trail on hard shots", "🏟️ Saha": "🏟️ Pitch", "Kopyala": "Copy", "Kapat": "Close", "✔ Kopyalandı": "✔ Copied", "Yükleniyor": "Loading", "İstatistikler yükleniyor…": "Loading stats…", "Bu recte maç bulunamadı": "No match found in this rec", "Bu rec okunamadı": "Could not read this rec", "Topla oynama": "Possession", "Gol yok": "No goals", "Şut": "Shots", "İsabet": "On target", "Kurt.": "Saves", "Pas": "Pass", "Toplam": "Total", " (kk)": " (og)", "(kk)": "(og)", "⭐ Maçın adamı: ": "⭐ Man of the match: ", "gol": "goal", "asist": "assist", "En uzun pas serisi: ": "Longest pass streak: ", "Isı haritası  •  ": "Heat map  •  ", "Kick yerleri  •  ": "Kick spots  •  ", "Paslar  •  ": "Passes  •  ", "Şutlar  •  ": "Shots  •  ", "İsabetli şutlar  •  ": "Shots on target  •  ", "Kurtarışlar  •  ": "Saves  •  ", "dışarı": "off target", "isabetli": "on target", "Maç ": "Match "};
    const KURAL = [["^Seçili: (.+)$", "Selected: $1"], ["^(.+): listede yok$", "$1: not in list"], ["^GİRİLİYOR: (.+)$", "JOINING: $1"], ["^Senkronlanıyor: (.+)$", "Syncing: $1"], ["^Kick yedin, tekrar: (.+)$", "Got kicked, retrying: $1"], ["^Tuş: (.+)$", "Key: $1"], ["^(.+) kullanımda, başka tuş$", "$1 is in use, pick another key"], ["^(\\d+) ve altında oyuncu olduğunda otomatik girmeyi dener$", "Tries to join automatically when there are $1 or fewer players"], ["^Süreyi sıfırlayıp ([\\d.]+) saniyede bir odaya girmeyi dener \\(Haxball normali ([\\d.]+)\\)$", "Resets the timer and tries to join a room every $1 seconds (Haxball default $2)"], ["^Favori odalar \\((\\d+)\\)$", "Favorite rooms ($1)"], ["^✔ Rec kaydedildi: (.+)$", "✔ Rec saved: $1"], ["^Tespit edilen forma: (.+)$", "Detected kit: $1"], ["^Yükleniyor %(\\d+)$", "Loading %$1"]].map(([r, e]) => [new RegExp(r), e]);
    const AYIRMA = '[data-kic-oyuncu], [data-hook="log"], .room-list-view tbody, .player-list-view, [data-hook="room-name"], script, style';   // oyuncuların yazdığı alanlar çevrilmez
    let dil = 'tr';
    try {
      const k = localStorage.getItem('kic-dil');
      dil = k === 'tr' || k === 'en' ? k : (/^tr\b/i.test(navigator.language || '') ? 'tr' : 'en');
    } catch (e) {}
    const cevir = s => {
      if (dil === 'tr' || typeof s !== 'string') return s;
      const t = s.trim(); if (!t) return s;
      let e = EN[t];
      if (e === undefined) for (const [r, y] of KURAL) if (r.test(t)) { e = t.replace(r, (...a) => y.replace(/\$(\d)/g, (_, i) => EN[a[+i]] !== undefined ? EN[a[+i]] : a[+i])); break; }
      return e === undefined ? s : s.replace(t, () => e);
    };
    const orij = new WeakMap();
    const atla = n => { const el = n.nodeType === 1 ? n : n.parentElement; return !el || !!(el.closest && (el.closest(AYIRMA) || (n.nodeType === 3 && /^(INPUT|TEXTAREA)$/.test(el.tagName)))); };
    function dugum(n) {
      const v = n.nodeValue, o = orij.get(n);
      if (dil === 'tr') { if (o && v === o.en) n.nodeValue = o.tr; orij.delete(n); return; }
      if (o && v === o.en) return;
      if (!v || !v.trim()) return;
      const y = cevir(v);
      if (y !== v && !atla(n)) { orij.set(n, { tr: v, en: y }); n.nodeValue = y; }
    }
    const NIT = ['placeholder', 'title'];
    function oznitelik(el) {
      if (!el.getAttribute) return;
      let o = orij.get(el);
      for (const a of NIT) {
        const v = el.getAttribute(a); if (v === null) continue;
        const k = o && o[a];
        if (dil === 'tr') { if (k && v === k.en) el.setAttribute(a, k.tr); if (k) delete o[a]; continue; }
        if (k && v === k.en) continue;
        const y = cevir(v);
        if (y !== v && !atla(el)) { if (!o) orij.set(el, o = {}); o[a] = { tr: v, en: y }; el.setAttribute(a, y); }
      }
    }
    function tara(kok) {
      if (!kok) return;
      if (kok.nodeType === 3) return dugum(kok);
      if (kok.nodeType !== 1 && kok.nodeType !== 9 && kok.nodeType !== 11) return;
      if (kok.nodeType === 1) oznitelik(kok);
      const w = document.createTreeWalker(kok, 5);   // metin + öğe
      for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? dugum(n) : oznitelik(n);
    }
    let gozcu = null;
    function gozle() {
      if (gozcu || !document) return;
      gozcu = new MutationObserver(kayitlar => {
        for (const k of kayitlar) {
          if (k.type === 'characterData') dugum(k.target);
          else if (k.type === 'attributes') oznitelik(k.target);
          else for (const n of k.addedNodes) tara(n);
        }
        gozcu.takeRecords();                      // kendi değişikliklerimizi tekrar işleme
      });
      gozcu.observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: NIT });
    }
    function uygula() {
      if (dil === 'en') gozle();
      const bas = () => { try { tara(document); if (gozcu) gozcu.takeRecords(); } catch (e) {} };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bas, { once: true });
      bas();
    }
    function ayarla(yeni, yayinla) {
      if (yeni !== 'tr' && yeni !== 'en') return;
      const degisti = yeni !== dil; dil = yeni;
      try { localStorage.setItem('kic-dil', yeni); } catch (e) {}
      uygula();
      if (degisti) window.dispatchEvent(new CustomEvent('kic-dil', { detail: yeni }));
      if (yayinla !== false) {                     // oyun iframe'i ve üst sayfa aynı dili kullansın
        const msg = { kicDil: yeni };
        try { if (window.top && window.top !== window) window.top.postMessage(msg, '*'); } catch (e) {}
        try { for (let i = 0; i < window.frames.length; i++) window.frames[i].postMessage(msg, '*'); } catch (e) {}
        try { window.__kicIpc && window.__kicIpc.dilYaz && window.__kicIpc.dilYaz(yeni); } catch (e) {}
      }
    }
    window.addEventListener('message', e => {
      try { if (e.data && (e.data.kicDil === 'tr' || e.data.kicDil === 'en') && /(^|\.)haxball\.com$/.test(new URL(e.origin).hostname)) ayarla(e.data.kicDil, false); } catch (er) {}
    });
    window.addEventListener('storage', e => { if (e.key === 'kic-dil' && (e.newValue === 'tr' || e.newValue === 'en')) ayarla(e.newValue, false); });
    uygula();
    return { al: () => dil, ayarla, T: cevir };
  })();
  window.__kicT = KIC_DIL_API.T;
  window.__kicDil = KIC_DIL_API;


  // ---------- Ayarlar ----------
  const ayar = { sablonlar: [], aktif: true, kirmizi: '/colors red 0 FFFFFF E56E56', mavi: '/colors blue 0 FFFFFF 5689E5', ters: false, topEfekt: 'yok', topRenk: '', topGorunum: 'yok', alev: 'yok', saha: 'yok', sahaRenk: '#3f6b35', izUzun: 22, izKalin: 1, izRenk: '', izSekil: 'yuvarlak', desenK: 'yok', desenM: 'yok', renklerK: {}, renklerM: {}, fpsLimit: (typeof GM_info !== 'undefined' && GM_info && GM_info.script && GM_info.script.version === 'client') ? 144 : 0, ozelDesen: [], gizliDesen: [] };
  const DESENLER = { yok: 'Düz şerit', kareli: 'Kareli', nokta: 'Puantiyeli', zikzak: 'Zikzak', v: 'V yaka (chevron)', bant: 'Göğüs bandı', capraz: 'Çapraz kuşak', halka: 'Halka', ince: 'İnce çizgili', yatay: 'Yatay çizgili', blok: 'Blok desen', baklava: 'Baklava', dalga: 'Dalga', yildirim: 'Yıldırım', ciftcapraz: 'Çift çapraz', petek: 'Petek', kamuflaj: 'Kamuflaj', dama: 'Dama', merdiven: 'Merdiven', piksel: 'Piksel', ucgen: 'Üçgen', rozet: 'Rozet' };
  try { Object.assign(ayar, JSON.parse(localStorage.getItem('hx-renk2') || '{}')); } catch (e) {}
  // Kendi FPS sınırlayıcımız: requestAnimationFrame'i seçilen hıza yavaşlatır (0 = sınırsız)
  (() => {
    const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
    let sonraki = 0, izinli = -1, nid = 0;
    const bekleyen = new Map();                          // bizim id -> gerçek rAF id (cancelAnimationFrame çalışsın diye)
    window.requestAnimationFrame = cb => {
      const id = ++nid;
      const k = t => {
        const L = +ayar.fpsLimit || 0;
        if (!L || t === izinli) { bekleyen.delete(id); cb(t); return; }   // aynı karedeki diğer çağrılar da çalışsın
        const aralik = 1000 / L;
        if (t + 0.25 >= sonraki) {                       // zamanlama birikimli: ortalama tam L olur
          sonraki = (t - sonraki > aralik * 2) ? t + aralik : sonraki + aralik;
          izinli = t; bekleyen.delete(id); cb(t);
        } else bekleyen.set(id, raf(k));
      };
      bekleyen.set(id, raf(k));
      return id;
    };
    window.cancelAnimationFrame = id => { const g = bekleyen.get(id); if (g !== undefined) { bekleyen.delete(id); caf(g); } else caf(id); };
  })();
  for (const k of ['efektOpak', 'gorunumOpak']) if (!(ayar[k] >= 0.1 && ayar[k] <= 1)) ayar[k] = 1;
  const kaydet = () => { try { localStorage.setItem('hx-renk2', JSON.stringify(ayar)); } catch (e) {} };

  // Hazır formalar (bir kez eklenir; sildiklerin geri gelmez)
  if (!ayar.hazir1) {
    `Galatasaray,0,FFFFFF,FDB912 A90432;Fenerbahçe,0,FFFFFF,FFED00 00205B FFED00;Beşiktaş,0,E30A17,000000 FFFFFF 000000;Trabzonspor,0,FFFFFF,7B1E3A 4FA3D9 7B1E3A;Bursaspor,0,000000,00A650 FFFFFF 00A650;Amedspor,0,FFFFFF,00843D C8102E 00843D;Göztepe,0,FFFFFF,FFD100 E30613 FFD100;Eskişehir,0,FFFFFF,E30613 000000 E30613;Barcelona,0,FFED02,004D98 A50044 004D98;Real Madrid,0,00529F,FFFFFF FFFFFF FEBE10;Atletico,0,1B2F5B,CB3524 FFFFFF CB3524;Milan,0,FFFFFF,FB090B 000000 FB090B;Inter,0,FFFFFF,010E80 000000 010E80;Juventus,0,D4AF37,000000 FFFFFF 000000;Napoli,90,FFFFFF,12A0D7;Roma,90,F0BC42,8E1F2F 8E1F2F F0BC42;Man United,90,FFFFFF,DA291C DA291C 000000;Man City,90,1C2C5B,6CABDD 6CABDD FFFFFF;Liverpool,90,FFFFFF,C8102E;Arsenal,0,023474,FFFFFF EF0107 FFFFFF;Chelsea,90,FFFFFF,034694;Tottenham,90,132257,FFFFFF FFFFFF 132257;Bayern,0,FFFFFF,DC052D 0066B2 DC052D;Dortmund,45,000000,FDE100 FDE100 000000;PSG,0,FFFFFF,004170 DA291C 004170;Ajax,0,000000,FFFFFF D2122E FFFFFF;Boca,90,FFFFFF,003F87 F3B229 003F87;Arjantin,0,000000,75AADB FFFFFF 75AADB;Brezilya,90,009C3B,FFDF00 FFDF00 009C3B;Türkiye,90,FFFFFF,E30A17;Almanya,90,FFD700,FFFFFF FFFFFF 000000;Hollanda,90,FFFFFF,FF6600;Gece Mavisi,60,FFFFFF,0F2027 203A43 2C5364;Gün Batımı,60,FFFFFF,FF512F F09819 DD2476;Okyanus,45,FFFFFF,005C97 0082C8 363795;Zümrüt,45,FFFFFF,0B486B 11998E 38EF7D;Lav,45,FFFFFF,200122 6F0000 D31027;Mor Rüya,60,FFFFFF,41295A 6A3093 A044FF;Buz,45,0B3C5D,E0F7FA B2EBF2 80DEEA;Altın Siyah,45,FFD700,111111 111111 B8860B;Neon,45,000000,39FF14 00F5D4 39FF14;Pamuk Şeker,60,FFFFFF,FF9A9E A18CD1 84FAB0;Karbon,45,00E5FF,121212 2B2B2B 121212;Kan Kırmızı,0,FFFFFF,3A0000 B00020 3A0000;Orman,60,F1E9C9,13361F 1E5631 4C9A2A;Çikolata,60,F5E6CA,3E2723 5D4037 8D6E63;Pembe Panter,0,000000,FF5FA2 FFC1DA FF5FA2;Turkuaz Gece,90,40E0D0,0A0A23 0A0A23 133B5C;Bordo Krem,0,6D071A,F3E5C0 F3E5C0 6D071A;Gri Turuncu,30,FFFFFF,37474F FF6F00 37474F`.split(';').forEach(sat => {
      const [ad, aci, yazi, renk] = sat.split(',');
      if (!ayar.sablonlar.some(x => x.ad === ad)) ayar.sablonlar.push({ ad, kod: `/colors red ${aci} ${yazi} ${renk}` });
    });
    ayar.hazir1 = true; kaydet();
  }
  if (!['yok', 'duz', 'resim', 'cim', 'koyucim', 'parke', 'salon', 'gece', 'duman', 'arduvaz', 'petrol', 'zeytin', 'adacayi', 'murdum', 'kahve'].includes(ayar.saha)) ayar.saha = 'yok';

  // Çizim kancaları hep açık (kapatma ayarı kaldırıldı; eskiden açık bırakanda da geri gelir)
  let kancaKapali = false;
  const P = CanvasRenderingContext2D.prototype;
  const orj = {
    fillRect: P.fillRect, fillText: P.fillText, strokeText: P.strokeText,
    createPattern: P.createPattern, fill: P.fill, drawImage: P.drawImage,
    arc: P.arc, beginPath: P.beginPath, stroke: P.stroke,
  };

  // ---------- Forma (kit) canvaslarını yakala ----------
  // Haxball her oyuncu için küçük kare bir canvas'a çizgili formayı + avatar yazısını çizer.
  const kitler = new Map();        // canvas -> { cizgiler:[], yazilar:[], anahtar, acik }
  const kitCanvaslari = new Set();
  // Client ayarı: avatardaki numara / yazı gizlensin mi
  let numaraGizli = false;
  const numaraOku = () => { try { numaraGizli = localStorage.getItem('kic-numara') === '1'; } catch (e) {} };
  numaraOku();
  window.addEventListener('kic-numara', () => { numaraOku(); hepsiniBoya(); });
  // Client > Detaylar: avatar opaklığı (%10-100), avatar boyutu (%50-200), duraklayınca ekran solmasın
  let avOpak = 1, avBoyut = 1, solmaEngel = false;
  const avOku = () => {
    try {
      const g = (k, v) => { const n = parseFloat(localStorage.getItem(k)); return isFinite(n) && n > 0 ? n : v; };
      avOpak = Math.min(1, Math.max(0.1, g('kic-av-opak', 100) / 100));
      avBoyut = Math.min(2, Math.max(0.5, g('kic-av-boyut', 100) / 100));
      solmaEngel = localStorage.getItem('kic-solma') === '1';
      let st = document.getElementById('kic-solma-css');
      if (solmaEngel && !st) { st = document.createElement('style'); st.id = 'kic-solma-css'; st.textContent = 'canvas{filter:none!important}'; const kok = document.head || document.documentElement; if (kok) kok.appendChild(st); }
      else if (!solmaEngel && st) st.remove();
    } catch (e) {}
  };
  avOku();
  // Uygulama açılırken sayfa daha yokken (document-start) stil eklenemiyordu ve ayar sessizce çalışmıyordu: eklenene kadar tekrar dene
  { const dene = setInterval(() => { avOku(); if (!solmaEngel || document.getElementById('kic-solma-css')) clearInterval(dene); }, 300); }
  document.addEventListener('DOMContentLoaded', avOku);
  window.addEventListener('kic-avatar', () => { avOku(); hepsiniBoya(); });
  const fontOlcek = f => avBoyut === 1 ? f : String(f).replace(/(\d+(?:\.\d+)?)px/, (m, n) => (+n * avBoyut) + 'px');
  const avatarDegisik = () => avOpak !== 1 || avBoyut !== 1;

  const kitMi = c => c && !c.isConnected && c.width === c.height && c.width >= 16 && c.width <= 256;

  function kitKaydi(c) {
    let k = kitler.get(c);
    if (!k) { k = { cizgiler: [], yazilar: [], anahtar: null, acik: false }; kitler.set(c, k); kitCanvaslari.add(c); }
    if (!k.acik) {                 // yeni çizim başladı
      k.acik = true; k.cizgiler = []; k.yazilar = []; k.yazisiz = null;
      queueMicrotask(() => { if (k.acik) kitBitti(c, k); });
    }
    return k;
  }

  P.fillRect = function (x, y, w, h) {
    if (kancaKapali || this.canvas.kicYok) return orj.fillRect.apply(this, arguments);
    const c = this.canvas;
    if (!boyaniyor && kitMi(c)) kitKaydi(c).cizgiler.push(String(this.fillStyle));
    // Ekranın tamamını kaplayan düz renk = sahanın dış zemini (arka planı olmayan haritalarda tüm zemin)
    if (!boyaniyor && ayar.saha !== 'yok' && tumEkranMi(this, x, y, w, h)) return disZeminCiz(this, arguments);
    return orj.fillRect.apply(this, arguments);
  };

  function yaziKaydet(ctx, tur, args) {
    const c = ctx.canvas;
    if (boyaniyor || !kitMi(c)) return;
    const k = kitler.get(c);
    if (!k || !k.acik) return;
    // ilk yazıdan hemen önceki hali sakla: numarasız forma
    if (!k.yazilar.length) try { k.yazisiz = ctx.getImageData(0, 0, c.width, c.height); } catch (e) {}
    k.yazilar.push({
      tur, args: [...args], font: ctx.font, align: ctx.textAlign, base: ctx.textBaseline,
      renk: tur === 'fill' ? ctx.fillStyle : ctx.strokeStyle, lw: ctx.lineWidth, t: ctx.getTransform(),
    });
  }
  P.fillText = function (txt, x, y) {
    if (kancaKapali) return orj.fillText.apply(this, arguments);
    yaziKaydet(this, 'fill', arguments);
    isimYakala(this, txt, x, y);
    return orj.fillText.apply(this, arguments);
  };

  // ---------- Oyuncu isimlerini yakala (avatar fotoğrafı için) ----------
  // Haxball isimleri ya ayrı küçük bir canvas'a yazıp oyuncunun altına çiziyor ya da doğrudan oyun ekranına yazıyor.
  const isimCanvas = new WeakMap();   // isim canvas'ı -> isim
  let kareKit = [], kareIsim = [];    // bu karede çizilen formalar ve isimler (ekran konumlarıyla)
  // Haxball her oyuncu için forma canvas'ını (64x64) ve hemen ardından isim canvas'ını (160x34) açar:
  // bu sıradan hangi formanın kime ait olduğu kesin bilinir, ekrandaki yakınlığa bakmaya gerek kalmaz
  const gorulen = new Map();   // isim -> son görülme zamanı
  const isimdenKit = new WeakMap();
  let sonAcilanKit = null;
  const getContextOrj = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function () {
    if (!this.isConnected && this.width === 64 && this.height === 64) sonAcilanKit = this;
    else if (!this.isConnected && this.width === 160 && this.height === 34 && sonAcilanKit) { isimdenKit.set(this, sonAcilanKit); sonAcilanKit = null; }
    return getContextOrj.apply(this, arguments);
  };
  function isimYakala(ctx, txt, x, y) {
    if (boyaniyor) return;
    const s = String(txt).trim();
    if (!s) return;
    const c = ctx.canvas;
    if (c.isConnected) {
      if (c.width > 300) { const p = ctx.getTransform().transformPoint({ x, y }); kareIsim.push({ ad: s, x: p.x, y: p.y }); }
    } else if (!kitMi(c)) {
      isimCanvas.set(c, s);
      const kit = isimdenKit.get(c), k = kit && kitler.get(kit);
      if (k) {
        const eski = k.isim;
        k.isim = s; k.kesin = true; gorulen.set(s, Date.now());
        if (eski !== s && k.anahtar && (fotolar[s] || (eski && fotolar[eski]))) boya(kit, k);
      }
    }
  }
  function hedefMerkez(ctx, a, img) {
    let dx, dy, dw, dh;
    if (a.length >= 9) { dx = a[5]; dy = a[6]; dw = a[7]; dh = a[8]; }
    else if (a.length >= 5) { dx = a[1]; dy = a[2]; dw = a[3]; dh = a[4]; }
    else { dx = a[1] || 0; dy = a[2] || 0; dw = img.width; dh = img.height; }
    return ctx.getTransform().transformPoint({ x: dx + dw / 2, y: dy + dh / 2 });
  }
  P.strokeText = function () { if (kancaKapali) return orj.strokeText.apply(this, arguments); yaziKaydet(this, 'stroke', arguments); return orj.strokeText.apply(this, arguments); };

  function kitBitti(c, k) {
    k.acik = false;
    if (!k.cizgiler.length) { kitler.delete(c); kitCanvaslari.delete(c); return; }
    k.anahtar = k.cizgiler.join('|');
    try { k.orijinal = c.getContext('2d').getImageData(0, 0, c.width, c.height); } catch (e) { k.orijinal = null; }
    boya(c, k);
  }

  // ---------- Kit'i kendi rengimizle yeniden boya ----------
  let boyaniyor = false;
  function kontrastYazi(hex) {
    const n = parseInt(hex.slice(1), 16);
    const l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    return l > 150 ? '#000000' : '#ffffff';
  }

  (ayar.ozelDesen || []).forEach((d, i) => DESENLER['o' + i] = '★ ' + d.ad);
  const desenListe = () => Object.entries(DESENLER).filter(([k]) => k === 'yok' || !(ayar.gizliDesen || []).includes(k));
  const desenSayisi = () => desenListe().length;
  // "/colors red 60 FFFFFF 0080FF 004080 0080FF" (HaxColors kodu) ya da sadece "FF0000"
  function formaCoz(kod) {
    const t = String(kod || '').trim().split(/\s+/)
      .filter(x => x && !/^\/colors$/i.test(x) && !/^(red|blue)$/i.test(x));
    const hex = x => /^#?[0-9a-f]{6}$/i.test(x) ? '#' + x.replace('#', '') : null;
    let aci = 0, yazi = null, renkler;
    if (t.length >= 3 && /^-?\d+(\.\d+)?$/.test(t[0]) && hex(t[1])) {
      aci = parseFloat(t[0]); yazi = hex(t[1]); renkler = t.slice(2).map(hex);
    } else {
      renkler = t.map(hex);
    }
    renkler = renkler.filter(Boolean).slice(0, 5);
    if (!renkler.length) return null;
    return { aci, yazi: yazi || kontrastYazi(renkler[0]), renkler };
  }

  // Renk dizisini yeniden düzenle: 'a2' = ABAB.., 'a3' = ABCABC.., 'ay' = ABCBA (aynala)
  function renkDiz(c, mod) {
    const n = c.length;
    return c.map((v, i) => mod === 'ay' ? c[Math.min(i, n - 1 - i)] : c[i % (mod === 'a2' ? 2 : 3)]);
  }
  const hexGecerli = v => /^#?[0-9a-f]{6}$/i.test(v.trim());
  const hexDuz = v => '#' + v.trim().replace('#', '').toLowerCase();

  // Takım bazında ana/ikinci/desen rengi geçersiz kılmaları
  function takimFormasi(kod, takim) {
    const f = formaCoz(kod);
    if (!f) return null;
    const r = takim === 'kirmizi' ? ayar.renklerK : ayar.renklerM;
    const hex = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : '';
    const ok = r && r.kod === kod;       // başka forma seçilince eski renkler geçersiz
    if (ok) f.renkler = f.renkler.map((c, i) => hex(r.c && r.c[i]) || c);
    f.desenRenk = (ok && hex(r.desen)) || f.renkler[1] || f.yazi;
    return f;
  }

  // Kullanıcının oluşturduğu desen: şekil + açı + boyut + aralık
  function ozelDesenCiz(ctx, W, f, p) {
    if (!p) return;
    ctx.fillStyle = ctx.strokeStyle = f.desenRenk || f.renkler[1] || f.yazi;
    const a = Math.max(W / 14, W * p.ara / 100), k = W * p.boy / 100, h = k / 2, n = Math.ceil(1.5 * W / a);
    ctx.lineJoin = 'miter'; ctx.lineWidth = Math.max(1, k);
    ctx.save(); ctx.rotate(p.aci * Math.PI / 180);
    const yol = (pts, kapali) => { orj.beginPath.call(ctx); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); if (kapali) ctx.closePath(); };
    if (p.sekil === 'kafes') for (let i = -n; i <= n; i++) { orj.fillRect.call(ctx, i * a - k / 8, -2 * W, k / 4, 4 * W); orj.fillRect.call(ctx, -2 * W, i * a - k / 8, 4 * W, k / 4); }
    else if (p.sekil === 'cizgi') for (let i = -n; i <= n; i++) orj.fillRect.call(ctx, i * a - h, -2 * W, k, 4 * W);
    else if (p.sekil === 'dalga' || p.sekil === 'zikzak') {
      ctx.lineWidth = Math.max(1, k / 2);
      for (let j = -n; j <= n; j++) {
        orj.beginPath.call(ctx);
        for (let x = -1.5 * W, i = 0; x <= 1.5 * W; x += a / 3, i++) {
          const y = j * a + (p.sekil === 'dalga' ? Math.sin(x / a * 3) * a / 3 : (i & 1 ? a / 4 : -a / 4));
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    } else for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = i * a + (p.kay && (j & 1) ? a / 2 : 0), y = j * a;
      if (p.sekil === 'kare') orj.fillRect.call(ctx, x - h, y - h, k, k);
      else if (p.sekil === 'nokta') { orj.beginPath.call(ctx); ctx.arc(x, y, h, 0, 7); ctx.fill(); }
      else if (p.sekil === 'halka') { ctx.lineWidth = Math.max(1, k / 4); orj.beginPath.call(ctx); ctx.arc(x, y, h, 0, 7); ctx.stroke(); }
      else if (p.sekil === 'elmas') { yol([[x, y - h], [x + h, y], [x, y + h], [x - h, y]], 1); ctx.fill(); }
      else if (p.sekil === 'ucgen') { yol([[x, y - h], [x + h, y + h], [x - h, y + h]], 1); ctx.fill(); }
      else if (p.sekil === 'arti') { orj.fillRect.call(ctx, x - h, y - k / 6, k, k / 3); orj.fillRect.call(ctx, x - k / 6, y - h, k / 3, k); }
      else if (p.sekil === 'kalp') { orj.beginPath.call(ctx); ctx.moveTo(x, y + h * .9); ctx.bezierCurveTo(x + h * 1.4, y - h * .1, x + h * .6, y - h * 1.1, x, y - h * .35); ctx.bezierCurveTo(x - h * .6, y - h * 1.1, x - h * 1.4, y - h * .1, x, y + h * .9); ctx.fill(); }
      else if (p.sekil === 'altigen') { yol([0, 1, 2, 3, 4, 5].map(t => [x + Math.cos(t * Math.PI / 3) * h, y + Math.sin(t * Math.PI / 3) * h]), 1); ctx.fill(); }
      else if (p.sekil === 'carpi') { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); orj.fillRect.call(ctx, -h, -k / 6, k, k / 3); orj.fillRect.call(ctx, -k / 6, -h, k / 3, k); ctx.restore(); }
      else if (p.sekil === 'chevron') { ctx.lineWidth = Math.max(1, k / 3); ctx.lineCap = 'butt'; yol([[x - h, y - h], [x + h * .3, y], [x - h, y + h]]); ctx.stroke(); }
      else if (p.sekil === 'yarim') { orj.beginPath.call(ctx); ctx.arc(x, y, h, 0, Math.PI); ctx.fill(); }
      else if (p.sekil === 'hedef') { ctx.lineWidth = Math.max(1, k / 5); orj.beginPath.call(ctx); ctx.arc(x, y, h, 0, 7); ctx.stroke(); orj.beginPath.call(ctx); ctx.arc(x, y, h / 3, 0, 7); ctx.fill(); }
      else if (p.sekil === 'simsek') { yol([[x + h * .2, y - h], [x - h * .6, y + h * .1], [x - h * .05, y + h * .1], [x - h * .2, y + h], [x + h * .6, y - h * .1], [x + h * .05, y - h * .1]], 1); ctx.fill(); }
      else if (p.sekil === 'yildiz') { const pts = []; for (let t = 0; t < 10; t++) { const q = t * Math.PI / 5 - Math.PI / 2, u = t & 1 ? h * .45 : h; pts.push([x + Math.cos(q) * u, y + Math.sin(q) * u]); } yol(pts, 1); ctx.fill(); }
    }
    ctx.restore();
  }

  // Şeritlerin üstüne desen: 2. renk (yoksa yazı rengi) ile
  function desenCiz(ctx, W, f, desen) {
    if (!desen || desen === 'yok') return;
    if (desen[0] === 'o' && /^o\d+$/.test(desen)) return ozelDesenCiz(ctx, W, f, ayar.ozelDesen[+desen.slice(1)]);
    const c2 = f.desenRenk || f.renkler[1] || f.yazi, s = W / 4;
    ctx.fillStyle = ctx.strokeStyle = c2; ctx.lineWidth = W / 9; ctx.lineJoin = 'miter';
    const yol = pts => { orj.beginPath.call(ctx); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); };
    if (desen === 'kareli') { for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) if (((i + j) & 1) === 0) orj.fillRect.call(ctx, i * s, j * s, s, s); }
    else if (desen === 'nokta') { for (let x = -W; x < W; x += s) for (let y = -W; y < W; y += s) { orj.beginPath.call(ctx); ctx.arc(x + s / 2, y + s / 2, s / 4, 0, 7); ctx.fill(); } }
    else if (desen === 'zikzak') for (const y0 of [-W / 4, W / 4]) { const p = []; for (let x = -W, i = 0; x <= W; x += s / 1.5, i++) p.push([x, y0 + (i & 1 ? s / 2 : -s / 2)]); yol(p); }
    else if (desen === 'v') { ctx.lineWidth = W / 6; yol([[-W, -W / 2], [0, W / 6], [W, -W / 2]]); }
    else if (desen === 'bant') orj.fillRect.call(ctx, -W, -W / 8, 2 * W, W / 4);
    else if (desen === 'capraz') { ctx.lineWidth = W / 5; yol([[-W, -W], [W, W]]); }
    else if (desen === 'halka') { ctx.lineWidth = W / 8; orj.beginPath.call(ctx); ctx.arc(0, 0, W * 0.4, 0, 7); ctx.stroke(); }
    else if (desen === 'ince') {
      ctx.lineWidth = Math.max(1, W / 24);
      for (let x = -W; x <= W; x += W / 5) {
        orj.beginPath.call(ctx); ctx.moveTo(x, -W); ctx.lineTo(x, W); ctx.stroke();
      }
    }
    else if (desen === 'yatay') {
      ctx.lineWidth = Math.max(1, W / 7);
      for (let y = -W; y <= W; y += W / 2.5) {
        orj.beginPath.call(ctx); ctx.moveTo(-W, y); ctx.lineTo(W, y); ctx.stroke();
      }
    }
    else if (desen === 'blok') {
      const b = W / 3;
      for (let x = -W; x < W; x += b * 2) {
        for (let y = -W; y < W; y += b * 2) {
          orj.fillRect.call(ctx, x, y, b, b);
          orj.fillRect.call(ctx, x + b, y + b, b, b);
        }
      }
    }
    else if (desen === 'baklava') {
      ctx.lineWidth = Math.max(1, W / 16);
      for (let x = -W; x <= W; x += W / 2) {
        for (let y = -W; y <= W; y += W / 2) {
          orj.beginPath.call(ctx);
          ctx.moveTo(x, y - W / 4); ctx.lineTo(x + W / 4, y);
          ctx.lineTo(x, y + W / 4); ctx.lineTo(x - W / 4, y);
          ctx.closePath(); ctx.stroke();
        }
      }
    }
    else if (desen === 'dalga') {
      ctx.lineWidth = Math.max(1, W / 14);
      for (let y = -W; y <= W; y += W / 2.5) {
        orj.beginPath.call(ctx);
        for (let x = -W, i = 0; x <= W; x += W / 12, i++) {
          const yy = y + Math.sin(i * Math.PI / 3) * W / 10;
          if (i === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
    }
    else if (desen === 'yildirim') {
      ctx.lineWidth = Math.max(1, W / 12);
      for (let x = -W; x <= W; x += W / 2) {
        yol([[x - W / 8, -W], [x + W / 8, -W / 4], [x - W / 10, -W / 4], [x + W / 8, W], [x - W / 4, W / 5], [x, W / 5]]);
      }
    }
    else if (desen === 'ciftcapraz') {
      ctx.lineWidth = Math.max(1, W / 12);
      for (let x = -2 * W; x <= 2 * W; x += W / 2) {
        orj.beginPath.call(ctx); ctx.moveTo(x, -W); ctx.lineTo(x + 2 * W, W); ctx.stroke();
        orj.beginPath.call(ctx); ctx.moveTo(x, W); ctx.lineTo(x + 2 * W, -W); ctx.stroke();
      }
    }
    else if (desen === 'petek') {
      ctx.lineWidth = Math.max(1, W / 24);
      const r = W / 5, h = r * Math.sqrt(3);
      for (let x = -W; x <= W; x += r * 1.5) for (let y = -W; y <= W; y += h) {
        const cy = y + ((Math.round(x / (r * 1.5)) & 1) ? h / 2 : 0);
        orj.beginPath.call(ctx);
        for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; const px = x + r * Math.cos(a), py = cy + r * Math.sin(a); if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
        ctx.closePath(); ctx.stroke();
      }
    }
    else if (desen === 'kamuflaj') {
      for (let x = -W; x < W; x += W / 2) for (let y = -W; y < W; y += W / 2) {
        const n = (Math.abs(Math.floor(x / (W / 2)) * 7 + Math.floor(y / (W / 2)) * 13) % 4);
        if (n === 0 || n === 2) { ctx.save(); ctx.translate(x + W / 4, y + W / 4); ctx.rotate((n - 1) * .35); orj.fillRect.call(ctx, -W / 5, -W / 12, W / 2.5, W / 4); ctx.restore(); }
      }
    }
    else if (desen === 'dama') {
      const b = W / 4;
      for (let x = -W; x < W; x += b) for (let y = -W; y < W; y += b) if (((Math.round(x / b) + Math.round(y / b)) & 1) === 0) orj.fillRect.call(ctx, x, y, b, b);
    }
    else if (desen === 'merdiven') {
      ctx.lineWidth = Math.max(1, W / 15);
      for (let y = -W; y < W; y += W / 2) yol([[-W, y], [-W / 2, y], [-W / 2, y + W / 4], [0, y + W / 4], [0, y + W / 2], [W / 2, y + W / 2], [W / 2, y + W * .75], [W, y + W * .75]]);
    }
    else if (desen === 'piksel') {
      const b = W / 5;
      for (let x = -W; x < W; x += b) for (let y = -W; y < W; y += b) if ((Math.abs(Math.floor(x / b) * 3 + Math.floor(y / b) * 5) % 5) < 2) orj.fillRect.call(ctx, x, y, b * .8, b * .8);
    }
    else if (desen === 'ucgen') {
      ctx.lineWidth = Math.max(1, W / 18);
      for (let x = -W; x <= W; x += W / 2) for (let y = -W; y <= W; y += W / 2) {
        orj.beginPath.call(ctx); ctx.moveTo(x, y - W / 5); ctx.lineTo(x + W / 5, y + W / 5); ctx.lineTo(x - W / 5, y + W / 5); ctx.closePath(); ctx.stroke();
      }
    }
    else if (desen === 'rozet') {
      ctx.lineWidth = Math.max(1, W / 16);
      for (let x = -W; x <= W; x += W / 2) for (let y = -W; y <= W; y += W / 2) {
        orj.beginPath.call(ctx); ctx.arc(x, y, W / 7, 0, 7); ctx.stroke();
        orj.beginPath.call(ctx); ctx.arc(x, y, W / 16, 0, 7); ctx.fill();
      }
    }
  }

  function seritCiz(ctx, W, forma, desen) {
    ctx.save();
    ctx.translate(W / 2, W / 2);
    ctx.rotate(forma.aci * Math.PI / 180);
    const d = W / forma.renkler.length;
    let x = -W / 2;
    forma.renkler.forEach((rk, i) => {
      ctx.fillStyle = rk;
      // ilk ve son şerit kenara kadar uzansın (döndürünce köşeler boş kalmasın)
      const bas = i === 0 ? -W : x, son = i === forma.renkler.length - 1 ? W : x + d + 1;
      orj.fillRect.call(ctx, bas, -W, son - bas, 2 * W);
      x += d;
    });
    desenCiz(ctx, W, forma, desen);
    ctx.restore();
  }

  // Stats penceresi için takım forması (şerit + açı + desen) hazır resim olarak: takimNo 0 = Red, 1 = Blue
  window.__kicFormaResim = takimNo => {
    if (!ayar.aktif) return null;
    let takim = takimNo ? 'mavi' : 'kirmizi';
    if (ayar.ters !== !!window.__kicTers) takim = takimNo ? 'kirmizi' : 'mavi';
    const f = takimFormasi(takim === 'kirmizi' ? ayar.kirmizi : ayar.mavi, takim);
    if (!f) return null;
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; cv.kicYok = true;
    const ctx = cv.getContext('2d'), onceki = boyaniyor;
    boyaniyor = true;
    try { seritCiz(ctx, 128, f, takim === 'kirmizi' ? ayar.desenK : ayar.desenM); } finally { boyaniyor = onceki; }
    return { resim: cv, yazi: f.yazi };
  };

  // HaxColors gibi önizleme: yuvarlak oyuncu, şeritler, siyah kenar, ortada 7
  function onizlemeCiz(cv, kod, desen, takim) {
    const W = cv.width, ctx = cv.getContext('2d'), f = takim ? takimFormasi(kod, takim) : formaCoz(kod);
    boyaniyor = true;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, W);
    if (f) {
      ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); ctx.save(); ctx.clip();
      seritCiz(ctx, W, f, desen);
      ctx.restore();
      ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
      ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.fillStyle = f.yazi; ctx.font = `bold ${Math.round(W * 0.45)}px Arial`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      orj.fillText.call(ctx, '7', W / 2, W / 2 + 1);
    }
    ctx.restore();
    boyaniyor = false;
  }

  // Avatar yazılarını seçilen opaklık ve boyutla çizer (renk verilmezse oyunun kendi rengi)
  function avatarYaz(ctx, k, renk) {
    ctx.save(); ctx.globalAlpha = avOpak;
    for (const y of k.yazilar) {
      ctx.setTransform(y.t);
      ctx.font = fontOlcek(y.font); ctx.textAlign = y.align; ctx.textBaseline = y.base; ctx.lineWidth = y.lw * avBoyut;
      const yr = renk || y.renk;
      if (y.tur === 'fill') { ctx.fillStyle = yr; orj.fillText.apply(ctx, y.args); }
      else { ctx.strokeStyle = yr; orj.strokeText.apply(ctx, y.args); }
    }
    ctx.restore();
  }

  function boya(c, k) {
    k.surum = (k.surum || 0) + 1;     // desenler yenilensin
    const foto = k.isim && fotoResmi(k.isim);
    if (foto) {                         // bu oyuncuya fotoğraf seçilmiş: avatar yerine fotoğraf
      const ctx = c.getContext('2d'), W = c.width;
      boyaniyor = true;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, c.height);
      const s = Math.min(foto.width, foto.height);
      orj.drawImage.call(ctx, foto, (foto.width - s) / 2, (foto.height - s) / 2, s, s, 0, 0, W, c.height);
      ctx.restore();
      boyaniyor = false;
      return;
    }
    const takim = takimBul(k.anahtar);
    if (!ayar.aktif || !takim) {        // kapalıysa orijinal formaya dön
      if (!numaraGizli && avatarDegisik() && k.yazisiz && k.yazilar.length) {      // orijinal forma + ayarlanmış avatar yazısı
        const ctx = c.getContext('2d');
        boyaniyor = true; ctx.save();
        ctx.putImageData(k.yazisiz, 0, 0);
        avatarYaz(ctx, k, null);
        ctx.restore(); boyaniyor = false;
        return;
      }
      const hali = (numaraGizli && k.yazisiz) || k.orijinal;
      if (hali) c.getContext('2d').putImageData(hali, 0, 0);
      return;
    }
    const forma = takimFormasi(takim === 'kirmizi' ? ayar.kirmizi : ayar.mavi, takim);
    if (!forma) return;
    const ctx = c.getContext('2d');
    const W = c.width;
    boyaniyor = true;
    ctx.save();
    // Haxball gibi: ortadan döndür, renkleri yan yana şerit olarak çiz
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    seritCiz(ctx, W, forma, takim === 'kirmizi' ? ayar.desenK : ayar.desenM);
    if (!numaraGizli) avatarYaz(ctx, k, forma.yazi);
    ctx.restore();
    boyaniyor = false;
  }

  function hepsiniBoya() {
    for (const c of kitCanvaslari) { const k = kitler.get(c); if (k && k.anahtar) boya(c, k); }
    skorBoya(true);
  }

  // Oyunun kendi yazıcı sınıfının (state.ha(w) için gereken) küçük bir eşi
  function YaziciOlustur(J) {
    const enc = new TextEncoder();
    return class {
      constructor() { this.s = new DataView(new ArrayBuffer(8192)); this.Ua = false; this.a = 0; }
      uc(n) { if (this.s.byteLength < n) { let c = this.s.byteLength * 2; if (c < n) c = n; const nb = new ArrayBuffer(c); new Uint8Array(nb).set(new Uint8Array(this.s.buffer)); this.s = new DataView(nb); } }
      m(v) { const b = this.a++; this.uc(this.a); this.s.setUint8(b, v); }
      nj(v) { const b = this.a; this.a += 2; this.uc(this.a); this.s.setInt16(b, v, this.Ua); }
      Xb(v) { const b = this.a; this.a += 2; this.uc(this.a); this.s.setUint16(b, v, this.Ua); }
      R(v) { const b = this.a; this.a += 4; this.uc(this.a); this.s.setInt32(b, v, this.Ua); }
      tb(v) { const b = this.a; this.a += 4; this.uc(this.a); this.s.setUint32(b, v, this.Ua); }
      mj(v) { const b = this.a; this.a += 4; this.uc(this.a); this.s.setFloat32(b, v, this.Ua); }
      u(v) { const b = this.a; this.a += 8; this.uc(this.a); this.s.setFloat64(b, v, this.Ua); }
      Lb(u8) { const b = this.a; this.a += u8.byteLength; this.uc(this.a); new Uint8Array(this.s.buffer).set(u8, b); }
      Hs(v) { this.Lb(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); }
      Yg(ab) { this.Lb(new Uint8Array(ab)); }
      pb(v) { v >>>= 0; do { let x = v & 127; v >>>= 7; if (v) x |= 128; this.m(x); } while (v); }
      oc(t) { const u = enc.encode(t); this.pb(u.length); this.Lb(u); }
      Eb(t) { if (t == null) this.pb(0); else { const u = enc.encode(t); this.pb(u.length + 1); this.Lb(u); } }
      kn(t) { const u = enc.encode(t); if (u.length > 255) throw new Error('uzun'); this.m(u.length); this.Lb(u); }
      Zg(o) { this.oc(JSON.stringify(o)); }
      oj(t) { this.Lb(enc.encode(t)); }
      Vg() { return this.s.buffer.slice(0, this.a); }
      Wb() { return new Uint8Array(this.s.buffer, 0, this.a); }
      Qd() { return new DataView(this.s.buffer, 0, this.a); }
      ts() { return new J(this.Qd(), this.Ua); }
    };
  }

  function replayHizlandir(r) {
    if (typeof r.A !== 'function' || typeof r.Qr !== 'function' || typeof r.Ji !== 'function') return;
    // (setter, nesne daha kurulurken çalışır: T ve Sc sonradan oluşur, o yüzden ilk kullanımda hazırlanır)
    let J = null, Yazici = null;
    const hazir = () => {
      if (Yazici) return true;
      if (!r.T || typeof r.T.ha !== 'function' || typeof r.T.na !== 'function' || !r.Sc || !r.Sc.constructor) return false;
      J = r.Sc.constructor; Yazici = YaziciOlustur(J); return true;
    };
    const A0 = r.A, Ji0 = r.Ji;
    const kareler = [];                                  // { Ub, Y, vg, pos, ug, buf }  Y'ye göre artan
    let sonY = -1, calisiyor = true, hata = 0;
    const kaydet = () => {
      if (!calisiyor || !hazir() || r.Y < sonY + 110) return;
      try {
        const w = new Yazici(); r.T.ha(w);
        kareler.push({ Ub: r.Ub, Y: r.Y, vg: r.vg, pos: r.Sc.a, ug: r.ug, buf: w.Vg() });
        sonY = r.Y;
      } catch (e) { if (++hata > 3) calisiyor = false; }
    };
    const geriYukle = t => {
      if (!hazir()) return false;
      for (let i = kareler.length - 1; i >= 0; i--) {
        const k = kareler[i];
        if (k.Ub > t) continue;
        try {
          r.T.na(new J(new DataView(k.buf), false));
          r.Y = k.Y; r.vg = k.vg; r.Sc.a = k.pos; r.ug = k.ug; r.Ub = k.Ub;
          return true;
        } catch (e) { calisiyor = false; return false; }
      }
      return false;
    };
    // oyunun A() içindeki ilerletme döngüsünün aynısı
    const ilerle = () => {
      const b = r.Ub * r.Ec, a = b | 0; r.Nk = b - a;
      while (r.Y < a) {
        while (r.ug != null && r.vg == r.Y) { const o = r.ug; o.apply(r.T); if (r.hc != null) r.hc(o); r.dm(); }
        r.Y++; r.T.A(1);
      }
    };
    Object.defineProperty(r, 'Qr', { configurable: true, writable: true, value: function (t) {
      if (!(t >= 0)) return;                                  // çubuğun solundan (negatif süre) gelen istek yok sayılır: replay baştan başlamasın
      this.Pd = t;
      if (t < this.Ub && !(calisiyor && geriYukle(t))) Ji0.call(this);
    } });
    // Replay'deki duraklatmalar (P): olay akışı okunur, hiçbir şey uygulanmaz; sonra okuma konumu geri konur
    const pauseTara = () => {
      if (!r.Sc || typeof r.dm !== 'function') return;
      const poz = r.Sc.a, ug = r.ug, vg = r.vg; let n = 0;
      const adaylar = [];                                   // boolean 'Pf' alanlı tüm olaylar (küçültülmüş isimler başka olaylarla çakışabilir: admin verme, takım kilidi...)
      // Admin olmayanın P isteği de recde durur ama oyunu durdurmaz. Olaylar oyun durumunun bir kopyasına uygulanır,
      // kopyayı gerçekten değiştirmeyen istek sayılmaz (kopya olduğu için ekrana/sohbete bir şey yansımaz)
      let klon = null;
      const dokum = () => { const w = new Yazici(); klon.ha(w); return w.Wb().join(); };
      try {
        if (hazir()) { const w = new Yazici(); r.T.ha(w); klon = new r.T.constructor(); klon.na(new J(new DataView(w.Vg()), false)); }
      } catch (e) { klon = null; console.error('[Iced Client] pause kopyası:', e); }
      try {
        while (r.ug != null && n++ < 500000) {
          const o = r.ug;
          const aday = typeof o.Pf === 'boolean' ? { o, t: r.vg, etkili: true, imza: (o.constructor && o.constructor.name || '?') + '|' + Object.keys(o).sort().join(',') } : null;
          if (aday) adaylar.push(aday);
          if (klon) {
            try { const once = aday && dokum(); o.apply(klon); if (aday) aday.etkili = dokum() !== once; } catch (e) {}
          }
          r.dm();
        }
      } finally { r.Sc.a = poz; r.ug = ug; r.vg = vg; }
      // Duraklatma olayında sadece gönderen + boolean vardır; admin değişimi gibi olaylarda ayrıca hedef oyuncu alanı olur -> en az alanlı imzalar alınır
      const say = {}; for (const a of adaylar) say[a.imza] = (say[a.imza] || 0) + 1;
      const alanSay = i => i.split('|')[1].split(',').length;
      const enAz = adaylar.length ? Math.min(...adaylar.map(a => alanSay(a.imza))) : 0;
      const secilen = adaylar.filter(a => alanSay(a.imza) === enAz);
      try { if (window.__kicPauseLog) console.log('[Iced Client] pause adayları', say, 'seçilen alan sayısı', enAz); } catch (e) {}
      const liste = []; let bas = -1;
      for (const a of secilen) { if (!a.etkili) continue; if (a.o.Pf) { if (bas < 0) bas = a.t; } else if (bas >= 0) { liste.push([bas, a.t]); bas = -1; } }
      if (bas >= 0) liste.push([bas, r.Bf]);
      r.kicPause = liste; r.kicPauseSay = say;
    };
    Object.defineProperty(r, 'A', { configurable: true, writable: true, value: function () {
      if (!this.kicTara) { this.kicTara = 1; try { pauseTara(); } catch (e) { console.error('[Iced Client] pause tarama:', e); } }
      if (!(this.Pd > 0)) { const s = A0.apply(this, arguments); kaydet(); return s; }
      // çubuktan seçilen yere hemen git (ara kareleri çizmeden), yolda anahtar kareler al
      const hedef = Math.min(this.Pd, this.Bf * this.uh);
      this.hi = window.performance.now();
      for (let i = 0; i < 20000 && this.Ub < hedef; i++) {
        this.Ub = Math.min(hedef, this.Ub + 2000);
        ilerle(); kaydet();
      }
      this.Pd = -1;
    } });
  }

  // ---------- Replay hızları ----------
  // Oyunun hız listesi kodun içinde kapalı; hız değişkeni (replay.Pl) yakalanıp kendi listemizden okunur
  (function () {
    const HIZLAR = [0.1, 0.25, 0.5, 0.75, 1, 2, 3, 5, 10, 25, 50];
    let no = HIZLAR.indexOf(1), durdu = false, bagli = false;
    const yaz = () => { const el = document.querySelector('.replay-controls-view [data-hook="spd"]'); if (el && bagli) el.textContent = HIZLAR[no] + 'x'; };
    Object.defineProperty(Object.prototype, 'Pl', {
      configurable: true, enumerable: false,
      set(v) {
        if (!Array.isArray(this.pl)) { Object.defineProperty(this, 'Pl', { value: v, writable: true, enumerable: true, configurable: true }); return; }
        no = HIZLAR.indexOf(1); durdu = false; bagli = true;                   // yeni replay: 1x
        window.__kicRp = { r: this, hiz1() { no = HIZLAR.indexOf(1); durdu = false; yaz(); } }; try { window.__kicGolHizli && window.__kicGolHizli(); } catch (e) {}   // oda.js gol klibi için
        // Replay'de geri sarma: oyun geri gidince en baştan simüle ediyor (uzun replay'de saniyelerce takılıyor).
        // Oynarken her ~2 sn'de bir oyun durumunun kopyası (anahtar kare) alınır; geri sarınca en yakın kopyadan devam edilir.
        try { replayHizlandir(this); } catch (e) { console.error('[Iced Client] replay hızlandırma:', e); }
        Object.defineProperty(this, 'Pl', {
          configurable: true, enumerable: true,
          get: () => durdu ? 0 : HIZLAR[no],
          set: x => { durdu = x === 0; queueMicrotask(yaz); },                 // oyun sadece durdur / oynat için yazar
        });
      },
    });
    window.addEventListener('click', e => {
      const b = bagli && e.target.closest && e.target.closest('.replay-controls-view [data-hook="spdup"], .replay-controls-view [data-hook="spddn"]');
      if (!b) return;
      e.stopImmediatePropagation(); e.preventDefault();
      no = Math.max(0, Math.min(HIZLAR.length - 1, no + (b.dataset.hook === 'spdup' ? 1 : -1)));
      yaz();
    }, true);
  })();

  // Replay çubuğundaki gol işaretleri de takım formasının rengini alsın (rengine bakarak kırmızı / mavi ayrılır)
  function golIsaretleri() {
    for (const el of document.querySelectorAll('.replay-controls-view .marker:not([data-hr-takim])')) {
      const m = /(\d+)\D+(\d+)\D+(\d+)(?:\D+([\d.]+))?/.exec(getComputedStyle(el).backgroundColor);
      if (m && m[4] !== '0' && Math.abs(m[1] - m[3]) > 60) el.dataset.hrTakim = +m[1] > +m[3] ? 'kirmizi' : 'mavi';
    }
  }

  // ---------- Skor tablosundaki kırmızı / mavi kareler ----------
  // Üst bardaki takım kareleri (.teamicon.red / .teamicon.blue) formanın rengini alsın.
  const ORJ_RENK = { 'rgb(229, 110, 86)': 'kirmizi', 'rgb(86, 137, 229)': 'mavi' };

  function formaGradyan(f) {
    const p = 100 / f.renkler.length;
    const duraklar = f.renkler.map((r, i) => `${r} ${(i * p).toFixed(2)}% ${((i + 1) * p).toFixed(2)}%`).join(',');
    return `linear-gradient(${90 + f.aci}deg,${duraklar})`;
  }

  function elTakim(el) {
    if (el.dataset.hrTakim) return el.dataset.hrTakim;
    const s = String(el.className && (el.className.baseVal ?? el.className));
    if (/\bred\b/i.test(s)) return 'kirmizi';
    if (/\bblue\b/i.test(s)) return 'mavi';
    return null;
  }

  let skorTaramaZamani = 0;
  function skorKareleri() {
    golIsaretleri();
    const els = [...document.querySelectorAll('.teamicon, [data-hr-takim]')];
    if (els.length || Date.now() - skorTaramaZamani < 3000 || !oyunVar()) return els;
    // .teamicon bulunamadıysa: orijinal takım rengindeki küçük kareleri ara
    skorTaramaZamani = Date.now();
    const kok = document.querySelector('.game-state-view') || document.querySelector('.game-view');
    if (!kok) return els;                      // skor çubuğu yoksa (lobi, liste) bütün sayfayı gezme
    for (const el of kok.getElementsByTagName('*')) {
      if (el.closest('#hr-panel, #hr-pencere, #hr-simge')) continue;
      const w = el.offsetWidth, h = el.offsetHeight;
      if (w < 8 || w > 48 || h < 8 || h > 48) continue;
      const t = ORJ_RENK[getComputedStyle(el).backgroundColor];
      if (t) { el.dataset.hrTakim = t; els.push(el); }
    }
    if (!els.length) skorTaramaZamani = Date.now() + 7000;     // bulunamadıysa 10 sn sonra tekrar dene (yer çizimi zorlayan pahalı tarama)
    return els;
  }

  // Replay çubuğundaki gol işaretleri için: koyu renkli (ör. koyu kırmızı) formalar normal tona çıkarılır, siyahtan ayırt edilsin.
  // Gri / siyah / beyaz ve zaten açık renkler olduğu gibi kalır.
  function acikRenk(c) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '').trim()); if (!m) return c;
    const n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < 0.12 || l >= 0.45) return c;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = Math.round((h * 60 + 360) % 360);
    const s = Math.max(d / (1 - Math.abs(2 * l - 1)), 0.65);
    return `hsl(${h},${Math.round(Math.min(s, 1) * 100)}%,52%)`;
  }

  const skorSon = new WeakMap();   // el -> son uygulanan gradyan
  function skorBoya(zorla) {
    if (!document.body) return;
    for (const el of skorKareleri()) {
      let takim = elTakim(el);
      if (!takim) continue;
      const etkinTakim = ayar.ters !== !!window.__kicTers ? (takim === 'kirmizi' ? 'mavi' : 'kirmizi') : takim;
      const f = ayar.aktif ? takimFormasi(etkinTakim === 'kirmizi' ? ayar.kirmizi : ayar.mavi, etkinTakim) : null;
      if (el instanceof HTMLCanvasElement) {
        if (!f) continue;              // canvas ise Haxball kendisi yeniden çizer
        const W = el.width, ctx = el.getContext('2d');
        boyaniyor = true;
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, el.height);
        seritCiz(ctx, Math.max(W, el.height), f);
        ctx.restore();
        boyaniyor = false;
        continue;
      }
      const isaret = !!(f && el.classList && el.classList.contains('marker'));   // replay gol çubuğu
      const g = f ? formaGradyan(isaret ? { ...f, renkler: f.renkler.map(acikRenk) } : f) : null;
      if (!zorla && skorSon.get(el) === g && (!g || el.style.getPropertyValue('background-image'))) continue;
      skorSon.set(el, g);
      if (g) {
        el.style.setProperty('background-image', g, 'important');
        el.style.setProperty('background-color', isaret ? acikRenk(f.renkler[0]) : f.renkler[0], 'important');
      } else {
        el.style.removeProperty('background-image');
        el.style.removeProperty('background-color');
      }
    }
  }
  setInterval(() => skorBoya(false), 500);

  // ---------- Hangi forma hangi takım? ----------
  // Maç başlarken (kickoff) kırmızılar solda, maviler sağda durur.
  // Ekranda bir formanın TÜM oyuncuları diğerininkilerin solundaysa o forma kırmızıya oy alır.
  const oylar = new Map();          // anahtar -> skor (+ = kırmızı, - = mavi)
  const atanan = new Map();         // anahtar -> 'kirmizi' | 'mavi'
  const desenKit = new WeakMap();   // CanvasPattern -> kit canvas
  let kare = new Map();             // bu karedeki anahtar -> [x...]

  function takimBul(anahtar) {
    // Varsayılan Haxball renkleri kesindir; konum tahmini sadece özel formalar için
    let t = /e56e56/i.test(anahtar) ? 'kirmizi' : /5689e5/i.test(anahtar) ? 'mavi' : atanan.get(anahtar);
    if (!t) return null;
    if (ayar.ters !== !!window.__kicTers) t = t === 'kirmizi' ? 'mavi' : 'kirmizi';
    return t;
  }

  P.createPattern = function (img) {
    if (kancaKapali) return orj.createPattern.apply(this, arguments);
    const ham = kitler.get(img);
    if (ham && ham.acik && !boyaniyor) kitBitti(img, ham);   // yoksa bir kare orijinal renk görünür
    const p = orj.createPattern.apply(this, arguments);
    if (p && kitler.has(img)) desenKit.set(p, { c: img, tekrar: arguments[1] });
    else if (p && !(img instanceof HTMLCanvasElement)) zeminDesen.add(p);   // çim / buz dokusu resimden gelir
    return p;
  };

  let topOrtada = false;
  function konumKaydet(c, x, y, dunyaX) {
    if (y !== undefined) kareKit.push({ c, x, y });
    const k = kitler.get(c);
    if (!k || !k.anahtar) return;
    if (!kare.has(k.anahtar)) kare.set(k.anahtar, []);
    if (dunyaX !== undefined) kare.get(k.anahtar).push(dunyaX);
  }

  P.fill = function () {
    if (kancaKapali || this.canvas.kicYok) return orj.fill.apply(this, arguments);        // kicYok: istatistik penceresinin tuvalleri, oyun gibi işlenmez (turuncu top boyası vb.)
    const fs = this.fillStyle;
    if (typeof fs === 'object' && fs && this.canvas.isConnected) {
      if (ayar.saha !== 'yok' && zeminDesen.has(fs)) return zeminCiz(this, arguments);
      const d = desenKit.get(fs);
      if (d) {
        const tr = this.getTransform();
        konumKaydet(d.c, tr.e, tr.f, sonArc ? sonArc.x : undefined);
        // Desen eski kopyadan oluşturulmuş olabilir; boyanmış halinden yenisini kullan
        const k = kitler.get(d.c);
        if (k && k.surum && d.surum !== k.surum) {
          d.yeni = orj.createPattern.call(this, d.c, d.tekrar);
          d.surum = k.surum;
          if (d.yeni) desenKit.set(d.yeni, d);
        }
        if (d.yeni) this.fillStyle = d.yeni;
      }
    } else if (typeof fs === 'string' && this.canvas.isConnected) {
      // Düz renkli daire: top ya da direk olabilir
      if (sonArc && !boyaniyor && this.canvas.width > 300) {
        const m = this.getTransform();
        const disk = { x: m.a * sonArc.x + m.c * sonArc.y + m.e, y: m.b * sonArc.x + m.d * sonArc.y + m.f,
                       r: sonArc.r * Math.hypot(m.a, m.b), renk: fs, top: ilkDisk() };
        if (disk.top && Math.abs(sonArc.x) < 0.5 && Math.abs(sonArc.y) < 0.5) topOrtada = true;
        kareDisk.push(disk);
        if (disk.top) {
          const saydam = this.globalAlpha;
          this.globalAlpha = saydam * ayar.efektOpak;
          efektCiz(this, disk);
          alevCiz(this, disk);
          this.globalAlpha = saydam;
          const gorunumVar = ayar.topGorunum !== 'yok' && ayar.gorunumOpak < 1;
          if (gorunumVar) {                       // saydam görünümün altında normal top kalsın
            if (/^#[0-9a-f]{6}$/i.test(ayar.topRenk)) this.fillStyle = ayar.topRenk;
            orj.fill.apply(this, arguments);
            this.fillStyle = fs;
            this.globalAlpha = saydam * ayar.gorunumOpak;
          }
          const cizildi = gorunumCiz(this, disk);
          this.globalAlpha = saydam;
          if (cizildi) { if (gorunumVar) yolKur(this, disk); return; }
          if (/^#[0-9a-f]{6}$/i.test(ayar.topRenk)) {
            this.fillStyle = ayar.topRenk;
            const sonuc = orj.fill.apply(this, arguments);
            this.fillStyle = fs;
            return sonuc;
          }
          return orj.fill.apply(this, arguments);
        }
      }
      // Ekran dışındaki oyuncuları gösteren kırmızı/mavi oklar
      let renk = ayar.aktif ? okRengi(fs) : null;
      // Topun ekran dışı oku: topun rengini seçtiysek ok da o renkte olsun
      if (!renk && !sonArc && top.renk && fs === top.renk && /^#[0-9a-f]{6}$/i.test(ayar.topRenk)) renk = ayar.topRenk;
      if (renk) {
        this.fillStyle = renk;
        const sonuc = orj.fill.apply(this, arguments);
        this.fillStyle = fs;
        return sonuc;
      }
    }
    return orj.fill.apply(this, arguments);
  };

  // Haxball'ın sabit takım renkleri (oklar bunlarla çiziliyor) -> formanın ilk rengi
  let okOnbellek = { anahtar: null };
  function okRengi(fs) {
    const r = fs.toLowerCase();
    let takim = r === '#e56e56' ? 'kirmizi' : r === '#5689e5' ? 'mavi' : null;
    if (!takim) return null;
    if (ayar.ters !== !!window.__kicTers) takim = takim === 'kirmizi' ? 'mavi' : 'kirmizi';
    const kod = takim === 'kirmizi' ? ayar.kirmizi : ayar.mavi;
    if (okOnbellek.anahtar !== kod) okOnbellek = { anahtar: kod, f: formaCoz(kod) };
    return okOnbellek.f ? okOnbellek.f.renkler[0] : null;
  }
  P.drawImage = function (img) {
    if (kancaKapali) return orj.drawImage.apply(this, arguments);
    if (kitler.has(img) && this.canvas.isConnected) {
      const p = hedefMerkez(this, arguments, img);
      konumKaydet(img, this.getTransform().e + (typeof arguments[1] === 'number' ? arguments[1] : 0), p.y);
      kareKit[kareKit.length - 1].x = p.x;
    } else if (this.canvas.isConnected && isimCanvas.has(img)) {
      const p = hedefMerkez(this, arguments, img);
      const ad = isimCanvas.get(img);
      kareIsim.push({ ad, x: p.x, y: p.y });
    }
    return orj.drawImage.apply(this, arguments);
  };

  function kareBitti() {
    if (kancaKapali) { kare = new Map(); kareKit = []; kareIsim = []; requestAnimationFrame(kareBitti); return; }
    if (topOrtada && kare.size === 2) {
      const [[a, ax], [b, bx]] = [...kare];
      if (Math.max(...ax) < 0 && Math.min(...bx) > 0) oyVer(a, b);
      else if (Math.max(...bx) < 0 && Math.min(...ax) > 0) oyVer(b, a);
    }
    topOrtada = false;
    kare = new Map();
    isimEslestir();
    topTakip();
    requestAnimationFrame(kareBitti);
  }

  // ---------- Hangi forma hangi oyuncunun? ----------
  // Her formayı, hemen altına çizilen en yakın isimle eşleştir.
  // Oyuncular üst üste binince isimler karışabiliyor; bu yüzden:
  //  - sadece "net" eşleşmeler sayılır (en yakın aday ikinciden belirgin şekilde yakın olmalı)
  //  - bir formanın ismi ancak üst üste ESLESME_KARE kare aynı çıkarsa değişir
  //  - bir isim aynı anda sadece tek formada olabilir
  const ESLESME_KARE = 25;
  function isimAta(c, k, ad) {
    const eski = k.isim;
    if (eski === ad) return;
    // Bu isim başka bir formadaysa oradan al
    if (ad) for (const c2 of kitCanvaslari) {
      const k2 = kitler.get(c2);
      if (k2 && k2 !== k && k2.isim === ad) { k2.isim = null; if (k2.anahtar) boya(c2, k2); }
    }
    k.isim = ad;
    if (k.anahtar && ((ad && fotolar[ad]) || (eski && fotolar[eski]))) boya(c, k);
  }
  function isimEslestir() {
    for (const is of kareIsim) gorulen.set(is.ad, Date.now());   // her karede çizilen isimler = sahadakiler
    if (kareKit.length && kareIsim.length) {
      const uzak = (kk, is) => {
        const dx = is.x - kk.x, dy = is.y - kk.y;
        return (dy < -5 || dy > 250 || Math.abs(dx) > 150) ? Infinity : dx * dx + dy * dy;
      };
      for (const kk of kareKit) {
        const k = kitler.get(kk.c);
        if (!k || k.kesin) continue;
        // bu forma için en yakın ve ikinci en yakın isim
        let b1 = Infinity, b2 = Infinity, en = null;
        for (const is of kareIsim) {
          const d = uzak(kk, is);
          if (d < b1) { b2 = b1; b1 = d; en = is; } else if (d < b2) b2 = d;
        }
        if (!en) continue;
        // bu isim için de başka bir forma daha yakın mı?
        let rakip = Infinity;
        for (const k2 of kareKit) if (k2.c !== kk.c) rakip = Math.min(rakip, uzak(k2, en));
        const net = b2 > b1 * 3 + 100 && rakip > b1 * 3 + 100;
        gorulen.set(en.ad, Date.now());
        if (!net) continue;
        if (en.ad === k.isim) { k.aday = null; k.adaySayi = 0; continue; }
        if (k.aday === en.ad) k.adaySayi++; else { k.aday = en.ad; k.adaySayi = 1; }
        // İlk eşleşme hızlı olsun, değişiklik için sabırlı ol
        if (k.adaySayi >= (k.isim ? ESLESME_KARE : 5)) { isimAta(kk.c, k, en.ad); k.aday = null; k.adaySayi = 0; }
      }
    }
    kareKit = []; kareIsim = [];
  }

  // ---------- Avatar fotoğrafları ----------
  let fotolar = {};
  try { fotolar = JSON.parse(localStorage.getItem('hx-foto') || '{}'); } catch (e) {}
  const fotoCache = new Map();   // isim -> Image (yüklendiyse)
  function fotoResmi(ad) {
    const url = fotolar[ad];
    if (!url) return null;
    let r = fotoCache.get(ad);
    if (!r || r.url !== url) {
      r = { url, img: new Image(), hazir: false };
      r.img.onload = () => { r.hazir = true; fotoyuGuncelle(ad); };
      r.img.src = url;
      fotoCache.set(ad, r);
    }
    return r.hazir ? r.img : null;
  }
  function fotoyuGuncelle(ad) {
    for (const c of kitCanvaslari) { const k = kitler.get(c); if (k && k.anahtar && k.isim === ad) boya(c, k); }
  }
  function fotoKaydet(ad, url) {
    const yedek = fotolar[ad];
    if (url) fotolar[ad] = url; else delete fotolar[ad];
    try { localStorage.setItem('hx-foto', JSON.stringify(fotolar)); }
    catch (e) { if (yedek) fotolar[ad] = yedek; else delete fotolar[ad]; alert('Fotoğraf kaydedilemedi (yer doldu). Birkaç fotoğrafı silip tekrar dene.'); return; }
    fotoCache.delete(ad);
    fotoyuGuncelle(ad);
    fotoListesiCiz();
  }
  // Seçilen resmi kare kırpıp 128px'e küçült (localStorage'a sığsın)
  function resmiKucult(dosya, bitti) {
    const oku = new FileReader();
    oku.onload = () => {
      const img = new Image();
      img.onload = () => {
        const N = 128, cv = document.createElement('canvas'); cv.width = cv.height = N;
        const s = Math.min(img.width, img.height);
        boyaniyor = true;
        orj.drawImage.call(cv.getContext('2d'), img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, N, N);
        boyaniyor = false;
        bitti(cv.toDataURL('image/jpeg', 0.85));
      };
      img.src = oku.result;
    };
    oku.readAsDataURL(dosya);
  }


  // Saha resmi: oranı koruyup en fazla 1280px'e küçült
  function resimYukle(dosya, bitti) {
    const img = new Image(), url = URL.createObjectURL(dosya);
    img.onload = () => {
      const o = Math.min(1, 1280 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * o); cv.height = Math.round(img.height * o);
      boyaniyor = true;
      orj.drawImage.call(cv.getContext('2d'), img, 0, 0, cv.width, cv.height);
      boyaniyor = false;
      URL.revokeObjectURL(url);
      bitti(cv.toDataURL('image/webp', 0.85));   // webp saydamlığı korur (jpeg siyaha çevirirdi)
    };
    img.src = url;
  }

  // ---------- Top: bulma, renk ve efektler ----------
  // Haxball topu ve direkleri düz renkli daire olarak çizer. Kamera kaydığı için ekranda her şey oynar;
  // kameranın kaymasını (dairelerin ortanca kayması) çıkarınca hâlâ hareket eden daire toptur.
  let sonArc = null;
  const arcHam = { x: 0, y: 0, r: 0 };   // her arc'ta yeni nesne oluşturmamak için
  // Görünmez top (renk -1) boyanmaz, sadece siyah kenarı çizilir: sırayı yine o alır, direk top sanılmasın
  P.stroke = function () {
    if (kancaKapali) return orj.stroke.apply(this, arguments);
    if (sonArc && sonArc.tam && !boyaniyor && this.canvas.isConnected && this.canvas.width > 300 &&
        typeof this.fillStyle === 'string' && this.strokeStyle === '#000000') ilkDisk();
    return orj.stroke.apply(this, arguments);
  };
  P.beginPath = function () { if (kancaKapali) return orj.beginPath.apply(this, arguments); sonArc = null; return orj.beginPath.apply(this, arguments); };
  P.arc = function (x, y, r) {
    if (sahaCizgisi(this) && arguments.length >= 5 && !(arguments[3] === 0 && arguments[4] === 2 * Math.PI)) { sahaKareIsle(); kutuEkle(x + r * Math.cos(arguments[3]), y + r * Math.sin(arguments[3])); kutuEkle(x + r * Math.cos(arguments[4]), y + r * Math.sin(arguments[4])); }
    if (kancaKapali) return orj.arc.apply(this, arguments);
    if (!boyaniyor) { arcHam.x = x; arcHam.y = y; arcHam.r = r; arcHam.tam = arguments[3] === 0 && arguments[4] === 2 * Math.PI; sonArc = arcHam; }
    return orj.arc.apply(this, arguments);
  };

  let kareDisk = [], oncekiDisk = [];
  const top = { x: null, y: null, r: 0, renk: null, vx: 0, vy: 0, kayip: 0 };
  const kamera = { x: 0, y: 0 };
  const ortanca = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

  // Oyun her karede önce oyuncuları, sonra diğer diskleri sırayla çizer; ilk oyuncu olmayan disk toptur.
  // Renk ve boy fark etmez.
  let karedeTopVar = false;
  function ilkDisk() {
    if (karedeTopVar) return false;
    karedeTopVar = true;
    queueMicrotask(() => { karedeTopVar = false; });   // çizim bitince sonraki kare için sıfırlanır
    return true;
  }

  function topTakip() {
    const cur = kareDisk; kareDisk = [];
    // Kamera kayması: her dairenin önceki karedeki en yakın eşine göre kaymasının ortancası
    const dxs = [], dys = [];
    for (const d of cur) {
      let en = null, ed = Infinity;
      for (const o of oncekiDisk) {
        if (Math.abs(o.r - d.r) > 1 || o.renk !== d.renk) continue;
        const dd = (o.x - d.x) ** 2 + (o.y - d.y) ** 2;
        if (dd < ed) { ed = dd; en = o; }
      }
      if (en && ed < 150 * 150) { dxs.push(d.x - en.x); dys.push(d.y - en.y); }
    }
    kamera.x = dxs.length >= 3 ? ortanca(dxs) : 0;
    kamera.y = dys.length >= 3 ? ortanca(dys) : 0;
    for (const pc of parcaciklar) { pc.x += kamera.x; pc.y += kamera.y; }
    for (const iz of topIz) { iz.x += kamera.x; iz.y += kamera.y; }

    const bulunan = cur.find(d => d.top);

    if (bulunan) {
      if (top.x !== null) {
        top.vx = bulunan.x - top.x - kamera.x;
        top.vy = bulunan.y - top.y - kamera.y;
        if (Math.hypot(top.vx, top.vy) > 80) { top.vx = top.vy = 0; topIz.length = 0; }   // santraya ışınlandı
      } else { top.vx = top.vy = 0; }
      const hiz = Math.hypot(top.vx, top.vy) / Math.max(bulunan.r, 1);
      top.donme = ((top.donme || 0) + hiz) % (Math.PI * 2);           // top yuvarlanıyormuş gibi dönsün
      if (Math.hypot(top.vx, top.vy) > 0.5) top.yon = Math.atan2(top.vy, top.vx);
      top.hiz = hiz;
      Object.assign(top, { x: bulunan.x, y: bulunan.y, r: bulunan.r, renk: bulunan.renk, kayip: 0 });
    } else if (top.x !== null && ++top.kayip > 90) {
      top.x = null; topIz.length = 0;
    }

    // Parçacıkları yaşlandır
    for (const pc of parcaciklar) { pc.x += pc.vx; pc.y += pc.vy; pc.vx *= 0.94; pc.vy *= 0.94; pc.yas++; }
    for (let i = parcaciklar.length - 1; i >= 0; i--) if (parcaciklar[i].yas >= parcaciklar[i].omur) parcaciklar.splice(i, 1);
    oncekiDisk = cur;
  }


  // ---------- Efektler ----------
  const parcaciklar = [];
  const topIz = [];        // topun son konumları (neon iz için)
  const EFEKTLER = { yok: 'Yok', ates: '🔥 Ateş', neon: '💠 Neon iz', gokkusagi: '🌈 Gökkuşağı', elektrik: '⚡ Elektrik', gokiz: '🌈 Gökkuşağı iz', yildiz: '✨ Yıldız tozu', duman: '💨 Duman' };
  let renkAcisi = 0;

  function izCiz(ctx, r, ef) {
    const n = topIz.length; if (n < 2) return;
    const K = ayar.izKalin, oz = /^#[0-9a-f]{6}$/i.test(ayar.izRenk) ? ayar.izRenk : null;
    const rgb = oz ? [1, 3, 5].map(i => parseInt(oz.substr(i, 2), 16)).join(',') : '0,230,255';
    const gok = ef === 'gokiz' && !oz;
    ctx.lineJoin = 'round';
    if (ayar.izSekil === 'duz') {            // tek parça şerit, arkası düz
      const a = topIz[0], b = topIz[n - 1], g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      if (gok) for (let i = 0; i <= 4; i++) g.addColorStop(i / 4, `hsla(${(renkAcisi + i * 60) % 360},100%,55%,${0.1 + i * 0.15})`);
      else { g.addColorStop(0, `rgba(${rgb},0.05)`); g.addColorStop(1, `rgba(${rgb},0.7)`); }
      ctx.lineCap = 'butt';
      orj.beginPath.call(ctx); ctx.moveTo(a.x, a.y);
      for (const p of topIz) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = g; ctx.lineWidth = r * 2 * K; ctx.stroke();
      return;
    }
    ctx.lineCap = 'round';
    for (let i = 1; i < n; i++) {
      const t = i / n;
      orj.beginPath.call(ctx); ctx.moveTo(topIz[i - 1].x, topIz[i - 1].y); ctx.lineTo(topIz[i].x, topIz[i].y);
      if (gok) { ctx.strokeStyle = `hsla(${(renkAcisi + i * 16) % 360},100%,55%,${t * 0.7})`; ctx.lineWidth = r * 1.8 * t * K; ctx.stroke(); }
      else {
        ctx.strokeStyle = `rgba(${rgb},${t * 0.18})`; ctx.lineWidth = r * 3 * t * K; ctx.stroke();
        ctx.strokeStyle = `rgba(${oz ? rgb : '150,245,255'},${t * 0.6})`; ctx.lineWidth = r * 1.2 * t * K; ctx.stroke();
      }
    }
  }

  function efektCiz(ctx, d) {
    const ef = ayar.topEfekt;
    if (!EFEKTLER[ef] || ef === 'yok') return;
    const hiz = Math.hypot(top.vx, top.vy) / Math.max(d.r, 1);   // top çapına göre hız (zoomdan bağımsız)
    const r = d.r;
    renkAcisi = (renkAcisi + 6) % 360;

    // Yeni parçacıklar: top ne kadar hızlıysa o kadar çok
    if (ef === 'ates' || ef === 'gokkusagi' || ef === 'elektrik' || ef === 'yildiz' || ef === 'duman') {
      const n = hiz < 0.12 ? (Math.random() < 0.15 ? 1 : 0) : Math.min(5, Math.round(hiz * 4));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, u = Math.random() * r * 0.7;
        parcaciklar.push({
          x: d.x + Math.cos(a) * u - top.vx * Math.random(), y: d.y + Math.sin(a) * u - top.vy * Math.random(),
          vx: -top.vx * 0.08 + (Math.random() - 0.5) * r * 0.08, vy: -top.vy * 0.08 + (Math.random() - 0.5) * r * 0.08,
          b: r * (0.5 + Math.random() * 0.6), yas: 0, omur: 14 + Math.random() * 16, ton: renkAcisi + Math.random() * 40, tur: ef,
        });
      }
      if (parcaciklar.length > 150) parcaciklar.splice(0, parcaciklar.length - 150);
    }
    if (ef === 'neon' || ef === 'gokiz') {
      topIz.push({ x: d.x, y: d.y });
      while (topIz.length > ayar.izUzun) topIz.shift();
    } else topIz.length = 0;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';

    if (ef === 'neon' || ef === 'gokiz') izCiz(ctx, r, ef);

    for (const pc of parcaciklar) {
      const t = pc.yas / pc.omur, b = pc.b * (1 - t * 0.6);
      let renk;
      if (pc.tur === 'ates') {
        // beyaz-sarı -> turuncu -> kırmızı -> sönük
        const g = Math.round(230 * (1 - t) + 40 * t), bl = Math.round(120 * Math.max(0, 1 - t * 3));
        renk = `rgba(255,${g},${bl},${(1 - t) * 0.55})`;
      } else if (pc.tur === 'gokkusagi') renk = `hsla(${pc.ton},100%,60%,${(1 - t) * 0.6})`;
      else renk = `hsla(${200 + Math.random() * 40},100%,${70 + Math.random() * 30}%,${(1 - t) * 0.7})`;
      if (pc.tur === 'yildiz') renk = `rgba(255,${220 + Math.random() * 35},${120 + Math.random() * 135},${(1 - t) * 0.9})`;
      else if (pc.tur === 'duman') renk = `rgba(170,170,170,${(1 - t) * 0.22})`;
      ctx.fillStyle = renk;
      orj.beginPath.call(ctx);
      if (pc.tur === 'yildiz') {
        // dört köşeli yıldız
        const u = b * (0.3 + Math.random() * 0.4);
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4, R = k % 2 ? u * 0.25 : u;
          ctx.lineTo(pc.x + Math.cos(a) * R, pc.y + Math.sin(a) * R);
        }
        orj.fill.call(ctx);
      } else if (pc.tur === 'duman') {
        orj.arc.call(ctx, pc.x, pc.y, pc.b * (0.6 + t), 0, Math.PI * 2);
        orj.fill.call(ctx);
      } else if (pc.tur === 'elektrik') {
        // zikzak kıvılcım
        ctx.strokeStyle = renk; ctx.lineWidth = Math.max(1, r * 0.12);
        ctx.moveTo(pc.x, pc.y);
        for (let k = 0; k < 3; k++) ctx.lineTo(pc.x + (Math.random() - 0.5) * r * 1.4, pc.y + (Math.random() - 0.5) * r * 1.4);
        ctx.stroke();
      } else {
        orj.arc.call(ctx, pc.x, pc.y, Math.max(0.5, b), 0, Math.PI * 2);
        orj.fill.call(ctx);
      }
    }

    // Hızlı topun etrafında parlama
    if ((hiz > 0.3 || ef === 'neon') && ef !== 'duman' && ef !== 'yildiz') {
      const parla = ef === 'ates' ? '255,140,0' : ef === 'neon' ? '0,230,255' : ef === 'elektrik' ? '120,190,255' : null;
      const gr = ctx.createRadialGradient(d.x, d.y, r * 0.8, d.x, d.y, r * 2.4);
      gr.addColorStop(0, parla ? `rgba(${parla},${Math.min(0.5, 0.15 + hiz * 0.2)})` : `hsla(${renkAcisi},100%,60%,0.4)`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      orj.beginPath.call(ctx); orj.arc.call(ctx, d.x, d.y, r * 2.4, 0, Math.PI * 2); orj.fill.call(ctx);
    }
    ctx.restore();
    yolKur(ctx, d);
  }

  // Haxball'ın top yolu bizim çizimlerimizle bozulmasın: yolu yeniden kur (kenar çizgisi için)
  function yolKur(ctx, d) {
    orj.beginPath.call(ctx);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); orj.arc.call(ctx, d.x, d.y, d.r, 0, Math.PI * 2); ctx.restore();
  }

  // ---------- Top görünümleri ----------
  // Hepsi topun gerçek boyutunda çizilir; hangi noktadan vurulduğu yanıltmasın.
  const GORUNUMLER = {
    yok: 'Normal', roket: '🚀 Roket', ozel: '🖼️ Kendi resmim',
    alevtopu: '☄️ Alev topu', mavialev: '🔵 Mavi alev', buztopu: '🧊 Buz topu', plazma: '🔮 Plazma', zehir: '☣️ Zehir', karadelik: '🕳️ Kara delik',
  };
  // [merkez, orta, dış]
  const CANLI_TOP = {
    alevtopu: ['255,250,200', '255,140,0', '210,20,0'], mavialev: ['230,255,255', '0,170,255', '20,30,220'],
    buztopu: ['255,255,255', '160,230,255', '60,140,220'], plazma: ['255,230,255', '220,60,255', '80,0,190'],
    zehir: ['240,255,180', '90,230,20', '0,100,30'], karadelik: ['0,0,0', '20,0,40', '170,80,255'],
  };
  // Topun tamamı hareketli alev/enerji; hızlanınca arkaya kuyruk uzar
  function canliTopCiz(ctx, d, [ic, orta, dis]) {
    const r = d.r, t = performance.now() / 1000, v = Math.hypot(top.vx, top.vy);
    const geri = Math.atan2(-top.vy, -top.vx), uzama = v > 0.3 ? Math.min(2, v / r * 1.4) : 0;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, d.x, d.y);
    orj.beginPath.call(ctx);
    for (let i = 0; i < 40; i++) {
      const a = i / 40 * Math.PI * 2, arka = Math.max(0, Math.cos(a - geri)) ** 3;
      const dil = Math.abs(Math.sin(a * 5 + t * 9)) ** 3 * 0.25 + Math.abs(Math.sin(a * 3 - t * 13)) ** 4 * 0.18;
      const R = r * (1 + dil + arka * uzama * (1 + dil));
      ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * (1.45 + uzama));
    g.addColorStop(0, `rgba(${ic},1)`); g.addColorStop(0.35, `rgba(${orta},1)`);
    g.addColorStop(0.7, `rgba(${dis},0.9)`); g.addColorStop(1, `rgba(${dis},0)`);
    ctx.fillStyle = g; orj.fill.call(ctx);
    // içeride dönen parlamalar
    for (let i = 0; i < 4; i++) {
      const a = t * (2.5 + i) * (i % 2 ? -1 : 1) + i * 1.7, u = r * (0.35 + 0.15 * Math.sin(t * 5 + i));
      orj.beginPath.call(ctx); orj.arc.call(ctx, Math.cos(a) * u, Math.sin(a) * u, r * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${i % 2 ? ic : orta},0.55)`; orj.fill.call(ctx);
    }
    // gerçek top sınırı
    orj.beginPath.call(ctx); orj.arc.call(ctx, 0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = 1; ctx.strokeStyle = `rgba(${ic},0.5)`; orj.stroke.call(ctx);
    ctx.restore();
    orj.beginPath.call(ctx);
  }

  // ---------- Alev halesi: topun konturundan çıkan, topla birlikte giden alev ----------
  // Tek bir dalgalı şekil (iki katman) olarak çizilir: kare başına sadece birkaç çizim, PC'yi yormaz.
  const ALEVLER = {
    yok: 'Kapalı', turuncu: '🔥 Turuncu', kirmizi: '❤️ Kırmızı', mavi: '💙 Mavi', yesil: '💚 Yeşil',
    mor: '💜 Mor', pembe: '🩷 Pembe', altin: '⭐ Altın', beyaz: '🤍 Beyaz', siyah: '🖤 Kara alev', gokkusagi: '🌈 Gökkuşağı',
  };
  // [dış renk, iç renk]
  const ALEV_RENK = {
    turuncu: ['255,80,0', '255,210,60'], kirmizi: ['210,0,20', '255,120,50'], mavi: ['20,80,255', '150,230,255'],
    yesil: ['10,190,40', '200,255,110'], mor: ['130,30,255', '235,170,255'], pembe: ['255,40,150', '255,190,230'],
    altin: ['230,150,0', '255,248,180'], beyaz: ['150,190,255', '255,255,255'], siyah: ['20,0,30', '120,40,160'],
  };
  function alevCiz(ctx, d) {
    const tur = ayar.alev;
    if (!ALEVLER[tur] || tur === 'yok') return;
    let dis, ic;
    const t = performance.now() / 1000;
    if (tur === 'gokkusagi') { const h = (t * 140) % 360; dis = `hsla(${h},100%,50%,`; ic = `hsla(${(h + 50) % 360},100%,75%,`; }
    else { dis = `rgba(${ALEV_RENK[tur][0]},`; ic = `rgba(${ALEV_RENK[tur][1]},`; }
    const r = d.r, v = Math.hypot(top.vx, top.vy), hiz = v / Math.max(r, 1);
    const geri = Math.atan2(-top.vy, -top.vx);              // topun gidişinin tersi: alev oraya savrulur
    const uzama = v > 0.3 ? Math.min(2.4, hiz * 1.6) : 0;
    const N = 44;
    // titreyen alev dilleri + hızlanınca arkaya uzayan kuyruk
    const kontur = (olcek, faz) => {
      orj.beginPath.call(ctx);
      for (let i = 0; i <= N; i++) {
        const a = i / N * Math.PI * 2;
        const dil = Math.pow(Math.abs(Math.sin(a * 4 + t * 7 * faz + faz)), 3) * 0.32
                  + Math.pow(Math.abs(Math.sin(a * 7 - t * 11 + faz * 2)), 4) * 0.22;
        const arka = Math.max(0, Math.cos(a - geri));
        const R = r * (1 + olcek * (0.16 + dil + arka * arka * arka * uzama * (0.8 + dil)));
        const x = d.x + Math.cos(a) * R, y = d.y + Math.sin(a) * R;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
    };
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // dış alev
    kontur(1, 1);
    let g = ctx.createRadialGradient(d.x, d.y, r * 0.9, d.x, d.y, r * (1.7 + uzama));
    g.addColorStop(0, dis + '0.95)'); g.addColorStop(0.55, dis + '0.6)'); g.addColorStop(1, dis + '0)');
    ctx.fillStyle = g; orj.fill.call(ctx);
    // iç parlak alev
    kontur(0.55, 1.7);
    g = ctx.createRadialGradient(d.x, d.y, r * 0.9, d.x, d.y, r * (1.35 + uzama * 0.55));
    g.addColorStop(0, ic + '1)'); g.addColorStop(1, ic + '0)');
    ctx.fillStyle = g; orj.fill.call(ctx);
    ctx.restore();
    yolKur(ctx, d);
  }
  let topFoto = null;
  try { topFoto = localStorage.getItem('hx-top-foto'); } catch (e) {}
  let topFotoImg = null;

  function roketCiz(ctx, d) {
    const r = d.r, hiz = Math.hypot(top.vx, top.vy) / Math.max(r, 1);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, d.x, d.y);
    ctx.rotate(top.yon || 0);
    // alev (arkada, hıza göre uzar)
    const uz = r * (0.5 + Math.min(1.6, hiz * 1.2)) * (0.85 + Math.random() * 0.3);
    orj.beginPath.call(ctx);
    ctx.moveTo(-r * 0.75, -r * 0.3); ctx.lineTo(-r * 0.75 - uz, 0); ctx.lineTo(-r * 0.75, r * 0.3); ctx.closePath();
    ctx.fillStyle = '#ff7a1a'; orj.fill.call(ctx);
    orj.beginPath.call(ctx);
    ctx.moveTo(-r * 0.75, -r * 0.16); ctx.lineTo(-r * 0.75 - uz * 0.55, 0); ctx.lineTo(-r * 0.75, r * 0.16); ctx.closePath();
    ctx.fillStyle = '#ffe36b'; orj.fill.call(ctx);
    // kanatlar
    ctx.fillStyle = '#d63a3a';
    for (const s of [-1, 1]) {
      orj.beginPath.call(ctx);
      ctx.moveTo(-r * 0.2, s * r * 0.35); ctx.lineTo(-r * 0.85, s * r * 0.85); ctx.lineTo(-r * 0.8, s * r * 0.3); ctx.closePath();
      orj.fill.call(ctx);
    }
    // gövde
    orj.beginPath.call(ctx);
    ctx.moveTo(r * 1.0, 0);
    ctx.quadraticCurveTo(r * 0.6, -r * 0.45, -r * 0.8, -r * 0.38);
    ctx.lineTo(-r * 0.8, r * 0.38);
    ctx.quadraticCurveTo(r * 0.6, r * 0.45, r * 1.0, 0);
    ctx.fillStyle = '#f2f2f2'; orj.fill.call(ctx);
    ctx.lineWidth = Math.max(1, r * 0.1); ctx.strokeStyle = '#222'; ctx.stroke();
    // burun
    orj.beginPath.call(ctx);
    ctx.moveTo(r * 1.0, 0); ctx.quadraticCurveTo(r * 0.75, -r * 0.3, r * 0.5, -r * 0.33);
    ctx.lineTo(r * 0.5, r * 0.33); ctx.quadraticCurveTo(r * 0.75, r * 0.3, r * 1.0, 0);
    ctx.fillStyle = '#d63a3a'; orj.fill.call(ctx);
    // pencere
    orj.beginPath.call(ctx); orj.arc.call(ctx, r * 0.1, 0, r * 0.17, 0, Math.PI * 2);
    ctx.fillStyle = '#4aa8ff'; orj.fill.call(ctx); ctx.lineWidth = Math.max(1, r * 0.07); ctx.stroke();
    ctx.restore();
    // topun gerçek sınırı silik bir çember olarak kalsın
    orj.beginPath.call(ctx);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    orj.arc.call(ctx, d.x, d.y, r, 0, Math.PI * 2);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.stroke();
    ctx.restore();
    orj.beginPath.call(ctx);   // Haxball'ın kenar çizgisi roketin etrafına çember çizmesin
  }

  function gorunumCiz(ctx, d) {
    const g = ayar.topGorunum;
    if (!GORUNUMLER[g] || g === 'yok') return false;
    if (CANLI_TOP[g]) { canliTopCiz(ctx, d, CANLI_TOP[g]); return true; }
    if (g === 'roket') { roketCiz(ctx, d); return true; }
    if (g !== 'ozel' || !topFoto) return false;
    if (!topFotoImg || topFotoImg.src !== topFoto) { topFotoImg = new Image(); topFotoImg.src = topFoto; }
    if (!topFotoImg.complete || !topFotoImg.naturalWidth) return false;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, d.x, d.y);
    orj.beginPath.call(ctx); orj.arc.call(ctx, 0, 0, d.r, 0, Math.PI * 2); ctx.clip();
    orj.drawImage.call(ctx, topFotoImg, -d.r, -d.r, d.r * 2, d.r * 2);
    ctx.restore();
    yolKur(ctx, d);            // Haxball kenar çizgisini yine çizsin
    return true;
  }

  // ---------- Saha temaları ----------
  // Hazır saha temaları: göz yormayan, düşük kontrastlı gerçekçi dokular.
  // Karo sahanın dünya koordinatında tekrarlanır (kamerayla kayar, zoomla büyür). Doku sadece sahanın içine serilir:
  // Haxball zemini ayrı çizen haritalarda (çim/buz) doğrudan o zeminin yerine, diğerlerinde çizgilerden bulunan saha kutusunun içine.
  const KARO = 160, KARO_PX = 800;                          // bir karo 160 saha birimi, 5x çözünürlükte çizilir
  const rastgele = tohum => { let a = tohum | 0; return () => { a = a + 0x6D2B79F5 | 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; };
  // karonun kenarından taşan çizimi karşı kenara da yaz: döşeyince dikiş görünmez
  const sar = (x, y, m, f) => {
    const dx = [0], dy = [0];
    if (x > KARO_PX - m) dx.push(-KARO_PX); if (x < m) dx.push(KARO_PX);
    if (y > KARO_PX - m) dy.push(-KARO_PX); if (y < m) dy.push(KARO_PX);
    for (const a of dx) for (const b of dy) f(x + a, y + b);
  };
  // yumuşak lekeler: düz rengin yapay görünmesini kırar
  const lekeler = (c, r, adet, rmin, rmax, aci, koyu, alfa) => {
    for (let i = 0; i < adet; i++) {
      const x = r() * KARO_PX, y = r() * KARO_PX, yr = rmin + r() * (rmax - rmin), al = alfa * (0.4 + r() * 0.6), renk = r() < 0.5 ? aci : koyu;
      sar(x, y, yr, (px, py) => { const g = c.createRadialGradient(px, py, 0, px, py, yr); g.addColorStop(0, `rgba(${renk},${al})`); g.addColorStop(1, `rgba(${renk},0)`); c.fillStyle = g; c.fillRect(px - yr, py - yr, yr * 2, yr * 2); });
    }
  };
  function cimYap(c, r, p) {
    const W = KARO_PX, H = KARO_PX / 2;
    for (let i = 0; i < 2; i++) {                                              // iki biçme şeridi, ortası biraz açık (ışık vuruyormuş gibi)
      const g = c.createLinearGradient(i * H, 0, i * H + H, 0);
      g.addColorStop(0, p.sol[i]); g.addColorStop(0.5, p.orta[i]); g.addColorStop(1, p.sol[i]);
      c.fillStyle = g; c.fillRect(i * H, 0, H, W);
    }
    lekeler(c, r, 70, 60, 150, p.acik, p.koyu, p.leke);
    for (let i = 0; i < 11000; i++) {                                         // çim telleri
      const x = r() * W, y = r() * W, boy = 7 + r() * 11, an = -Math.PI / 2 + (r() - 0.5) * 0.9, a = 0.05 + r() * 0.12;
      const renk = r() < 0.55 ? p.acik : p.koyu;
      sar(x, y, 16, (px, py) => { c.strokeStyle = `rgba(${renk},${a})`; c.lineWidth = 1 + r() * 0.8; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(an) * boy, py + Math.sin(an) * boy); c.stroke(); });
    }
  }
  // Sade koyu temalar: a zemin, b yakın ton desen (karo her yönde tekrar eder)
  const sadeYap = (c, r, a, b, desen) => {
    const W = KARO_PX, d = W / 4;
    c.fillStyle = a; c.fillRect(0, 0, W, W); c.fillStyle = b;
    if (desen === 'yatay') for (let i = 0; i < 4; i += 2) c.fillRect(0, i * d, W, d);
    else if (desen === 'dama') for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { if ((i + j) % 2) c.fillRect(i * d, j * d, d, d); }
    else if (desen === 'ince') for (let i = 0; i < 8; i += 2) c.fillRect(i * d / 2, 0, d / 2, W);
    else if (desen === 'capraz') for (let x = -W; x < W; x += W / 2) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + W / 4, 0); c.lineTo(x + W * 1.25, W); c.lineTo(x + W, W); c.closePath(); c.fill(); }
    else if (desen === 'baklava') for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const x = (i + .5) * W / 2, y = (j + .5) * W / 2, k = W / 4; c.beginPath(); c.moveTo(x, y - k); c.lineTo(x + k, y); c.lineTo(x, y + k); c.lineTo(x - k, y); c.closePath(); c.fill(); }
    else if (desen === 'nokta') for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.beginPath(); c.arc((i + .5 + (j % 2) / 2) * W / 8 % W, (j + .5) * W / 8, W / 60, 0, Math.PI * 2); c.fill(); }
    lekeler(c, r, desen === 'leke' ? 90 : 30, 60, 150, '255,255,255', '0,0,0', desen === 'leke' ? 0.06 : 0.02);
  };
  const SAHA_TEMA = {
    duman: { ad: '🌫️ Duman grisi', ciz(c, r) { sadeYap(c, r, '#25282c', '#33373d', 'nokta'); } },
    arduvaz: { ad: '🔷 Arduvaz mavisi', ciz(c, r) { sadeYap(c, r, '#1f2a38', '#243141', 'yatay'); } },
    petrol: { ad: '🌊 Petrol', ciz(c, r) { sadeYap(c, r, '#17302f', '#1c3938', 'dama'); } },
    zeytin: { ad: '🫒 Zeytin', ciz(c, r) { sadeYap(c, r, '#2c3322', '#333b28', 'ince'); } },
    adacayi: { ad: '🍃 Adaçayı', ciz(c, r) { sadeYap(c, r, '#28392f', '#2f4237', 'capraz'); } },
    murdum: { ad: '🍇 Mürdüm', ciz(c, r) { sadeYap(c, r, '#2c2231', '#36293c', 'baklava'); } },
    kahve: { ad: '🤎 Sütlü kahve', ciz(c, r) { sadeYap(c, r, '#322923', '#3a3029', 'leke'); } },
    cim: { ad: '🌿 Çim (şeritli)', ciz(c, r) {
      cimYap(c, r, { sol: ['#366836', '#3c7240'], orta: ['#3a6e3a', '#417a43'], acik: '150,215,110', koyu: '8,40,16', leke: 0.07 });
    } },
    koyucim: { ad: '🌲 Koyu çim', ciz(c, r) {
      cimYap(c, r, { sol: ['#294a2d', '#2e5333'], orta: ['#2d5031', '#335a38'], acik: '110,180,100', koyu: '4,22,10', leke: 0.07 });
    } },
    parke: { ad: '🪵 Parke (futsal)', ciz(c, r) {
      const renk = [[142, 104, 68], [150, 112, 74], [136, 98, 63], [156, 118, 80], [145, 108, 70]], H = 100, U = 400;     // tahta: 20 x 80 birim
      for (let sat = 0; sat < KARO_PX / H; sat++) {
        const kay = Math.floor(r() * U);
        for (let p = 0; p < 2; p++) {
          const rk = renk[Math.floor(r() * renk.length)], par = (r() - 0.5) * 12, x0 = kay + p * U;
          const damar = [], knot = r() < 0.14 ? { x: 60 + r() * (U - 120), y: 25 + r() * 50, r: 7 + r() * 8 } : null;
          for (let g = 0; g < 16; g++) damar.push({ y: 6 + r() * (H - 12), faz: r() * 6.28, gen: 3 + r() * 5, a: 0.05 + r() * 0.1, kal: 0.8 + r() * 0.8 });
          for (const kx of [-KARO_PX, 0, KARO_PX]) {
            const x = x0 + kx, y = sat * H;
            c.save(); c.beginPath(); c.rect(x, y, U, H); c.clip();
            const g = c.createLinearGradient(0, y, 0, y + H);
            g.addColorStop(0, `rgb(${rk[0] + par + 6},${rk[1] + par + 5},${rk[2] + par + 3})`); g.addColorStop(1, `rgb(${rk[0] + par - 8},${rk[1] + par - 7},${rk[2] + par - 5})`);
            c.fillStyle = g; c.fillRect(x, y, U, H);
            for (const d of damar) {                                              // ahşap damarı
              c.strokeStyle = `rgba(62,36,16,${d.a})`; c.lineWidth = d.kal; c.beginPath();
              for (let t = 0; t <= U; t += 20) { const yy = y + d.y + Math.sin(t / 45 + d.faz) * d.gen; if (t) c.lineTo(x + t, yy); else c.moveTo(x + t, yy); }
              c.stroke();
            }
            if (knot) for (let k = 3; k > 0; k--) { c.strokeStyle = `rgba(60,34,14,${0.1 + k * 0.05})`; c.lineWidth = 1.2; c.beginPath(); c.ellipse(x + knot.x, y + knot.y, knot.r * k / 3 * 1.7, knot.r * k / 3, 0, 0, 6.29); c.stroke(); }
            c.fillStyle = 'rgba(255,238,205,.10)'; c.fillRect(x, y, U, 2);          // üst kenar ışığı
            c.fillStyle = 'rgba(0,0,0,.26)'; c.fillRect(x, y + H - 3, U, 3);         // alt derz
            c.fillStyle = 'rgba(0,0,0,.34)'; c.fillRect(x, y, 3, H);                 // tahta başı derzi
            c.restore();
          }
        }
      }
      lekeler(c, r, 30, 80, 180, '255,225,180', '40,20,5', 0.05);
    } },
    salon: { ad: '🔷 Mavi salon', ciz(c, r) {
      const g = c.createLinearGradient(0, 0, 0, KARO_PX); g.addColorStop(0, '#31537a'); g.addColorStop(1, '#2f5077');
      c.fillStyle = g; c.fillRect(0, 0, KARO_PX, KARO_PX);
      c.fillStyle = 'rgba(255,255,255,.025)'; c.fillRect(KARO_PX / 2, 0, KARO_PX / 2, KARO_PX);
      lekeler(c, r, 36, 90, 200, '150,190,235', '5,20,45', 0.06);                    // cilalı zemin yansıması
      for (let y = 0; y < KARO_PX; y += 100) { c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(0, y, KARO_PX, 2); c.fillStyle = 'rgba(255,255,255,.045)'; c.fillRect(0, y + 2, KARO_PX, 1); }   // sentetik zemin döşemeleri
      for (let i = 0; i < 5000; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.05)'; c.fillRect(r() * KARO_PX, r() * KARO_PX, 2, 2); }
    } },
    gece: { ad: '🌙 Gece', ciz(c, r) {
      c.fillStyle = '#1b262e'; c.fillRect(0, 0, KARO_PX, KARO_PX);
      const h = KARO_PX / 2; c.fillStyle = 'rgba(255,255,255,.018)'; c.fillRect(0, 0, h, h); c.fillRect(h, h, h, h);
      const N = 16;                                                                   // karbon örgü
      for (let i = 0; i < KARO_PX / N; i++) for (let j = 0; j < KARO_PX / N; j++) {
        const x = i * N, y = j * N, yatay = (i + j) % 2 === 0, g = yatay ? c.createLinearGradient(x, y, x, y + N) : c.createLinearGradient(x, y, x + N, y);
        g.addColorStop(0, 'rgba(255,255,255,.045)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.10)');
        c.fillStyle = g; c.fillRect(x, y, N, N);
      }
      lekeler(c, r, 30, 90, 200, '120,170,210', '0,0,0', 0.05);
    } },
  };
  const SAHALAR = { yok: 'Normal', duz: 'Düz renk', ...Object.fromEntries(Object.entries(SAHA_TEMA).map(([k, t]) => [k, t.ad])), resim: '🖼️ Kendi resmim' };
  const sahaKaro = {};
  function sahaDesen(k) {
    if (sahaKaro[k]) return sahaKaro[k];
    const t = SAHA_TEMA[k]; if (!t) return null;
    const cv = document.createElement('canvas'); cv.width = cv.height = KARO_PX;
    const c = cv.getContext('2d');
    const eski = boyaniyor; boyaniyor = true;
    try { t.ciz(c, rastgele(123456789 + k.length * 977)); } finally { boyaniyor = eski; }   // sabit tohum: tema her açılışta aynı görünür
    const p = orj.createPattern.call(c, cv, 'repeat');
    try { p.setTransform(new DOMMatrix().scale(KARO / KARO_PX)); } catch (e) {}
    return sahaKaro[k] = p;
  }
  // Saha kutusu: Haxball haritanın çizgilerini (kalınlık 3) çizerken uç noktalarının kutusu tutulur.
  // Doku, o karedeki ilk çizgiden hemen önce (zemin çizildikten sonra) kutunun içine serilir; sahanın dışına dokunulmaz.
  const moveToOrj = P.moveTo, lineToOrj = P.lineTo;
  let sahaKutu = null, sahaKutuT = 0, yeniKutu = null, yeniBeyaz = null, sahaCtx = null, sahaKareBekle = false, sahaDokuCizildi = false, sahaIcDolu = false;
  const sahaKareBitir = () => {
    sahaKareBekle = false; sahaDokuCizildi = false; sahaIcDolu = false;
    // Doku sadece açık renkli (beyaz) saha çizgilerinin içine serilir; haritanın dışındaki renkli duvar/çizgiler kutuyu büyütmesin
    // önce açık renkli çizgilerin sınırı; sahası koyu çizgili haritalarda bu sadece küçük bir parça çıkar, o zaman tüm çizgilere bakılır
    const acikIc = sahaIciBul(yeniDuz.filter(c => c[4])), tumIc = sahaIciBul(yeniDuz), alan = k => (k.x1 - k.x0) * (k.y1 - k.y0);
    const kutu = (acikIc && (!tumIc || alan(acikIc) >= alan(tumIc) * .5) ? acikIc : tumIc) || (yeniBeyaz && yeniBeyaz.n > 1 ? yeniBeyaz : yeniKutu);
    yeniDuz = [];
    if (kutu && kutu.n > 1) { sahaKutu = kutu; sahaKutuT = performance.now(); }
    yeniKutu = yeniBeyaz = null;
  };
  // Sahanın içi: uzun yatay çizgiler (taç çizgileri) sınırı verir; kale filesi gibi kısa çizgiler sahayı dışarı taşırmaz. Kale içleri ayrı kutu olarak boyanır.
  let yeniDuz = [], kalem = null;                    // bu karede çizilen düz çizgiler [x0, y0, x1, y1, açık renkli mi]
  const sahaIciBul = duz => {
    const yatay = duz.filter(c => Math.abs(c[3] - c[1]) < 1);
    const enUzun = Math.max(0, ...yatay.map(c => Math.abs(c[2] - c[0])));
    const uzun = yatay.filter(c => Math.abs(c[2] - c[0]) >= enUzun * .5);
    if (!uzun.length) return null;
    let x0 = Math.min(...uzun.map(c => Math.min(c[0], c[2]))), x1 = Math.max(...uzun.map(c => Math.max(c[0], c[2])));
    const y0 = Math.min(...uzun.map(c => c[1])), y1 = Math.max(...uzun.map(c => c[1])), en = x1 - x0, boy = y1 - y0;
    if (!(en > 100 && boy > 100)) return null;
    for (const [ax, ay, bx, by] of duz) {             // köşesi yuvarlak sahalarda kale çizgisi taç çizgisinden biraz dışarıda kalır
      if (Math.abs(bx - ax) >= 1 || Math.abs(by - ay) < boy * .15 || Math.min(Math.abs(Math.min(ay, by) - y0), Math.abs(Math.max(ay, by) - y1)) > boy * .12) continue;
        if (Math.min(ay, by) < y0 - 2 || Math.max(ay, by) > y1 + 2) continue;   // taç çizgilerinden taşan çubuk (kale arkası vb.) saha sınırı değildir
      if (ax < x0 && x0 - ax < en * .12) x0 = ax; if (ax > x1 && ax - x1 < en * .12) x1 = ax;
    }
    // Kale çizgisi köşede taç çizgisiyle birleşir: iki yanda da varsa zemin tam orada biter (arkadaki çubuk / fazlalık boyanmaz)
    const kose = duz.filter(([ax, ay, bx, by]) => Math.abs(bx - ax) < 1 && Math.abs(by - ay) >= boy * .15
      && Math.min(ay, by) >= y0 - 4 && Math.max(ay, by) <= y1 + 4
      && (Math.abs(Math.min(ay, by) - y0) <= 4 || Math.abs(Math.max(ay, by) - y1) <= 4)).map(c => c[0]);
    const sol = kose.filter(x => Math.abs(x - x0) < en * .12), sag = kose.filter(x => Math.abs(x - x1) < en * .12);
    if (sol.length && sag.length) { x0 = Math.min(...sol); x1 = Math.max(...sag); }
    return { x0, y0, x1, y1, n: 2 };                   // kale içleri boyanmaz
  };
  const sahaKareIsle = () => { if (!sahaKareBekle) { sahaKareBekle = true; queueMicrotask(sahaKareBitir); } };
  const cizgiAcikMi = c => {
    let r, g, b, m;
    if ((m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c))) { r = parseInt(m[1], 16); g = parseInt(m[2], 16); b = parseInt(m[3], 16); }
    else if ((m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(c))) { r = +m[1]; g = +m[2]; b = +m[3]; }
    else return false;
    return Math.min(r, g, b) >= 170 && Math.max(r, g, b) - Math.min(r, g, b) <= 80;
  };
  const kutuyaEkle = (k, x, y) => {
    if (x < k.x0) k.x0 = x; if (x > k.x1) k.x1 = x; if (y < k.y0) k.y0 = y; if (y > k.y1) k.y1 = y; k.n++;
  };
  const yeniKutuOlustur = () => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, n: 0 });
  const kutuEkle = (x, y) => {
    if (!(isFinite(x) && isFinite(y))) return;
    kutuyaEkle(yeniKutu || (yeniKutu = yeniKutuOlustur()), x, y);
    if (sahaCtx && cizgiAcikMi(sahaCtx.strokeStyle)) kutuyaEkle(yeniBeyaz || (yeniBeyaz = yeniKutuOlustur()), x, y);
  };
  const sahaCizgisi = ctx => {
    const v = (!!SAHA_TEMA[ayar.saha] || (ayar.saha === 'resim' && !!sahaFoto)) && !kancaKapali && !boyaniyor && ctx.lineWidth === 3 && ctx.canvas.isConnected && ctx.canvas.width > 300;
    if (v) sahaCtx = ctx;
    return v;
  };
  // Saha çizgisi rengi: kalınlık 3 olan açık renkli (varsayılan yeşilimsi beyaz) çizgiler seçilen renkle çizilir; kale direkleri gibi renkli çizgilere dokunulmaz
  let cizgiRenk = ''; const cizgiOku = () => { try { const v = localStorage.getItem('kic-cizgi-renk') || ''; cizgiRenk = /^#[0-9a-f]{6}$/i.test(v) ? v : ''; } catch (e) { cizgiRenk = ''; } };
  cizgiOku(); window.addEventListener('kic-cizgi-renk', cizgiOku);
  (function () {
    const strokeAsil = P.stroke;
    P.stroke = function () {
      if (cizgiRenk && !boyaniyor && (this.lineWidth === 3 || Math.abs(this.lineWidth - 3 * (window.kicCizgiK || 1)) < 1e-6) && this.globalAlpha > 0.5 && this.canvas.isConnected && this.canvas.width > 300 && cizgiAcikMi(this.strokeStyle)) {
        const e = this.strokeStyle; this.strokeStyle = cizgiRenk;
        try { return strokeAsil.apply(this, arguments); } finally { this.strokeStyle = e; }
      }
      return strokeAsil.apply(this, arguments);
    };
  })();
  // Resim bir kere karartılıp saklanır; saydam yerleri saydam kalır, altındaki normal saha görünür
  let koyuCv = null, koyuSrc = '';
  function koyuResim(img) {
    if (koyuCv && koyuSrc === img.src) return koyuCv;
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const c = cv.getContext('2d'), eski = boyaniyor; boyaniyor = true;
    orj.drawImage.call(c, img, 0, 0);
    c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(0,0,0,0.35)'; orj.fillRect.call(c, 0, 0, cv.width, cv.height);
    boyaniyor = eski; koyuSrc = img.src;
    return koyuCv = cv;
  }
  function sahaDokuCiz(ctx) {
    if (ayar.saha === 'resim') {                       // kendi resmin: saha çizgilerinin içine tam oturur
      const img = sahaResmi(), k = sahaKutu; if (!img || !k) return;
      orj.drawImage.call(ctx, koyuResim(img), k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0); return;
    }
    const p = sahaDesen(ayar.saha); if (!p || !sahaKutu) return;
    const e = ctx.fillStyle; ctx.fillStyle = p;
    for (const k of [sahaKutu]) orj.fillRect.call(ctx, k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0);   // fillRect çizilmekte olan yolu bozmaz
    ctx.fillStyle = e;
  }
  P.moveTo = function (x, y) {
    if (sahaCizgisi(this)) {
      sahaKareIsle();
      if (!sahaDokuCizildi && !sahaIcDolu && sahaKutu && performance.now() - sahaKutuT < 1500) { sahaDokuCizildi = true; sahaDokuCiz(this); }
      kutuEkle(x, y); kalem = [x, y];
    }
    return moveToOrj.apply(this, arguments);
  };
  P.lineTo = function (x, y) {
    if (sahaCizgisi(this)) {
      kutuEkle(x, y);
      if (kalem && yeniDuz.length < 3000) yeniDuz.push([kalem[0], kalem[1], x, y, cizgiAcikMi(this.strokeStyle)]);
      kalem = [x, y];
    }
    return lineToOrj.apply(this, arguments);
  };

  const zeminDesen = new WeakSet();
  let sahaFoto = null, sahaFotoImg = null;
  try { sahaFoto = localStorage.getItem('hx-saha-foto'); } catch (e) {}

  // renge beyaz (+) ya da siyah (-) karıştır
  function ton(hex, o) {
    const n = parseInt(hex.slice(1), 16), h = o > 0 ? 255 : 0;
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (h - v) * Math.abs(o)).toString(16).padStart(2, '0')).join('');
  }
  const sahaAnaRenk = () => /^#[0-9a-f]{6}$/i.test(ayar.sahaRenk) ? ayar.sahaRenk : '#3f6b35';

  function sahaResmi() {
    if (ayar.saha !== 'resim' || !sahaFoto) return null;
    if (!sahaFotoImg || sahaFotoImg.src !== sahaFoto) { sahaFotoImg = new Image(); sahaFotoImg.src = sahaFoto; }
    return sahaFotoImg.complete && sahaFotoImg.naturalWidth ? sahaFotoImg : null;
  }
  // Resmi ekranı kaplayacak şekilde çiz, top seçilsin diye biraz karart
  function resimDose(ctx, img) {
    const W = ctx.canvas.width, H = ctx.canvas.height, o = Math.max(W / img.width, H / img.height);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    orj.drawImage.call(ctx, img, (W - img.width * o) / 2, (H - img.height * o) / 2, img.width * o, img.height * o);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; orj.fillRect.call(ctx, 0, 0, W, H);
    ctx.restore();
  }

  function tumEkranMi(ctx, x, y, w, h) {
    const c = ctx.canvas, f = ctx.fillStyle;
    if (!c.isConnected || c.width <= 300 || typeof f !== 'string' || f[0] !== '#') return false;
    const m = ctx.getTransform(), a = m.transformPoint({ x, y }), b = m.transformPoint({ x: x + w, y: y + h });
    return Math.min(a.x, b.x) <= 1 && Math.min(a.y, b.y) <= 1 && Math.max(a.x, b.x) >= c.width - 1 && Math.max(a.y, b.y) >= c.height - 1;
  }
  function disZeminCiz(ctx, args) {
    if (SAHA_TEMA[ayar.saha]) {                        // hazır temalar: dışı yalnızca arkaplan rengi seçildiyse boyanır
      if (ayar.temaArkaAcik === false || !/^#[0-9a-f]{6}$/i.test(ayar.temaArka || '')) return orj.fillRect.apply(ctx, args);
      const onceki = ctx.fillStyle; ctx.fillStyle = ton(ayar.temaArka, -0.25); orj.fillRect.apply(ctx, args); ctx.fillStyle = onceki; return;
    }
    if (ayar.saha === 'resim' && !ayar.resimDuz) return orj.fillRect.apply(ctx, args);   // sahanın dışı boyanmaz
    const eski = ctx.fillStyle;
    ctx.fillStyle = ton(sahaAnaRenk(), -0.25);
    orj.fillRect.apply(ctx, args);
    ctx.fillStyle = eski;
  }

  // Sahanın içi: Haxball'ın çim/buz dokusu yerine seçilen tema
  function zeminCiz(ctx, args) {
    const eski = ctx.fillStyle;
    if (SAHA_TEMA[ayar.saha]) {
      const p = sahaDesen(ayar.saha);
      if (p) { sahaIcDolu = true; sahaKareIsle(); ctx.fillStyle = p; orj.fill.apply(ctx, args); ctx.fillStyle = eski; return; }
    }
    if (ayar.saha === 'resim' && !ayar.resimDuz) return orj.fill.apply(ctx, args);       // resim çizgiler çizilirken üstüne serilir
    ctx.fillStyle = sahaAnaRenk();
    orj.fill.apply(ctx, args);
    ctx.fillStyle = eski;
  }
  // ---------- Avatar penceresi (şablonlar gibi kartlar) ----------
  let avPencere = null, fotoListeImza = '', fotoHedef = null;
  function avatarPencereKur() {
    if (avPencere) return;
    avPencere = document.createElement('div');
    avPencere.id = 'hr-avatar';
    avPencere.innerHTML = `
      <style>${CSS2.split('#hr-pencere').join('#hr-avatar')}
        #hr-avatar .kart .foto{width:72px;height:72px;border-radius:50%;object-fit:cover;border:2px solid #000;box-sizing:border-box}
        #hr-avatar .kart .bos{background:#2d3a40;display:flex;align-items:center;justify-content:center;font:bold 28px Arial;color:#8a9aa3}
        #hr-avatar .kart .canli{position:absolute;top:8px;left:8px;width:8px;height:8px;border-radius:50%;background:#4cd64c}
        #hr-avatar .bilgi{color:#888;font-size:12px;margin:-4px 0 10px}
      </style>
      <div class="ic">
        <h3>Avatar fotoğrafları <button id="hr-av-kapat">✕ Kapat</button></h3>
        <div class="bilgi">Yeşil noktalılar şu an sahada. Fotoğraflar isme göre kaydedilir, o oyuncu her maçta ve replay'de fotoğrafıyla görünür.</div>
        <div class="ekle">
          <input type="text" id="hr-av-ad" placeholder="Listede olmayan bir oyuncu için adını yaz" style="flex:1;font-family:inherit" data-enter="hr-av-ekle">
          <button id="hr-av-ekle">+ Fotoğraf seç</button>
        </div>
        <input type="text" id="hr-av-ara" placeholder="Ara..." style="margin-bottom:10px;font-family:inherit">
        <div id="hr-liste"></div>
        <input type="file" id="hr-av-dosya" accept="image/*" style="display:none">
      </div>`;
    document.body.appendChild(avPencere);
    odakKoru(avPencere);
    const q = s => avPencere.querySelector(s);
    const dosyaSec = ad => { fotoHedef = ad; q('#hr-av-dosya').value = ''; q('#hr-av-dosya').click(); };
    q('#hr-av-kapat').onclick = () => { avPencere.style.display = 'none'; };
    avPencere.addEventListener('mousedown', e => { if (e.target === avPencere) avPencere.style.display = 'none'; });
    q('#hr-av-ara').oninput = () => fotoListesiCiz();
    q('#hr-av-ekle').onclick = () => {
      const ad = q('#hr-av-ad').value.trim();
      if (!ad) { q('#hr-av-ad').style.borderColor = '#c13535'; q('#hr-av-ad').focus(); return; }
      q('#hr-av-ad').style.borderColor = '';
      dosyaSec(ad);
    };
    q('#hr-av-dosya').onchange = e => {
      const f = e.target.files[0];
      if (f && fotoHedef !== null) {
        const ad = fotoHedef;
        resmiKucult(f, url => { fotoKaydet(ad, url); q('#hr-av-ad').value = ''; });
      }
    };
    q('#hr-liste').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.foto !== undefined) dosyaSec(b.dataset.foto);
      else if (b.dataset.fotosil !== undefined) fotoKaydet(b.dataset.fotosil, null);
    };
  }

  function sahadakiler() {
    const simdi = Date.now(), s = new Set();
    for (const [ad, t] of gorulen) if (simdi - t < 15000) s.add(ad);
    return s;
  }

  function fotoListesiCiz(zorla = true) {
    if (panel) panel.querySelector('#hr-av-sayi').textContent = Object.keys(fotolar).length;
    if (!avPencere) return;
    const liste = avPencere.querySelector('#hr-liste');
    const ara = avPencere.querySelector('#hr-av-ara').value.trim().toLocaleLowerCase('tr');
    const canli = sahadakiler();
    const adlar = [...new Set([...canli, ...Object.keys(fotolar)])]
      .filter(ad => !ara || ad.toLocaleLowerCase('tr').includes(ara))
      .sort((a, b) => (canli.has(b) - canli.has(a)) || a.localeCompare(b, 'tr'));
    const imza = ara + '#' + adlar.map(a => a + (fotolar[a] ? '*' : '') + (canli.has(a) ? '+' : '')).join('|');
    if (!zorla && imza === fotoListeImza) return;
    fotoListeImza = imza;
    if (!adlar.length) {
      liste.innerHTML = `<div style="color:#777;padding:20px">${ara ? 'Bulunamadı' : 'Maç ya da replay oynarken sahadaki oyuncular burada görünür'}</div>`;
      return;
    }
    liste.innerHTML = adlar.map(ad => {
      const a = kacir(ad), f = fotolar[ad];
      return `
      <div class="kart">
        ${canli.has(ad) ? '<span class="canli" title="Sahada"></span>' : ''}
        ${f ? `<button class="sil" data-fotosil="${a}" title="Fotoğrafı kaldır">✕</button>` : ''}
        ${f ? `<img class="foto" src="${f}">` : `<div class="foto bos">${kacir([...ad.replace(/[^\p{L}\p{N}]/gu, '')][0] || '?')}</div>`}
        <b title="${a}">${a}</b>
        <div class="iki"><button data-foto="${a}">${f ? 'Değiştir' : 'Fotoğraf seç'}</button></div>
      </div>`;
    }).join('');
  }
  setInterval(() => { if (avPencere && avPencere.style.display === 'block') fotoListesiCiz(false); }, 1000);
  requestAnimationFrame(kareBitti);

  function oyVer(sol, sag) {
    if (window.__kicTers) [sol, sag] = [sag, sol];   // görüntü aynalıyken kırmızı sağda görünür
    oylar.set(sol, (oylar.get(sol) || 0) + 1);
    oylar.set(sag, (oylar.get(sag) || 0) - 1);
    let degisti = false;
    for (const [an, s] of oylar) {
      const yeni = s >= 10 ? 'kirmizi' : s <= -10 ? 'mavi' : null;
      if (yeni && atanan.get(an) !== yeni) { atanan.set(an, yeni); degisti = true; }
      oylar.set(an, Math.max(-40, Math.min(40, s)));
    }
    if (degisti) { hepsiniBoya(); durumYaz(); }
  }

  // ---------- Panel (sağ üstte, ses butonunun yanında) ----------
  let panel = null, simge = null;
  const kacir = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function durumYaz() {}          // ("Tespit edilen forma" yazısı kaldırıldı)

  const CSS = `
    #hr-panel{position:fixed;top:42px;left:8px;z-index:99999;width:300px;max-height:calc(100vh - 50px);overflow:auto;
      background:#1a2125;color:#fff;font:13px "Open Sans",Arial,sans-serif;padding:10px;border-radius:5px;
      box-shadow:0 2px 10px rgba(0,0,0,.6);display:none}
    #hr-panel button{background:var(--kic-b,#244967);color:#fff;border:0;border-radius:4px;padding:5px 10px;
      font:bold 12px "Open Sans",Arial,sans-serif;cursor:pointer}
    #hr-panel button:hover{background:var(--kic-h,#2f5f87)}
    #hr-panel button.kir{background:#a33a3a}#hr-panel button.kir:hover{background:#c24848}
    #hr-panel button.sil{background:transparent;color:#888;padding:2px 6px}#hr-panel button.sil:hover{color:#e55}
    #hr-panel h3{margin:0 0 8px;padding-bottom:4px;font-size:15px;border-bottom:2px solid #c13535}
    #hr-panel summary{cursor:pointer;font-weight:bold;background:var(--kic-b,#244967);border-radius:4px;padding:6px 8px;margin-top:6px;user-select:none}
    #hr-panel details[open]>summary{margin-bottom:8px;background:var(--kic-b,#244967)}
    #hr-panel h4{margin:14px 0 6px;font-size:13px;color:#ccc}
    #hr-panel input[type=text]{width:100%;box-sizing:border-box;background:rgba(0,0,0,.3);color:#fff;
      border:1px solid rgba(255,255,255,.14);border-radius:4px;padding:5px;font:12px monospace;margin-top:3px}
    #hr-panel label.t{display:flex;align-items:center;gap:6px;margin-top:8px;color:#ccc}
    #hr-panel .sat{display:flex;gap:6px;margin-top:8px}#hr-panel .sat button{flex:1}
    #hr-panel input[type=checkbox]{appearance:none;width:15px;height:15px;border-radius:3px;background:rgba(0,0,0,.3);
      border:1px solid rgba(255,255,255,.14);vertical-align:-3px;margin:0 4px 0 0;cursor:pointer}
    #hr-panel input[type=checkbox]:checked{background:var(--kic-b,#244967);border-color:var(--kic-h,#2f5f87);
      background-image:linear-gradient(45deg,transparent 45%,#fff 45%,#fff 55%,transparent 55%)}
    #hr-panel .sablon{display:flex;align-items:center;gap:8px;background:rgba(0,0,0,.3);border-radius:4px;padding:6px;margin-top:5px}
    #hr-panel .sablon .ad{flex:1;min-width:0}
    #hr-panel .sablon .ad b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #hr-panel .sablon .ad small{display:block;color:#777;font:10px monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #hr-panel .sablon button{padding:4px 7px}
    #hr-panel canvas{flex:none}
    #hr-panel select{background:rgba(0,0,0,.3);color:#fff;border:1px solid rgba(255,255,255,.14);border-radius:4px;padding:4px;font:12px "Open Sans",Arial,sans-serif}
    #hr-simge svg{width:16px;height:16px;vertical-align:middle;fill:#fff}`;

  // Oyuna klavye odağını geri ver (yoksa tıklayınca hareket edemiyorsun)
  function oyunaOdaklan() {
    const a = document.activeElement;
    if (a && a !== document.body && a.blur) a.blur();
    const gv = document.querySelector('.game-view') || document.querySelector('[tabindex]');
    if (gv && gv.focus) gv.focus({ preventScroll: true });
  }
  // Yazı kutuları hariç, bizim butonlara basınca odak oyundan gitmesin
  function odakKoru(el) {
    el.addEventListener('mousedown', e => {
      if (!e.target.closest('input[type=text], input[type=number], select, input[type=color], input[type=range]')) e.preventDefault();
    });
    el.addEventListener('click', e => {
      if (e.target.closest('button, summary, input[type=checkbox]')) setTimeout(oyunaOdaklan, 0);
    });
    el.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { kapatHepsi(); oyunaOdaklan(); }
      else if (e.key === 'Enter' && e.target.matches('input[type=text]')) {
        const b = e.target.dataset.enter && document.getElementById(e.target.dataset.enter);
        if (b) b.click(); else oyunaOdaklan();
      }
    });
    ['keyup', 'keypress'].forEach(t => el.addEventListener(t, e => e.stopPropagation()));
  }

  let pencere = null;
  function kapatHepsi() {
    if (panel) panel.style.display = 'none';
    if (pencere) pencere.style.display = 'none';
    if (avPencere) avPencere.style.display = 'none';
    if (desenGaleri) desenGaleri.style.display = 'none';
  }

  function sablonlariCiz() {
    if (panel) panel.querySelector('#hr-sayi').textContent = ayar.sablonlar.length;
    if (!pencere) return;
    const liste = pencere.querySelector('#hr-liste');
    const ara = pencere.querySelector('#hr-ara').value.trim().toLowerCase();
    const gosterilen = ayar.sablonlar.map((sb, i) => [sb, i]).filter(([sb]) => !ara || sb.ad.toLowerCase().includes(ara));
    if (!gosterilen.length) {
      liste.innerHTML = `<div style="color:#777;padding:20px">${ayar.sablonlar.length ? 'Bulunamadı' : 'Henüz forma yok, yukarıdan ekle'}</div>`;
      return;
    }
    liste.innerHTML = gosterilen.map(([sb, i]) => `
      <div class="kart">
        <button class="sil" data-sil="${i}" title="Sil">✕</button>
        <canvas width="72" height="72" data-i="${i}"></canvas>
        <b title="${kacir(sb.ad)}">${kacir(sb.ad)}</b>
        <small title="${kacir(sb.kod)}">${kacir(sb.kod)}</small>
        <div class="iki"><button class="kir" data-red="${i}">Red</button><button data-blue="${i}">Blue</button></div>
      </div>`).join('');
    liste.querySelectorAll('canvas').forEach(cv => onizlemeCiz(cv, ayar.sablonlar[cv.dataset.i].kod));
  }

  const CSS2 = `
    #hr-pencere{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);display:none}
    #hr-pencere .ic{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(900px,92vw);height:min(620px,88vh);
      background:#1a2125;color:#fff;border-radius:6px;padding:14px;box-sizing:border-box;display:flex;flex-direction:column;
      font:13px "Open Sans",Arial,sans-serif;box-shadow:0 4px 20px rgba(0,0,0,.6)}
    #hr-pencere h3{margin:0 0 10px;padding-bottom:5px;font-size:17px;border-bottom:2px solid #c13535;display:flex;justify-content:space-between;align-items:center}
    #hr-pencere button{background:var(--kic-b,#244967);color:#fff;border:0;border-radius:4px;padding:5px 10px;font:bold 12px "Open Sans",Arial,sans-serif;cursor:pointer}
    #hr-pencere button:hover{background:var(--kic-h,#2f5f87)}
    #hr-pencere button.kir{background:#a33a3a}#hr-pencere button.kir:hover{background:#c24848}
    #hr-pencere input[type=text]{background:#111518;color:#fff;border:1px solid #2d3a40;border-radius:4px;padding:6px;font:12px monospace;box-sizing:border-box}
    #hr-pencere .ekle{display:flex;gap:8px;align-items:center;margin-bottom:10px}
    #hr-pencere #hr-liste{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;align-content:start}
    #hr-pencere .kart{position:relative;background:#111518;border-radius:5px;padding:10px 8px 8px;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0}
    #hr-pencere .kart b,#hr-pencere .kart small{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #hr-pencere .kart small{color:#777;font:10px monospace}
    #hr-pencere .kart .iki{display:flex;gap:5px;width:100%;margin-top:3px}#hr-pencere .kart .iki button{flex:1}
    #hr-pencere .kart button.sil{position:absolute;top:3px;right:3px;background:transparent;color:#777;padding:2px 6px}
    #hr-pencere .kart button.sil:hover{color:#e55;background:transparent}
    #hr-fo{margin-bottom:10px;background:linear-gradient(180deg,#151c20,#111518);border:1px solid #26333a;border-radius:8px;padding:10px 12px}
    #hr-fo summary{cursor:pointer;font-weight:bold;font-size:13px;list-style:none;display:flex;align-items:center;gap:6px}
    #hr-fo summary::-webkit-details-marker{display:none}
    #hr-fo summary::after{content:'▾';margin-left:auto;color:#7d8c94}
    #hr-fo[open] summary::after{content:'▴'}
    #hr-fo .fo-g{display:flex;gap:18px;align-items:center;margin-top:10px;flex-wrap:wrap}
    #hr-fo .fo-on{width:96px;height:96px;flex:none;filter:drop-shadow(0 3px 8px #0008)}
    #hr-fo .fo-s{flex:1;min-width:250px;display:flex;flex-direction:column;gap:11px}
    #hr-fo .fo-r{display:flex;align-items:center;gap:10px}
    #hr-fo .fo-r>span.e{width:78px;flex:none;font-size:11px;color:#8fa0a9;text-transform:uppercase;letter-spacing:.5px}
    #hr-fo .seg{display:flex;background:#0c1013;border-radius:6px;padding:2px}
    #hr-fo .seg button{background:transparent;color:#9ab;padding:5px 13px;border-radius:5px;font-size:12px}
    #hr-fo .seg button.on{background:var(--kic-a,#2c6a9c);color:#fff}
    #hr-fo .sw{position:relative;width:34px;height:34px;border-radius:8px;border:2px solid #3a4850;overflow:hidden;cursor:pointer;flex:none;transition:transform .1s,border-color .1s}
    #hr-fo .swc{display:flex;flex-direction:column;align-items:center;gap:3px}
    #hr-fo .hx{width:62px;background:#0c1013;color:#cfd8dc;border:1px solid #2d3a40;border-radius:4px;padding:2px 0;font:10px monospace;text-align:center;box-sizing:border-box}
    #hr-fo .sw:hover{transform:translateY(-2px);border-color:#8fb4d0}
    #hr-fo .sw input{position:absolute;inset:-8px;width:60px;height:60px;border:0;padding:0;cursor:pointer;background:none}
    #hr-fo input[type=range]{flex:1;accent-color:#3a86c8}
    #hr-fo input[type=number]{width:54px;background:#0c1013;color:#fff;border:1px solid #2d3a40;border-radius:5px;padding:4px 6px;font:12px monospace;text-align:center}
    #hr-fo .ac{background:#0c1013;color:#9ab;padding:4px 8px;font-size:11px}
    #hr-fo .fo-kod{font:11px monospace;color:#6f8089;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`;

  function pencereKur() {
    if (pencere) return;
    pencere = document.createElement('div');
    pencere.id = 'hr-pencere';
    pencere.innerHTML = `
      <style>${CSS2}</style>
      <div class="ic">
        <h3>Formalar <button id="hr-kapat">✕ Kapat</button></h3>
        <div class="ekle">
          <canvas width="40" height="40" id="hr-yeni-on"></canvas>
          <input type="text" id="hr-yeni-ad" placeholder="Forma adı" style="width:160px;font-family:inherit" data-enter="hr-ekle">
          <input type="text" id="hr-yeni-kod" placeholder="/colors red 60 FFFFFF 0080FF 004080" style="flex:1" data-enter="hr-ekle">
          <button id="hr-ekle">+ Ekle</button>
        </div>
        <details id="hr-fo">
          <summary>🛠️ Forma oluşturucu</summary>
          <div class="fo-g">
            <canvas class="fo-on" width="96" height="96" id="hr-fo-on"></canvas>
            <div class="fo-s">
              <div class="fo-r"><span class="e">Renk sayısı</span><div class="seg" id="hr-fo-n">${[1,2,3,4,5].map(n => `<button data-n="${n}">${n}</button>`).join('')}</div></div>
              <div class="fo-r"><span class="e">Şeritler</span>${['#e56e56','#ffffff','#222222','#ffd400','#1e4fd8'].map(c => `<div class="swc"><label class="sw"><input type="color" class="hr-fo-c" value="${c}"></label><input type="text" class="hx" maxlength="7" spellcheck="false" title="Renk kodunu yapıştır"></div>`).join('')}</div>
              <div class="fo-r"><span class="e">Hızlı</span><button class="ac" data-m="a2">A B A B A</button><button class="ac" data-m="a3">A B C A B</button><button class="ac" data-m="ay">A B C B A</button></div>
              <div class="fo-r"><span class="e">Yazı rengi</span><div class="swc" style="flex-direction:row;gap:8px"><label class="sw"><input type="color" id="hr-fo-y" value="#ffffff"></label><input type="text" class="hx" maxlength="7" spellcheck="false"></div></div>
              <div class="fo-r"><span class="e">Açı</span><input type="range" id="hr-fo-aci" min="0" max="180" value="0"><input type="number" id="hr-fo-aci2" min="0" max="360" value="0"><span style="color:#8fa0a9">°</span>
                ${[0,45,90,135].map(a => `<button class="ac" data-a="${a}">${a}°</button>`).join('')}</div>
              <div class="fo-kod" id="hr-fo-kod"></div>
            </div>
          </div>
        </details>
        <input type="text" id="hr-ara" placeholder="Ara..." style="margin-bottom:10px;font-family:inherit">
        <div id="hr-liste"></div>
      </div>`;
    document.body.appendChild(pencere);
    odakKoru(pencere);
    const q = s => pencere.querySelector(s);
    const yeniOn = () => {
      onizlemeCiz(q('#hr-yeni-on'), q('#hr-yeni-kod').value);
      q('#hr-yeni-kod').style.borderColor = formaCoz(q('#hr-yeni-kod').value) || !q('#hr-yeni-kod').value ? '#2d3a40' : '#c13535';
    };
    q('#hr-yeni-kod').oninput = yeniOn;
    let foN = 2, foBekle = 0;
    const foKod = () => {
      const h = v => v.slice(1).toUpperCase();
      const c = [...pencere.querySelectorAll('.hr-fo-c')].slice(0, foN).map(i => h(i.value));
      pencere.querySelectorAll('.hr-fo-c').forEach((i, k) => i.closest('.swc').style.display = k < foN ? '' : 'none');
      pencere.querySelectorAll('#hr-fo-n button').forEach(b => b.classList.toggle('on', +b.dataset.n === foN));
      return `/colors red ${q('#hr-fo-aci2').value || 0} ${h(q('#hr-fo-y').value)} ${c.join(' ')}`;
    };
    const foSw = () => pencere.querySelectorAll('#hr-fo .swc').forEach(w => {
      const c = w.querySelector('input[type=color]'), t = w.querySelector('.hx');
      w.querySelector('.sw').style.background = c.value;
      if (document.activeElement !== t) t.value = c.value;
    });
    let foDokundu = false;
    const foOn = () => {
      cancelAnimationFrame(foBekle);
      foBekle = requestAnimationFrame(() => {
        const kod = foKod(); foSw();
        q('#hr-fo-kod').textContent = kod;
        onizlemeCiz(q('#hr-fo-on'), kod);
        if (foDokundu) { q('#hr-yeni-kod').value = kod; yeniOn(); }   // kod kutusu canlı güncellenir
      });
    };
    const foDeg = () => { foDokundu = true; foOn(); };
    pencere.querySelectorAll('#hr-fo input[type=color]').forEach(e => e.oninput = foDeg);
    pencere.querySelectorAll('#hr-fo .hx').forEach(t => t.oninput = () => {
      if (!hexGecerli(t.value)) return;
      t.closest('.swc').querySelector('input[type=color]').value = hexDuz(t.value); foDeg();
    });
    pencere.querySelectorAll('#hr-fo [data-m]').forEach(b => b.onclick = () => {
      const ins = [...pencere.querySelectorAll('.hr-fo-c')].slice(0, foN);
      renkDiz(ins.map(i => i.value), b.dataset.m).forEach((v, i) => ins[i].value = v);
      foDeg();
    });
    q('#hr-fo-n').onclick = e => { const b = e.target.closest('button'); if (b) { foN = +b.dataset.n; foDeg(); } };
    q('#hr-fo-aci').oninput = () => { q('#hr-fo-aci2').value = q('#hr-fo-aci').value; foDeg(); };
    q('#hr-fo-aci2').oninput = () => { q('#hr-fo-aci').value = Math.min(180, +q('#hr-fo-aci2').value || 0); foDeg(); };
    pencere.querySelectorAll('#hr-fo [data-a]').forEach(b => b.onclick = () => { q('#hr-fo-aci2').value = q('#hr-fo-aci').value = b.dataset.a; foDeg(); });
    foOn();
    q('#hr-ara').oninput = sablonlariCiz;
    q('#hr-kapat').onclick = () => { pencere.style.display = 'none'; };
    // Karanlık alana tıklayınca kapansın
    pencere.addEventListener('mousedown', e => { if (e.target === pencere) pencere.style.display = 'none'; });
    q('#hr-ekle').onclick = () => {
      const kod = q('#hr-yeni-kod').value.trim();
      if (!formaCoz(kod)) { q('#hr-yeni-kod').style.borderColor = '#c13535'; return; }
      ayar.sablonlar.push({ ad: q('#hr-yeni-ad').value.trim() || `Forma ${ayar.sablonlar.length + 1}`, kod });
      kaydet();
      q('#hr-yeni-ad').value = q('#hr-yeni-kod').value = '';
      yeniOn(); sablonlariCiz();
    };
    q('#hr-liste').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.red) { ayar.kirmizi = ayar.sablonlar[b.dataset.red].kod; formaUygulandi(); }
      else if (b.dataset.blue) { ayar.mavi = ayar.sablonlar[b.dataset.blue].kod; formaUygulandi(); }
      else if (b.dataset.sil) { ayar.sablonlar.splice(+b.dataset.sil, 1); kaydet(); sablonlariCiz(); }
    };
    yeniOn();
  }

  function formaUygulandi() {
    kaydet(); hepsiniBoya();
    if (panel) { panel.querySelector('#hr-k').value = ayar.kirmizi; panel.querySelector('#hr-m').value = ayar.mavi; panelOnizle(); }
  }

  function panelOnizle() {
    const q = s => panel.querySelector(s);
    onizlemeCiz(q('#hr-ok'), q('#hr-k').value, ayar.desenK, 'kirmizi');
    onizlemeCiz(q('#hr-om'), q('#hr-m').value, ayar.desenM, 'mavi');
    ['#hr-k', '#hr-m'].forEach(i => {
      q(i).style.borderColor = formaCoz(q(i).value) || !q(i).value ? '#2d3a40' : '#c13535';
    });
  }


  // ---------- Desen galerisi: desenleri önizleyerek seç ----------
  let desenGaleri = null;
  let desenGaleriTakim = 'k', desenGaleriListeCiz = null;
  let renkImza = '';
  function desenRenkKontrolleriniGuncelle() {
    if (!desenGaleri) return;
    const takim = desenGaleriTakim === 'k' ? 'kirmizi' : 'mavi';
    const kod = takim === 'kirmizi' ? ayar.kirmizi : ayar.mavi;
    const f = takimFormasi(kod, takim);
    if (!f) return;
    const imza = takim + '|' + kod;
    if (imza === renkImza) return;       // sadece forma/takım değişince yeniden kur (renk seçici kapanmasın)
    renkImza = imza;
    const ad = ['Ana renk', 'İkinci renk', 'Üçüncü renk'];
    const kutu = desenGaleri.querySelector('#hr-dg-renkler');
    kutu.style.gridTemplateColumns = `repeat(${f.renkler.length + 1},minmax(0,1fr))`;
    const ad2 = ['Ana renk', 'İkinci renk', 'Üçüncü renk', 'Dördüncü renk', 'Beşinci renk'];
    kutu.innerHTML = f.renkler.map((c, i) => `<label class="dg-renk">${f.renkler.length > 1 ? ad2[i] : 'Forma rengi'}<input type="color" data-i="${i}" value="${c}"><input type="text" class="hx" maxlength="7" spellcheck="false" value="${c}"></label>`).join('')
      + `<label class="dg-renk">Desen rengi<input type="color" data-i="d" value="${f.desenRenk}"><input type="text" class="hx" maxlength="7" spellcheck="false" value="${f.desenRenk}"></label>`
      + (f.renkler.length > 2 ? `<div class="dg-hizli"><span>Hızlı:</span><button data-m="a2">A B A B A</button><button data-m="a3">A B C A B</button><button data-m="ay">A B C B A</button></div>` : '');
    const ayarla = (lbl, v) => { lbl.querySelector('input[type=color]').value = v; lbl.querySelector('.hx').value = v; desenRengiDegisti(lbl.querySelector('input[type=color]').dataset.i, v); };
    kutu.querySelectorAll('.dg-renk').forEach(l => {
      const c = l.querySelector('input[type=color]'), t = l.querySelector('.hx');
      c.oninput = () => { t.value = c.value; desenRengiDegisti(c.dataset.i, c.value); };
      t.oninput = () => { if (hexGecerli(t.value)) { c.value = hexDuz(t.value); desenRengiDegisti(c.dataset.i, c.value); } };
    });
    kutu.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const ls = [...kutu.querySelectorAll('.dg-renk')].slice(0, f.renkler.length);
      renkDiz(ls.map(l => l.querySelector('input[type=color]').value), b.dataset.m).forEach((v, i) => ayarla(ls[i], v));
    });
  }
  // Renkleri değişmiş formayı yeniden HaxColors koduna çevirir: "/colors red 60 FFFFFF 0080FF 004080"
  function formaKoduUret(f, takim) {
    const h = c => String(c).replace('#', '').toUpperCase();
    return `/colors ${takim === 'kirmizi' ? 'red' : 'blue'} ${f.aci} ${h(f.yazi)} ${f.renkler.map(h).join(' ')}`;
  }
  function desenRengiDegisti(i, deger) {
    const alan = desenGaleriTakim === 'k' ? 'renklerK' : 'renklerM', kod = desenGaleriTakim === 'k' ? ayar.kirmizi : ayar.mavi;
    if (!ayar[alan] || ayar[alan].kod !== kod) ayar[alan] = { kod, c: [], desen: '' };
    if (i === 'd') ayar[alan].desen = deger; else ayar[alan].c[+i] = deger;
    if (i !== 'd') {         // forma renkleri değişti: koddaki renkler de değişsin (desen rengi kodda yer almaz)
      const takim = desenGaleriTakim === 'k' ? 'kirmizi' : 'mavi', f = takimFormasi(kod, takim);
      if (f) {
        const yeni = formaKoduUret(f, takim), desen = ayar[alan].desen;
        ayar[takim] = yeni; ayar[alan] = { kod: yeni, c: [], desen };
        renkImza = takim + '|' + yeni;          // renk seçiciler yeniden kurulmasın
        if (panel) panel.querySelector(takim === 'kirmizi' ? '#hr-k' : '#hr-m').value = yeni;
      }
    }
    kaydet();
    hepsiniBoya();
    desenGaleriOnizlemeleri();
    if (panel) panelOnizle();
  }

  function desenGaleriOnizlemeleri() {
    if (!desenGaleri) return;
    const kod = desenGaleriTakim === 'k' ? ayar.kirmizi : ayar.mavi;
    const takim = desenGaleriTakim === 'k' ? 'kirmizi' : 'mavi';
    desenGaleri.querySelectorAll('canvas[data-preview]').forEach(cv => onizlemeCiz(cv, kod, cv.dataset.preview, takim));
    desenRenkKontrolleriniGuncelle();
    const ob = desenGaleri.querySelector('#hr-do-sekil'); if (ob) ob.dispatchEvent(new Event('input'));
    const k = desenGaleri.querySelector('#hr-dg-red'), m = desenGaleri.querySelector('#hr-dg-blue');
    if (k && m) {
      k.style.outline = desenGaleriTakim === 'k' ? '2px solid #fff' : 'none';
      m.style.outline = desenGaleriTakim === 'm' ? '2px solid #fff' : 'none';
    }
    const baslik = desenGaleri.querySelector('#hr-dg-aktif');
    if (baslik) baslik.textContent = desenGaleriTakim === 'k' ? 'Kırmızı takım forması önizleniyor' : 'Mavi takım forması önizleniyor';
  }
  function desenGalerisiKur() {
    if (desenGaleri) return;
    desenGaleri = document.createElement('div');
    desenGaleri.id = 'hr-desen-galeri';
    desenGaleri.innerHTML = `
      <style>
        #hr-desen-galeri{position:fixed;inset:0;z-index:2147483646;background:#000b;display:none;align-items:center;justify-content:center;font:13px Arial,sans-serif;color:#eee}
        #hr-desen-galeri .dg-ic{width:min(820px,94vw);height:min(560px,84vh);background:#20272c;border:1px solid #39474f;border-radius:7px;padding:12px;display:flex;flex-direction:column;box-shadow:0 8px 30px #0009}
        #hr-desen-galeri .dg-bas{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #a33;padding-bottom:9px;margin-bottom:10px;font-size:16px}
        #hr-desen-galeri button{border:0;border-radius:4px;padding:7px 10px;color:#fff;background:#245578;cursor:pointer;font-weight:bold}
        #hr-desen-galeri button:hover{filter:brightness(1.2)}
        #hr-desen-galeri .dg-takim{display:flex;gap:7px;margin-bottom:8px}
        #hr-desen-galeri .dg-renkler{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;background:#151c20;padding:9px;border-radius:5px;margin-bottom:8px}
        #hr-desen-galeri .dg-renk{display:flex;flex-direction:column;gap:5px;font-size:11px;color:#d6dde1}
        #hr-desen-galeri .dg-renk input.hx{height:24px;font:11px monospace;text-align:center;padding:2px;cursor:text;color:#cfd8dc}
        #hr-desen-galeri .dg-hizli{grid-column:1/-1;display:flex;gap:6px;align-items:center;font-size:11px;color:#aab4ba}
        #hr-desen-galeri .dg-hizli button{padding:5px 9px;font-size:11px}
        #hr-desen-galeri .dg-renk input::-webkit-color-swatch-wrapper{padding:0}#hr-desen-galeri .dg-renk input::-webkit-color-swatch{border:0;border-radius:4px}
        #hr-desen-galeri .dg-renk input{width:100%;height:32px;padding:2px;background:#20272c;border:1px solid #46545c;border-radius:4px;cursor:pointer}
        @media(max-width:480px){#hr-desen-galeri .dg-renkler{grid-template-columns:1fr}}
        #hr-desen-galeri .dg-takim button{flex:1;padding:9px}
        #hr-desen-galeri .dg-takim .red{background:#9e3838}
        #hr-desen-galeri .dg-takim .blue{background:#245578}
        #hr-desen-galeri #hr-dg-aktif{font-size:11px;color:#c5cdd1;margin:0 0 8px}
        #hr-desen-galeri .dg-liste{display:grid;grid-template-columns:repeat(auto-fill,minmax(135px,1fr));gap:9px;overflow:auto;padding:2px 4px 4px 2px}
        #hr-desen-galeri .dg-kart{background:#11191e;border:1px solid #2b363d;border-radius:5px;padding:9px 7px;display:flex;align-items:center;flex-direction:column;gap:7px;min-width:0}
        #hr-desen-galeri .dg-kart canvas{width:76px;height:76px;border-radius:50%;background:#171717}
        #hr-desen-galeri .dg-ad{font-weight:bold;text-align:center;min-height:17px}
        #hr-desen-galeri .dg-sec{display:flex;gap:5px;width:100%}
        #hr-desen-galeri .dg-sec button{flex:1;padding:7px 3px;font-size:11px}
        #hr-desen-galeri .dg-kirmizi{background:#9e3838}
        #hr-desen-galeri .dg-mavi{background:#245578}
        #hr-desen-galeri .dg-olustur{background:linear-gradient(180deg,#151c20,#111518);border:1px solid #26333a;padding:10px 12px;border-radius:8px;margin-bottom:8px}
        #hr-desen-galeri .dg-olustur summary{cursor:pointer;font-weight:bold;font-size:13px;list-style:none;display:flex;align-items:center;gap:6px}
        #hr-desen-galeri .dg-olustur summary::-webkit-details-marker{display:none}
        #hr-desen-galeri .dg-olustur summary::after{content:'▾';margin-left:auto;color:#7d8c94}
        #hr-desen-galeri .dg-olustur[open] summary::after{content:'▴'}
        #hr-desen-galeri .dg-og{display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-top:10px}
        #hr-desen-galeri .do-s{flex:1;min-width:260px;display:flex;flex-direction:column;gap:9px}
        #hr-desen-galeri .do-r{display:flex;align-items:center;gap:10px}
        #hr-desen-galeri .do-r .e{width:62px;flex:none;font-size:11px;color:#8fa0a9;text-transform:uppercase;letter-spacing:.5px}
        #hr-desen-galeri .do-r .u{color:#8fa0a9;width:12px}
        #hr-desen-galeri .do-r input[type=range]{flex:1;accent-color:#3a86c8}
        #hr-desen-galeri .do-r input[type=number]{width:54px;background:#0c1013;color:#fff;border:1px solid #2d3a40;border-radius:5px;padding:4px;font:12px monospace;text-align:center}
        #hr-desen-galeri .do-r input[type=text]{background:#0c1013;color:#fff;border:1px solid #2d3a40;border-radius:5px;padding:6px}
        #hr-desen-galeri .do-chips{flex:1;display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:3px;background:#0c1013;border-radius:6px;padding:3px}
        @media(max-width:700px){#hr-desen-galeri .do-chips{grid-template-columns:repeat(6,minmax(0,1fr))}}
        #hr-desen-galeri .do-chips button,#hr-desen-galeri .do-q button{background:transparent;color:#9ab;padding:4px 2px;font-size:10px;display:flex;align-items:center;justify-content:center;gap:3px;white-space:nowrap;overflow:hidden}
        #hr-desen-galeri .do-chips button i{font-style:normal;font-size:13px}
        #hr-desen-galeri .do-chips button.on{background:var(--kic-a,#2c6a9c);color:#fff}
        #hr-desen-galeri .do-q{display:flex;gap:4px}#hr-desen-galeri .do-q button{background:#0c1013}
        #hr-desen-galeri .do-tg{display:flex;gap:6px;align-items:center;cursor:pointer;font-size:12px}
        #hr-desen-galeri .do-k{background:#2a7d46}
        #hr-desen-galeri .dg-olustur canvas{width:90px;height:90px;border-radius:50%;background:#171717;flex:none}
        #hr-desen-galeri .dg-form{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;font-size:11px}
        #hr-desen-galeri .dg-form label{display:flex;flex-direction:column;gap:2px}
        #hr-desen-galeri .dg-form>div{grid-column:1/-1}
        #hr-desen-galeri .dg-form select,#hr-desen-galeri .dg-form input[type=text],#hr-desen-galeri .dg-form input[type=number]{background:#20272c;color:#fff;border:1px solid #46545c;border-radius:4px;padding:5px}
        #hr-desen-galeri .dg-sil{position:absolute;top:2px;right:4px;background:transparent!important;color:#888;padding:2px 5px!important}
        #hr-desen-galeri .dg-kart{position:relative}
        #hr-desen-galeri .dg-alt{color:#aab4ba;font-size:11px;margin:8px 0 0}
        @media(max-width:480px){#hr-desen-galeri .dg-liste{grid-template-columns:repeat(2,minmax(0,1fr))}}
      </style>
      <div class="dg-ic">
        <div class="dg-bas"><b>🎨 Desenler (<span id="hr-dg-sayi"></span>)</b><button id="hr-dg-geri" style="display:none;background:#555">↩ Silinenleri geri getir</button><button id="hr-dg-kapat">✕ Kapat</button></div>
        <div class="dg-takim"><button class="red" id="hr-dg-red">🔴 RED</button><button class="blue" id="hr-dg-blue">🔵 BLUE</button><button id="hr-dg-kaldir" style="background:#555;flex:none">🚫 Deseni kaldır</button></div>
        <div id="hr-dg-aktif">Kırmızı takım forması önizleniyor</div>
        <div class="dg-renkler" id="hr-dg-renkler"></div>
        <details class="dg-olustur" id="hr-dg-olustur">
          <summary>🛠️ Desen oluşturucu</summary>
          <div class="dg-og">
          <canvas width="96" height="96" id="hr-do-on"></canvas>
          <div class="do-s">
            <div class="do-r"><span class="e">Şekil</span><div class="do-chips" id="hr-do-chips"><button data-s="cizgi" title="Çizgi"><i>╱</i>Çizgi</button><button data-s="nokta" title="Nokta"><i>●</i>Nokta</button><button data-s="kare" title="Kare"><i>■</i>Kare</button><button data-s="halka" title="Halka"><i>○</i>Halka</button><button data-s="elmas" title="Elmas"><i>◆</i>Elmas</button><button data-s="ucgen" title="Üçgen"><i>▲</i>Üçgen</button><button data-s="yildiz" title="Yıldız"><i>★</i>Yıldız</button><button data-s="arti" title="Artı"><i>✚</i>Artı</button><button data-s="dalga" title="Dalga"><i>∿</i>Dalga</button><button data-s="zikzak" title="Zikzak"><i>⩘</i>Zikzak</button><button data-s="kalp" title="Kalp"><i>♥</i>Kalp</button><button data-s="altigen" title="Altıgen"><i>⬢</i>Altıgen</button><button data-s="carpi" title="Çarpı"><i>✖</i>Çarpı</button><button data-s="chevron" title="Chevron"><i>❯</i>Chevron</button><button data-s="kafes" title="Kafes"><i>▦</i>Kafes</button><button data-s="yarim" title="Yarım ay"><i>◗</i>Yarım ay</button><button data-s="hedef" title="Hedef"><i>◎</i>Hedef</button><button data-s="simsek" title="Şimşek"><i>⚡</i>Şimşek</button></div><input type="hidden" id="hr-do-sekil" value="cizgi"></div>
            <div class="do-r"><span class="e">Açı</span><input type="range" id="hr-do-aci" min="0" max="180" value="45"><input type="number" id="hr-do-aci2" min="0" max="360" value="45"><span class="u">°</span></div>
            <div class="do-r"><span class="e"></span><span class="do-q">${[0,45,90,135].map(a => `<button data-a="${a}">${a}°</button>`).join('')}</span></div>
            <div class="do-r"><span class="e">Boyut</span><input type="range" id="hr-do-boy" min="3" max="30" value="10"><input type="number" id="hr-do-boy2" min="3" max="60" value="10"><span class="u">%</span></div>
            <div class="do-r"><span class="e">Aralık</span><input type="range" id="hr-do-ara" min="8" max="80" value="30"><input type="number" id="hr-do-ara2" min="8" max="160" value="30"><span class="u">%</span></div>
            <div class="do-r"><span class="e">Dizilim</span><label class="do-tg"><input type="checkbox" id="hr-do-kay"> Kaydırmalı (tuğla gibi)</label></div>
            <div class="do-r"><span class="e">Ad</span><input type="text" id="hr-do-ad" placeholder="Desen adı" style="flex:1" data-enter="hr-do-kaydet"><button id="hr-do-kaydet" class="do-k">💾 Kaydet</button></div>
          </div>
          </div>
        </details>
        <div class="dg-liste" id="hr-dg-liste"></div>
        <div class="dg-alt">Renkleri değiştir, önizlemeyi incele; ardından deseni seçili takıma uygula.</div>
      </div>`;
    document.body.appendChild(desenGaleri);
    odakKoru(desenGaleri);       // yazı kutularına yazarken tuşlar oyuna gitmesin (E, S, D, F... yazılabilsin)
    desenGaleri.querySelector('#hr-dg-kapat').onclick = () => desenGaleri.style.display = 'none';
    desenGaleri.addEventListener('mousedown', e => { if (e.target === desenGaleri) desenGaleri.style.display = 'none'; });
    const liste = desenGaleri.querySelector('#hr-dg-liste');
    const listeCiz = () => {
      liste.innerHTML = desenListe().map(([key, name]) => `
      <div class="dg-kart">${key === 'yok' ? '' : `<button class="dg-sil" data-sil="${key}" title="Sil">✕</button>`}
        <canvas width="100" height="100" data-preview="${key}"></canvas>
        <div class="dg-ad">${name}</div>
        <div class="dg-sec"><button data-pattern="${key}">Seçili takıma uygula</button></div>
      </div>`).join('');
      desenGaleri.querySelector('#hr-dg-sayi').textContent = desenSayisi();
      desenGaleri.querySelector('#hr-dg-geri').style.display = (ayar.gizliDesen || []).length ? '' : 'none';
      if (panel) panel.querySelector('#hr-desen-sayi').textContent = desenSayisi();
      if (panel) ['k', 'm'].forEach(t => {
        const sel = panel.querySelector('#hr-desen-' + t);
        sel.innerHTML = desenListe().map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
        sel.value = DESENLER[ayar['desen' + t.toUpperCase()]] ? ayar['desen' + t.toUpperCase()] : 'yok';
      });
      desenGaleriOnizlemeleri();
    };
    desenGaleriListeCiz = listeCiz;
    const dq = id => desenGaleri.querySelector(id);
    const ozel = () => ({ sekil: dq('#hr-do-sekil').value, aci: +dq('#hr-do-aci2').value || 0, boy: Math.max(1, +dq('#hr-do-boy2').value || 10), ara: Math.max(4, +dq('#hr-do-ara2').value || 30), kay: dq('#hr-do-kay').checked });
    const ozelOn = () => {
      const t = desenGaleriTakim === 'k' ? 'kirmizi' : 'mavi', f = takimFormasi(t === 'kirmizi' ? ayar.kirmizi : ayar.mavi, t);
      const cv = dq('#hr-do-on'), W = cv.width, ctx = cv.getContext('2d');
      if (!f) return;
      boyaniyor = true; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, W);
      ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2 - 2, 0, 7); ctx.save(); ctx.clip();
      seritCiz(ctx, W, f, null); ctx.save(); ctx.translate(W / 2, W / 2); ozelDesenCiz(ctx, W, f, ozel()); ctx.restore(); ctx.restore();
      ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2 - 2, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.restore(); boyaniyor = false;
    };
    for (const id of ['aci', 'boy', 'ara']) {      // kaydırıcı <-> sayı kutusu
      dq('#hr-do-' + id).addEventListener('input', () => { dq('#hr-do-' + id + '2').value = dq('#hr-do-' + id).value; ozelOn(); });
      dq('#hr-do-' + id + '2').oninput = () => { dq('#hr-do-' + id).value = dq('#hr-do-' + id + '2').value; ozelOn(); };
    }
    const sekilSec = k => { dq('#hr-do-sekil').value = k; desenGaleri.querySelectorAll('#hr-do-chips button').forEach(b => b.classList.toggle('on', b.dataset.s === k)); ozelOn(); };
    desenGaleri.querySelectorAll('#hr-do-chips button').forEach(b => b.onclick = () => sekilSec(b.dataset.s));
    desenGaleri.querySelectorAll('#hr-dg-olustur [data-a]').forEach(b => b.onclick = () => { dq('#hr-do-aci').value = dq('#hr-do-aci2').value = b.dataset.a; ozelOn(); });
    sekilSec('cizgi');
    dq('#hr-dg-kaldir').onclick = () => {
      ayar[desenGaleriTakim === 'k' ? 'desenK' : 'desenM'] = 'yok'; kaydet();
      if (panel) { panel.querySelector('#hr-desen-k').value = ayar.desenK; panel.querySelector('#hr-desen-m').value = ayar.desenM; panelOnizle(); }
      hepsiniBoya(); desenGaleriOnizlemeleri();
    };
    dq('#hr-dg-geri').onclick = () => { ayar.gizliDesen = []; kaydet(); listeCiz(); };
    dq('#hr-dg-olustur').addEventListener('toggle', ozelOn);
    dq('#hr-do-sekil').oninput = ozelOn;
    dq('#hr-do-kay').oninput = ozelOn;
    dq('#hr-do-kaydet').onclick = () => {
      const p = ozel(); p.ad = dq('#hr-do-ad').value.trim() || `Desen ${ayar.ozelDesen.length + 1}`;
      ayar.ozelDesen.push(p); DESENLER['o' + (ayar.ozelDesen.length - 1)] = '★ ' + p.ad;
      dq('#hr-do-ad').value = ''; kaydet(); listeCiz();
      const d = dq('#hr-do-kaydet'); d.textContent = '✔ Kaydedildi';
      clearTimeout(d.z); d.z = setTimeout(() => { d.textContent = '💾 Kaydet'; }, 1800);
    };
    desenGaleri.querySelector('#hr-dg-red').onclick = () => { desenGaleriTakim = 'k'; desenGaleriOnizlemeleri(); };
    desenGaleri.querySelector('#hr-dg-blue').onclick = () => { desenGaleriTakim = 'm'; desenGaleriOnizlemeleri(); };
    desenGaleriTakim = 'k';
    listeCiz();
    liste.onclick = e => {
      const sl = e.target.closest('button[data-sil]');
      if (sl) {
        const key = sl.dataset.sil;
        if (/^o\d+$/.test(key)) {        // özel desen: tamamen sil, sonrakilerin numarası kayar
          const n = +key.slice(1);
          ayar.ozelDesen.splice(n, 1);
          for (const k of Object.keys(DESENLER)) if (/^o\d+$/.test(k)) delete DESENLER[k];
          ayar.ozelDesen.forEach((d, i) => DESENLER['o' + i] = '★ ' + d.ad);
          for (const al of ['desenK', 'desenM']) { const m = /^o(\d+)$/.exec(ayar[al]); if (m) ayar[al] = +m[1] === n ? 'yok' : (+m[1] > n ? 'o' + (m[1] - 1) : ayar[al]); }
        } else (ayar.gizliDesen = ayar.gizliDesen || []).push(key);   // hazır desen: listeden gizle
        kaydet(); hepsiniBoya(); listeCiz(); return;
      }
      const b = e.target.closest('button[data-pattern]');
      if (!b) return;
      const key = b.dataset.pattern;
      if (desenGaleriTakim === 'k') ayar.desenK = key;
      else ayar.desenM = key;
      kaydet();
      if (panel) {
        panel.querySelector('#hr-desen-k').value = ayar.desenK;
        panel.querySelector('#hr-desen-m').value = ayar.desenM;
        panelOnizle();
      }
      hepsiniBoya();
      desenGaleriOnizlemeleri();
    };
  }

  function panelKur() {
    if (panel || !document.body) return;
    panel = document.createElement('div');
    panel.id = 'hr-panel';
    panel.innerHTML = `
      <style>${CSS}</style>
      <h3>Takım Renkleri</h3>
      <details name="hr" open><summary>👕 Forma</summary>
      <label style="cursor:pointer"><input type="checkbox" id="hr-aktif"> Kendi formalarımı kullan</label>
      <label class="t"><canvas width="22" height="22" id="hr-ok"></canvas> Kırmızı takım</label>
      <input type="text" id="hr-k" placeholder="/colors red 60 FFFFFF 0080FF 004080" data-enter="hr-uygula">
      <label class="t" style="display:none">Desen <select id="hr-desen-k" style="flex:1">${desenListe().map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label class="t"><canvas width="22" height="22" id="hr-om"></canvas> Mavi takım</label>
      <input type="text" id="hr-m" placeholder="/colors blue 0 FFFFFF 5689E5" data-enter="hr-uygula">
      <label class="t" style="display:none">Desen <select id="hr-desen-m" style="flex:1">${desenListe().map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <div class="sat"><button id="hr-uygula">Uygula</button><button id="hr-ters">Ters çevir</button></div>
      <button id="hr-sablon-ac" style="width:100%;margin-top:8px">📋 Formalar (<span id="hr-sayi">0</span>)</button>
      <button id="hr-desen-galeri-ac" style="width:100%;margin-top:6px">🎨 Desenler (<span id="hr-desen-sayi">0</span>)</button>
      <button id="hr-avatar-ac" style="width:100%;margin-top:6px">🖼️ Avatar fotoğrafları (<span id="hr-av-sayi">0</span>)</button>
      </details>
      <details name="hr"><summary>⚽ Top</summary>
      <label class="t" style="margin-top:0">Efekt
        <select id="hr-efekt" style="flex:1">${Object.entries(EFEKTLER).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label class="t">Efekt opaklığı <input type="range" id="hr-efekt-opak" min="0.1" max="1" step="0.05" style="flex:1"></label>
      <label class="t">Renk <input type="checkbox" id="hr-top-renk-ac" style="margin:0"> 
        <input type="color" id="hr-top-renk" value="#ffffff" style="width:40px;height:22px;padding:0;border:0;background:none;cursor:pointer">
        <span style="color:#777;font-size:11px">(kapalıysa odanın top rengi)</span></label>
      <label class="t">Görünüm
        <select id="hr-gorunum" style="flex:1">${Object.entries(GORUNUMLER).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label class="t">Görünüm opaklığı <input type="range" id="hr-gorunum-opak" min="0.1" max="1" step="0.05" style="flex:1"></label>
      <button id="hr-top-foto" style="width:100%;margin-top:6px;display:none">Topa resim seç</button>
      <input type="file" id="hr-top-dosya" accept="image/*" style="display:none">
      <label class="t">Alev halesi
        <select id="hr-alev" style="flex:1">${Object.entries(ALEVLER).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label class="t">İz <select id="hr-iz-sekil" style="flex:1"><option value="yuvarlak">Yuvarlak</option><option value="duz">Düz (dikdörtgen)</option></select>
        <input type="checkbox" id="hr-iz-renk-ac" style="margin:0"><input type="color" id="hr-iz-renk" value="#00e6ff" style="width:40px;height:22px;padding:0;border:0;background:none;cursor:pointer"></label>
      <label class="t">İz uzunluğu <input type="range" id="hr-iz-uzun" min="5" max="80" style="flex:1"></label>
      <label class="t">İz kalınlığı <input type="range" id="hr-iz-kalin" min="0.3" max="3" step="0.1" style="flex:1"></label>
      <span style="color:#777;font-size:11px">(iz ayarları Neon / Gökkuşağı iz efektinde çalışır)</span>
      </details>
      <details name="hr"><summary>🏟️ Saha</summary>
      <label class="t" style="margin-top:0">Tema
        <select id="hr-saha" style="flex:1">${Object.entries(SAHALAR).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <input type="color" id="hr-saha-renk" style="width:40px;height:22px;padding:0;border:0;background:none;cursor:pointer"></label>
      <label class="t" id="hr-saha-arka-satir" style="display:none">Arkaplan rengi
        <span style="flex:1"></span><input type="checkbox" id="hr-saha-arka-acik" title="Seçtiğin arkaplan rengini kullan" style="margin:0 8px 0 0;cursor:pointer"><input type="color" id="hr-saha-arka" value="#2f2d2c" style="width:40px;height:22px;padding:0;border:0;background:none;cursor:pointer"></label>
      <label class="t">Çizgi rengi
        <span style="flex:1"></span><input type="checkbox" id="hr-cizgi-acik" title="Seçtiğin çizgi rengini kullan" style="margin:0 8px 0 0;cursor:pointer"><input type="color" id="hr-cizgi-renk" value="#c7e6bd" style="width:40px;height:22px;padding:0;border:0;background:none;cursor:pointer"></label>
      <button id="hr-saha-foto" style="width:100%;margin-top:6px;display:none">Saha resmi seç</button>
      <button id="hr-saha-duz" style="width:100%;margin-top:6px;display:none"></button>
      <input type="file" id="hr-saha-dosya" accept="image/*" style="display:none">
      </details>
      `;
    document.body.appendChild(panel);
    odakKoru(panel);
    const q = s => panel.querySelector(s);

    q('#hr-desen-sayi').textContent = desenSayisi();
    q('#hr-aktif').checked = ayar.aktif;
    q('#hr-k').value = ayar.kirmizi;
    q('#hr-m').value = ayar.mavi;
    q('#hr-k').oninput = q('#hr-m').oninput = panelOnizle;
    q('#hr-aktif').onchange = e => { ayar.aktif = e.target.checked; kaydet(); hepsiniBoya(); hxRenkGizli(ayar.aktif); };
    q('#hr-uygula').onclick = () => { ayar.kirmizi = q('#hr-k').value; ayar.mavi = q('#hr-m').value; formaUygulandi(); };
    q('#hr-ters').onclick = () => { ayar.ters = !ayar.ters; kaydet(); hepsiniBoya(); };
    q('#hr-desen-galeri-ac').onclick = () => {
      desenGalerisiKur();
      renkImza = '';
      panel.style.display = 'none';
      desenGaleri.style.display = 'flex';
      desenGaleriOnizlemeleri();
    };
    q('#hr-sablon-ac').onclick = () => {
      pencereKur();
      panel.style.display = 'none';
      pencere.style.display = 'block';
      sablonlariCiz();
    };
    // Panel dışına tıklayınca kapansın
    document.addEventListener('mousedown', e => {
      if (panel.style.display !== 'none' && !panel.contains(e.target) && !(simge && simge.contains(e.target)))
        panel.style.display = 'none';
    }, true);
    q('#hr-efekt').value = EFEKTLER[ayar.topEfekt] ? ayar.topEfekt : 'yok';
    q('#hr-efekt').onchange = e => { ayar.topEfekt = e.target.value; parcaciklar.length = 0; topIz.length = 0; kaydet(); oyunaOdaklan(); };
    q('#hr-top-renk-ac').checked = !!ayar.topRenk;
    if (ayar.topRenk) q('#hr-top-renk').value = ayar.topRenk;
    const topRenkUygula = () => { ayar.topRenk = q('#hr-top-renk-ac').checked ? q('#hr-top-renk').value : ''; kaydet(); };
    q('#hr-top-renk-ac').onchange = topRenkUygula;
    q('#hr-top-renk').oninput = () => { q('#hr-top-renk-ac').checked = true; topRenkUygula(); };
    const fotoDugmesi = () => {
      q('#hr-top-foto').style.display = ayar.topGorunum === 'ozel' ? '' : 'none';
      q('#hr-top-foto').textContent = topFoto ? 'Top resmini değiştir' : 'Topa resim seç';
    };
    q('#hr-gorunum').value = GORUNUMLER[ayar.topGorunum] ? ayar.topGorunum : 'yok';
    q('#hr-gorunum').onchange = e => {
      ayar.topGorunum = e.target.value; kaydet(); fotoDugmesi();
      if (ayar.topGorunum === 'ozel' && !topFoto) q('#hr-top-dosya').click(); else oyunaOdaklan();
    };
    q('#hr-top-foto').onclick = () => { q('#hr-top-dosya').value = ''; q('#hr-top-dosya').click(); };
    q('#hr-top-dosya').onchange = e => {
      const f = e.target.files[0];
      if (f) resmiKucult(f, url => {
        try { localStorage.setItem('hx-top-foto', url); } catch (er) { alert('Resim kaydedilemedi (yer doldu).'); return; }
        topFoto = url; fotoDugmesi();
      });
      oyunaOdaklan();
    };
    fotoDugmesi();
    q('#hr-alev').value = ALEVLER[ayar.alev] ? ayar.alev : 'yok';
    q('#hr-alev').onchange = e => { ayar.alev = e.target.value; kaydet(); oyunaOdaklan(); };
    const bagla = (id, k, f = v => v, sonra) => { q(id).value = ayar[k]; q(id).oninput = e => { ayar[k] = f(e.target.value); kaydet(); sonra && sonra(); }; };
    bagla('#hr-efekt-opak', 'efektOpak', Number); bagla('#hr-gorunum-opak', 'gorunumOpak', Number);
    bagla('#hr-iz-sekil', 'izSekil'); bagla('#hr-iz-uzun', 'izUzun', Number); bagla('#hr-iz-kalin', 'izKalin', Number);
    bagla('#hr-desen-k', 'desenK', v => v, () => { hepsiniBoya(); panelOnizle(); });
    bagla('#hr-desen-m', 'desenM', v => v, () => { hepsiniBoya(); panelOnizle(); });
    q('#hr-iz-renk-ac').checked = !!ayar.izRenk; if (ayar.izRenk) q('#hr-iz-renk').value = ayar.izRenk;
    const izR = () => { ayar.izRenk = q('#hr-iz-renk-ac').checked ? q('#hr-iz-renk').value : ''; kaydet(); };
    q('#hr-iz-renk-ac').onchange = izR; q('#hr-iz-renk').oninput = () => { q('#hr-iz-renk-ac').checked = true; izR(); };
    const sahaDugmeleri = () => {
      q('#hr-saha-renk').style.display = ayar.saha === 'duz' || (ayar.saha === 'resim' && ayar.resimDuz) ? '' : 'none';
      q('#hr-saha-duz').style.display = ayar.saha === 'resim' ? '' : 'none';
      q('#hr-saha-arka-satir').style.display = SAHA_TEMA[ayar.saha] ? '' : 'none';
      q('#hr-saha-duz').textContent = (ayar.resimDuz ? '✔' : '✖') + ' Düz renk kullan';
      q('#hr-saha-foto').style.display = ayar.saha === 'resim' ? '' : 'none';
      q('#hr-saha-foto').textContent = sahaFoto ? 'Saha resmini değiştir' : 'Saha resmi seç';
    };
    q('#hr-saha').value = SAHALAR[ayar.saha] ? ayar.saha : 'yok';
    q('#hr-saha-renk').value = ayar.sahaRenk;
    q('#hr-saha').onchange = e => {
      ayar.saha = e.target.value; kaydet(); sahaDugmeleri();
      if (ayar.saha === 'resim' && !sahaFoto) q('#hr-saha-dosya').click(); else oyunaOdaklan();
    };
    q('#hr-saha-renk').oninput = e => { ayar.sahaRenk = e.target.value; kaydet(); };
    if (ayar.temaArka) q('#hr-saha-arka').value = ayar.temaArka;
    q('#hr-saha-arka-acik').checked = !!ayar.temaArka && ayar.temaArkaAcik !== false;
    q('#hr-saha-arka').oninput = e => { ayar.temaArka = e.target.value; ayar.temaArkaAcik = true; q('#hr-saha-arka-acik').checked = true; kaydet(); };
    q('#hr-saha-arka-acik').onchange = e => { ayar.temaArka = q('#hr-saha-arka').value; ayar.temaArkaAcik = e.target.checked; kaydet(); oyunaOdaklan(); };
    q('#hr-saha-duz').onclick = () => { ayar.resimDuz = !ayar.resimDuz; kaydet(); sahaDugmeleri(); oyunaOdaklan(); };
    q('#hr-saha-foto').onclick = () => { q('#hr-saha-dosya').value = ''; q('#hr-saha-dosya').click(); };
    q('#hr-saha-dosya').onchange = e => {
      const f = e.target.files[0];
      if (f) resimYukle(f, url => {
        try { localStorage.setItem('hx-saha-foto', url); } catch (er) { alert('Resim kaydedilemedi (yer doldu).'); return; }
        sahaFoto = url; sahaDugmeleri();
      });
      oyunaOdaklan();
    };
    sahaDugmeleri();
    {
      let kayitli = '', secili = ''; try { kayitli = localStorage.getItem('kic-cizgi-renk') || ''; secili = localStorage.getItem('kic-cizgi-secili') || ''; } catch (e) {}
      q('#hr-cizgi-acik').checked = !!kayitli;           // işaretliyse kendi rengin, değilse normal çizgi rengi
      if (/^#[0-9a-f]{6}$/i.test(secili)) q('#hr-cizgi-renk').value = secili;
      if (/^#[0-9a-f]{6}$/i.test(kayitli)) q('#hr-cizgi-renk').value = kayitli;
      const yaz = v => { try { localStorage.setItem('kic-cizgi-renk', v); } catch (e) {} window.dispatchEvent(new Event('kic-cizgi-renk')); };
      const sakla = v => { try { localStorage.setItem('kic-cizgi-secili', v); } catch (e) {} };
      const renkIsle = e => { sakla(e.target.value); q('#hr-cizgi-acik').checked = true; yaz(e.target.value); };
      q('#hr-cizgi-renk').addEventListener('input', renkIsle); q('#hr-cizgi-renk').addEventListener('change', renkIsle);
      q('#hr-cizgi-acik').onchange = e => { const v = q('#hr-cizgi-renk').value; sakla(v); yaz(e.target.checked ? v : ''); };
    }
    q('#hr-avatar-ac').onclick = () => {
      avatarPencereKur();
      panel.style.display = 'none';
      avPencere.style.display = 'block';
      fotoListesiCiz();
    };
    sablonlariCiz(); panelOnizle(); durumYaz(); fotoListesiCiz();
  }

  // Sol üstte ayrı, Haxball mavisi küçük buton
  const oyunVar = () => !!document.querySelector('.room-view, .game-view, .replay-controls-view, .settings-view, [data-kic-pen]') || (() => { const c = document.getElementById('kic-istemci'); return !!c && c.style.display !== 'none'; })() || [...document.querySelectorAll('canvas')].some(c => c.width > 300 && c.isConnected);   // odada (oyun başlamadan da) ve ayarlar açıkken menü durur
  const haxUi = () => !!document.querySelector('[class*="-view"], .dialog');   // Haxball ekranı (oda listesi, nick, oda, ayarlar...) bu sayfada var mı
  // Haxball arayüzü (sayfa içi görünümler) çizilmeden önce de Menü görünsün: oyun çerçevesi (büyük iframe) yüklenir yüklenmez kurulur
  const oyunCercevesi = () => window !== window.top && window.innerWidth > 400 && window.innerHeight > 300;
  function simgeKur() {
    if (simge || !document.body || !(haxUi() || oyunCercevesi())) return;           // Haxball arayüzü olan sayfada her ekranda görünür
    simge = document.createElement('button');
    simge.id = 'hr-simge';
    simge.title = 'Menü';
    simge.style.cssText = 'position:fixed;top:8px;left:8px;z-index:99999;background:#244967;color:#fff;border:0;' +
      'border-radius:4px;padding:5px 10px;font:bold 13px "Open Sans",Arial,sans-serif;cursor:pointer;' +
      'box-shadow:0 2px 6px rgba(0,0,0,.4)';
    simge.innerHTML = '<svg viewBox="0 0 24 24" style="width:15px;height:15px;vertical-align:-2px;fill:#fff;margin-right:5px">' +
      '<path d="M3 6h18v2.5H3zm0 4.75h18v2.5H3zM3 15.5h18V18H3z"/></svg>Menü';
    simge.onmouseenter = () => { simge.style.background = '#2f5f87'; };
    simge.onmouseleave = () => { simge.style.background = '#244967'; };
    document.body.appendChild(simge);
    simge.addEventListener('mousedown', e => e.preventDefault());
    simge.onclick = e => {
      e.stopPropagation();
      panelKur();
      panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
      oyunaOdaklan();
    };
  }

  // Haxball ayar penceresi: sohbet saydamlığı 0'a kadar inebilsin + FPS limiti 30/60/144/200/300/özel
  const fpsNone = s => [...s.options].find(o => /^none/i.test(o.text.trim()));
  const fpsGoster = s => {
    const L = +ayar.fpsLimit || 0;
    let o = L ? [...s.options].find(o => o.text.trim() === String(L)) : fpsNone(s);
    if (!o && L) {                                       // özel değer: tek bir seçenek yeniden kullanılır
      o = [...s.options].find(x => x.dataset.kicOzel);
      if (!o) { o = new Option('', ''); o.dataset.kicOzel = 1; s.add(o); }
      o.text = String(L); o.value = 'kic' + L;
    }
    if (o && s.value !== o.value) s.value = o.value;
    const i = s.nextElementSibling;
    if (i && i.id === 'kic-fps-in' && document.activeElement !== i && i.value !== String(L)) i.value = L;
  };
  document.addEventListener('change', e => {
    const s = e.target;
    if (!s || !s.dataset || !s.dataset.kicFps || e.kic) return;
    e.stopImmediatePropagation();                       // Haxball'un kendi (None/30) mantığına gitmesin
    const t = s.selectedOptions[0].text.trim();
    ayar.fpsLimit = /^\d+$/.test(t) ? +t : 0; kaydet();
    s.value = fpsNone(s).value;                          // Haxball tarafını None'a çek
    const ev = new Event('change', { bubbles: true }); ev.kic = true; s.dispatchEvent(ev);
    fpsGoster(s);
  }, true);
  // "Kendi formalarımı kullan" açıkken Haxball'un "Custom team colors" ayarı kapalı, kapalıyken açık olsun
  const hxRenkDugme = () => {            // Haxball'un kendi öğesi data-hook ile bulunur (tüm sayfayı taramak oyunda takılma yapıyordu)
    return document.querySelector('[data-hook="tvideo-teamcol"]') || null;
  };
  const hxRenkEsle = kapat => {
    const d = hxRenkDugme(); if (!d) return false;
    const ik = d.querySelector('i') || (d.parentElement && d.parentElement.querySelector('i'));
    // Metin hep "enabled" yazıyor; asıl durum ✔/✖ ikonunda
    const acik = ik ? /ok|check/i.test(ik.className) && !/cancel|off|empty|remove/i.test(ik.className) : /enabled/i.test(d.textContent);
    if (acik === kapat) d.click();
    ayar.hxSync = !kapat; kaydet();
    return true;
  };
  function hxRenkGizli(kapat) {
    if (hxRenkEsle(kapat)) return;                         // ayar penceresi zaten açıksa
    const g = document.querySelector('[data-hook="settings"]'); if (!g) return;
    // Pencere eklenir eklenmez (ekrana çizilmeden) gizle, ayarı çevir, kapat
    const mo = new MutationObserver(() => {
      const d = hxRenkDugme(); if (!d) return;
      mo.disconnect();
      const top = d.closest('.settings-view') || d.closest('.dialog') || d;     // ayar penceresinin kendisi
      top.style.visibility = 'hidden'; top.style.pointerEvents = 'none';
      try { hxRenkEsle(kapat); } finally {
        const c = top.querySelector('[data-hook="close"]') || [...top.querySelectorAll('button')].find(x => /close/i.test(x.textContent));
        if (c) c.click();
        setTimeout(() => { top.style.visibility = ''; top.style.pointerEvents = ''; }, 150);
        try { oyunaOdaklan(); } catch (e) {}
      }
    });
    mo.observe(document, { childList: true, subtree: true });
    setTimeout(() => mo.disconnect(), 2000);
    g.click();
  }
  // "Choose nickname" ekranında Ok'un soluna Ayarlar butonu
  function nickAyarDugmesi() {
    const ok = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Ok' && !b.dataset.kicAyar);
    if (!ok) return;
    let a = ok.parentElement, nick = false;
    for (let i = 0; i < 4 && a; i++, a = a.parentElement) if (a.textContent.includes('Choose nickname')) { nick = true; break; }
    if (!nick) return;
    ok.dataset.kicAyar = 1;
    const btn = document.createElement('button');
    btn.textContent = 'Ayarlar';
    btn.className = ok.className;
    btn.style.cssText = ok.style.cssText;
    btn.onclick = e => {
      e.preventDefault();
      try { panelKur(); } catch (er) { console.error(er); }
      const ac = panel ? panel.style.display !== 'block' : true;
      if (panel) panel.style.display = ac ? 'block' : 'none';
      window.dispatchEvent(new CustomEvent('kic-ayarlar', { detail: { ac } }));   // oda.js: Settings > Client sekmesini aç
    };
    const dilBtn = document.createElement('button');
    dilBtn.textContent = '🌐'; dilBtn.className = ok.className; dilBtn.id = 'kic-dil-btn'; dilBtn.__ok = ok;
    dilBtn.style.cssText = 'position:fixed;left:14px;bottom:14px;width:46px;height:46px;padding:0;margin:0;font-size:24px;line-height:1;display:flex;align-items:center;justify-content:center;z-index:2147482000;border:0;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.45);background-image:none;outline:none;overflow:hidden;cursor:pointer;color:#fff;background-color:#244967';
    dilBtn.title = 'Language / Dil';
    let menu = null;
    const menuKapat = () => { if (menu) { menu.remove(); menu = null; } };
    dilBtn.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      if (menu) return menuKapat();
      menu = document.createElement('div');
      const r = dilBtn.getBoundingClientRect();
      menu.style.cssText = `position:fixed;left:${Math.max(4, r.left)}px;bottom:${window.innerHeight - r.top + 6}px;z-index:2147483000;background:#1a2125;border:1px solid #2d3a40;border-radius:6px;padding:4px;display:flex;flex-direction:column;gap:3px;box-shadow:0 4px 16px rgba(0,0,0,.6);font:13px "Open Sans",Arial,sans-serif;min-width:120px`;
      for (const [kod, ad] of [['tr', 'Türkçe'], ['en', 'English']]) {
        const b = document.createElement('button'); b.textContent = ad; b.type = 'button';
        b.style.cssText = 'background:' + (KIC_DIL_API.al() === kod ? '#244967' : 'transparent') + ';color:#fff;border:0;border-radius:4px;padding:7px 10px;cursor:pointer;text-align:left;font:inherit';
        b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); KIC_DIL_API.ayarla(kod); menuKapat(); };
        menu.appendChild(b);
      }
      document.body.appendChild(menu);
      setTimeout(() => document.addEventListener('click', menuKapat, { once: true, capture: true }), 0);
    };
    const kap = document.createElement('div');
    kap.style.cssText = 'display:flex;gap:8px;justify-content:center';
    ok.parentElement.insertBefore(kap, ok);
    kap.append(btn, ok); document.body.appendChild(dilBtn);
  }
  function secAcik() { const a = document.activeElement; return !!a && a.tagName === 'SELECT'; }   // açılır liste açıkken sayfaya dokunma (yoksa liste hemen kapanır)
  function ayarDuzelt() {
    if (secAcik()) return;
    const ayarVar = !!document.querySelector('.settings-view'), nickVar = !!document.querySelector('.choose-nickname-view');
    if (!ayarVar && !nickVar && !document.getElementById('kic-dil-btn')) return;       // oyun sırasında hiçbir şey taranmasın
    try { nickAyarDugmesi(); } catch (e) {}
    try { const d = document.getElementById('kic-dil-btn'); if (d && !(d.__ok && d.__ok.isConnected)) d.remove(); } catch (e) {}
    for (const r of document.querySelectorAll('input[type=range]')) {
      let a = r.parentElement;
      while (a && !a.textContent.includes('Chat opacity')) a = a.parentElement;
      if (a && !a.textContent.includes('Chat focus') && (r.min !== '0' || r.step !== '0.01')) {
        const m = /Chat opacity\s*(-?[\d.]+)/.exec(a.textContent);       // Haxball min 0.5'e kıstırdığı değeri geri yükle
        r.min = '0'; r.step = '0.01';
        if (m && +m[1] >= 0 && +m[1] <= 1) r.value = m[1];
      }
    }
    for (const s of document.querySelectorAll('select')) {
      if (!fpsNone(s) || ![...s.options].some(o => /^\d+$/.test(o.text.trim()))) continue;
      for (const n of [60, 120, 144, 165, 200, 240, 300])
        if (![...s.options].some(o => o.text.trim() === String(n))) s.add(new Option(String(n), 'kic' + n));
      s.dataset.kicFps = 1;
      if (!(s.nextElementSibling && s.nextElementSibling.id === 'kic-fps-in')) {
        const inp = document.createElement('input');
        inp.id = 'kic-fps-in'; inp.type = 'number'; inp.min = 0; inp.max = 1000; inp.title = 'Özel FPS (0 = sınırsız)';
        inp.style.cssText = 'width:64px;margin-left:8px;background:var(--kic-b,#2b4b66);color:#fff;border:0;border-radius:3px;padding:4px;font:inherit';
        for (const ad of ['keydown', 'keyup', 'keypress']) inp.addEventListener(ad, e => e.stopPropagation());   // 1-4 tuşları görüş mesafesini değiştirmesin
        const uygula = () => { ayar.fpsLimit = Math.max(0, Math.min(1000, +inp.value || 0)); kaydet(); fpsGoster(s); };
        inp.oninput = () => { clearTimeout(inp.t); inp.t = setTimeout(uygula, 700); };   // yazarken ara değerler uygulanmasın
        inp.onchange = uygula;
        s.insertAdjacentElement('afterend', inp);
      }
      fpsGoster(s);
    }
    for (const s of document.querySelectorAll('select[data-hook="chatbgmode"]')) {     // sohbet arka planı: sadece Compact (Full seçeneği gizlenir; Haxball index ile okuduğu için silinmez)
      const full = [...s.options].find(o => /^full$/i.test(o.text.trim())); if (!full) continue;
      if (!full.hidden) { full.hidden = true; full.disabled = true; }
      if (s.selectedIndex === full.index) { const c = [...s.options].find(o => o !== full); if (c) { s.selectedIndex = c.index; s.dispatchEvent(new Event('change', { bubbles: true })); } }
    }
    const hd = hxRenkDugme();
    if (hd && hd !== ayarDuzelt.hd) { ayarDuzelt.hd = hd; hxRenkEsle(ayar.aktif); }
  }
  // Ekran değişince ilk çizimden önce çalışsın (gecikme yok); çok sık tetiklenirse 40 ms'de bir
  new MutationObserver(() => {
    const d = performance.now() - (ayarDuzelt.son || 0);
    if (d >= 40) { ayarDuzelt.son = performance.now(); try { ayarDuzelt(); } catch (e) {} }
    else if (!ayarDuzelt.t) ayarDuzelt.t = setTimeout(() => { ayarDuzelt.t = 0; ayarDuzelt.son = performance.now(); try { ayarDuzelt(); } catch (e) {} }, 40 - d);
  }).observe(document, { childList: true, subtree: true });

  // Açılır listeler (select) koyu temada: varsayılan gri/beyaz arka plan yerine koyu
  (function selCss() {
    if (document.getElementById('kic-sec-css')) return;
    if (!document.head) return void setTimeout(selCss, 50);
    const st = document.createElement('style'); st.id = 'kic-sec-css';
    st.textContent = 'select{color-scheme:dark}select option,select optgroup{background-color:#12151c;color:#fff}select option:disabled{color:#777}';
    document.head.appendChild(st);
  })();
  setInterval(ayarDuzelt, 700);
  // Menü butonu 1 sn'lik döngüyü beklemesin: Haxball arayüzü belirir belirmez kurulur, sonra izleme kapanır
  const simgeIzle = new MutationObserver(() => { try { simgeKur(); if (simge) simgeIzle.disconnect(); } catch (e) {} });
  simgeIzle.observe(document, { childList: true, subtree: true });
  try { simgeKur(); if (simge) simgeIzle.disconnect(); } catch (e) {}
  // Haxball açılışta gövdenin içini temizleyebiliyor: Menü silinirse 1 sn'lik döngüyü beklemeden hemen geri konur (kontrol çok ucuz)
  new MutationObserver(() => { if (simge && document.body && simge.parentNode !== document.body) { try { document.body.appendChild(simge); } catch (e) {} } }).observe(document, { childList: true, subtree: true });
  setInterval(() => {
    simgeKur();
    if (!simge) return;
    const v = oyunVar();
    if (v && ayar.hxSync !== !ayar.aktif && !setInterval.kicIlk) { setInterval.kicIlk = 1; setTimeout(() => hxRenkGizli(ayar.aktif), 1500); }
    // Menü butonu her Haxball ekranında görünür (başka bir stil gizleyemesin diye !important)
    for (const [k, v] of [['display', (haxUi() || oyunCercevesi()) ? 'inline-block' : 'none'], ['visibility', 'visible'], ['opacity', '1']]) simge.style.setProperty(k, v, 'important');
    if (simge.parentNode !== document.body && document.body) document.body.appendChild(simge);
  }, 1000);

  // Reklam alanı: üst sayfada Haxball dışı iframe'leri ve oyunun sağındaki boş sütunu kaldır
  if (window === window.top) setInterval(() => {
    const oyun = [...document.querySelectorAll('iframe')].find(f => /(^|\.)haxball\.com$/.test((() => { try { return new URL(f.src, location.href).hostname; } catch (e) { return ''; } })()));
    if (!oyun) return;
    let silindi = 0;
    for (const f of document.querySelectorAll('iframe,ins.adsbygoogle')) {
      if (f === oyun || f.contains(oyun)) continue;
      let h = ''; try { h = new URL(f.src || location.href, location.href).hostname; } catch (e) {}
      if (/(^|\.)haxball\.com$/.test(h) && f.tagName === 'IFRAME') continue;
      let a = f; while (a.parentElement && !a.parentElement.contains(oyun)) a = a.parentElement;
      if (a !== document.body && a !== document.documentElement && !a.contains(oyun)) { a.remove(); silindi++; }
    }
    const r = oyun.getBoundingClientRect();
    for (let a = oyun; a && a !== document.body; a = a.parentElement)
      for (const k of [...(a.parentElement ? a.parentElement.children : [])]) {
        if (k === a || !k.getBoundingClientRect || /^(SCRIPT|STYLE|LINK)$/.test(k.tagName)) continue;
        const b = k.getBoundingClientRect();
        if (b.width > 0 && b.left >= r.right - 2 && b.top < r.bottom && !k.contains(oyun)) { k.remove(); silindi++; }
      }
    if (silindi) oyun.style.width = '100%';
  }, 1000);
  // ---------- Replay: modern alt çubuk + kamera takibi (top / oyuncu) + takım halesi ----------
  (function () {
    const K = window.__kicKam = { secim: null, oda: null, aktif: false, halo: true, tak: new Map(), top: null };   // secim: null (oyunun kendi kamerası) | 'top' | oyuncu id
    K.halo = false;                                   // takım halesi kaldırıldı
    // Top kimden çıkıyor göstergesi: topun altına son dokunanın adı (yarı saydam, takım renginde). Ayar: Client > Video, localStorage 'kic-topyazi' ('0' = kapalı)
    const topYaziOku = () => { try { return localStorage.getItem('kic-topyazi') !== '0'; } catch (e) { return true; } };
    K.topYazi = topYaziOku(); K.son = null; K.topD = null; K.pv = null; K.adq = [];
    window.addEventListener('kic-topyazi', () => { K.topYazi = topYaziOku(); if (!K.topYazi) { K.son = null; K.adq = []; } });
    // Hayalet vuruş (extrapolation tahmini) gerçek durum gelene kadar, yani yaklaşık extrapolation + ping kadar sürer: bekleme süresi buna göre uzar.
    // Extrapolation değeri Haxball'un kendi kaydından (localStorage) okunur, sadece vuruş anında bakılır (bulunamazsa 0 sayılır); en az 150 ms.
    const exOku = () => {
      const t0 = performance.now(); if (K.exT && t0 - K.exT < 1000) return K.exD; K.exT = t0;
      try {
        let h = localStorage.getItem('extrapolation');                       // anahtar adı farklıysa adında "extrapol" geçen ilk kayıt alınır
        if (h === null) for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/extrapol/i.test(k)) { h = localStorage.getItem(k); break; } }
        const v = parseFloat(h); return (K.exD = v >= 0 && v <= 1000 ? v : 0);
      } catch (e) { return (K.exD = 0); }
    };
    // Adaylar sırayla bekler. Önceki aday gerçek çıkmazsa (hayalet vuruş) arkasından gelenler de ona bağlı olduğu için hepsi atılır:
    // hayalet vuruşla top başka oyuncuya "çarpmış" görünse bile o oyuncunun adı yazılmaz. v0 yoksa (salt temas) kuyruk boşsa hemen yazılır, doluysa sırada bekler.
    // Hata ayıklama kaydı: oyunda F12 konsoluna  __kicKam.log.join('\n')  yazınca son olaylar görünür (sadece olay anında dizi satırı eklenir)
    K.log = [];
    const kayit = (...a) => { K.log.push((performance.now() / 1000).toFixed(2) + ' ' + a.join(' ')); if (K.log.length > 60) K.log.shift(); };
    const adayYap = (s, v0, th) => {
      const q = K.adq, son = q[q.length - 1];
      if (!v0 && !q.length) { if (!K.son || K.son.ad !== s.ad) kayit('temas hemen', s.ad); K.son = s; return; }
      if (son && son.s.ad === s.ad) return;                                   // aynı oyuncunun art arda olayları tek aday sayılır (X basılı tutma)
      if (q.length >= 8) q.shift();
      // Başka adayın arkasına eklenenler, öndeki gerçek çıkarsa fazla beklemesin (en az 150 ms)
      if (v0) K.adT = performance.now();
      q.push({ s, th: th || 0.25, z: performance.now(), kontrol: !!v0, vx: v0 ? v0.x : 0, vy: v0 ? v0.y : 0, b: q.length ? 150 : Math.max(150, exOku() + 130) });
      kayit('aday', s.ad, v0 ? 'vurus/carpma' : 'temas', 'sira=' + q.length);
    };
    const TOP_RENK = ['#ff6b5e', '#5ea8ff'];
    const topYaziCiz = (c, a) => {
      const t = Array.from(String(K.son.ad || '')).slice(0, 16).join(''); if (!t) return;
      const m = c.getTransform ? c.getTransform() : null, sc = (m && Math.hypot(m.a, m.b)) || 1;      // ekrandaki boyut zoom'dan bağımsız kalsın
      c.save();
      c.globalAlpha = 0.5; c.font = '700 ' + (13 / sc) + 'px "Open Sans",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'top';
      const x = a.a.x, y = a.a.y + a.V + 5 / sc;
      c.lineJoin = 'round'; c.lineWidth = 3 / sc; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(t, x, y);
      c.fillStyle = TOP_RENK[K.son.t === 2 ? 1 : 0]; c.fillText(t, x, y);
      c.restore();
    };
    let kuruldu = false;
    // Çizim sınıfı (T) oluşturulurken örneği yakalanır; kamera hesabı (As), sınır kırpma (Go) ve disk çizimi (lm) sarılır
    Object.defineProperty(Object.prototype, 'Ya', {
      configurable: true, enumerable: false,
      set(v) {
        Object.defineProperty(this, 'Ya', { value: v, writable: true, enumerable: true, configurable: true });
        if (kuruldu) return;
        const p = Object.getPrototypeOf(this);
        if (!p || typeof p.As !== 'function' || typeof p.Rc !== 'function') return;
        kuruldu = true;
        const rc = p.Rc, as = p.As, go = p.Go, lm = p.lm;
        p.Rc = function (a) {
          K.oda = a;
          if (K.topYazi) {                                // son dokunan
            // Haxball'da gerçek temas: iki diskin merkez mesafesi = yarıçaplar toplamı (aralık 0). Vuruşta tuşa basılıysa ve aralık 4'ten küçükse top fırlar.
            // Yani sadece "yakın" olmak dokunmak değildir: (1) aralık ~0 ise temas, (2) topun hızı bir karede beklenmedik değiştiyse (vuruş / çarpma) en yakın oyuncu (<= 12) atar.
            try {
              const b = a.M && a.M.va && a.M.va.H[0];
              if (!b || !b.G) { K.son = null; K.topD = null; K.pv = null; K.adq = []; }
              else {
                K.topD = b;
                // YENİ YÖNTEM: topla oyuncu diskinin gerçek fizik çarpışmasını doğrudan yakala (hız/açı tahmini yok).
                // Disk sınıfındaki çarpışma fonksiyonları (yo / zo) sarılır; top ile oyuncu diski üst üste biniyorsa ve çağrı topun hızını değiştirdiyse o oyuncu aday olur.
                if (!K.colKur) {
                  K.colKur = true;
                  const dp = Object.getPrototypeOf(b);
                  for (const nm of ['yo', 'zo']) {
                    const o = dp[nm]; if (typeof o !== 'function' || o.__kic) continue;
                    const w = function (x) {
                      let oyn = null; const bt = K.topD, pm = K.pdm;
                      try {
                        if (bt && pm && K.topYazi && x && typeof x === 'object') {
                          const pd = this === bt ? (pm.has(x) ? x : null) : (x === bt && pm.has(this) ? this : null);
                          if (pd && Math.hypot(bt.a.x - pd.a.x, bt.a.y - pd.a.y) - (bt.V + pd.V) < 0.3) oyn = { pd, vx: bt.G.x, vy: bt.G.y };
                        }
                      } catch (e) {}
                      const r = o.apply(this, arguments);
                      if (oyn) {
                        try {
                          const ddx = bt.G.x - oyn.vx, ddy = bt.G.y - oyn.vy, z = K.pdm.get(oyn.pd);
                          if (z && Math.hypot(ddx, ddy) > 0.05) {
                            K.adT = performance.now();
                            const s2 = { ad: z.D, t: z.fa.ba }, dvm = Math.hypot(ddx, ddy);
                            // Extrapolation açıkken çarpışma tahmin (hayalet) olabilir: top gerçek durumda da o çarpmayla değiştiyse onaylanır.
                            // Extrapolation 0 ise hayalet olmaz, bekleyen aday yoksa hemen yazılır.
                            if (exOku() <= 0 && !K.adq.length) { if (!K.son || K.son.ad !== s2.ad) kayit('CARPISMA', nm, z.D, 'dv=' + dvm.toFixed(2)); K.son = s2; }
                            else adayYap(s2, { x: oyn.vx, y: oyn.vy }, Math.min(0.25, Math.max(0.1, dvm * 0.5)));
                          }
                        } catch (e) {}
                      }
                      return r;
                    };
                    w.__kic = true; dp[nm] = w; K.colOk = true;
                  }
                }
                // Vuruş (X) oyunun kendi 'vuruş yapıldı' çağrısından alınır: kesin kim vurdu bilinir (X basılı tutup gelen, vurup geçen de dahil)
                const sa = a.M && a.M.Sa;
                if (sa && !sa.__kicYi) {
                  const o = sa.yi;
                  sa.yi = function (p) { try { if (p && p.fa && p.fa.ba >= 1) { adayYap({ ad: p.D, t: p.fa.ba }, K.pv); K.kickF = true; K.kickN = p.D; } } catch (e) {} return o ? o.apply(this, arguments) : undefined; };
                  sa.__kicYi = true;
                }
                // Extrapolation'da oyun, senin vuruşunu önden tahmin eder: top bir an gidip gerçek durum gelince geri döner (topa kimse dokunmamıştır).
                // O yüzden vuruş hemen isim yapılmaz; ADAY_BEKLE ms sonra top hâlâ vuruşun gittiği yönde gidiyorsa (hız eski gidişatına dönmediyse) onaylanır.
                const simdi = performance.now();
                while (K.adq.length && simdi - K.adq[0].z >= K.adq[0].b) {
                  const k = K.adq.shift();
                  if (!k.kontrol) { K.son = k.s; kayit('onay temas', k.s.ad); continue; }                       // salt temas: öncesindeki adaylar geçti, yazılır
                  const ex = Math.pow(b.Ea, (simdi - k.z) * 0.06);                  // 60 fps fizik: eski hızın sürtünmeyle beklenen hâli
                  const sap = Math.hypot(b.G.x - k.vx * ex, b.G.y - k.vy * ex);
                  if (sap > k.th) { K.son = k.s; kayit('onay', k.s.ad, 'sapma=' + sap.toFixed(2)); }
                  else { kayit('RED', k.s.ad, 'sapma=' + sap.toFixed(2), 'kuyruk atildi=' + K.adq.length); K.adq.length = 0; break; }                                // hayalet: arkasından gelenler de atılır
                }
                const pvEski = K.pv;
                let dvx = 0, dvy = 0, darbe = false;
                if (K.pv) { dvx = b.G.x - K.pv.x * b.Ea; dvy = b.G.y - K.pv.y * b.Ea; darbe = Math.hypot(dvx, dvy) > 0.25; }
                K.pv = { x: b.G.x, y: b.G.y };
                const dv = Math.hypot(dvx, dvy) || 1;
                let en = null, ed = 1e9, sk = -2, sd = 1e9; const dbg = [];
                const yeniPp = {}, eskiPp = K.pp || {}, eb = K.pb; const pdN = new Map();
                for (const z of a.K) {
                  if (!z || !z.I || !z.fa || !(z.fa.ba >= 1)) continue;
                  yeniPp[z.Z] = { x: z.I.a.x, y: z.I.a.y }; pdN.set(z.I, z);
                  const px = b.a.x - z.I.a.x, py = b.a.y - z.I.a.y, dist = Math.hypot(px, py) || 1, d = dist - (z.I.V + b.V);
                  if (d < ed) { ed = d; en = z; }                                  // temas: en yakın
                  if (darbe) {                                                      // vuruş/çarpma: itme oyuncudan topa doğru olmalı
                    // vuruş bir önceki karede olur; X basılı koşan oyuncu vurup ilerler, o yüzden önceki kare konumlarına da bak
                    const adaylar = [[px, py, d]];
                    const ep = eskiPp[z.Z];
                    if (ep && eb) { const qx = eb.x - ep.x, qy = eb.y - ep.y; adaylar.push([qx, qy, (Math.hypot(qx, qy) || 1) - (z.I.V + b.V)]); }
                    for (const [qx, qy, qd] of adaylar) {
                      if (qd > 12) continue;
                      const ql = Math.hypot(qx, qy) || 1;
                      const cos = (dvx * qx + dvy * qy) / (dv * ql);
                      dbg.push(z.D + ' qd=' + qd.toFixed(1) + ' cos=' + cos.toFixed(2));
                      if (cos >= 0.5 && (cos > sk + 1e-6 || (Math.abs(cos - sk) <= 1e-6 && qd < sd))) { sk = cos; sd = qd; K.vur = z; }
                    }
                  }
                }
                K.pp = yeniPp; K.pb = { x: b.a.x, y: b.a.y }; K.pdm = pdN;
                if (darbe) kayit('darbe dv=' + dv.toFixed(2), 'kickF=' + !!K.kickF, 'en=' + (en ? en.D : '-') + ' ed=' + ed.toFixed(1), dbg.length ? dbg.join(' | ') : 'menzilde kimse yok');
                // Vuruş olayı (extrapolation'da her karede yeniden gelir) başka oyuncudan sekmeyi gizlemesin: çarpmayı asıl açıklayan kişi vurucu değilse o da aday olur
                if (K.kickF) { K.kickF = false; if (!K.colOk && darbe && sk >= 0.5 && K.vur && K.vur.D !== K.kickN) adayYap({ ad: K.vur.D, t: K.vur.fa.ba }, pvEski); }
                else if (!K.colOk && darbe && sk >= 0.5 && K.vur) adayYap({ ad: K.vur.D, t: K.vur.fa.ba }, pvEski);
                // Çarpmadan hemen sonraki salt temas (kalan geometri) çarpmayı yapanın adını ezmesin: 250 ms boyunca yoksayılır
                else if (!K.colOk && en && ed <= 0.6 && !(performance.now() - (K.adT || 0) < 250)) adayYap({ ad: en.D, t: en.fa.ba }, null);
              }
            } catch (e) {}
          }
          if (K.aktif && K.halo) {                       // bu karede disk -> takım eşlemesi (halo için)
            K.tak.clear();
            try { for (const z of a.K) if (z && z.I && z.fa) K.tak.set(z.I, z.fa.ba); K.top = a.M && a.M.va && a.M.va.H[0]; } catch (e) {}
          }
          return rc.apply(this, arguments);
        };
        p.As = function (c, g, n, l, d) {
          const s = K.secim;
          if (s == null || !K.aktif) return as.apply(this, arguments);
          d *= 4;                                                                         // takip ederken kamera daha sıkı izler (varsayılan çok yavaş kayıyor)
          if (s === 'top') return as.call(this, c, null, n, l, d);                       // disk yok: kamera topta
          const o = K.oda, pl = o && o.K && o.K.find(z => z && z.Z === s);
          if (!pl || !pl.I || !c.U) return as.apply(this, arguments);
          const eski = c.U.Ue; c.U.Ue = 1;                                               // "player" modu: kamera sadece o oyuncuda
          try { return as.call(this, c, pl.I, n, l, d); } finally { c.U.Ue = eski; }
        };
        if (typeof go === 'function') p.Go = function () {
          if (K.aktif && K.secim != null) return;                                         // takipte sahanın kenarına kırpma yok: seçilen hep tam ortada
          return go.apply(this, arguments);
        };
        if (typeof lm === 'function') p.lm = function (a, b) {
          if (K.aktif && K.halo && a && !(a.V < 0)) {
            let renk = null, ek = 0;
            if (a === K.top) { renk = '255,255,255'; ek = 0.85; }
            else { const t = K.tak.get(a); if (t === 1) renk = '229,88,77'; else if (t === 2) renk = '77,143,229'; }
            if (renk) {
              const c = this.c, x = a.a.x, y = a.a.y, r = a.V;
              c.save();
              orjBegin.call(c);
              const g = c.createRadialGradient(x, y, r * 0.9, x, y, r + 13);
              g.addColorStop(0, 'rgba(' + renk + ',1)'); g.addColorStop(0.35, 'rgba(' + renk + ',' + (0.85 + ek * 0.1) + ')'); g.addColorStop(1, 'rgba(' + renk + ',0)');
              c.fillStyle = g; c.ellipse(x, y, r + 13, r + 13, 0, 0, 6.283185307179586); orjFill.call(c);
              c.restore();
            }
          }
          const sonuc = lm.apply(this, arguments);
          if (K.topYazi && K.son && a && a === K.topD) { try { topYaziCiz(this.c, a); } catch (e) {} }
          return sonuc;
        };
      },
    });
    const orjBegin = CanvasRenderingContext2D.prototype.beginPath, orjFill = CanvasRenderingContext2D.prototype.fill;   // script.js sarmalayıcıları (top tespitini bozmasın diye sonArc sıfırlanır)

    const CSS = `
      .replay-controls-view{background:linear-gradient(180deg,rgba(18,24,29,.82),rgba(12,16,20,.94))!important;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
        border-top:1px solid rgba(255,255,255,.08)!important;box-shadow:0 -6px 20px rgba(0,0,0,.35);align-items:center}
      .replay-controls-view button{border:0!important;border-radius:8px!important;background:var(--kic-b,#244967)!important;color:#fff!important;transition:background .12s,transform .08s;cursor:pointer}
      .replay-controls-view button:hover{background:var(--kic-h,#2f6a9a)!important}
      .replay-controls-view button:active{transform:scale(.94)}
      .replay-controls-view [data-hook="spd"],.replay-controls-view [data-hook="time"]{color:#cfd8df;font-variant-numeric:tabular-nums;letter-spacing:.2px}
      .replay-controls-view .barbg{border-radius:6px!important;background:rgba(255,255,255,.14)!important;overflow:visible!important}
      .replay-controls-view .barbg .bar,.replay-controls-view .bar[data-hook="progbar"]{border-radius:6px!important;background:linear-gradient(90deg,var(--kic-b,#3b82c4),var(--kic-a,#7cc0ff))!important}
      .replay-controls-view .marker{border-radius:3px!important;box-shadow:0 0 0 1px rgba(0,0,0,.45)}
      .replay-controls-view .timetooltip{border-radius:6px!important;background:rgba(10,14,18,.95)!important;border:1px solid rgba(255,255,255,.12)!important;color:#fff!important}
      #kic-kamera{margin:0 8px;flex:none}
      #kic-kamera button{display:flex!important;align-items:center;gap:7px;padding:6px 10px 6px 9px!important;font:600 12px "Open Sans",Arial,sans-serif!important;white-space:nowrap;max-width:190px}
      #kic-kamera button svg{flex:none;opacity:.9}
      #kic-kamera button .ad{overflow:hidden;text-overflow:ellipsis}
      #kic-kamera button.acik{background:var(--kic-b,#2f5f86)!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.22)}
      #kic-kamera-panel{position:fixed;z-index:2147483000;min-width:210px;max-width:280px;max-height:min(60vh,420px);overflow:auto;padding:6px;border-radius:12px;
        background:rgba(21,27,32,.97);border:1px solid rgba(255,255,255,.1);box-shadow:0 10px 30px rgba(0,0,0,.55);font:13px "Open Sans",Arial,sans-serif;color:#e8ecf0;display:none}
      #kic-kamera-panel::-webkit-scrollbar{width:8px}#kic-kamera-panel::-webkit-scrollbar-thumb{background:var(--kic-b,#5a7d9c);border-radius:4px}
      #kic-kamera-panel .bas{padding:6px 8px 4px;font-size:10.5px;letter-spacing:.8px;text-transform:uppercase;color:#8fa0ad;font-weight:700}
      #kic-kamera-panel .oge{display:flex;align-items:center;gap:9px;padding:7px 9px;border-radius:8px;cursor:pointer;user-select:none}
      #kic-kamera-panel .oge:hover{background:rgba(255,255,255,.08)}
      #kic-kamera-panel .oge.sec{background:var(--kic-b,#2f5f86);color:#fff}
      #kic-kamera-panel .nokta{width:10px;height:10px;border-radius:50%;flex:none;background:#8a96a0;box-shadow:0 0 0 2px rgba(255,255,255,.12)}
      #kic-kamera-panel .nokta.k{background:#e5584d}#kic-kamera-panel .nokta.m{background:#4d8fe5}#kic-kamera-panel .nokta.t{background:#fff}
      #kic-kamera-panel .ayrac{height:1px;margin:6px 4px;background:rgba(255,255,255,.09)}
      #kic-kamera-panel .ad{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      #kic-kamera-panel .anahtar{width:30px;height:17px;border-radius:9px;background:rgba(255,255,255,.18);position:relative;flex:none;transition:background .15s}
      #kic-kamera-panel .anahtar:after{content:"";position:absolute;left:2px;top:2px;width:13px;height:13px;border-radius:50%;background:#fff;transition:left .15s}
      #kic-kamera-panel .anahtar.ac{background:var(--kic-b,#3b82c4)}#kic-kamera-panel .anahtar.ac:after{left:15px}`;
    const IKON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>';
    const OK = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
    let stil = null, kam = null, dugme = null, adEl = null, panel = null, imza = '';
    const sec = v => { K.secim = v; imza = ''; kapat(); listele(); };
    const kapat = () => { if (panel) panel.style.display = 'none'; };
    const ac = () => {
      if (!panel) {
        panel = document.createElement('div'); panel.id = 'kic-kamera-panel';
        document.body.appendChild(panel);
        document.addEventListener('mousedown', e => { if (panel.style.display === 'block' && !panel.contains(e.target) && !(kam && kam.contains(e.target))) kapat(); }, true);
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.style.display === 'block') { kapat(); e.stopPropagation(); } }, true);
      }
      panel.style.display = 'block'; imza = ''; listele();
      const r = dugme.getBoundingClientRect(), w = panel.offsetWidth;
      panel.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
      panel.style.bottom = (innerHeight - r.top + 8) + 'px';
    };
    const stilKur = () => {
      if (stil && stil.isConnected) return;
      const hedef = document.head || document.documentElement;
      if (!hedef) return;                              // sayfa daha başlamadı (preload erken çalışır): sonra tekrar denenir
      stil = document.createElement('style'); stil.id = 'kic-replay-css'; stil.textContent = CSS;
      hedef.appendChild(stil);
    };
    try { stilKur(); } catch (e) {}
    document.addEventListener('readystatechange', () => { try { stilKur(); } catch (e) {} });
    document.addEventListener('DOMContentLoaded', () => { try { stilKur(); } catch (e) {} });                                         // çubuk ekrana gelmeden önce hazır: eski çubuk bir an görünmesin
    const kur = bar => {
      stilKur();
      kam = document.createElement('div'); kam.id = 'kic-kamera';
      dugme = document.createElement('button'); dugme.title = 'Kamera takibi';
      dugme.innerHTML = IKON + '<span class="ad"></span>' + OK;
      adEl = dugme.querySelector('.ad');
      dugme.onclick = e => { e.stopPropagation(); panel && panel.style.display === 'block' ? kapat() : ac(); };
      kam.appendChild(dugme);
      bar.insertBefore(kam, bar.querySelector('[data-hook="leave"]') || null);
      imza = '';
    };
    const oge = (yazi, nokta, secili, tikla, oyuncu) => {
      const d = document.createElement('div'); d.className = 'oge' + (secili ? ' sec' : '');
      if (nokta) { const n = document.createElement('span'); n.className = 'nokta ' + nokta; d.appendChild(n); }
      const a = document.createElement('span'); a.className = 'ad'; a.textContent = yazi; if (oyuncu) a.setAttribute('data-kic-oyuncu', '1'); d.appendChild(a);
      d.onclick = tikla; return d;
    };
    function listele() {
      const o = K.oda, oy = o && o.K ? o.K.filter(z => z && z.I && z.D != null) : [];
      const sv = K.secim;
      if (sv != null && sv !== 'top' && !oy.some(z => z.Z === sv)) K.secim = null;           // oyuncu replay'den çıktı
      const im = oy.map(z => z.Z + ':' + z.D + ':' + (z.fa && z.fa.ba)).join('|') + '#' + K.secim + '#' + K.halo + '#' + (panel && panel.style.display);
      if (im === imza) return; imza = im;
      const secOy = K.secim != null && K.secim !== 'top' ? oy.find(z => z.Z === K.secim) : null;
      adEl.textContent = K.secim == null ? 'Otomatik' : K.secim === 'top' ? 'Top' : (secOy ? secOy.D : 'Otomatik');
      if (secOy) adEl.setAttribute('data-kic-oyuncu', '1'); else adEl.removeAttribute('data-kic-oyuncu');
      dugme.classList.toggle('acik', K.secim != null);
      if (!panel || panel.style.display !== 'block') return;
      panel.textContent = '';
      const b1 = document.createElement('div'); b1.className = 'bas'; b1.textContent = 'Kamera takibi'; panel.appendChild(b1);
      panel.appendChild(oge('Otomatik', '', K.secim == null, () => sec(null)));
      panel.appendChild(oge('Top', 't', K.secim === 'top', () => sec('top')));
      if (oy.length) {
        const ay = document.createElement('div'); ay.className = 'ayrac'; panel.appendChild(ay);
        const b2 = document.createElement('div'); b2.className = 'bas'; b2.textContent = 'Oyuncular'; panel.appendChild(b2);
        const ba = z => z.fa && z.fa.ba === 1 ? 0 : z.fa && z.fa.ba === 2 ? 1 : 2;
        const sirali = oy.map((z, i) => [z, i]).sort((p, q) => ba(p[0]) - ba(q[0]) || p[1] - q[1]).map(p => p[0]);
        for (const z of sirali) panel.appendChild(oge(z.D, z.fa && z.fa.ba === 1 ? 'k' : z.fa && z.fa.ba === 2 ? 'm' : '', K.secim === z.Z, () => sec(z.Z), true));
      }
    }
    const kontrol = () => {
      const bar = document.querySelector('.replay-controls-view');
      K.aktif = !!bar;
      if (bar && (!kam || !kam.isConnected)) { try { kur(bar); listele(); } catch (e) {} }
    };
    new MutationObserver(() => {                       // çubuk DOM'a girer girmez (ilk çizimden önce) kamera düğmesi de eklenir
      if ((!kam || !kam.isConnected) && document.querySelector('.replay-controls-view')) kontrol();
    }).observe(document, { childList: true, subtree: true });

    setInterval(() => {
      const bar = document.querySelector('.replay-controls-view');
      K.aktif = !!bar;
      if (!bar) { if (K.secim != null) K.secim = null; kam = null; if (panel) panel.style.display = 'none'; return; }          // replay bitince kamera normale döner
      if (!kam || !kam.isConnected) kur(bar);
      try { listele(); } catch (e) { console.error('[Iced Client] kamera listesi:', e); }
    }, 500);
  })();
  // ---------- Menü / oda listesi arka planı: koyu çizgili (orijinal yeşil çizgili zemin yerine) ----------
  // Zemini çizen elemanın CSS seçicisi bir kere bulunup kaydedilir; sonraki açılışlarda sadece sabit bir CSS kuralı vardır (zamanlayıcı / tarama yok).
  // İlk seferde bulana kadar (en fazla 30 sn) kısa süreli bir gözlemci çalışır, bulunca kapanır. localStorage 'kic-arkaplan' = '0' ise kapalı.
  (function arkaplan() {
    let kapali = false, kayitli = null;
    try { kapali = localStorage.getItem('kic-arkaplan') === '0'; kayitli = localStorage.getItem('kic-zemin-sec'); } catch (e) {}
    if (kapali) return;
    const DESEN = '{background-color:#101622!important;background-image:radial-gradient(ellipse at center,rgba(0,0,0,0) 35%,rgba(0,0,0,.55) 100%),repeating-linear-gradient(135deg,#101622 0,#101622 48px,#141c2b 48px,#141c2b 96px)!important;background-attachment:fixed!important;background-position:0 0!important;background-size:100% 100%,auto!important;background-repeat:no-repeat,repeat!important}';
    const stilYaz = sec => {
      const hedef = document.head || document.documentElement; if (!hedef) return false;
      let st = document.getElementById('kic-zemin-css');
      if (!st) { st = document.createElement('style'); st.id = 'kic-zemin-css'; hedef.appendChild(st); }
      st.textContent = 'html,body' + (sec && sec !== 'body' && sec !== 'html' ? ',' + sec : '') + DESEN; return true;
    };
    const sec = el => {
      if (el === document.body) return 'body';
      if (el === document.documentElement) return 'html';
      const sinif = Array.from(el.classList).filter(c => /^[\w-]+$/.test(c) && !/kic/i.test(c));
      if (el.id && /^[\w-]+$/.test(el.id)) return '#' + el.id;
      return el.tagName.toLowerCase() + sinif.map(c => '.' + c).join('');
    };
    const arkali = el => {
      const cs = getComputedStyle(el);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
      const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(cs.backgroundColor);
      return !!m && (m[4] === undefined || +m[4] > 0.5);
    };
    // kayıtlı seçici varsa: sadece sabit CSS (document-start'ta head yoksa ilk fırsatta yazılır)
    if (kayitli) {
      const yaz = () => { try { return stilYaz(kayitli); } catch (e) { return false; } };
      if (!yaz()) {
        const mo = new MutationObserver(() => { if (document.documentElement && yaz()) mo.disconnect(); });       // <html> oluşur oluşmaz, ilk çizimden önce
        mo.observe(document, { childList: true });
        document.addEventListener('readystatechange', yaz, { once: true });
      }
      return;
    }
    let bitti = false, obs = null, genis = false;
    const dur = () => { bitti = true; if (obs) obs.disconnect(); };
    const dene = () => {
      if (bitti || !document.querySelector('.roomlist-view, .choose-nickname-view')) return;       // sadece menü / oda listesi ekranlarında
      if (!genis) { genis = true; stilYaz(''); }                                                   // zemin html/body üzerindeyse bu da yeter
      for (const el of document.elementsFromPoint(innerWidth - 6, innerHeight - 6)) {              // sağ alt köşe: pencere / buton yok
        if (el.closest('[class*="kic"],[id*="kic"]') || el.tagName === 'CANVAS' || el.tagName === 'IFRAME') continue;
        if (!arkali(el)) continue;
        const r = el.getBoundingClientRect();
        if (el !== document.body && el !== document.documentElement && (r.width < innerWidth * 0.9 || r.height < innerHeight * 0.5)) continue;   // ekranı kaplamayan eleman değil
        const s = sec(el);
        if (document.querySelectorAll(s).length !== 1 && s !== 'body' && s !== 'html') continue;   // seçici tek elemanı göstermeli
        stilYaz(s); try { localStorage.setItem('kic-zemin-sec', s); } catch (e) {}
        dur(); return;
      }
    };
    obs = new MutationObserver(() => { try { dene(); } catch (e) {} });
    obs.observe(document, { childList: true, subtree: true });
    setTimeout(dur, 30000);
  })();
  // ---------- Üstteki "HaxBall News Play About Community" çubuğu kaldırılır (sadece ana sayfada, iframe'in üstündeki kardeş elemanlar gizlenir) ----------
  // Zamanlayıcı yok: sayfa yüklenince bir kere yapılır. Geri açmak için konsolda localStorage.setItem('kic-ust','1').
  (function ustCubuk() {
    if (window !== window.top) return;
    try { if (localStorage.getItem('kic-ust') === '1') return; } catch (e) {}
    let yapildi = false;
    const yap = () => {
      if (yapildi) return;
      const f = Array.from(document.querySelectorAll('iframe')).sort((a, b) => b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight)[0];
      if (!f || f.offsetWidth * f.offsetHeight < 200 * 200) return;                       // oyun iframe'i olmayan sayfalara dokunma
      yapildi = true;
      for (let n = f; n && n !== document.body; n = n.parentElement)
        for (let k = n.previousElementSibling; k; k = k.previousElementSibling)
          if (!/^(SCRIPT|STYLE|LINK|META)$/.test(k.tagName)) k.style.setProperty('display', 'none', 'important');
      const st = document.createElement('style'); st.id = 'kic-ust-css';
      st.textContent = 'html,body{margin:0!important;padding:0!important;overflow:hidden!important}';
      (document.head || document.documentElement).appendChild(st);
      f.style.setProperty('position', 'fixed', 'important'); f.style.setProperty('inset', '0', 'important');
      f.style.setProperty('width', '100%', 'important'); f.style.setProperty('height', '100%', 'important');
    };
    document.addEventListener('DOMContentLoaded', yap);
    window.addEventListener('load', yap);
    if (document.readyState !== 'loading') yap();
  })();
  // ---------- Menüdeki Haxball logosu (395x114) yerine HAXBALL2 CLIENT logosu ----------
  // Zamanlayıcı yok: menü ekranı gelince bir kere aranır (img ya da CSS arka planı), bulununca gözlemci kapanır (en fazla 30 sn).
  (function logoDegis() {
    try { if (localStorage.getItem('kic-logo') === '0') return; } catch (e) {}
    const LOGO = 'data:image/webp;base64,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';
    const BOYUT = (w, h) => Math.abs(w - 395) <= 2 && Math.abs(h - 114) <= 2;
    // Bir kere bulunan logonun CSS'i kaydedilir; sonraki açılışlarda <html> oluşur oluşmaz uygulanır (eski logo hiç görünmez)
    let kayit = null; try { kayit = JSON.parse(localStorage.getItem('kic-logo-kayit') || 'null'); } catch (e) {}
    const logoCssYaz = () => {
      if (!kayit || !kayit.css || document.getElementById('kic-logo-css') || !document.documentElement) return false;
      const st = document.createElement('style'); st.id = 'kic-logo-css'; st.textContent = kayit.css.split('%LOGO%').join(LOGO);
      (document.head || document.documentElement).appendChild(st); return true;
    };
    if (kayit && !logoCssYaz()) { const mo = new MutationObserver(() => { if (logoCssYaz()) mo.disconnect(); }); mo.observe(document, { childList: true }); }
    const secici = e => {
      if (e.id && /^[\w-]+$/.test(e.id)) return '#' + e.id;
      return e.tagName.toLowerCase() + Array.from(e.classList).filter(c => /^[\w-]+$/.test(c) && !/kic/i.test(c)).map(c => '.' + c).join('');
    };
    const kaydet = css => { try { localStorage.setItem('kic-logo-kayit', JSON.stringify({ css })); } catch (e) {} };
    let bitti = false, obs = null; const denendi = new Set();
    const dur = () => { bitti = true; if (obs) obs.disconnect(); };
    const uygula = el => {
      if (el.tagName === 'IMG') { const w = el.offsetWidth, h = el.offsetHeight; { const sr = el.getAttribute('src') || ''; if (sr && !/^data:/.test(sr)) kaydet('img[src="' + sr.replace(/["\\]/g, '\\$&') + '"]{content:url(%LOGO%)!important;width:' + w + 'px!important;height:' + h + 'px!important;object-fit:contain!important;transform:scale(1.3)!important}'); } el.style.setProperty('width', w + 'px', 'important'); el.style.setProperty('height', h + 'px', 'important'); el.style.setProperty('object-fit', 'contain', 'important'); el.style.setProperty('transform', 'scale(1.3)', 'important'); el.src = LOGO; }   // kutu aynı kalır, yerleşim kaymaz
      else { { const sc = secici(el); if (document.querySelectorAll(sc).length === 1) kaydet(sc + '{background-image:url(%LOGO%)!important;background-size:contain!important;background-repeat:no-repeat!important;background-position:center!important;transform:scale(1.3)!important}'); } el.style.setProperty('background-image', 'url(' + LOGO + ')', 'important'); el.style.setProperty('background-size', 'contain', 'important'); el.style.setProperty('background-repeat', 'no-repeat', 'important'); el.style.setProperty('background-position', 'center', 'important'); el.style.setProperty('transform', 'scale(1.3)', 'important'); }
      dur();
    };
    const dene = () => {
      if (bitti || !document.querySelector('.choose-nickname-view, .roomlist-view')) return;
      for (const im of document.querySelectorAll('img')) if (im.complete && BOYUT(im.naturalWidth, im.naturalHeight)) { uygula(im); return; }
      for (const el of document.querySelectorAll('div,span,a,header')) {                       // CSS arka plan olarak çizilmişse
        const bg = getComputedStyle(el).backgroundImage, m = /url\(["']?([^"')]+)["']?\)/.exec(bg || '');
        if (!m || m[1].startsWith('data:')) continue;
        const r = el.getBoundingClientRect(); if (r.width < 50 || r.width > 900) continue;
        if (denendi.has(m[1])) continue; denendi.add(m[1]);
        const t = new Image(); t.onload = () => { if (!bitti && BOYUT(t.naturalWidth, t.naturalHeight)) uygula(el); }; t.src = m[1];
      }
    };
    let bekle = 0;                                           // art arda gelen DOM değişikliklerinde en fazla 300 ms'de bir bak
    obs = new MutationObserver(() => { if (bekle || bitti) return; bekle = setTimeout(() => { bekle = 0; try { dene(); } catch (e) {} }, 300); });
    obs.observe(document, { childList: true, subtree: true });
    setTimeout(dur, 30000);
  })();
})();
