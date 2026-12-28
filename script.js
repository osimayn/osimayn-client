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
    const EN = {"Çizgi rengi": "Line color", "Top kimden çıkıyor göstergesi": "Show who touched the ball last", "Oda ara (link yapıştırırsan girer)": "Search rooms (paste a link to join)", "Oda kodunu yaz (ya da linki yapıştır)": "Type room code (or paste a link)", "Linke gir": "Join link", "Oda Arama ✅": "Room Search ✅", "Oda Arama ❌": "Room Search ❌", "Kamera takibi": "Camera follow", "Oyuncular": "Players", "Takım halesi": "Team halo", "Top": "Ball", "Kırmızı / mavi takım halesi ve beyaz top": "Red / blue team halo and white ball", "Kamera": "Camera", "Kamera takibi": "Camera follow", "Otomatik": "Auto", "⚽ Top": "⚽ Ball", "Durduruldu": "Stopped", "Önce listeden bir odaya tıkla": "First click a room in the list", "Döküm kopyalandı": "Dump copied", "Kopyalanamadı": "Could not copy", "● Rec başladı (bitirmek için R)": "● Rec started (press R to stop)", "■ Rec bitti": "■ Rec stopped", "Rec butonu bulunamadı": "Rec button not found", "Avatarlar gizlendi": "Avatars hidden", "Avatarlar açıldı": "Avatars shown", "Tuşu değiştir": "Change key", "Bir tuşa bas… (Esc: vazgeç)": "Press a key… (Esc: cancel)", "Avatarları gizle": "Hide avatars", "Hep şu takımda gör": "Always view as team", "Kapalı": "Off", "Klip için oyun alanı bulunamadı": "Game area not found for clip", "Bu client video kaydını desteklemiyor": "This client does not support video recording", "Klip kaydı başlatılamadı": "Could not start clip recording", "Klip boş kaldı": "Clip came out empty", "Klip kaydedildi": "Clip saved", "Gole git (5 sn öncesi)": "Go to goal (5 s before)", "Oto Giriş": "Auto Join", "Eşik": "Threshold", "Aralık (sn)": "Interval (s)", "Odaya otomatik katıl": "Auto-join room", "Durdur": "Stop", "Bir odaya tıkla": "Click a room", "Oda kodunu yaz (ya da linki yapıştır)": "Enter room code (or paste link)", "Linke gir": "Join link", "Varsayılan": "Default", "Koyu": "Dark", "Kırmızı": "Red", "Yeşil": "Green", "Mavi": "Blue", "Mor": "Purple", "Turuncu": "Orange", "Pembe": "Pink", "Sarı": "Yellow", "Turkuaz": "Teal", "Saf Siyah": "Pure Black", "Kömür": "Charcoal", "Gece": "Night", "Obsidyen": "Obsidian", "Gece Mavisi": "Midnight Blue", "Okyanus": "Ocean", "Zümrüt": "Emerald", "Orman": "Forest", "Şarap": "Wine", "Kızıl": "Crimson", "Bakır": "Copper", "Mor Gece": "Purple Night", "Gül": "Rose", "Koyu temalar": "Dark themes", "Özel zoom": "Custom zoom", "Klip kalitesi": "Clip quality", "Klip tuşuyla alınan kayıtlar bu kaliteyle kaydedilir. Yüksek kalite daha çok işlemci kullanır. Kayıt, oyunun çizdiği kare hızını geçemez (oyun 75 fps çiziyorsa 120 seçmek fark etmez).": "Clips taken with the clip key are recorded at this quality. Higher quality uses more CPU. Recording cannot exceed the game's frame rate (if the game draws 75 fps, choosing 120 makes no difference).", "İndirme klasörleri": "Download folders", "Klasör seçimi bu ortamda kullanılamıyor.": "Folder selection is not available in this environment.", "Değiştir": "Change", "Sıfırla": "Reset", "Rec klasörü": "Rec folder", "Klip klasörü": "Clip folder", "Makro": "Macro", "Bir tuşa bas…": "Press a key…", "Tetik tuşu (basılı tut)": "Trigger key (hold)", "Tuş seç": "Pick key", "Basılacak tuş": "Key to press", "✔ Kaydedildi": "✔ Saved", "Hız (saniyede basış)": "Speed (presses per second)", "Makroyu kapat": "Turn off macro", "Sohbet kısayolları": "Chat shortcuts", "Odadayken tuşa basınca mesaj otomatik gönderilir (sohbete yazarken çalışmaz).": "In a room, pressing the key sends the message automatically (does not work while typing in chat).", "+ Kısayol ekle": "+ Add shortcut", "Mesaj (örn. gg)": "Message (e.g. gg)", "Sil": "Delete", "✖ Rec kaydedilemedi": "✖ Could not save rec", "✔ Otomatik kaydedildi": "✔ Auto-saved", "Çizgi inceltme": "Line thinning", "Avatar kenarı inceltme": "Avatar outline thinning", "Klasik": "Classic", "Modern": "Modern", "Neon": "Neon", "Çerçeveli": "Framed", "Afiş": "Banner", "Minimal": "Minimal", "Haxball (normal)": "Haxball (default)", "Maçkolik gol": "Maçkolik goal", "Stadyum borusu": "Stadium horn", "Tribün tezahürü": "Crowd chant", "Gol zili": "Goal bell", "Fanfar": "Fanfare", "Dinle": "Play", "Gol yazısı (Red Scores!)": "Goal text (Red Scores!)", "Dil": "Language", "Orijinal": "Original", "Türkçe": "Turkish", "Renk": "Color", "Takım rengi": "Team color", "Tema rengi": "Theme color", "Boyut": "Size", "Sesler": "Sounds", "Gol sesi": "Goal sound", "Kadife": "Velvet", "Futbol vuruşu": "Football kick", "Davul vuruşu": "Drum kick", "Tok vuruş": "Thud kick", "Bas vuruşu": "Bass kick", "Vuruş sesi": "Kick sound", "Vuruş sesi bulunamadı": "Kick sound not found", "Oto rec alınmayacak map adları (virgülle)": "Map names to skip auto rec (comma separated)", "Genel": "General", "Gol": "Goal", "Tema": "Theme", "Show empty filtresini hep kapalı tut": "Always keep the Show empty filter off", "Show locked filtresini hep kapalı tut": "Always keep the Show locked filter off", "Show full filtresini hep kapalı tut": "Always keep the Show full filter off", "Maç başına otomatik rec (\"Oto Rec\" klasörüne kaydedilir)": "Automatic rec per match (saved to the \"Oto Rec\" folder)", "Rec (kayıt) tuşu": "Rec (record) key", "Klip tuşu": "Clip key", "Otomatik güncelleme": "Automatic updates", "Önce odaya tıkla": "Click a room first", "★ Favori çıkar": "★ Unfavorite", "★ Favori ekle": "★ Add favorite", "Tüm odalar": "All rooms", "dizilim, diziliş, formation, lineup, penaltı, penalty": "formation, lineup, penalty", "Düz şerit": "Plain stripe", "V yaka (chevron)": "V-neck (chevron)", "Göğüs bandı": "Chest band", "Çapraz kuşak": "Diagonal sash", "İnce çizgili": "Thin stripes", "Yatay çizgili": "Horizontal stripes", "Blok desen": "Block pattern", "Yıldırım": "Lightning", "Çift çapraz": "Double diagonal", "Üçgen": "Triangle", "Fotoğraf kaydedilemedi (yer doldu). Birkaç fotoğrafı silip tekrar dene.": "Could not save photo (storage full). Delete a few photos and try again.", "🔥 Ateş": "🔥 Fire", "💠 Neon iz": "💠 Neon trail", "🌈 Gökkuşağı": "🌈 Rainbow", "⚡ Elektrik": "⚡ Electric", "🌈 Gökkuşağı iz": "🌈 Rainbow trail", "✨ Yıldız tozu": "✨ Stardust", "💨 Duman": "💨 Smoke", "🚀 Roket": "🚀 Rocket", "🖼️ Kendi resmim": "🖼️ My own image", "☄️ Alev topu": "☄️ Fireball", "🔵 Mavi alev": "🔵 Blue flame", "🧊 Buz topu": "🧊 Ice ball", "🔮 Plazma": "🔮 Plasma", "☣️ Zehir": "☣️ Poison", "🕳️ Kara delik": "🕳️ Black hole", "🔥 Turuncu": "🔥 Orange", "❤️ Kırmızı": "❤️ Red", "💙 Mavi": "💙 Blue", "💚 Yeşil": "💚 Green", "💜 Mor": "💜 Purple", "🩷 Pembe": "🩷 Pink", "⭐ Altın": "⭐ Gold", "🤍 Beyaz": "🤍 White", "🖤 Kara alev": "🖤 Black flame", "Düz renk": "Solid color", "Bulunamadı": "Not found", "Maç ya da replay oynarken sahadaki oyuncular burada görünür": "Players on the pitch show up here during a match or replay", "Fotoğraf seç": "Choose photo", "Maç başlayınca takımlar tespit edilir": "Teams are detected when the match starts", "Henüz forma yok, yukarıdan ekle": "No kits yet, add one above", "Ana renk": "Main color", "İkinci renk": "Second color", "Üçüncü renk": "Third color", "Dördüncü renk": "Fourth color", "Beşinci renk": "Fifth color", "Forma rengi": "Kit color", "Kırmızı takım forması önizleniyor": "Previewing red team kit", "Mavi takım forması önizleniyor": "Previewing blue team kit", "💾 Kaydet": "💾 Save", "Top resmini değiştir": "Change ball image", "Topa resim seç": "Choose ball image", "Resim kaydedilemedi (yer doldu).": "Could not save image (storage full).", "Saha resmini değiştir": "Change pitch image", "Saha resmi seç": "Choose pitch image", "Menü": "Menu", "Ayarlar": "Settings", "Özel FPS (0 = sınırsız)": "Custom FPS (0 = unlimited)", "Avatar fotoğrafları": "Avatar photos", "✕ Kapat": "✕ Close", "Yeşil noktalılar şu an sahada. Fotoğraflar isme göre kaydedilir, o oyuncu her maçta ve replay'de fotoğrafıyla görünür.": "Green-dot players are on the pitch right now. Photos are saved by name; that player appears with their photo in every match and replay.", "Listede olmayan bir oyuncu için adını yaz": "Type a name for a player who is not in the list", "+ Fotoğraf seç": "+ Choose photo", "Ara...": "Search...", "Sahada": "On pitch", "Fotoğrafı kaldır": "Remove photo", "Formalar": "Kits", "Forma adı": "Kit name", "+ Ekle": "+ Add", "🛠️ Forma oluşturucu": "🛠️ Kit builder", "Renk sayısı": "Number of colors", "Şeritler": "Stripes", "Hızlı": "Quick", "Yazı rengi": "Text color", "Açı": "Angle", "Renk kodunu yapıştır": "Paste color code", "Desen rengi": "Pattern color", "Hızlı:": "Quick:", "🎨 Desenler (": "🎨 Patterns (", "↩ Silinenleri geri getir": "↩ Restore deleted", "🚫 Deseni kaldır": "🚫 Remove pattern", "🛠️ Desen oluşturucu": "🛠️ Pattern builder", "Şekil": "Shape", "Çizgi": "Line", "Nokta": "Dot", "Kare": "Square", "Halka": "Ring", "Elmas": "Diamond", "Yıldız": "Star", "Artı": "Plus", "Dalga": "Wave", "Zikzak": "Zigzag", "Kalp": "Heart", "Altıgen": "Hexagon", "Çarpı": "Cross", "Kafes": "Lattice", "Yarım ay": "Crescent", "Hedef": "Target", "Şimşek": "Lightning bolt", "Aralık": "Spacing", "Dizilim": "Layout", "Kaydırmalı (tuğla gibi)": "Offset (brick-like)", "Ad": "Name", "Desen adı": "Pattern name", "Renkleri değiştir, önizlemeyi incele; ardından deseni seçili takıma uygula.": "Change the colors, check the preview, then apply the pattern to the selected team.", "Seçili takıma uygula": "Apply to selected team", "Takım Renkleri": "Team Colors", "👕 Forma": "👕 Kit", "Kendi formalarımı kullan": "Use my own kits", "Kırmızı takım": "Red team", "Desen": "Pattern", "Mavi takım": "Blue team", "Uygula": "Apply", "Ters çevir": "Swap", "📋 Formalar (": "📋 Kits (", "🖼️ Avatar fotoğrafları (": "🖼️ Avatar photos (", "⚽ Top": "⚽ Ball", "Efekt": "Effect", "Efekt opaklığı": "Effect opacity", "(kapalıysa odanın top rengi)": "(if off, the room's ball color)", "Görünüm": "Appearance", "Görünüm opaklığı": "Appearance opacity", "Alev halesi": "Flame halo", "İz": "Trail", "Yuvarlak": "Round", "Düz (dikdörtgen)": "Flat (rectangle)", "İz uzunluğu": "Trail length", "İz kalınlığı": "Trail thickness", "(iz ayarları Neon / Gökkuşağı iz efektinde çalışır)": "(trail settings work with the Neon / Rainbow trail effect)", "Sert şutta şok dalgası ve halka izi": "Shockwave and ring trail on hard shots", "🏟️ Saha": "🏟️ Pitch", "Kopyala": "Copy", "Kapat": "Close", "✔ Kopyalandı": "✔ Copied", "Yükleniyor": "Loading", "İstatistikler yükleniyor…": "Loading stats…", "Bu recte maç bulunamadı": "No match found in this rec", "Bu rec okunamadı": "Could not read this rec", "Topla oynama": "Possession", "Gol yok": "No goals", "Şut": "Shots", "İsabet": "On target", "Kurt.": "Saves", "Pas": "Pass", "Toplam": "Total", " (kk)": " (og)", "(kk)": "(og)", "⭐ Maçın adamı: ": "⭐ Man of the match: ", "gol": "goal", "asist": "assist", "En uzun pas serisi: ": "Longest pass streak: ", "Isı haritası  •  ": "Heat map  •  ", "Kick yerleri  •  ": "Kick spots  •  ", "Paslar  •  ": "Passes  •  ", "Şutlar  •  ": "Shots  •  ", "İsabetli şutlar  •  ": "Shots on target  •  ", "Kurtarışlar  •  ": "Saves  •  ", "dışarı": "off target", "isabetli": "on target", "Maç ": "Match "};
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
      <label class="t">Çizgi rengi
        <span style="flex:1"></span><button type="button" id="hr-cizgi-sifir" title="Eski rengine dön" style="margin-right:6px">Sıfırla</button><input type="color" id="hr-cizgi-renk" value="#c7e6bd" style="width:40px;height:22px;padding:0;border:0;background:none;cursor:pointer"></label>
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
    {
      let kayitli = ''; try { kayitli = localStorage.getItem('kic-cizgi-renk') || ''; } catch (e) {}
      if (/^#[0-9a-f]{6}$/i.test(kayitli)) q('#hr-cizgi-renk').value = kayitli;
      const yaz = v => { try { localStorage.setItem('kic-cizgi-renk', v); } catch (e) {} window.dispatchEvent(new Event('kic-cizgi-renk')); };
      const renkIsle = e => yaz(e.target.value);
      q('#hr-cizgi-renk').addEventListener('input', renkIsle); q('#hr-cizgi-renk').addEventListener('change', renkIsle);
      q('#hr-cizgi-sifir').onclick = () => { q('#hr-cizgi-renk').value = '#c7e6bd'; yaz(''); };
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
    K.topYazi = topYaziOku(); K.son = null; K.topD = null; K.pv = null;
    window.addEventListener('kic-topyazi', () => { K.topYazi = topYaziOku(); if (!K.topYazi) K.son = null; });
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
              if (!b || !b.G) { K.son = null; K.topD = null; K.pv = null; }
              else {
                K.topD = b;
                // Vuruş (X) oyunun kendi 'vuruş yapıldı' çağrısından alınır: kesin kim vurdu bilinir (X basılı tutup gelen, vurup geçen de dahil)
                const sa = a.M && a.M.Sa;
                if (sa && !sa.__kicYi) {
                  const o = sa.yi;
                  sa.yi = function (p) { try { if (p && p.fa && p.fa.ba >= 1) { K.son = { ad: p.D, t: p.fa.ba }; K.kickF = true; } } catch (e) {} return o ? o.apply(this, arguments) : undefined; };
                  sa.__kicYi = true;
                }
                let dvx = 0, dvy = 0, darbe = false;
                if (K.pv) { dvx = b.G.x - K.pv.x * b.Ea; dvy = b.G.y - K.pv.y * b.Ea; darbe = Math.hypot(dvx, dvy) > 0.25; }
                K.pv = { x: b.G.x, y: b.G.y };
                const dv = Math.hypot(dvx, dvy) || 1;
                let en = null, ed = 1e9, sk = -2, sd = 1e9;
                const yeniPp = {}, eskiPp = K.pp || {}, eb = K.pb;
                for (const z of a.K) {
                  if (!z || !z.I || !z.fa || !(z.fa.ba >= 1)) continue;
                  yeniPp[z.Z] = { x: z.I.a.x, y: z.I.a.y };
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
                      if (cos >= 0.5 && (cos > sk + 1e-6 || (Math.abs(cos - sk) <= 1e-6 && qd < sd))) { sk = cos; sd = qd; K.vur = z; }
                    }
                  }
                }
                K.pp = yeniPp; K.pb = { x: b.a.x, y: b.a.y };
                if (K.kickF) K.kickF = false;
                else if (darbe && sk >= 0.5 && K.vur) K.son = { ad: K.vur.D, t: K.vur.fa.ba };
                else if (en && ed <= 0.6) K.son = { ad: en.D, t: en.fa.ba };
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
