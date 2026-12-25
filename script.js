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
    const EN = {"Oda ara (link yapıştırırsan girer)": "Search rooms (paste a link to join)", "Oda kodunu yaz (ya da linki yapıştır)": "Type room code (or paste a link)", "Linke gir": "Join link", "Oda Arama ✅": "Room Search ✅", "Oda Arama ❌": "Room Search ❌", "Kamera takibi": "Camera follow", "Oyuncular": "Players", "Takım halesi": "Team halo", "Top": "Ball", "Kırmızı / mavi takım halesi ve beyaz top": "Red / blue team halo and white ball", "Kamera": "Camera", "Kamera takibi": "Camera follow", "Otomatik": "Auto", "⚽ Top": "⚽ Ball", "Durduruldu": "Stopped", "Önce listeden bir odaya tıkla": "First click a room in the list", "Döküm kopyalandı": "Dump copied", "Kopyalanamadı": "Could not copy", "● Rec başladı (bitirmek için R)": "● Rec started (press R to stop)", "■ Rec bitti": "■ Rec stopped", "Rec butonu bulunamadı": "Rec button not found", "Avatarlar gizlendi": "Avatars hidden", "Avatarlar açıldı": "Avatars shown", "Tuşu değiştir": "Change key", "Bir tuşa bas… (Esc: vazgeç)": "Press a key… (Esc: cancel)", "Avatarları gizle": "Hide avatars", "Hep şu takımda gör": "Always view as team", "Kapalı": "Off", "Klip için oyun alanı bulunamadı": "Game area not found for clip", "Bu client video kaydını desteklemiyor": "This client does not support video recording", "Klip kaydı başlatılamadı": "Could not start clip recording", "Klip boş kaldı": "Clip came out empty", "Klip kaydedildi": "Clip saved", "Gole git (5 sn öncesi)": "Go to goal (5 s before)", "Oto Giriş": "Auto Join", "Eşik": "Threshold", "Aralık (sn)": "Interval (s)", "Odaya otomatik katıl": "Auto-join room", "Durdur": "Stop", "Bir odaya tıkla": "Click a room", "Oda kodunu yaz (ya da linki yapıştır)": "Enter room code (or paste link)", "Linke gir": "Join link", "Varsayılan": "Default", "Koyu": "Dark", "Kırmızı": "Red", "Yeşil": "Green", "Mavi": "Blue", "Mor": "Purple", "Turuncu": "Orange", "Pembe": "Pink", "Sarı": "Yellow", "Turkuaz": "Teal", "Saf Siyah": "Pure Black", "Kömür": "Charcoal", "Gece": "Night", "Obsidyen": "Obsidian", "Gece Mavisi": "Midnight Blue", "Okyanus": "Ocean", "Zümrüt": "Emerald", "Orman": "Forest", "Şarap": "Wine", "Kızıl": "Crimson", "Bakır": "Copper", "Mor Gece": "Purple Night", "Gül": "Rose", "Koyu temalar": "Dark themes", "Özel zoom": "Custom zoom", "Klip kalitesi": "Clip quality", "Klip tuşuyla alınan kayıtlar bu kaliteyle kaydedilir. Yüksek kalite daha çok işlemci kullanır. Kayıt, oyunun çizdiği kare hızını geçemez (oyun 75 fps çiziyorsa 120 seçmek fark etmez).": "Clips taken with the clip key are recorded at this quality. Higher quality uses more CPU. Recording cannot exceed the game's frame rate (if the game draws 75 fps, choosing 120 makes no difference).", "İndirme klasörleri": "Download folders", "Klasör seçimi bu ortamda kullanılamıyor.": "Folder selection is not available in this environment.", "Değiştir": "Change", "Sıfırla": "Reset", "Rec klasörü": "Rec folder", "Klip klasörü": "Clip folder", "Makro": "Macro", "Bir tuşa bas…": "Press a key…", "Tetik tuşu (basılı tut)": "Trigger key (hold)", "Tuş seç": "Pick key", "Basılacak tuş": "Key to press", "✔ Kaydedildi": "✔ Saved", "Hız (saniyede basış)": "Speed (presses per second)", "Makroyu kapat": "Turn off macro", "Sohbet kısayolları": "Chat shortcuts", "Odadayken tuşa basınca mesaj otomatik gönderilir (sohbete yazarken çalışmaz).": "In a room, pressing the key sends the message automatically (does not work while typing in chat).", "+ Kısayol ekle": "+ Add shortcut", "Mesaj (örn. gg)": "Message (e.g. gg)", "Sil": "Delete", "✖ Rec kaydedilemedi": "✖ Could not save rec", "✔ Otomatik kaydedildi": "✔ Auto-saved", "Saha çizgisi kalınlığı": "Pitch line thickness", "Klasik": "Classic", "Modern": "Modern", "Neon": "Neon", "Çerçeveli": "Framed", "Afiş": "Banner", "Minimal": "Minimal", "Haxball (normal)": "Haxball (default)", "Maçkolik gol": "Maçkolik goal", "Stadyum borusu": "Stadium horn", "Tribün tezahürü": "Crowd chant", "Gol zili": "Goal bell", "Fanfar": "Fanfare", "Dinle": "Play", "Gol yazısı (Red Scores!)": "Goal text (Red Scores!)", "Dil": "Language", "Orijinal": "Original", "Türkçe": "Turkish", "Renk": "Color", "Takım rengi": "Team color", "Tema rengi": "Theme color", "Boyut": "Size", "Sesler": "Sounds", "Gol sesi": "Goal sound", "Kadife": "Velvet", "Futbol vuruşu": "Football kick", "Davul vuruşu": "Drum kick", "Tok vuruş": "Thud kick", "Bas vuruşu": "Bass kick", "Vuruş sesi": "Kick sound", "Vuruş sesi bulunamadı": "Kick sound not found", "Oto rec alınmayacak map adları (virgülle)": "Map names to skip auto rec (comma separated)", "Genel": "General", "Gol": "Goal", "Tema": "Theme", "Show empty filtresini hep kapalı tut": "Always keep the Show empty filter off", "Show locked filtresini hep kapalı tut": "Always keep the Show locked filter off", "Show full filtresini hep kapalı tut": "Always keep the Show full filter off", "Maç başına otomatik rec (\"Oto Rec\" klasörüne kaydedilir)": "Automatic rec per match (saved to the \"Oto Rec\" folder)", "Rec (kayıt) tuşu": "Rec (record) key", "Klip tuşu": "Clip key", "Otomatik güncelleme": "Automatic updates", "Önce odaya tıkla": "Click a room first", "★ Favori çıkar": "★ Unfavorite", "★ Favori ekle": "★ Add favorite", "Tüm odalar": "All rooms", "dizilim, diziliş, formation, lineup, penaltı, penalty": "formation, lineup, penalty", "Düz şerit": "Plain stripe", "V yaka (chevron)": "V-neck (chevron)", "Göğüs bandı": "Chest band", "Çapraz kuşak": "Diagonal sash", "İnce çizgili": "Thin stripes", "Yatay çizgili": "Horizontal stripes", "Blok desen": "Block pattern", "Yıldırım": "Lightning", "Çift çapraz": "Double diagonal", "Üçgen": "Triangle", "Fotoğraf kaydedilemedi (yer doldu). Birkaç fotoğrafı silip tekrar dene.": "Could not save photo (storage full). Delete a few photos and try again.", "🔥 Ateş": "🔥 Fire", "💠 Neon iz": "💠 Neon trail", "🌈 Gökkuşağı": "🌈 Rainbow", "⚡ Elektrik": "⚡ Electric", "🌈 Gökkuşağı iz": "🌈 Rainbow trail", "✨ Yıldız tozu": "✨ Stardust", "💨 Duman": "💨 Smoke", "🚀 Roket": "🚀 Rocket", "🖼️ Kendi resmim": "🖼️ My own image", "☄️ Alev topu": "☄️ Fireball", "🔵 Mavi alev": "🔵 Blue flame", "🧊 Buz topu": "🧊 Ice ball", "🔮 Plazma": "🔮 Plasma", "☣️ Zehir": "☣️ Poison", "🕳️ Kara delik": "🕳️ Black hole", "🔥 Turuncu": "🔥 Orange", "❤️ Kırmızı": "❤️ Red", "💙 Mavi": "💙 Blue", "💚 Yeşil": "💚 Green", "💜 Mor": "💜 Purple", "🩷 Pembe": "🩷 Pink", "⭐ Altın": "⭐ Gold", "🤍 Beyaz": "🤍 White", "🖤 Kara alev": "🖤 Black flame", "Düz renk": "Solid color", "Bulunamadı": "Not found", "Maç ya da replay oynarken sahadaki oyuncular burada görünür": "Players on the pitch show up here during a match or replay", "Fotoğraf seç": "Choose photo", "Maç başlayınca takımlar tespit edilir": "Teams are detected when the match starts", "Henüz forma yok, yukarıdan ekle": "No kits yet, add one above", "Ana renk": "Main color", "İkinci renk": "Second color", "Üçüncü renk": "Third color", "Dördüncü renk": "Fourth color", "Beşinci renk": "Fifth color", "Forma rengi": "Kit color", "Kırmızı takım forması önizleniyor": "Previewing red team kit", "Mavi takım forması önizleniyor": "Previewing blue team kit", "💾 Kaydet": "💾 Save", "Top resmini değiştir": "Change ball image", "Topa resim seç": "Choose ball image", "Resim kaydedilemedi (yer doldu).": "Could not save image (storage full).", "Saha resmini değiştir": "Change pitch image", "Saha resmi seç": "Choose pitch image", "Menü": "Menu", "Ayarlar": "Settings", "Özel FPS (0 = sınırsız)": "Custom FPS (0 = unlimited)", "Avatar fotoğrafları": "Avatar photos", "✕ Kapat": "✕ Close", "Yeşil noktalılar şu an sahada. Fotoğraflar isme göre kaydedilir, o oyuncu her maçta ve replay'de fotoğrafıyla görünür.": "Green-dot players are on the pitch right now. Photos are saved by name; that player appears with their photo in every match and replay.", "Listede olmayan bir oyuncu için adını yaz": "Type a name for a player who is not in the list", "+ Fotoğraf seç": "+ Choose photo", "Ara...": "Search...", "Sahada": "On pitch", "Fotoğrafı kaldır": "Remove photo", "Formalar": "Kits", "Forma adı": "Kit name", "+ Ekle": "+ Add", "🛠️ Forma oluşturucu": "🛠️ Kit builder", "Renk sayısı": "Number of colors", "Şeritler": "Stripes", "Hızlı": "Quick", "Yazı rengi": "Text color", "Açı": "Angle", "Renk kodunu yapıştır": "Paste color code", "Desen rengi": "Pattern color", "Hızlı:": "Quick:", "🎨 Desenler (": "🎨 Patterns (", "↩ Silinenleri geri getir": "↩ Restore deleted", "🚫 Deseni kaldır": "🚫 Remove pattern", "🛠️ Desen oluşturucu": "🛠️ Pattern builder", "Şekil": "Shape", "Çizgi": "Line", "Nokta": "Dot", "Kare": "Square", "Halka": "Ring", "Elmas": "Diamond", "Yıldız": "Star", "Artı": "Plus", "Dalga": "Wave", "Zikzak": "Zigzag", "Kalp": "Heart", "Altıgen": "Hexagon", "Çarpı": "Cross", "Kafes": "Lattice", "Yarım ay": "Crescent", "Hedef": "Target", "Şimşek": "Lightning bolt", "Aralık": "Spacing", "Dizilim": "Layout", "Kaydırmalı (tuğla gibi)": "Offset (brick-like)", "Ad": "Name", "Desen adı": "Pattern name", "Renkleri değiştir, önizlemeyi incele; ardından deseni seçili takıma uygula.": "Change the colors, check the preview, then apply the pattern to the selected team.", "Seçili takıma uygula": "Apply to selected team", "Takım Renkleri": "Team Colors", "👕 Forma": "👕 Kit", "Kendi formalarımı kullan": "Use my own kits", "Kırmızı takım": "Red team", "Desen": "Pattern", "Mavi takım": "Blue team", "Uygula": "Apply", "Ters çevir": "Swap", "📋 Formalar (": "📋 Kits (", "🖼️ Avatar fotoğrafları (": "🖼️ Avatar photos (", "⚽ Top": "⚽ Ball", "Efekt": "Effect", "Efekt opaklığı": "Effect opacity", "(kapalıysa odanın top rengi)": "(if off, the room's ball color)", "Görünüm": "Appearance", "Görünüm opaklığı": "Appearance opacity", "Alev halesi": "Flame halo", "İz": "Trail", "Yuvarlak": "Round", "Düz (dikdörtgen)": "Flat (rectangle)", "İz uzunluğu": "Trail length", "İz kalınlığı": "Trail thickness", "(iz ayarları Neon / Gökkuşağı iz efektinde çalışır)": "(trail settings work with the Neon / Rainbow trail effect)", "Sert şutta şok dalgası ve halka izi": "Shockwave and ring trail on hard shots", "🏟️ Saha": "🏟️ Pitch", "Kopyala": "Copy", "Kapat": "Close", "✔ Kopyalandı": "✔ Copied", "Yükleniyor": "Loading", "İstatistikler yükleniyor…": "Loading stats…", "Bu recte maç bulunamadı": "No match found in this rec", "Bu rec okunamadı": "Could not read this rec", "Topla oynama": "Possession", "Gol yok": "No goals", "Şut": "Shots", "İsabet": "On target", "Kurt.": "Saves", "Pas": "Pass", "Toplam": "Total", " (kk)": " (og)", "(kk)": "(og)", "⭐ Maçın adamı: ": "⭐ Man of the match: ", "gol": "goal", "asist": "assist", "En uzun pas serisi: ": "Longest pass streak: ", "Isı haritası  •  ": "Heat map  •  ", "Kick yerleri  •  ": "Kick spots  •  ", "Paslar  •  ": "Passes  •  ", "Şutlar  •  ": "Shots  •  ", "İsabetli şutlar  •  ": "Shots on target  •  ", "Kurtarışlar  •  ": "Saves  •  ", "dışarı": "off target", "isabetli": "on target", "Maç ": "Match "};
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
  if (!['yok', 'duz', 'resim', 'cim', 'koyucim', 'parke', 'salon', 'gece'].includes(ayar.saha)) ayar.saha = 'yok';

  // Performans testi: Client > Detay'dan açılınca tüm çizim kancaları pas geçilir (forma/top/saha temaları çalışmaz)
  let kancaKapali = false;
  const kancaOku = () => { try { kancaKapali = localStorage.getItem('kic-kanca-kapali') === '1'; } catch (e) {} };
  kancaOku(); window.addEventListener('kic-kanca', kancaOku);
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
    if (kancaKapali) return orj.fillRect.apply(this, arguments);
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
    if (kancaKapali) return orj.fill.apply(this, arguments);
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
      bitti(cv.toDataURL('image/jpeg', 0.8));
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
  const SAHA_TEMA = {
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
    const kutu = yeniBeyaz && yeniBeyaz.n > 1 ? yeniBeyaz : yeniKutu;
    if (kutu && kutu.n > 1) { sahaKutu = kutu; sahaKutuT = performance.now(); }
    yeniKutu = yeniBeyaz = null;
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
    const v = !!SAHA_TEMA[ayar.saha] && !kancaKapali && !boyaniyor && ctx.lineWidth === 3 && ctx.canvas.isConnected && ctx.canvas.width > 300;
    if (v) sahaCtx = ctx;
    return v;
  };
  function sahaDokuCiz(ctx) {
    const p = sahaDesen(ayar.saha); if (!p || !sahaKutu) return;
    const e = ctx.fillStyle; ctx.fillStyle = p;
    orj.fillRect.call(ctx, sahaKutu.x0, sahaKutu.y0, sahaKutu.x1 - sahaKutu.x0, sahaKutu.y1 - sahaKutu.y0);   // fillRect çizilmekte olan yolu bozmaz
    ctx.fillStyle = e;
  }
  P.moveTo = function (x, y) {
    if (sahaCizgisi(this)) {
      sahaKareIsle();
      if (!sahaDokuCizildi && !sahaIcDolu && sahaKutu && performance.now() - sahaKutuT < 1500) { sahaDokuCizildi = true; sahaDokuCiz(this); }
      kutuEkle(x, y);
    }
    return moveToOrj.apply(this, arguments);
  };
  P.lineTo = function (x, y) { if (sahaCizgisi(this)) kutuEkle(x, y); return lineToOrj.apply(this, arguments); };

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
    if (SAHA_TEMA[ayar.saha]) return orj.fillRect.apply(ctx, args);       // hazır temalar sahanın dışını boyamaz
    if (ayar.saha === 'resim') {
      const img = sahaResmi();
      return img ? resimDose(ctx, img) : orj.fillRect.apply(ctx, args);
    }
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
    if (ayar.saha === 'resim') {
      const img = sahaResmi();
      if (!img) return orj.fill.apply(ctx, args);
      ctx.save(); ctx.clip(); resimDose(ctx, img); ctx.restore();
      return;
    }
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
      <button id="hr-saha-foto" style="width:100%;margin-top:6px;display:none">Saha resmi seç</button>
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
      q('#hr-saha-renk').style.display = ayar.saha === 'duz' ? '' : 'none';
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
  function simgeKur() {
    if (simge || !document.body || !haxUi()) return;           // Haxball arayüzü olan sayfada her ekranda görünür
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
  setInterval(() => {
    simgeKur();
    if (!simge) return;
    const v = oyunVar();
    if (v && ayar.hxSync !== !ayar.aktif && !setInterval.kicIlk) { setInterval.kicIlk = 1; setTimeout(() => hxRenkGizli(ayar.aktif), 1500); }
    // Menü butonu her Haxball ekranında görünür (başka bir stil gizleyemesin diye !important)
    for (const [k, v] of [['display', haxUi() ? 'inline-block' : 'none'], ['visibility', 'visible'], ['opacity', '1']]) simge.style.setProperty(k, v, 'important');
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
          return lm.apply(this, arguments);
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
})();
