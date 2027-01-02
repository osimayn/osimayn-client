// ==UserScript==
// @name         Haxball Oda Yardımcısı
// @namespace    hax-oda-yardimcisi
// @version      1.9
// @description  R = refresh, Show empty/locked hep kapalı, eşiğe düşünce odaya otomatik giriş
// @match        https://www.haxball.com/*
// @match        https://haxball.com/*
// @match        https://html5.haxball.com/*
// @all-frames   true
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // ---------- Ayarlar / durum ----------
  let T = 8800;                 // otomatik refresh aralığı (ms), panelden değişir
  try { T = parseInt(localStorage.getItem('hx-aralik'), 10) || 8800; } catch (e) {}
  const olcumler = [];          // son ölçülen aralıklar
  let sonGuncelleme = 0;        // liste en son ne zaman yenilendi
  let rSayac = 0;               // son yenilemeden beri kaç kere R basıldı
  let esik = 13;
  let hedef = null;
  let sonTiklanan = null;
  let spamTimer = null;
  let giriliyor = false;
  let panel = null;
  let oncekiN = null;           // hedef odanın bir önceki kişi sayısı

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---------- Butonlar ----------
  function butonBul(hook, yazi) {
    return $(`[data-hook="${hook}"]`) ||
      $$('button').find(b => b.textContent.trim().toLowerCase() === yazi);
  }
  const refreshBtn = () => butonBul('refresh', 'refresh');
  const joinBtn = () => butonBul('join', 'join room');
  const listeAcik = () => { const b = refreshBtn(); return !!(b && b.offsetParent !== null); };
  function refresh() { const b = refreshBtn(); if (b && listeAcik()) b.click(); }

  // ---------- Oda satırları ----------
  function satirlar() {
    return $$('tr').filter(tr =>
      tr.cells && tr.cells.length >= 4 &&
      /^\d+\s*\/\s*\d+$/.test(tr.cells[1].textContent.trim()));
  }
  const odaAdi = tr => tr.cells[0].textContent.trim();

  document.addEventListener('click', e => {
    if (panel && panel.contains(e.target)) return;
    const tr = e.target.closest && e.target.closest('tr');
    if (tr && tr.cells && tr.cells.length >= 4) {
      sonTiklanan = odaAdi(tr);
      if (!hedef) durum(`Seçili: ${sonTiklanan}`);
    }
  }, true);

  // ---------- Show empty / Show locked hep kapalı ----------
  let filtreTik = 0;
  setInterval(() => { filtreTik = 0; }, 10000);
  // dönüş: null = filtre bulunamadı, true = kapattı, false = zaten kapalıydı
  function filtreKapat(hook, yazi) {
    const adaylar = $$(`[data-hook="${hook}"]`).concat(
      $$('button, span, div, label').filter(e => e.textContent.trim() === yazi));
    const el = adaylar.find(e => e.querySelector('i')) || adaylar[0];
    if (!el) return null;
    const ikon = el.querySelector('i');
    const acik = ikon
      ? /ok|check/i.test(ikon.className) && !/cancel|off|empty/i.test(ikon.className)
      : el.classList.contains('selected') || el.textContent.includes('✔');
    if (acik) { el.click(); filtreTik++; return true; }
    return false;
  }
  const ls = (k, v) => { try { return localStorage.getItem(k) ?? v; } catch (e) { return v; } };
  let emptyKapali = ls('hx-fe', '1') === '1';    // ✔ = script Show empty'yi hep kapalı tutar
  let passKapali = ls('hx-fp', '1') === '1';     // ✔ = script Show locked'ı hep kapalı tutar
  let fullKapali = ls('hx-ff', '0') === '1';     // ✔ = script Show full'u hep kapalı tutar (varsayılan: dokunma)
  // Liste her açıldığında filtreler bir kez kapatılır; sen elle açarsan bir daha dokunulmaz
  let filtreZorla = true, oncekiAcik = false;
  document.addEventListener('click', e => {
    if (!e.isTrusted || !e.target.closest) return;
    const el = e.target.closest('[data-hook^="fil-"], button, span, div, label');
    if (el && (/^fil-/.test(el.dataset.hook || '') || /^show (empty|locked|full)$/i.test(el.textContent.trim()))) filtreZorla = false;
  }, true);
  setInterval(() => {
    const acik = listeAcik();
    if (acik && !oncekiAcik) { filtreZorla = true; filtreTik = 0; }
    oncekiAcik = acik;
    if (!acik || !filtreZorla || filtreTik >= 6) return;
    const sonuc = [];
    if (emptyKapali) sonuc.push(filtreKapat('fil-empty', 'Show empty'));
    if (passKapali) sonuc.push(filtreKapat('fil-pass', 'Show locked'));
    if (fullKapali) sonuc.push(filtreKapat('fil-full', 'Show full'));
    if (sonuc.length && sonuc.every(x => x === false)) filtreZorla = false;   // hepsi doğru durumda: işimiz bitti
  }, 400);

  // ---------- "XXXX players in YYY rooms" yazısını izle ----------
  let sayacEl = null, sonSayacYazi = '';
  function sayacBul() {
    if (sayacEl && sayacEl.isConnected) return sayacEl;
    const simdi = performance.now();
    if (simdi - (sayacBul.son || 0) < 500) return null;   // bulunamazsa her 15 ms'de değil, yarım saniyede bir ara
    sayacBul.son = simdi;
    if (!$('.roomlist-view')) return null;               // oda listesi ekranında değilsek tüm sayfayı tarama
    sayacEl = $$('span, div, p').find(e =>
      e.children.length === 0 && /^\d+\s+players?\s+in\s+\d+\s+rooms?$/i.test(e.textContent.trim())) || null;
    return sayacEl;
  }

  function sayacKontrol() {
    const el = sayacBul();
    if (!el) return;
    const yazi = el.textContent.trim();
    if (yazi === sonSayacYazi) return;
    const ilk = !sonSayacYazi;
    sonSayacYazi = yazi;
    if (!ilk) listeYenilendi();
  }
  // Oda listesindeyken 15 ms, oyundayken (yazı ekranda yokken) 500 ms'de bir bakar
  (function sayacDongu() {
    try { sayacKontrol(); } catch (e) {}
    setTimeout(sayacDongu, sayacEl && sayacEl.isConnected ? 15 : 500);
  })();

  function listeYenilendi() {
    const simdi = Date.now();
    if (rSayac >= 2 && sonGuncelleme) {
      const aralik = simdi - sonGuncelleme;
      if (aralik > 150 && aralik < 10000) {
        olcumler.push(aralik);
        if (olcumler.length > 8) olcumler.shift();
        const sirali = [...olcumler].sort((a, b) => a - b);
        aralikYaz(aralik, sirali[Math.floor(sirali.length / 2)]);
      }
    }
    sonGuncelleme = simdi;
    rSayac = 0;
    if (kronoBaslangic) kronoBaslangic = simdi;
    if (hedef) { kontrol(); sonrakiniKur(); }
  }

  // ---------- Canlı sayaç ----------
  let kronoBaslangic = 0, sonR = 0;
  function kronoCiz() {
    if (panel && kronoBaslangic) {
      const simdi = Date.now();
      const el = $('#hx-krono', panel);
      el.textContent = ((simdi - kronoBaslangic) / 1000).toFixed(2) + ' sn';
      if (simdi - sonR > 1500) { kronoBaslangic = 0; el.style.color = '#888'; }
      else el.style.color = '#ff0';
    }
    }
  requestAnimationFrame(kronoCiz);

  // ---------- Otomatik giriş ----------
  // Liste her yenilendiğinde (süre sıfırlanınca) oda sayısı eşik veya altındaysa girmeyi dener.
  // Oda listeden kaybolursa (kapanırsa) önceki sayı sıfırlanır.
  function kontrol() {
    if (!hedef || giriliyor) return;
    const tr = satirlar().find(t => odaAdi(t) === hedef);
    if (!tr) { oncekiN = null; durum(`${hedef}: listede yok`); return; }
    const [n, max] = tr.cells[1].textContent.replace(/\s/g, '').split('/').map(Number);
    durum(`${hedef}: ${n}/${max} (önceki: ${oncekiN ?? '-'})`);
    const uygun = n <= esik;          // süre sıfırlanınca (liste yenilenince) sayı eşik ve altındaysa girmeyi dene
    oncekiN = n;
    if (uygun && n < max) gir(tr);
  }

  let sonGirilen = null, sonGirisZamani = 0, tekrarBekliyor = false;
  function gir(tr) {
    giriliyor = true;
    sonGirilen = hedef;
    sonGirisZamani = Date.now();
    durdur(false);
    tr.click();
    tr.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    const j = joinBtn();
    if (j) j.click();
    durum(`GİRİLİYOR: ${sonGirilen}`);
    setTimeout(() => { giriliyor = false; }, 3000);
  }

  function baslat() {
    if (!sonTiklanan) { durum('Önce listeden bir odaya tıkla'); return; }
    T = Math.round((parseFloat($('#hx-aralik', panel).value.replace(',', '.')) || 8.8) * 1000);
    try { localStorage.setItem('hx-aralik', T); } catch (e) {}
    hedef = sonTiklanan;
    oncekiN = null;
    esik = parseInt($('#hx-esik', panel).value, 10) || 13;
    durum(`Senkronlanıyor: ${hedef}`);
    senkron();
  }

  function senkron() {
    temizle();
    if (!hedef) return;
    refresh();
    spamTimer = setInterval(refresh, 200);
  }

  function sonrakiniKur() {
    temizle();
    if (!hedef) return;
    spamTimer = setTimeout(() => {
      refresh();
      spamTimer = setTimeout(senkron, 1500);
    }, T);
  }

  function temizle() {
    clearInterval(spamTimer);
    clearTimeout(spamTimer);
    spamTimer = null;
  }

  function durdur(yaz = true) {
    temizle();
    if (yaz) { sonGirilen = null; tekrarBekliyor = false; }
    hedef = null;
    oncekiN = null;
    if (yaz) durum('Durduruldu');
  }

  // ---------- Kick yersen tekrar dene ----------
  let kickTara = 0;
  setInterval(() => {
    if (sonGirilen && Date.now() - sonGirisZamani < 60000 && Date.now() - (kickTara || 0) > 1000) {
      kickTara = Date.now();
      const kutu = $$('div').find(d => d.children.length < 6 &&
        /You were kicked/i.test(d.textContent) && /Disconnected/i.test(d.textContent));
      if (kutu) {
        const ok = $$('button', kutu).find(b => b.textContent.trim().toLowerCase() === 'ok');
        if (ok) { ok.click(); tekrarBekliyor = true; sonGirisZamani = 0; }
      }
    }
    if (tekrarBekliyor && listeAcik() && panel) {
      tekrarBekliyor = false;
      hedef = sonGirilen;
      sonTiklanan = sonGirilen;
      oncekiN = null;
      sonGuncelleme = 0;
      durum(`Kick yedin, tekrar: ${hedef}`);
      senkron();
    }
  }, 200);

  // Performans ölçümü: Ctrl+Shift+L başlatır, tekrar basınca bitirip raporu panoya kopyalar (motoru script.js'te)
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey && e.shiftKey && e.code === 'KeyL') || !window.__kicProf) return;
    e.preventDefault();
    const p = window.__kicProf;
    if (!p.acik) { p.baslat(); bildirim('Ölçüm başladı: normal oyna, bitince tekrar Ctrl+Shift+L'); return; }
    const rapor = p.bitir();
    try { navigator.clipboard.writeText(rapor).then(() => bildirim('Rapor kopyalandı, bana yapıştır'), () => bildirim('Kopyalanamadı')); } catch (er) { bildirim('Kopyalanamadı'); }
  }, true);

  // Destek: Ctrl+Shift+D = ekrandaki kutuların renk dökümünü panoya kopyalar
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey && e.shiftKey && e.code === 'KeyD')) return;
    e.preventDefault();
    const out = [];
    for (const el of document.querySelectorAll('.dialog *, .chatbox-view, .chatbox-view *, input[type=range]')) {
      const cs = getComputedStyle(el);
      if (cs.backgroundColor === 'rgba(0, 0, 0, 0)' && el.type !== 'range') continue;
      out.push(`${el.tagName.toLowerCase()}.${typeof el.className === 'string' ? el.className.trim().replace(/\s+/g, '.') : ''} | bg=${cs.backgroundColor} | op=${cs.opacity} | st=${(el.getAttribute('style') || '').slice(0, 80)} | ${el.children.length ? '' : el.textContent.trim().slice(0, 14)}`);
      if (el.type === 'range') out.push('  ' + el.parentElement.outerHTML.slice(0, 300));
      if (out.length > 150) break;
    }
    try { navigator.clipboard.writeText(out.join('\n')).then(() => bildirim('Döküm kopyalandı'), () => bildirim('Kopyalanamadı')); } catch (er) {}
  }, true);

  // ---------- Odada R = rec başlat / bitir ----------
  const recBul = () => $('[data-hook="rec-btn"]') || $$('button').find(b => /^(rec|record|stop rec|recording|stop recording)\b/i.test(b.textContent.trim()));
  const menuBul = () => $('[data-hook="menu"]') || $$('button').find(b => /^menu$/i.test(b.textContent.trim()));
  function bildirim(yazi) {
    let t = document.getElementById('kic-toast');
    if (!t) {
      t = document.createElement('div'); t.id = 'kic-toast';
      t.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:100001;background:#000c;color:#fff;padding:7px 16px;border-radius:5px;font:bold 14px "Open Sans",Arial,sans-serif;pointer-events:none;transition:opacity .3s';
      document.body.appendChild(t);
    }
    t.textContent = yazi; t.style.opacity = 1; clearTimeout(t.z); t.z = setTimeout(() => { t.style.opacity = 0; }, 2200);
  }
  // Menü aynı anda açılıp rec'e basılır ve kapanır: arada ekran çizilmediği için görünmez
  function recDegistir() {
    let b = recBul(), m = null;
    if (!b) { m = menuBul(); if (m) { m.click(); b = recBul(); } }
    if (b) { b.click(); bildirim(b.classList.contains('active') ? '● Rec başladı (bitirmek için R)' : '■ Rec bitti'); }
    else bildirim('Rec butonu bulunamadı');
    if (m) m.click();
  }
  const odadaMi = () => !listeAcik() && !!document.querySelector('canvas');

  // Tuş seçici açıkken başka kod odağı çalsa bile seçim iptal olmasın; sadece dışarı tıklayınca ya da Esc ile iptal
  function dinlemeBaslat(el, birak) {
    window.__kicTusDinliyor = true;
    el.__kicDis = ev => { if (ev.target !== el) birak(); };
    document.addEventListener('mousedown', el.__kicDis, true);
  }
  function dinlemeBitir(el) {
    window.__kicTusDinliyor = false;
    if (el.__kicDis) { document.removeEventListener('mousedown', el.__kicDis, true); el.__kicDis = null; }
  }

  // ---------- Nick ekranında klavye odağı: açılışta direkt yazılıp Enter'a basılabilsin ----------
  setInterval(() => {
    try {
      if (window.__kicTusDinliyor) return;                  // tuş seçilirken odağı çalma
      const ae = document.activeElement;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;   // SELECT: açık listenin odağını çalma, yoksa liste kapanır
      const ok = $$('button').find(b => b.textContent.trim() === 'Ok' && b.offsetParent !== null);
      const girdi = ok && $('input[type="text"], input:not([type])', ok.closest('.dialog') || ok.parentElement.parentElement || document);
      if (girdi && girdi.offsetParent !== null) { window.focus(); girdi.focus(); }
    } catch (e) {}
  }, 300);

  // ---------- Kayıt / klip göstergesi: skorbordun (üst çubuk) içinde, temaya uyumlu ----------
  function durumEl(id) {
    let el = document.getElementById(id);
    const bar = document.querySelector('.game-state-view .bar') || document.querySelector('.bar');
    if (!el) {
      el = document.createElement('div'); el.id = id; el.className = 'kic-durum';
      document.body.appendChild(el);
    }
    if (bar && el.parentElement !== bar) bar.appendChild(el);
    const bagli = !!bar;
    let stil = 'display:inline-flex;align-items:center;gap:6px;white-space:nowrap;pointer-events:none;color:#fff;font:bold 13px "Open Sans",Arial,sans-serif;'
      + 'padding:2px 8px;border-radius:4px;background:var(--kic-b,rgba(255,255,255,.14));';
    if (bagli) {
      // Çubuğun düzenini bozmasın: mutlak konum, skorbordun (çubuğun) tam ortası
      if (getComputedStyle(bar).position === 'static') bar.style.position = 'relative';
      stil += 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:5;';
    } else stil += 'position:fixed;top:6px;right:12px;z-index:100001;';
    el.style.cssText = stil;
    return el;
  }

  // ---------- Rec açıkken süre ----------
  let recBasi = 0, recSayac = null;
  function recGostergesi() { const el = document.getElementById('kic-rec'); if (el) el.remove(); }   // rec zaten Haxball'ın kendi menüsünde görünüyor
  // R tuşu da elle tıklama da aynı butondan geçer: tıklamadan sonra butonun durumuna bakılır
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-hook="rec-btn"]');
    if (b) setTimeout(() => recGostergesi(b.classList.contains('active')), 0);
  }, true);

  // ---------- Sohbet kısayolları: /ex 250 -> /extrapolation 250, /av -> /avatar ----------
  const KOMUTLAR = { ex: 'extrapolation', av: 'avatar' };
  function komutAc(e) {
    const t = e.target;
    if (!t || t.tagName !== 'INPUT' || e.key !== 'Enter') return;
    const m = /^\/(\w+)(?=\s|$)/.exec(t.value);
    if (m && KOMUTLAR[m[1].toLowerCase()]) t.value = '/' + KOMUTLAR[m[1].toLowerCase()] + t.value.slice(m[0].length);
  }
  for (const ad of ['keydown', 'keypress', 'keyup']) document.addEventListener(ad, komutAc, true);

  // ---------- Avatarları gizle / göster tuşu ----------
  const avatarGizliMi = () => ls('kic-numara', '0') === '1';
  const avatarTusu = () => ls('kic-numara-tus', 'KeyH');
  const tusAdi = k => k.replace(/^(Key|Digit)/, '');
  // oyunun ve client'ın kullandığı tuşlar seçilemez
  const TUS_VARSAYILAN = { 'kic-numara-tus': 'KeyH', 'kic-rec-tus': 'KeyR', 'kic-klip-tus': 'KeyK', 'kic-zoom-kucult': 'KeyQ', 'kic-zoom-buyut': 'KeyE', 'kic-makro-tus': '' };
  const recTusu = () => ls('kic-rec-tus', 'KeyR');
  const klipTusu = () => ls('kic-klip-tus', 'KeyK');
  const DOLU_TUS = /^(Key[WASDXR]|Arrow\w+|Space|Enter|Tab|Digit[0-4]|(Control|Shift|Alt|Meta)(Left|Right)|Numpad0)$/;
  function tusKullanimda(kod, anahtar) {
    if (kod === TUS_VARSAYILAN[anahtar]) return Object.keys(TUS_VARSAYILAN).some(k => k !== anahtar && ls(k, TUS_VARSAYILAN[k]) === kod);
    if (DOLU_TUS.test(kod) || tuslar()[kod]) return true;
    return Object.keys(TUS_VARSAYILAN).some(k => k !== anahtar && ls(k, TUS_VARSAYILAN[k]) === kod);
  }
  function avatarAyarla(gizle) {
    try { localStorage.setItem('kic-numara', gizle ? '1' : '0'); } catch (e) {}
    window.dispatchEvent(new Event('kic-numara'));          // script.js formaları yeniden boyar
  }
  document.addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.code !== avatarTusu()) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;   // sohbete yazarken çalışmasın
    e.preventDefault();
    avatarAyarla(!avatarGizliMi());
    bildirim(avatarGizliMi() ? 'Avatarlar gizlendi' : 'Avatarlar açıldı');
  }, true);

  // Sadece tuş seçtiren satır (Rec ve Klip tuşları)
  function tusSatiri(baslik, anahtar) {
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;gap:10px;align-items:center;padding:7px 2px;user-select:none';
    const yz = document.createElement('span'); yz.textContent = baslik; yz.style.cssText = 'flex:1;padding-left:26px';
    const tus = document.createElement('button');
    tus.title = 'Tuşu değiştir';
    tus.style.cssText = 'background:#244967;color:#fff;border:0;border-radius:4px;padding:4px 10px;cursor:pointer;font:inherit';
    const tusCiz = () => { tus.textContent = 'Tuş: ' + tusAdi(ls(anahtar, TUS_VARSAYILAN[anahtar])); };
    let dinle = null;
    const birak = () => { if (dinle) window.removeEventListener('keydown', dinle, true); dinle = null; dinlemeBitir(tus); tusCiz(); };
    tus.onclick = () => {
      if (dinle) return birak();
      tus.textContent = 'Bir tuşa bas… (Esc: vazgeç)';
      dinle = e => {
        if (!d.isConnected) return birak();
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.code === 'Escape') return birak();
        if (tusKullanimda(e.code, anahtar)) { tus.textContent = tusAdi(e.code) + ' kullanımda, başka tuş'; return; }
        try { localStorage.setItem(anahtar, e.code); } catch (er) {}
        birak();
      };
      window.addEventListener('keydown', dinle, true); dinlemeBaslat(tus, birak);
    };
    tusCiz(); d.append(yz, tus);
    return d;
  }

  function avatarSatiri() {
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;gap:10px;align-items:center;padding:7px 2px;user-select:none';
    const sol = document.createElement('div'); sol.style.cssText = 'display:flex;gap:10px;align-items:center;cursor:pointer;flex:1';
    const ik = document.createElement('span'); ik.style.cssText = 'width:16px;text-align:center';
    const yz = document.createElement('span'); yz.textContent = 'Avatarları gizle';
    const tus = document.createElement('button');
    tus.title = 'Tuşu değiştir';
    tus.style.cssText = 'background:#244967;color:#fff;border:0;border-radius:4px;padding:4px 10px;cursor:pointer;font:inherit';
    const ciz = () => { ik.textContent = avatarGizliMi() ? '✔' : '✖'; };
    const tusCiz = () => { tus.textContent = 'Tuş: ' + tusAdi(avatarTusu()); };
    sol.onclick = () => avatarAyarla(!avatarGizliMi());
    let dinle = null;
    const birak = () => { if (dinle) window.removeEventListener('keydown', dinle, true); dinle = null; dinlemeBitir(tus); tusCiz(); };
    tus.onclick = () => {
      if (dinle) return birak();
      tus.textContent = 'Bir tuşa bas… (Esc: vazgeç)';
      dinle = e => {
        if (!d.isConnected) return birak();                  // pencere kapanmış
        e.preventDefault(); e.stopImmediatePropagation();    // Haxball bu tuşu görmesin
        if (e.code === 'Escape') return birak();
        if (tusKullanimda(e.code, 'kic-numara-tus')) { tus.textContent = tusAdi(e.code) + ' kullanımda, başka tuş'; return; }
        try { localStorage.setItem('kic-numara-tus', e.code); } catch (er) {}
        birak();
      };
      window.addEventListener('keydown', dinle, true); dinlemeBaslat(tus, birak);
    };
    const yenile = () => { if (!d.isConnected) window.removeEventListener('kic-numara', yenile); else ciz(); };
    window.addEventListener('kic-numara', yenile);
    ciz(); tusCiz(); sol.append(ik, yz); d.append(sol, tus);
    return d;
  }

  // ---------- Hep aynı takımdan gör ----------
  // Saha, çizgiler ve logo olduğu gibi kalır; sadece diskler (oyuncu, top), isimler, oklar ve kamera sağ-sol aynalanır
  const gorus = { secim: ls('kic-gorus', 'yok'), takim: null, ters: false };   // 'yok' | 'kirmizi' | 'mavi'
  let gorusHaricDurum = false;                 // şu anki map, "hep takımda gör" istisna listesinde mi
  function tersAyarla(v) {
    if (v === gorus.ters) return;
    gorus.ters = window.__kicTers = v;
    queueMicrotask(() => {                                   // formalar, skor tablosu ve oklar yeni tarafa göre boyansın
      document.documentElement.classList.toggle('kic-ayna', v);
      window.dispatchEvent(new Event('kic-numara'));
    });
  }
  // Oyun zoomu açıkken ekran dışı okları: oyun bunları zoomsuz ekranın kenarına koyar, gerçek kenara taşınır
  // Oyun zoomu: sadece oyunun çizdiği saha büyür/küçülür, menüler ve sayfa düzeni olduğu gibi kalır (Client ayarları > Video > Zoom)
  let kanvasZoom = (() => { try { const v = parseFloat(localStorage.getItem('kic-oyun-zoom')); return Number.isFinite(v) ? Math.min(3, Math.max(0.3, v)) : 1; } catch (e) { return 1; } })();
  const sik = (v, m) => Math.max(-m, Math.min(m, v));
  function okTasi(s, x, y, aci) {
    const [cx, cy] = s.cam, [w1, h1] = s.eski, [w2, h2] = s.yeni;
    let hedef = null, en = 40;                       // okun gösterdiği disk (bir önceki karedeki konumlardan)
    for (const [px, py] of s.onceki) {
      const ax = cx + sik(px - cx, w1), ay = cy + sik(py - cy, h1);
      const fark = Math.atan2(py - ay, px - ax) - aci;
      const hata = Math.hypot(ax - x, ay - y) + 10 * Math.abs(Math.atan2(Math.sin(fark), Math.cos(fark)));
      if (Math.hypot(px - ax, py - ay) > 25 && hata < en) { en = hata; hedef = [px, py, x - ax, y - ay]; }
    }
    if (!hedef) return null;                                  // eşleşen disk bulunamadı
    const [px, py, kx, ky] = hedef;
    const nx = cx + sik(px - cx, w2), ny = cy + sik(py - cy, h2);
    if (Math.hypot(px - nx, py - ny) <= 30) return false;     // artık ekranda görünüyor: ok yok
    return [nx + kx, ny + ky, Math.atan2(py - ny, px - nx)];
  }
  // Hangi diski gösterdiği bulunamayan ok kaybolmasın: eski kenara yaslıysa yeni (daha geniş) kenara taşınır
  // Oyun, sohbet alanını görünmeyen yer sayıp orada kalan oyuncular için ok çiziyor. Okun gösterdiği oyuncu (bir önceki karedeki
  // konumlarından, okun yönü boyunca bulunur) ekranın altında hâlâ görünüyorsa ok çizilmez. Oyuncu bulunamazsa ok yine çıkar.
  // Sohbet kutusunun ekrandaki yeri ve opaklığı (0,25 sn önbellek): sohbetin arkasında kalan oyuncunun oku, sohbet belirgin olduğu sürece gösterilir
  const sohbetOn = { t: 0, r: null, op: 1 };
  function sohbetKutusu() {
    const t = performance.now();
    if (t - sohbetOn.t < 250) return sohbetOn;
    sohbetOn.t = t; sohbetOn.r = null;
    try {
      const el = document.querySelector('.game-view .chatbox-view') || document.querySelector('.chatbox-view');
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 20 && r.height > 20) {
          sohbetOn.r = r;
          const op = chatOp !== null ? chatOp : parseFloat(getComputedStyle(el).opacity);
          sohbetOn.op = Number.isFinite(op) ? op : 1;
        }
      }
    } catch (e) {}
    return sohbetOn;
  }
  function okChatAltinda(s, x, y, aci, cv) {
    if (!s.onceki || !s.cam || !s.olcek || s.ty == null || !s.W) return false;
    const dx = Math.cos(aci), dy = Math.sin(aci), h = s.olcek;
    for (const [px, py] of s.onceki) {
      const vx = px - x, vy = py - y;
      if (vx * dx + vy * dy < 20 || Math.abs(vx * dy - vy * dx) > 8) continue;          // okun doğrultusunda olmalı
      const ex = s.W / 2 + (px - s.cam[0]) * h, ey = s.ty + (py - s.cam[1]) * h;
      if (ey > s.ty && ey <= s.H - 6 && ex >= 6 && ex <= s.W - 6) {
        const k = cv && sohbetKutusu();
        if (k && k.r && k.op >= 0.3) {                      // sohbet belirgin: oyuncu sohbetin arkasındaysa (tam görünmüyorsa) ok gösterilir
          const cr = cv.getBoundingClientRect(), o2 = cr.width && s.W ? cr.width / s.W : 1, m = 15 * h * o2;
          const cx = cr.left + ex * o2, cy = cr.top + ey * o2;
          if (cx + m > k.r.left && cx - m < k.r.right && cy + m > k.r.top && cy - m < k.r.bottom) continue;
        }
        return true;
      }
    }
    return false;
  }
  function okYedek(s, x, y, aci) {
    const [cx, cy] = s.cam, [w1, h1] = s.eski, [w2, h2] = s.yeni;
    const kx = Math.abs(x - cx) >= w1 - 4, ky = Math.abs(y - cy) >= h1 - 4;
    return [kx ? cx + Math.sign(x - cx) * w2 : x, ky ? cy + Math.sign(y - cy) * h2 : y, aci];
  }
  (function () {
    const P = CanvasRenderingContext2D.prototype;
    const { resetTransform: rt, translate: tr, scale: sc, rotate: ro, save, restore, arc, drawImage: di } = P;
    const durum = new WeakMap();
    const d = c => { let s = durum.get(c); if (!s) durum.set(c, s = { derin: 0 }); return s; };
    let ic = 0;   // script.js'in boyama sırasında yaptığı kendi çizimleri aynalanmasın
    const aktif = s => s.dunya && gorus.ters && !ic;   // dunya = sahne çiziliyor (yazılar ve paneller hariç)

    P.resetTransform = function () {
      const s = d(this.canvas);
      if (!s.derin) s.dunya = false;
      s.ilk = !s.kare; s.hazir = false;
      if (!s.kare) { s.kare = true; s.derin = 0; s.dunya = false; queueMicrotask(() => { s.kare = false; }); }
      return rt.apply(this, arguments);
    };
    P.save = function () { const s = d(this.canvas); if (!ic) { s.derin++; s.kayit = true; } return save.apply(this, arguments); };
    P.restore = function () { const s = d(this.canvas); if (!ic) { s.derin--; s.kayit = false; } return restore.apply(this, arguments); };
    P.translate = function (x, y) {
      const s = d(this.canvas);
      if (!ic) {
        s.hazir = s.ilk && this.canvas.isConnected && this.canvas.width > 300 && x === this.canvas.width / 2;
        s.ilk = false;
        s.son = null;
        if (s.dunya && s.kamera) s.cam = [-x, -y];
        else if (s.dunya && s.kayit) s.son = [x, y];
        else if (s.ilk === false && s.hazir) s.ty = y;
        // kamera kaydırması, ya da save() sonrası disk / ok konumu
        if (aktif(s) && (s.kamera || s.kayit)) x = -x;
        s.kamera = s.kayit = false;
      }
      return tr.call(this, x, y);
    };
    P.scale = function (a, b) {
      const s = d(this.canvas);
      if (!ic) {
        s.kayit = false; s.son = null;
        if (s.hazir && a === b) {             // sahne çizimi başlıyor
          s.hazir = false; s.dunya = s.kamera = true;
          s.onceki = s.diskler || []; s.diskler = []; s.okNo = 0;
          s.W = this.canvas.width; s.H = this.canvas.height; s.olcek = a; window.__kicOlcek = { a, cv: this.canvas };
          const W = this.canvas.width, H = this.canvas.height, h = a / kanvasZoom;     // h: oyunun zoomsuz ölçeği
          const bosluk = (H - 2 * s.ty) * 135 / 65;                                  // üst skor + alt sohbet alanı
          s.eski = [W / h / 2 - 25, (H - bosluk) / h / 2 - 25];
          s.yeni = [W / a / 2 - 25, H / a / 2 - 25];                                 // gerçek görünen alan: şeffaf sohbetin altı da görünür sayılır (tarayıcı zoomu gibi)
          tersAyarla(gorus.secim !== 'yok' && !!gorus.takim && gorus.takim !== gorus.secim && !gorusHaricDurum);
        }
      }
      return sc.call(this, a, b);
    };
    P.rotate = function (a) {                 // ekran dışı oyuncu oklarının yönü
      const s = d(this.canvas), son = s.son;
      if (ic || !s.dunya || !son) return ro.call(this, a);
      s.son = null;
      const m = gorus.ters ? -1 : 1;
      // Her okun kısa süre önce görünüp görünmediği tutulur: oyuncu ekranın köşesinde ileri geri giderken ok bir görünüp bir kaybolmasın
      const simdi = Date.now(), no = s.okNo = (s.okNo || 0) + 1, zam = s.okZaman || (s.okZaman = []);
      let gizle = false, yeni = null;
      if (kanvasZoom === 1) gizle = okChatAltinda(s, son[0], son[1], a, this.canvas);       // oyuncu sohbetin altında ama ekranda görünüyor: ok yok
      else {
        yeni = okTasi(s, son[0], son[1], a);
        if (yeni === null && s.cam) yeni = okYedek(s, son[0], son[1], a);
        if (!yeni) gizle = true;                              // ekranın çok dışına ya da artık ekranda: görünmez
      }
      // Sadece oyun zoomu açıkken: yeni gizlendiyse hemen gizleme, 0,4 sn gözüksün (titremeyi keser).
      // Zoom 1'de gizleme kararı "oyuncu sohbetin altında görünüyor" demek; orada bekleme yapılırsa sohbet altındaki oyuncuların okları sürekli geri gelir.
      if (kanvasZoom !== 1) {
        if (gizle && simdi - (zam[no] || 0) < 400) gizle = false;
        else if (!gizle) zam[no] = simdi;
      }
      if (gizle) tr.call(this, 1e7, 0);
      else if (yeni) { tr.call(this, m * (yeni[0] - son[0]), yeni[1] - son[1]); a = yeni[2]; }
      return ro.call(this, m < 0 ? Math.PI - a : a);
    };
    P.arc = function (x, y, r, a, b) {        // tam daireler = diskler
      const g = [...arguments];
      const s = d(this.canvas);
      if (!ic && s.dunya && a === 0 && b === 2 * Math.PI) {
        if (r <= 40) s.diskler.push([x, y]);
        if (gorus.ters) g[0] = -x;
      }
      return arc.apply(this, g);
    };
    P.drawImage = function (img) {
      const g = [...arguments];
      if (aktif(d(this.canvas))) {
        if (g.length === 9 && g[3] === 160 && g[4] === 34) g[5] = -g[5] - g[7];   // isim
        else if (g.length === 3) g[1] = -g[1] - img.width;                        // yazıyor balonu
      }
      ic++; try { return di.apply(this, g); } finally { ic--; }
    };
    for (const ad of ['fill', 'stroke', 'fillRect', 'fillText', 'strokeText']) {
      const asil = P[ad];
      P[ad] = function () { ic++; try { return asil.apply(this, arguments); } finally { ic--; } };
    }
    const st = document.createElement('style');
    st.textContent = 'html.kic-ayna .scoreboard{flex-direction:row-reverse!important}';
    const ekle = () => (document.head || document.documentElement) ? (document.head || document.documentElement).appendChild(st) : setTimeout(ekle, 100);
    ekle();
  })();

  // Takım: oda menüsündeki Red / Blue listelerinde kendi nickini arar.
  // Haxball listeleri sadece menü açıkken güncellediği için menü kısa süre görünmez açılır.
  let yoklama = 0, takimBilindi = false, takimLog = null;
  // Takım değişince Haxball sohbete "NICK was moved to Red/Blue/Spectators" yazar: menüyü açmadan buradan izlenir
  setInterval(() => {
    try {
      if (gorus.secim === 'yok') return;
      const log = $('.chatbox-view [data-hook="log"]');
      if (!log || log === takimLog) return;
      takimLog = log;
      new MutationObserver(ms => {
        const ad = ls('player_name', '');
        for (const mu of ms) for (const n of mu.addedNodes) {
          const t = n.textContent || '';
          if (!ad || !t.startsWith(ad + ' was moved to ')) continue;
          const s = t.slice(ad.length + 14);
          gorus.takim = /^Red/.test(s) ? 'kirmizi' : /^Blue/.test(s) ? 'mavi' : null;
          takimBilindi = true;
        }
      }).observe(log, { childList: true });
    } catch (e) {}
  }, 1000);
  const takimOku = () => {
    const ad = ls('player_name', '');
    const var_ = sinif => $$(`.player-list-view.${sinif} [data-hook="name"]`).some(el => el.textContent === ad);
    return var_('t-red') ? 'kirmizi' : var_('t-blue') ? 'mavi' : null;
  };
  // liste henüz boşsa eski bilgi korunur (yoksa görüntü bir anlığına geri döner)
  const takimGuncelle = () => { if ($$('.player-list-view [data-hook="name"]').length) { gorus.takim = takimOku(); takimBilindi = true; } };
  function yoklamaBitir(kapat) {
    clearTimeout(yoklama); yoklama = 0;
    const m = menuBul();
    if (kapat && m && $('.room-view')) m.click();
    document.documentElement.classList.remove('kic-yoklama');
  }
  function takimYokla() {
    if (yoklama) return;
    if (gorus.secim === 'yok') { gorus.takim = null; takimBilindi = false; return; }
    if (takimBilindi) return;        // odaya girince bir kez yoklanır; sonrası sohbetteki 'was moved to' satırlarından izlenir
    if ($('.room-view')) { takimGuncelle(); return; }       // menü zaten açık
    const m = menuBul(), oyun = $('.game-view');
    if (!m || !oyun) { gorus.takim = null; takimBilindi = false; return; }                 // odada değiliz (çıkınca bir sonraki odada yeniden yoklanır)
    if (!document.getElementById('kic-yoklama-stil')) {
      const st = document.createElement('style'); st.id = 'kic-yoklama-stil';
      st.textContent = 'html.kic-yoklama .room-view{visibility:hidden!important}';
      (document.head || document.documentElement).appendChild(st);
    }
    document.documentElement.classList.add('kic-yoklama');
    m.click();
    oyun.classList.remove('showing-room-view');
    yoklama = setTimeout(() => { takimGuncelle(); yoklamaBitir(true); }, 90);
  }
  setInterval(() => { try { takimYokla(); } catch (e) { hataYaz('takim', e); } }, 1000);
  // Yoklama sırasında Esc'ye basılırsa menü gerçekten açılsın
  window.addEventListener('keydown', e => {
    if (!yoklama || e.code !== 'Escape') return;
    e.preventDefault(); e.stopImmediatePropagation();
    yoklamaBitir(false);
    const oyun = $('.game-view'); if (oyun) oyun.classList.add('showing-room-view');
  }, true);

  // Görüntü aynalıyken sağ-sol tuşları yer değiştirir
  // Tuşlar Haxball'un Settings > Input ayarından okunur (ESDF, numpad vs. hepsi)
  const tuslar = () => {
    try { const t = JSON.parse(localStorage.getItem('player_keys')); if (t) return t; } catch (e) {}
    return { ArrowUp: 'Up', KeyW: 'Up', ArrowDown: 'Down', KeyS: 'Down', ArrowLeft: 'Left', KeyA: 'Left', ArrowRight: 'Right', KeyD: 'Right' };
  };
  const KARSI = { Left: 'Right', Right: 'Left' };   // aynalamada sadece sağ-sol değişir
  function tersTus(kod) {
    const t = tuslar(), yon = t[kod];
    if (!KARSI[yon]) return null;
    const ayni = Object.keys(t).filter(k => t[k] === yon), karsi = Object.keys(t).filter(k => t[k] === KARSI[yon]);
    return karsi.length ? karsi[ayni.indexOf(kod) % karsi.length] : null;
  }
  const basili = new Map();   // fiziksel tuş -> oyuna gönderilen tuş (bırakırken aynısı gitsin)
  function tusCevir(e) {
    if (!e.isTrusted) return;
    let kod = basili.get(e.code);
    if (e.type === 'keydown') {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;   // sohbette ok tuşları normal
      if (!kod) { kod = (gorus.ters && tersTus(e.code)) || e.code; basili.set(e.code, kod); }
    } else basili.delete(e.code);
    if (!kod || kod === e.code) return;
    e.preventDefault(); e.stopImmediatePropagation();
    document.dispatchEvent(new KeyboardEvent(e.type, { code: kod, bubbles: true, cancelable: true }));
  }
  window.addEventListener('keydown', tusCevir, true);
  window.addEventListener('keyup', tusCevir, true);
  window.addEventListener('blur', () => basili.clear());

  function gorusSatiri() {
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:7px 2px';
    const yz = document.createElement('span'); yz.textContent = 'Hep şu takımda gör'; yz.style.flex = '1';
    d.appendChild(yz);
    const dugmeler = [['yok', 'Kapalı'], ['kirmizi', 'Red'], ['mavi', 'Blue']].map(([v, ad]) => {
      const b = document.createElement('button'); b.textContent = ad;
      b.style.cssText = 'background:#244967;color:#fff;border:2px solid transparent;border-radius:4px;padding:4px 10px;cursor:pointer;font:inherit';
      b.onclick = () => { gorus.secim = v; try { localStorage.setItem('kic-gorus', v); } catch (e) {} ciz(); };
      d.appendChild(b); return [v, b];
    });
    const ciz = () => dugmeler.forEach(([v, b]) => { b.style.borderColor = v === gorus.secim ? '#fff' : 'transparent'; });
    ciz(); return d;
  }

  // ---------- Odada K = video klip kaydı (oyun alanı + ses), tekrar K = bitir ve kaydet ----------
  // Ses için Haxball'un AudioContext çıkışına bir kopya bağlanır (sayfa açılırken, oyundan önce kurulur; kayıt yokken maliyeti yok)
  const sesHedefleri = new Map();
  try {
    const AN = window.AudioNode && window.AudioNode.prototype;
    if (AN && !AN.__kicSes) {
      const orjBagla = AN.connect; AN.__kicSes = 1;
      AN.connect = function (hedef) {
        const r = orjBagla.apply(this, arguments);
        try {
          if (hedef && window.AudioDestinationNode && hedef instanceof window.AudioDestinationNode && this.context) {
            let d = sesHedefleri.get(this.context);
            if (!d) { d = this.context.createMediaStreamDestination(); sesHedefleri.set(this.context, d); }
            orjBagla.call(this, d);
          }
        } catch (er) {}
        return r;
      };
    }
  } catch (e) {}

  let klip = null;
  const KLIP_MAX_SN = 600;                                   // bellek dolmasın: en fazla 10 dakika
  const klipOyunCanvas = () => $$('canvas').find(c => c.isConnected && c.width > 300 && c.closest('.game-view')) || $$('canvas').find(c => c.isConnected && c.width > 300);
  function klipGostergesi(sn) {
    let el = document.getElementById('kic-klip');
    if (sn === null) { if (el) el.remove(); return; }
    el = durumEl('kic-klip');
    el.innerHTML = `<span style="color:#ff4040">●</span> ${sn} sn`;
  }
  // Klip kalitesi (ayarlardan): yükseklik 720 / 1080, kare hızı 30 / 60
  const klipYuk = () => ({ 720: 720, 1080: 1080 })[parseInt(ls('kic-klip-h', '720'), 10)] || 720;
  const klipFps = () => ({ 30: 30, 60: 60, 120: 120 })[parseInt(ls('kic-klip-fps', '60'), 10)] || 60;
  function klipBaslat(sec = {}) {
    const c = klipOyunCanvas();
    if (!c || !c.getContext) return bildirim('Klip için oyun alanı bulunamadı');
    if (typeof MediaRecorder === 'undefined') return bildirim('Bu client video kaydını desteklemiyor');
    // Oyun canvas'ı her karede silinip yeniden çizildiği için doğrudan yakalamak siyah karelere yol açıyor.
    // Bunun yerine tamamlanmış kare ayrı bir canvas'a kopyalanır, kayıt oradan yapılır.
    const yuk = klipYuk(), fps = klipFps();
    const oran = (c.width || 16) / (c.height || 9);
    const gen = Math.round(yuk * oran / 2) * 2;
    const kc = document.createElement('canvas'); kc.width = gen; kc.height = yuk;
    const kx = kc.getContext('2d', { alpha: false });
    kx.fillStyle = '#000'; kx.fillRect(0, 0, gen, yuk);
    try { kx.drawImage(c, 0, 0, gen, yuk); } catch (e) {}          // ilk kare oyundan gelsin (siyah ilk kare = Discord'da siyah önizleme)
    const kucuk = document.createElement('canvas'); kucuk.width = 16; kucuk.height = 9;
    const kg = kucuk.getContext('2d', { willReadFrequently: true });
    const siyahDegil = () => { try { kg.drawImage(kx.canvas, 0, 0, 16, 9); const v = kg.getImageData(0, 0, 16, 9).data; let t = 0; for (let i = 0; i < v.length; i += 4) t += v[i] + v[i + 1] + v[i + 2]; return t > 16 * 9 * 3 * 8; } catch (e) { return true; } };
    const akim = new MediaStream(kc.captureStream(fps).getVideoTracks());
    for (const d of sesHedefleri.values()) d.stream.getAudioTracks().forEach(t => akim.addTrack(t));
    const sesVar = akim.getAudioTracks().length > 0;
    const adaylar = sesVar
      ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const tur = adaylar.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } });
    const bps = yuk >= 1080 ? (fps >= 120 ? 22e6 : fps >= 60 ? 14e6 : 9e6) : (fps >= 120 ? 14e6 : fps >= 60 ? 8e6 : 5e6);
    let mr;
    try { mr = new MediaRecorder(akim, tur ? { mimeType: tur, videoBitsPerSecond: bps } : { videoBitsPerSecond: bps }); }
    catch (e) { return bildirim('Klip kaydı başlatılamadı'); }
    const parcalar = [], uzanti = /mp4/.test(mr.mimeType || tur || '') ? 'mp4' : 'webm';
    mr.ondataavailable = e => { if (e.data && e.data.size) parcalar.push(e.data); };
    mr.onstop = () => {
      if (!parcalar.length) return bildirim('Klip boş kaldı');
      const z = new Date(), p = n => String(n).padStart(2, '0');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(parcalar, { type: uzanti === 'mp4' ? 'video/mp4' : 'video/webm' }));
      a.download = `Haxball ${p(z.getDate())}-${p(z.getMonth() + 1)}-${z.getFullYear()} ${p(z.getHours())}.${p(z.getMinutes())}.${uzanti}`;
      document.body.appendChild(a); a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 15000);
      bildirim('Klip kaydedildi');
    };
    klip = { mr, basi: Date.now(), tik: null, durdu: false, sec, basladi: false };
    // Kayıt, oyundan gerçek bir kare gelince başlar (en geç 0,7 sn sonra)
    const basla = () => { if (!klip || klip.basladi || klip.durdu) return; klip.basladi = true; try { mr.start(1000); } catch (e) {} };
    if (siyahDegil()) basla(); else setTimeout(basla, 700);
    // kopyalama döngüsü: seçilen kare hızında
    const aralik = 1000 / fps; let son = 0;
    const kopya = t => {
      if (!klip || klip.durdu) return;
      if (c.isConnected && t - son >= aralik - 3) {
        son = t;
        try { kx.drawImage(c, 0, 0, gen, yuk); } catch (e) {}
        if (!klip.basladi && siyahDegil()) basla();
      }
      requestAnimationFrame(kopya);
    };
    requestAnimationFrame(kopya);
    const ciz = () => {
      if (!klip) return;
      const sn = Math.floor((Date.now() - klip.basi) / 1000);
      if (!c.isConnected || (!$('.game-view') && !$('.room-view'))) return klipBitir();      // odadan çıkıldı: kaydı kaydet
      if (sn >= KLIP_MAX_SN) return klipBitir();
      if (sec.bitis && sec.bitis()) return klipBitir();                                       // gol klibi: süre doldu
      klipGostergesi(sn);
    };
    klip.tik = setInterval(ciz, 100); ciz();
  }
  function klipBitir() {
    if (!klip) return;
    const k = klip; klip = null; k.durdu = true;
    clearInterval(k.tik); klipGostergesi(null);
    if (!k.basladi) return bildirim('Klip boş kaldı');
    try { if (k.mr.state !== 'inactive') k.mr.stop(); } catch (e) {}
  }
  const klipDegistir = () => { if (klip) klipBitir(); else klipBaslat(); };
  // ---------- Replay çubuğunda gol işaretlerinin üstünde "gole git" oku ----------
  const GOL_ONCE = 5000;
  let golKap = null;
  function golKaydet(marker) {
    const rp = window.__kicRp && window.__kicRp.r;
    const bar = marker.parentElement;
    if (!rp || !bar) return;
    const toplam = rp.Bf * rp.uh, yuzde = parseFloat(marker.style.left) / 100;
    if (!(toplam > 0) || !isFinite(yuzde)) return;
    const bas = Math.max(0, yuzde * toplam - GOL_ONCE);
    const r = bar.getBoundingClientRect(), x = r.left + (bas / toplam) * r.width;
    bar.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: r.top + r.height / 2, view: window }));
  }
  // Gol okunun üstüne gelince: kim attı, asist kim (istatistik analizinden)
  let golBal = null;
  function golBalonGizle() { if (golBal) golBal.style.display = 'none'; }
  function golBalonGoster(i) {
    const ms = $$('.replay-controls-view [data-hook="timebar"] .marker'), m = ms[i]; if (!m) return golBalonGizle();
    const pct = (parseFloat(m.style.left) || 0) / 100, G = window.__kicGoller;
    let g = null, en = 0.03;
    if (G && !G.yukleniyor) for (const x of G.liste) { if (!(x.top > 0)) continue; const f = Math.abs(x.kare / x.top - pct); if (f < en) { en = f; g = x; } }
    if (!golBal) {
      golBal = document.createElement('div'); golBal.id = 'kic-gol-bal';
      golBal.style.cssText = 'position:fixed;z-index:100001;pointer-events:none;background:rgba(14,19,24,.96);color:#fff;border:1px solid #fff3;border-radius:8px;padding:6px 10px;font:13px "Open Sans",Arial,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.55);white-space:nowrap;transform:translate(-50%,-100%)';
      document.body.appendChild(golBal);
    }
    const ad = (n, t) => `<span data-kic-oyuncu="1" style="font-weight:700;color:${t === 1 || t === 'Red' ? '#ff6b5e' : '#5ea8ff'}">${String(n).replace(/[<>&]/g, '')}</span>`;
    const gri = '<div style="opacity:.55;font-size:11px;margin-top:3px">Tıkla: gole git (5 sn öncesi)</div>';
    let h;
    if (!G) h = '<div>Gol bilgisi için Stats\'ı aç</div>';
    else if (G.yukleniyor) h = '<div>İstatistikler yükleniyor…</div>';
    else if (!g) h = '<div>Gol bilgisi bulunamadı</div>';
    else h = `<div>⚽ ${ad(g.golcu, g.kk ? 3 - g.takim : g.takim)}${g.kk ? ' (kendi kalesine)' : ''}</div><div>🅰 ${g.asist ? 'Asist: ' + ad(g.asist, g.takim) : 'Asist yok'}</div>`;
    golBal.innerHTML = h + gri;
    const r = m.getBoundingClientRect();
    golBal.style.display = 'block';
    golBal.style.left = Math.round(Math.max(90, Math.min(window.innerWidth - 90, r.left + r.width / 2))) + 'px';
    golBal.style.top = Math.round(r.top - 32) + 'px';
  }
  document.addEventListener('mousemove', e => {
    try {
      if (!golBal || golBal.style.display === 'none') {
        const bar = $('.replay-controls-view [data-hook="timebar"]'); if (!bar) return;
        const br = bar.getBoundingClientRect(); if (e.clientY < br.top - 30 || e.clientY > br.bottom) return;
      } else {
        const bar = $('.replay-controls-view [data-hook="timebar"]'); if (!bar) return golBalonGizle();
        const br = bar.getBoundingClientRect(); if (e.clientY < br.top - 34 || e.clientY > br.bottom) { if (!(e.target && e.target.closest && e.target.closest('#kic-gol-kap'))) golBalonGizle(); return; }
      }
      const bar = $('.replay-controls-view [data-hook="timebar"]'); if (!bar) return;
      const ms = $$('.marker', bar); let bi = -1, bd = 8;
      ms.forEach((m, i) => { const r = m.getBoundingClientRect(), d = Math.abs(e.clientX - (r.left + r.width / 2)); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0) golBalonGoster(bi); else if (!(e.target && e.target.closest && e.target.closest('#kic-gol-kap'))) golBalonGizle();
    } catch (er) {}
  }, true);
  let golCikti = 0;
  let golBekle = false;
  function golDugmeleri() {
    const bar = Date.now() > golCikti && $('.replay-controls-view [data-hook="timebar"]');
    const isaretler = bar ? $$('.marker', bar) : [];
    if (!isaretler.length || !(window.__kicRp && window.__kicRp.r)) { if (golKap) golKap.style.display = 'none'; return; }
    if (!golKap) {
      golKap = document.createElement('div'); golKap.id = 'kic-gol-kap';
      golKap.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:100000';
      document.body.appendChild(golKap);
    }
    golKap.style.display = '';
    while (golKap.children.length > isaretler.length) golKap.lastChild.remove();
    isaretler.forEach((m, i) => {
      let b = golKap.children[i];
      if (!b) {
        b = document.createElement('button'); b.dataset.kicGol = i;
        b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="display:block;margin:auto"><path d="M9 5l7 7-7 7"/></svg>';
        b.style.cssText = 'position:fixed;width:24px;height:22px;padding:0;border:0;border-radius:4px;cursor:pointer;display:flex;align-items:center;justify-content:center;'
          + 'background:var(--kic-b,#244967);box-shadow:0 1px 3px rgba(0,0,0,.5)';
        b.onclick = e => { e.stopPropagation(); e.preventDefault(); const ms = $$('.replay-controls-view [data-hook="timebar"] .marker'); if (ms[i]) golKaydet(ms[i]); };
        b.onmouseenter = () => golBalonGoster(i); b.onmouseleave = golBalonGizle;
        golKap.appendChild(b);
      }
      const r = m.getBoundingClientRect();
      b.style.left = Math.round(r.left + r.width / 2 - 12) + 'px';
      b.style.top = Math.round(r.top - 26) + 'px';
    });
    golBoyutIzle(bar);
  }
  // Kamera / oyuncu değişince çubuğun boyutu ya da yeri değişir: oklar 0,25 sn'lik turu beklemeden, ekrana çizilmeden hemen yeniden yerleştirilir
  const golRO = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { try { golYerle(); } catch (e) {} }) : null;
  const golROgorulen = new WeakSet();
  function golBoyutIzle(bar) {
    if (!golRO) return;
    const ctrl = bar.closest('.replay-controls-view') || bar.parentElement; if (!ctrl) return;
    for (const el of [ctrl, bar, ...ctrl.querySelectorAll('*')]) if (!golROgorulen.has(el)) { golROgorulen.add(el); golRO.observe(el); }
  }
  function golYerle() {
    if (!golKap || golKap.style.display === 'none') return;
    const bar = $('.replay-controls-view [data-hook="timebar"]'); if (!bar) return;
    const ms = $$('.marker', bar);
    ms.forEach((m, i) => {
      const b = golKap.children[i]; if (!b) return;
      const r = m.getBoundingClientRect();
      b.style.left = Math.round(r.left + r.width / 2 - 12) + 'px';
      b.style.top = Math.round(r.top - 26) + 'px';
    });
  }
  window.addEventListener('resize', () => { try { golYerle(); } catch (e) {} });
  // Çubuğun solunda Haxball'un süre balonu negatif süre gösterir ("-1:-56"): o sırada balon gizlenir, çubuğa dönünce geri gelir
  const NEG_SURE = /^\s*-?\d+:-\d+\s*$/;
  new MutationObserver(ml => {
    try {
      if (!$('.replay-controls-view')) return;
      for (const m of ml) {
        const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (!el || el.children.length || el.closest('#kic-gol-bal, #kic-gol-kap')) continue;
        if (NEG_SURE.test(el.textContent)) { el.style.visibility = 'hidden'; el.dataset.kicNeg = '1'; }
        else if (el.dataset.kicNeg) { el.style.visibility = ''; delete el.dataset.kicNeg; }
      }
    } catch (e) {}
  }).observe(document, { childList: true, characterData: true, subtree: true });
  // Replay çubuğunda duraklatılan (P) yerler: başı ve sonu sarı çizgi, arası sarımsı
  let pCizilen = null;
  function pauseCiz() {
    const bar = $('.replay-controls-view [data-hook="timebar"]'), rp = window.__kicRp && window.__kicRp.r;
    if (!bar || !rp || !rp.kicPause || !(rp.Bf > 0)) return;
    if (pCizilen === rp && bar.querySelector('.kic-p')) return;
    for (const e of $$('.kic-p', bar)) e.remove();
    pCizilen = rp;
    const bg = bar.querySelector('.barbg'), ust = bg ? bg.offsetTop - 4 : 0, yuk = bg ? bg.offsetHeight + 8 : bar.clientHeight;   // gol işaretleri gibi çubuk boyunda
    const uzun = rp.kicPause.filter(([a, b]) => b - a >= 90);                                                                 // 1,5 sn'den kısa duraklamalar sayılmaz
    for (const [a, b] of uzun) {
      const e = document.createElement('div'); e.className = 'kic-p';
      const x0 = Math.max(0, a / rp.Bf * 100), x1 = Math.min(100, b / rp.Bf * 100);
      e.style.cssText = `position:absolute;top:${ust}px;height:${yuk}px;left:${x0}%;width:${Math.max(0, x1 - x0)}%;min-width:3px;box-sizing:border-box;border-left:2px solid #ffd400;border-right:2px solid #ffd400;background:rgba(255,212,0,.22);pointer-events:none;z-index:2`;
      bar.appendChild(e);
    }
  }
  setInterval(() => { try { golDugmeleri(); pauseCiz(); } catch (e) {} }, 250);
  // Sekme kutucukları (+ 1 2 3): maçta skorbordun içinde, diğer ekranlarda üstte ortada
  let sekmeBilgi = null;
  let sekmeKapRef = null;
  function sekmeKutulari() {
    if (!sekmeBilgi || !document.body) return;
    if (!$('[class$="-view"]') && !(window !== window.top && window.innerWidth > 400 && window.innerHeight > 300)) return;   // oyun çerçevesinde arayüz çizilmeden de görünsün
    let kap = document.getElementById('kic-sekmeler');
    if (!kap) {
      kap = document.createElement('div'); kap.id = 'kic-sekmeler'; sekmeKapRef = kap;
      const { acik, aktif } = sekmeBilgi;
      const kutu = (yazi, secili, tikla, kapat) => {
        const b = document.createElement('button'); b.textContent = yazi;
        b.style.cssText = 'position:relative;min-width:18px;height:20px;padding:0 3px;border:1px solid ' + (secili ? '#fff' : 'transparent') + ';border-radius:4px;background:#244967;color:#fff;font:bold 12px Arial,sans-serif;cursor:pointer;white-space:nowrap';
        b.onmousedown = e => e.preventDefault();              // klavye odağı oyunda kalsın
        b.onclick = tikla;
        if (kapat) {
          const x = document.createElement('span'); x.textContent = '×';
          x.style.cssText = 'display:inline-block;margin-left:3px;width:9px;color:#ff8a8a;font-size:14px;line-height:12px';
          x.onclick = e => { e.stopPropagation(); kapat(); };
          b.appendChild(x);
        }
        kap.appendChild(b);
      };
      if (acik.length < 3) kutu('+', false, () => window.__kicIpc.sekmeYeni());
      for (const n of acik) kutu(String(n), n === aktif, () => window.__kicIpc.sekmeGec(n), acik.length > 1 && (() => window.__kicIpc.sekmeKapat(n)));
    }
    // Skorbordun içine koyunca odadayken üstteki katmanlar tıklamayı yutuyordu: body'de durur, skorbordun üstüne hizalanır
    if (kap.parentElement !== document.body) document.body.appendChild(kap);
    const bar = $('.game-state-view .bar');
    const r = bar && bar.getBoundingClientRect();
    // Ctrl - / Ctrl + ve client zoom'u (toplam) kutucukları etkilemesin: CSS zoom ile tersine ölçeklenir (boyut hep aynı kalır), konum skorbordu anında izler
    const cz = sekmeCtrl > 0 ? sekmeCtrl : 1, zm = 'zoom:' + (1 / cz) + ';';
    const yer = r && r.width ? 'left:' + Math.round(((r.left + r.width / 2) * cz + 36) * 10) / 10 + 'px;top:' + Math.round((r.top + r.height / 2) * cz * 10) / 10 + 'px;transform:translateY(-50%)'
      : 'left:' + (50 * cz) + '%;top:' + (6 * cz) + 'px;transform:translateX(-50%)';       // zoom 1/cz olduğu için konum değerleri cz ile çarpılır
    if (kap.dataset.yer !== zm + yer) { kap.dataset.yer = zm + yer; kap.style.cssText = 'position:fixed;display:flex;gap:3px;z-index:2147483646;pointer-events:auto;' + zm + yer; }
  }
  // Zoom değişince (pencere boyutu değişir) hemen yeniden yerleştir; 250 ms'lik turu bekleme
  let sekmeCtrl = 1;
  try { const z0 = window.__kicIpc.zoomAl(); sekmeCtrl = (z0 && z0.toplam) || 1; } catch (e) {}
  window.addEventListener('resize', () => { try { const z = window.__kicIpc && window.__kicIpc.zoomAl(); sekmeCtrl = (z && z.toplam) || 1; sekmeKutulari(); } catch (e) {} });
  const sekmeGuncelle = d => { sekmeBilgi = d; const k = document.getElementById('kic-sekmeler'); if (k) k.remove(); sekmeKutulari(); };   // (kurulum gözlemcisi aşağıda)
  try { window.__kicIpc.sekmeDegisti(sekmeGuncelle); window.__kicIpc.sekmeAl().then(sekmeGuncelle).catch(() => {}); } catch (e) {}
  setInterval(() => { try { sekmeKutulari(); } catch (e) {} }, 250);
  // Bilgi / gövde / arayüz gelir gelmez hemen kur (250 ms'lik döngüyü bekleme); Haxball gövdeyi temizlerse kutucuklar da hemen geri konur
  { const mo = new MutationObserver(() => { try { if (!sekmeBilgi || !document.body) return; if (!sekmeKapRef) sekmeKutulari(); else if (sekmeKapRef.parentNode !== document.body) document.body.appendChild(sekmeKapRef); } catch (e) {} }); mo.observe(document, { childList: true, subtree: true }); }
  // Ayarlar vb. pencere açıkken gol okları ve sol üstteki Menü de ekranın geri kalanı gibi kararsın
  function karartUygula() {
    const kok = document.documentElement;
    const pencere = $('.replay-controls-view') && $$('.game-view .dialog, .game-view .settings-view').find(d => d.getClientRects().length);   // sadece replay'de
    if (!pencere) { if (kok.classList.contains('kic-karart')) kok.classList.remove('kic-karart'); return; }   // maçta: hiçbir şey yazmadan çık
    if (kok.classList.contains('kic-karart') || !document.head) return;
    if (!document.getElementById('kic-karart-css')) {
      const st = document.createElement('style'); st.id = 'kic-karart-css';
      st.textContent = 'html.kic-karart #hr-simge,html.kic-karart #kic-sekmeler,html.kic-karart #kic-gol-kap button{pointer-events:none}'
        + 'html.kic-karart #hr-simge::after,html.kic-karart #kic-sekmeler button::after,html.kic-karart #kic-gol-kap button::after{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--kic-ort)}';
      document.head.appendChild(st);
    }
    let renk = '';
    for (let p = pencere && pencere.parentElement; p && !renk; p = p.parentElement) {   // pencerenin arkasındaki yarı saydam perde
      const c = getComputedStyle(p).backgroundColor, m = /^rgba\(.*,\s*([\d.]+)\)$/.exec(c);
      if (m && +m[1] > 0 && +m[1] < 1) renk = c;
    }
    kok.style.setProperty('--kic-ort', renk || 'rgba(0,0,0,.4)');
    kok.classList.add('kic-karart');
  }
  // Sayaç yok: sayfaya eleman eklenince/çıkarılınca (pencere açılıp kapanınca) bir kez bakar. Yazı değişiklikleri sayılmaz.
  { let bekle = false;
    const mo = new MutationObserver(ms => {
      if (bekle) return;
      if (!ms.some(m => [...m.addedNodes, ...m.removedNodes].some(n => n.nodeType === 1))) return;
      bekle = true;
      requestAnimationFrame(() => { bekle = false; try { karartUygula(); } catch (e) {} });
    });
    try { mo.observe(document, { childList: true, subtree: true }); } catch (e) {}
  }
  // Leave'e basılınca ya da replay ekranı kalkınca gol okları hemen silinir
  window.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.replay-controls-view button');
    if (b && (b.dataset.hook === 'leave' || b.textContent.trim().toLowerCase() === 'leave')) { golCikti = Date.now() + 1500; replayCikis(); }
  }, true);
  // Gol okları: çubukta gol işaretleri belirir belirmez (0,25 sn'lik zamanlayıcıyı beklemeden) oluşturulur
  function golHizli() {
    const bar = Date.now() > golCikti && $('.replay-controls-view [data-hook="timebar"]');
    if (!bar) return;
    const n = bar.querySelectorAll('.marker').length;
    if (n && (!golKap || golKap.style.display === 'none' || golKap.children.length !== n)) golDugmeleri();
  }
  window.__kicGolHizli = golHizli;
  new MutationObserver(() => { if (golKap && golKap.style.display !== 'none' && !$('.replay-controls-view')) golKap.style.display = 'none'; else if (!golBekle && $('.replay-controls-view')) { golBekle = true; queueMicrotask(() => { golBekle = false; try { golHizli(); } catch (e) {} }); } })
    .observe(document, { childList: true, subtree: true });
  document.addEventListener('keydown', e => {
    if (e.code !== klipTusu() || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (!odadaMi() && !klip) return;
    e.preventDefault(); klipDegistir();
  }, true);

  // ---------- Oda listesinde Enter: seçili odaya gir ----------
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.isTrusted || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if (!sonTiklanan || !listeAcik()) return;
    const t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName) || t.isContentEditable)) return;
    if ($$('.dialog').some(d => d.getClientRects().length && !d.closest('.roomlist-view'))) return;   // ayarlar vb. açıkken girme
    const tr = satirlar().find(x => odaAdi(x) === sonTiklanan);
    if (!tr) return;
    e.preventDefault();
    tr.click();
    const j = joinBtn(); if (j) j.click();
  }, true);

  // ---------- Dil seçimi (Client ayarları > Genel) ----------
  function dilSatiri() {
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:7px 2px';
    const yz = document.createElement('span'); yz.textContent = '🌐 Dil / Language'; yz.style.flex = '1';
    d.appendChild(yz);
    const dugmeler = [['tr', 'Türkçe'], ['en', 'English']].map(([v, ad]) => {
      const b = document.createElement('button'); b.textContent = ad;
      b.style.cssText = 'background:#244967;color:#fff;border:2px solid transparent;border-radius:4px;padding:4px 10px;cursor:pointer;font:inherit';
      b.dataset.kicDilDugme = v;
      b.onclick = () => { if (window.__kicDil) window.__kicDil.ayarla(v); ciz(); };
      d.appendChild(b); return [v, b];
    });
    const ciz = () => { const a = window.__kicDil ? window.__kicDil.al() : 'tr'; dugmeler.forEach(([v, b]) => { b.style.borderColor = v === a ? '#fff' : 'transparent'; }); };
    window.addEventListener('kic-dil', () => { if (d.isConnected) ciz(); });
    ciz(); return d;
  }

  // ---------- R tuşu ----------
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (!listeAcik()) { if (e.code === recTusu() && odadaMi()) { e.preventDefault(); if (!e.repeat) recDegistir(); } return; }
    if (e.code !== 'KeyR') return;                       // oda listesinde yenileme tuşu hep R
    e.preventDefault();
    rSayac++;
    sonR = Date.now();
    if (!kronoBaslangic) kronoBaslangic = sonR;
    refresh();
  }, true);

  // ---------- Panel ----------
  function durum(yazi) {
    if (!panel) return;
    const el = $('#hx-durum', panel);
    yazi = (window.__kicT || (x => x))(yazi);
    if (el.textContent !== yazi) el.textContent = yazi;
  }
  function aralikYaz(son, ortanca) {
    return;
    if (son) $('#hx-son', panel).textContent = (son / 1000).toFixed(2) + ' sn';
    if (ortanca) $('#hx-ort', panel).textContent = (ortanca / 1000).toFixed(2) + ' sn';
  }

  function panelKur() {
    if (panel || !listeAcik()) return;
    panel = document.createElement('div');
    panel.id = 'hx-panel';
    panel.innerHTML = `
      <style>
        #hx-panel{position:fixed;top:10px;right:10px;z-index:99999;background:#1a2125;color:#fff;width:220px;
          font:13px "Open Sans",Arial,sans-serif;padding:10px;border-radius:5px;box-shadow:0 2px 8px rgba(0,0,0,.5)}
        #hx-panel h3{margin:0 0 8px;padding-bottom:4px;font-size:15px;border-bottom:2px solid #c13535}
        #hx-panel button{width:100%;background:#244967;color:#fff;border:0;border-radius:4px;padding:5px;
          font:bold 13px "Open Sans",Arial,sans-serif;cursor:pointer;margin-top:4px}
        #hx-panel button:hover{background:#2f5f87}
        #hx-panel input{width:60px;background:#111518;color:#fff;border:1px solid #2d3a40;border-radius:4px;
          padding:3px 5px;font:13px "Open Sans",Arial,sans-serif}
        #hx-panel .sat{display:flex;justify-content:space-between;align-items:center;margin:5px 0}
        #hx-panel .gri{color:#999;font-size:12px}
      </style>
      <h3>Oto Giriş <small style="font-weight:normal;color:#789;font-size:11px">v9</small></h3>
      <div class="sat">Eşik <input id="hx-esik" type="number" value="${esik}"></div>
      <div class="gri" id="hx-esik-not" style="margin:-2px 0 6px"></div>
      <div class="sat">Aralık (sn) <input id="hx-aralik" type="text" value="${(T / 1000).toFixed(2)}"></div>
      <div class="gri" id="hx-aralik-not" style="margin:-2px 0 6px"></div>
      <button id="hx-basla">Odaya otomatik katıl</button>
      <button id="hx-dur">Durdur</button>
      <div id="hx-durum" style="margin-top:8px;color:#8fd18f">Bir odaya tıkla</div>
`;
    document.body.appendChild(panel);
    const notYaz = () => {
      const e = parseInt($('#hx-esik', panel).value, 10) || 13;
      const a = (parseFloat($('#hx-aralik', panel).value.replace(',', '.')) || 8.8).toFixed(2);
      $('#hx-esik-not', panel).textContent = `${e} ve altında oyuncu olduğunda otomatik girmeyi dener`;
      $('#hx-aralik-not', panel).textContent = `Süreyi sıfırlayıp ${a} saniyede bir odaya girmeyi dener (Haxball normali 8.80)`;
    };
    $('#hx-esik', panel).addEventListener('input', notYaz);
    $('#hx-aralik', panel).addEventListener('input', notYaz);
    notYaz();
    $('#hx-basla', panel).onclick = baslat;
    $('#hx-dur', panel).onclick = () => durdur();
    aralikYaz();
  }
  setInterval(() => {
    panelKur();
    if (panel) panel.style.display = listeAcik() ? '' : 'none';
  }, 1000);

  // ---------- "Tip: ..." yazısı yerine oda linki kutusu ----------
  // Kutuya en son ne yazıldıysa (link ya da oda kodu) hatırlanır: odadan düşünce yeniden yazmak gerekmesin
  const SON_LINK = 'kic-son-link';
  const sonLinkYaz = u => { try { localStorage.setItem(SON_LINK, u); } catch (e) {} };
  function odaLinkiGir(deger) {
    deger = (deger || '').trim(); if (!deger) return;
    sonLinkYaz(deger);
    let url = null;
    try {
      const u = new URL(deger.includes('://') ? deger : 'https://' + deger);
      if (/(^|\.)haxball\.com$/.test(u.hostname)) url = u.href;
    } catch (e) {}
    if (!url) url = 'https://www.haxball.com/play?c=' + encodeURIComponent(deger);   // sadece oda kodu yazıldıysa
    try { window.top.location.href = url; } catch (e) { location.href = url; }
  }
  // Oda adı arama: link kutusuna link/kod değil bir şey yazılırsa listede adı içeren odalar kalır (Türkçe harf farkı gözetilmez)
  const odaLinkiMi = v => /:\/\/|haxball\.com/i.test(v);
  // Süslü harfli oda adları (ʜᴘʟ, 𝐇𝐇𝐎, ＨＰＬ, 🅷🅿🅻, Cyrillic/Greek benzerleri...) düz harfe çevrilip öyle aranır
  const BENZER = (() => {
    const m = {};
    const ekle = (kaynak, hedef) => { const a = Array.from(kaynak); for (let k = 0; k < a.length; k++) m[a[k]] = hedef[k]; };
    ekle('ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡʏᴢ', 'abcdefghijklmnopqrstuvwyz');
    ekle('ɢʜɴʀʏᴋ', 'ghnryk');
    ekle('аавекмнорстухѕіјԁɡ', 'aabekmhopctyxsijdg');
    ekle('αβεηικμνορτχυζ', 'abehikmvoptxyz');
    ekle('ᗩᗷᑕᗪᕮᖴᘜᕼᒍᛕᒪᗰᑎᗝᑭᑫᖇᔕᑌᐯᗯ', 'abcdefghjklmnopqrsuvw');
    ekle('ƅɓƈɗɠɦƙɱɲƥʠʂƭʋƴẓ', 'bbcdghkmnpqstvyz');
    const aralik = (bas, a) => { for (let k = 0; k < 26; k++) m[String.fromCodePoint(bas + k)] = String.fromCharCode(a + k); };
    // Unicode 'confusables' tablosundan (benzer görünen harfler) üretilmiş harf grupları: hedef -> o hedefe benzeyen karakterler
    const GRUP = {"2":"𝟐𝟚𝟤𝟮𝟸ꝚƧϨꙄᒿꛯ","3":"𝈆𝟑𝟛𝟥𝟯𝟹ꞫȜƷꝪⳌЗӠ𖼻𑣊","4":"𝟒𝟜𝟦𝟰𝟺Ꮞ𑢯","5":"𝟓𝟝𝟧𝟱𝟻Ƽ𑢻","6":"𝟔𝟞𝟨𝟲𝟼ⳒбᏮ𑣕","7":"𝈒𝟕𝟟𝟩𝟳𝟽𐓒𑣆","8":"ଃ৪੪𞣋𝟖𝟠𝟪𝟴𝟾ȣȢ𐌚","9":"੧୨৭൭𝟗𝟡𝟫𝟵𝟿ꝮⳊ𑣌𑢬𑣖","a":"⍺ａ𝐚𝑎𝒂𝒶𝓪𝔞𝕒𝖆𝖺𝗮𝘢𝙖𝚊ɑα𝛂𝛼𝜶𝝰𝞪аＡ𝐀𝐴𝑨𝒜𝓐𝔄𝔸𝕬𝖠𝗔𝘈𝘼𝙰Α𝚨𝛢𝜜𝝖𝞐АᎪᗅꓮ𖽀𐊠","aa":"ꜳꜲ","ae":"æӕÆӔ","ao":"ꜵꜴ","ar":"🜇","au":"ꜷꜶ","av":"ꜹꜻꜸꜺ","ay":"ꜽꜼ","b":"𝐛𝑏𝒃𝒷𝓫𝔟𝕓𝖇𝖻𝗯𝘣𝙗𝚋ƄЬᏏᖯＢℬ𝐁𝐵𝑩𝓑𝔅𝔹𝕭𝖡𝗕𝘉𝘽𝙱ꞴΒ𝚩𝛣𝜝𝝗𝞑ВᏴᗷꓐ𐊂𐊡𐌁","bl":"Ы","c":"ｃⅽ𝐜𝑐𝒄𝒸𝓬𝔠𝕔𝖈𝖼𝗰𝘤𝙘𝚌ᴄϲⲥсꮯ𐐽🝌𑣲𑣩ＣⅭℂℭ𝐂𝐶𝑪𝒞𝓒𝕮𝖢𝗖𝘊𝘾𝙲ϹⲤСᏟꓚ𐊢𐌂𐐕𐔜","d":"ⅾⅆ𝐝𝑑𝒅𝒹𝓭𝔡𝕕𝖉𝖽𝗱𝘥𝙙𝚍ԁᏧᑯꓒⅮⅅ𝐃𝐷𝑫𝒟𝓓𝔇𝔻𝕯𝖣𝗗𝘋𝘿𝙳Ꭰᗞᗪꓓ","dz":"ǳʣǲǱ","e":"℮ｅℯⅇ𝐞𝑒𝒆𝓮𝔢𝕖𝖊𝖾𝗲𝘦𝙚𝚎ꬲеҽ⋿Ｅℰ𝐄𝐸𝑬𝓔𝔈𝔼𝕰𝖤𝗘𝘌𝙀𝙴Ε𝚬𝛦𝜠𝝚𝞔ЕⴹᎬꓰ𑢦𑢮𐊆","f":"𝐟𝑓𝒇𝒻𝓯𝔣𝕗𝖋𝖿𝗳𝘧𝙛𝚏ꬵꞙſẝք𝈓ℱ𝐅𝐹𝑭𝓕𝔉𝔽𝕱𝖥𝗙𝘍𝙁𝙵ꞘϜ𝟊ᖴꓝ𑣂𑢢𐊇𐊥𐔥","ff":"ﬀ","fi":"ﬁ","fl":"ﬂ","g":"ｇℊ𝐠𝑔𝒈𝓰𝔤𝕘𝖌𝗀𝗴𝘨𝙜𝚐ɡᶃƍց𝐆𝐺𝑮𝒢𝓖𝔊𝔾𝕲𝖦𝗚𝘎𝙂𝙶ԌᏀᏳꓖ","h":"ｈℎ𝐡𝒉𝒽𝓱𝔥𝕙𝖍𝗁𝗵𝘩𝙝𝚑һհᏂＨℋℌℍ𝐇𝐻𝑯𝓗𝕳𝖧𝗛𝘏𝙃𝙷Η𝚮𝛨𝜢𝝜𝞖ⲎНᎻᕼꓧ𐋏","i":"˛⍳ｉⅰℹⅈ𝐢𝑖𝒊𝒾𝓲𝔦𝕚𝖎𝗂𝗶𝘪𝙞𝚒ı𝚤ɪɩιιͺ𝛊𝜄𝜾𝝸𝞲іꙇӏꭵᎥ𑣃","ii":"ⅱ","ij":"ĳ","iv":"ⅳ","ix":"ⅸ","j":"ｊⅉ𝐣𝑗𝒋𝒿𝓳𝔧𝕛𝖏𝗃𝗷𝘫𝙟𝚓ϳјＪ𝐉𝐽𝑱𝒥𝓙𝔍𝕁𝕵𝖩𝗝𝘑𝙅𝙹ꞲͿЈᎫᒍꓙ","k":"𝐤𝑘𝒌𝓀𝓴𝔨𝕜𝖐𝗄𝗸𝘬𝙠𝚔KＫ𝐊𝐾𝑲𝒦𝓚𝔎𝕂𝕶𝖪𝗞𝘒𝙆𝙺Κ𝚱𝛫𝜥𝝟𝞙ⲔКᏦᛕꓗ𐔘","l":"׀∣⏽￨١۱𐌠𞣇𝟏𝟙𝟣𝟭𝟷ＩⅠℐℑ𝐈𝐼𝑰𝓘𝕀𝕴𝖨𝗜𝘐𝙄𝙸Ɩｌⅼℓ𝐥𝑙𝒍𝓁𝓵𝔩𝕝𝖑𝗅𝗹𝘭𝙡𝚕ǀΙ𝚰𝛪𝜤𝝞𝞘ⲒІӀוןا𞸀𞺀ﺎﺍߊⵏᛁꓲ𖼨𐊊𐌉𝈪Ⅼℒ𝐋𝐿𝑳𝓛𝔏𝕃𝕷𝖫𝗟𝘓𝙇𝙻ⳐᏞᒪꓡ𖼖𑢣𑢲𐐛𐔦","lj":"ǉĲǈǇ","ll":"‖∥Ⅱǁװ","lo":"Ю","ls":"ʪ","lt":"₶","lv":"Ⅳ","lx":"Ⅸ","lz":"ʫ","m":"ＭⅯℳ𝐌𝑀𝑴𝓜𝔐𝕄𝕸𝖬𝗠𝘔𝙈𝙼Μ𝚳𝛭𝜧𝝡𝞛ϺⲘМᎷᗰᛖꓟ𐊰𐌑","mb":"🝫","n":"𝐧𝑛𝒏𝓃𝓷𝔫𝕟𝖓𝗇𝗻𝘯𝙣𝚗ոռＮℕ𝐍𝑁𝑵𝒩𝓝𝔑𝕹𝖭𝗡𝘕𝙉𝙽Ν𝚴𝛮𝜨𝝢𝞜Ⲛꓠ𐔓","nj":"ǌǋǊ","no":"№","o":"ంಂംං०੦૦௦౦೦൦๐໐၀٥۵ｏℴ𝐨𝑜𝒐𝓸𝔬𝕠𝖔𝗈𝗼𝘰𝙤𝚘ᴏᴑꬽο𝛐𝜊𝝄𝝾𝞸σ𝛔𝜎𝝈𝞂𝞼ⲟоჿօסه𞸤𞹤𞺄ﻫﻬﻪﻩھﮬﮭﮫﮪہﮨﮩﮧﮦەഠဝ𐓪𑣈𑣗𐐬߀০୦〇𑓐𑣠𝟎𝟘𝟢𝟬𝟶Ｏ𝐎𝑂𝑶𝒪𝓞𝔒𝕆𝕺𝖮𝗢𝘖𝙊𝙾Ο𝚶𝛰𝜪𝝤𝞞ⲞОՕⵔዐଠ𐓂ꓳ𑢵𐊒𐊫𐐄𐔖","oe":"œŒ","oo":"∞ꝏꚙꝎꚘ","p":"⍴ｐ𝐩𝑝𝒑𝓅𝓹𝔭𝕡𝖕𝗉𝗽𝘱𝙥𝚙ρϱ𝛒𝛠𝜌𝜚𝝆𝝔𝞀𝞎𝞺𝟈ⲣрＰℙ𝐏𝑃𝑷𝒫𝓟𝔓𝕻𝖯𝗣𝘗𝙋𝙿Ρ𝚸𝛲𝜬𝝦𝞠ⲢРᏢᑭꓑ𐊕","q":"𝐪𝑞𝒒𝓆𝓺𝔮𝕢𝖖𝗊𝗾𝘲𝙦𝚚ԛգզℚ𝐐𝑄𝑸𝒬𝓠𝔔𝕼𝖰𝗤𝘘𝙌𝚀ⵕ","qe":"🜀","r":"𝐫𝑟𝒓𝓇𝓻𝔯𝕣𝖗𝗋𝗿𝘳𝙧𝚛ꭇꭈᴦⲅгꮁ𝈖ℛℜℝ𝐑𝑅𝑹𝓡𝕽𝖱𝗥𝘙𝙍𝚁ƦᎡᏒ𐒴ᖇꓣ𖼵","rn":"𑣣ⅿ𝐦𝑚𝒎𝓂𝓶𝔪𝕞𝖒𝗆𝗺𝘮𝙢𝚖𑜀","rs":"₨","s":"ｓ𝐬𝑠𝒔𝓈𝓼𝔰𝕤𝖘𝗌𝘀𝘴𝙨𝚜ꜱƽѕꮪ𑣁𐑈Ｓ𝐒𝑆𝑺𝒮𝓢𝔖𝕊𝕾𝖲𝗦𝘚𝙎𝚂ЅՏᏕᏚꓢ𖼺𐊖𐐠","st":"ﬆ","t":"𝐭𝑡𝒕𝓉𝓽𝔱𝕥𝖙𝗍𝘁𝘵𝙩𝚝⊤⟙🝨Ｔ𝐓𝑇𝑻𝒯𝓣𝔗𝕋𝕿𝖳𝗧𝘛𝙏𝚃Τ𝚻𝛵𝜯𝝩𝞣ⲦТᎢꓔ𖼊𑢼𐊗𐊱𐌕","t3":"Ꜩ","tf":"ꝷ","ts":"ʦ","u":"𝐮𝑢𝒖𝓊𝓾𝔲𝕦𝖚𝗎𝘂𝘶𝙪𝚞ꞟᴜꭎꭒʋυ𝛖𝜐𝝊𝞄𝞾ս𐓶𑣘∪⋃𝐔𝑈𝑼𝒰𝓤𝔘𝕌𝖀𝖴𝗨𝘜𝙐𝚄Սሀ𐓎ᑌꓴ𖽂𑢸","ue":"ᵫ","uo":"ꭣ","v":"∨⋁ｖⅴ𝐯𝑣𝒗𝓋𝓿𝔳𝕧𝖛𝗏𝘃𝘷𝙫𝚟ᴠν𝛎𝜈𝝂𝝼𝞶ѵט𑜆ꮩ𑣀𝈍٧۷Ⅴ𝐕𝑉𝑽𝒱𝓥𝔙𝕍𝖁𝖵𝗩𝘝𝙑𝚅ѴⴸᏙᐯꛟꓦ𖼈𑢠𐔝","vb":"🝬","vi":"ⅵ","vl":"Ⅵ","w":"ɯ𝐰𝑤𝒘𝓌𝔀𝔴𝕨𝖜𝗐𝘄𝘸𝙬𝚠ᴡѡԝա𑜊𑜎𑜏ꮃ𑣯𑣦𝐖𝑊𝑾𝒲𝓦𝔚𝕎𝖂𝖶𝗪𝘞𝙒𝚆ԜᎳᏔꓪ","x":"᙮×⤫⤬⨯ｘⅹ𝐱𝑥𝒙𝓍𝔁𝔵𝕩𝖝𝗑𝘅𝘹𝙭𝚡хᕁᕽ᙭╳𐌢𑣬ＸⅩ𝐗𝑋𝑿𝒳𝓧𝔛𝕏𝖃𝖷𝗫𝘟𝙓𝚇ꞳΧ𝚾𝛸𝜲𝝬𝞦ⲬХⵝᚷꓫ𐊐𐊴𐌗𐔧","xi":"ⅺ","xl":"Ⅺ","y":"ɣᶌｙ𝐲𝑦𝒚𝓎𝔂𝔶𝕪𝖞𝗒𝘆𝘺𝙮𝚢ʏỿꭚγℽ𝛄𝛾𝜸𝝲𝞬уүყ𑣜Ｙ𝐘𝑌𝒀𝒴𝓨𝔜𝕐𝖄𝖸𝗬𝘠𝙔𝚈Υϒ𝚼𝛶𝜰𝝪𝞤ⲨУҮᎩᎽꓬ𖽃𑢤𐊲","z":"𝐳𝑧𝒛𝓏𝔃𝔷𝕫𝖟𝗓𝘇𝘻𝙯𝚣ᴢꮓ𑣄𐋵𑣥Ｚℤℨ𝐙𝑍𝒁𝒵𝓩𝖅𝖹𝗭𝘡𝙕𝚉Ζ𝚭𝛧𝜡𝝛𝞕Ꮓꓜ𑢩"};
    for (const hedef in GRUP) for (const h of GRUP[hedef]) if (!m[h]) m[h] = hedef;
    aralik(0x1F150, 97); aralik(0x1F170, 97); aralik(0x1F130, 97); aralik(0x1F1E6, 97);   // daire içi / kare içi / bölgesel harfler
    return m;
  })();
  const katla = s => Array.from(String(s).normalize('NFKD')).map(h => BENZER[h] || BENZER[h.toLocaleLowerCase()] || h).join('')
    .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/i̇/g, 'i')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[l1|]/g, 'i');
  const bitisik = s => s.replace(/[^\p{L}\p{N}]/gu, '');
  // Tanınmayan (ASCII olmayan) harfler joker sayılır: GΩLΩXY gibi süslü yazımlar "galaxy" ile bulunur
  const jokerVar = (n, q) => { if (!q || n.length < q.length) return false; for (let i = 0; i + q.length <= n.length; i++) { let ok = true; for (let k = 0; k < q.length; k++) { const h = n[i + k]; if (h !== q[k] && h.charCodeAt(0) < 128) { ok = false; break; } } if (ok) return true; } return false; };
  const odaEsles = (ad, q) => { const n = katla(ad); if (n.includes(q)) return true; const bq = bitisik(q), bn = bitisik(n); return !!bq && (bn.includes(bq) || jokerVar(bn, bq)); };
  const odaSuz = { aktif: ls('kic-odaara', '0') === '1' };
  // Haxball oda listesi PerfectScrollbar kullanır (overflow: hidden): kaydırma kutusu doğrudan bulunur, başa alınır, çubuk güncellenir
  function odaListeKutusu() { return $('[data-hook="listscroll"]') || $('.roomlist-view .content'); }
  function odaListeBasaAl() {
    const k = odaListeKutusu(); if (!k) return;
    k.scrollTop = 0;
    try { k.dispatchEvent(new Event('scroll')); } catch (e) {}
  }
  function odaCubukGuncelle() {       // içerik kutuya sığıyorsa (az oda kaldıysa) kayma çubuğu gizlenir, yoksa görünür
    const k = odaListeKutusu(); if (!k) return;
    const rail = k.querySelector('.ps__rail-y'); if (!rail) return;
    const sigar = odaSuz.sonQ && k.scrollHeight <= k.clientHeight + 1;
    if (sigar) { if (rail.style.display !== 'none') rail.style.display = 'none'; }
    else if (rail.style.display === 'none') rail.style.display = '';
  }
  function odaSuzUygula() {
    const girdi = tipSon && tipSon.isConnected ? tipSon.querySelector('input') : null;
    const rows = satirlar(), gorunen = [];
    const v = girdi && odaSuz.aktif ? girdi.value.trim() : '';
    if (!odaSuz.aktif && odaSuz.temiz) { odaSuz.temiz = false; try { favFiltre(); } catch (e) { for (const tr of rows) tr.style.display = ''; } }
    const q = v && !odaLinkiMi(v) ? katla(v) : '';
    if (q !== odaSuz.sonQ) {                                   // arama değişince liste en üste alınır (aşağıdayken boş ekran görünmesin)
      odaSuz.sonQ = q;
      odaListeBasaAl();
    }
    for (const tr of rows) {
      let favGizli = false; try { favGizli = favGoster && !favler.includes(odaAdi(tr)); } catch (e) {}      // favori modunda favori olmayanlar gizli kalır
      const goster = !favGizli && (!q || odaEsles(odaAdi(tr), q));
      if (goster) { if (tr.style.display === 'none') tr.style.display = ''; gorunen.push(tr); }
      else if (tr.style.display !== 'none') tr.style.display = 'none';
    }
    try { odaCubukGuncelle(); } catch (e) {}
    return gorunen;
  }
  // Süzme sadece yazarken (ve butona basınca) bir kez uygulanır; arka planda sürekli çalışan bir şey yok       // oyun listeyi yenileyince süzme sürer
  let tipSon = null, tipAra = 0;
  function linkKutusu() {
    if (tipSon && tipSon.isConnected) return;               // kutu duruyorsa hiç tarama
    const rl = $('.roomlist-view');
    if (!rl) return;                                        // oda listesi yoksa (odadayken) hiç tarama: tek bir ucuz sorgu
    const simdi = performance.now();
    if (simdi - tipAra < 100) return; tipAra = simdi;        // liste açıkken ve kutu yokken 0.1 sn'de bir ara (sadece liste içinde)
    const tip = $$('p,div,span', rl).find(e => e.children.length === 0 && /^Tip:/i.test(e.textContent.trim()));
    if (!tip || tip.dataset.kicLink) return;
    tip.dataset.kicLink = 1;
    tipSon = tip;
    tip.textContent = '';
    tip.style.cssText += ';display:flex;gap:6px;align-items:center';
    const inp = document.createElement('input');
    inp.type = 'text'; inp.placeholder = odaSuz.aktif ? 'Oda ara (link yapıştırırsan girer)' : 'Oda kodunu yaz (ya da linki yapıştır)'; inp.value = ls(SON_LINK, '');
    inp.spellcheck = false; inp.autocomplete = 'off';
    inp.style.cssText = 'flex:1;min-width:0;background:#111518;color:#fff;border:1px solid #2d3a40;border-radius:4px;padding:5px 7px;font:13px "Open Sans",Arial,sans-serif';
    const btn = document.createElement('button');
    btn.textContent = 'Linke gir';
    btn.style.cssText = 'background:#244967;color:#fff;border:0;border-radius:4px;padding:6px 12px;font:bold 13px "Open Sans",Arial,sans-serif;cursor:pointer;white-space:nowrap';
    for (const ad of ['keydown', 'keyup', 'keypress']) inp.addEventListener(ad, e => {
      e.stopPropagation();
      if (ad !== 'keydown' || e.key !== 'Enter') return;
      const v = inp.value.trim();
      if (!v) return;
      if (odaSuz.aktif && !odaLinkiMi(v)) { const g = odaSuzUygula(); if (g.length) { g[0].click(); inp.blur(); } return; }   // arama açık: ilk eşleşen odayı seç
      odaLinkiGir(v);
    });
    inp.addEventListener('input', () => { if (inp.value.trim()) sonLinkYaz(inp.value.trim()); odaSuzUygula(); });   // yazdıkça hatırla ve odaları süz
    btn.onclick = () => odaLinkiGir(inp.value);
    const ab = document.createElement('button');
    const abYaz = () => { ab.textContent = 'Oda Arama ' + (odaSuz.aktif ? '✅' : '❌'); inp.placeholder = odaSuz.aktif ? 'Oda ara (link yapıştırırsan girer)' : 'Oda kodunu yaz (ya da linki yapıştır)'; };
    ab.style.cssText = 'background:rgba(0,0,0,.35);color:#fff;border:1px solid #fff3;border-radius:4px;padding:6px 10px;font:bold 13px "Open Sans",Arial,sans-serif;cursor:pointer;white-space:nowrap';
    ab.onclick = () => { odaSuz.aktif = !odaSuz.aktif; odaSuz.temiz = true; try { localStorage.setItem('kic-odaara', odaSuz.aktif ? '1' : '0'); } catch (e) {} abYaz(); odaSuzUygula(); };
    abYaz();
    tip.append(ab, inp, btn);
  }
  setInterval(linkKutusu, 100);

  // ---------- Temalar (menü renkleri) ----------
  const TEMALAR = [['Varsayılan', null], ['Koyu', [0, 0]], ['Kırmızı', [355, 60]], ['Yeşil', [135, 45]], ['Mavi', [215, 60]],
    ['Mor', [270, 45]], ['Turuncu', [25, 75]], ['Pembe', [325, 60]], ['Sarı', [48, 75]], ['Turkuaz', [180, 55]],
    // Koyu temalar: üçüncü eleman parlaklık ayarı (d: pencere, b: buton, hv: buton üstüne gelince, ac: vurgu, bas: liste başlığı, k: Haxball'ın mavi alanlarının koyuluk çarpanı)
    ['Saf Siyah', [0, 0, ], { d: 3, b: 13, hv: 21, ac: 62, bas: 7, k: 0.45 }], ['Kömür', [210, 12], { d: 7, b: 19, hv: 27, ac: 58, bas: 10, k: 0.62 }],
    ['Gece', [225, 32], { d: 7, b: 20, hv: 28, ac: 62, bas: 10, k: 0.65 }], ['Obsidyen', [262, 22], { d: 6, b: 19, hv: 27, ac: 64, bas: 9, k: 0.6 }],
    ['Gece Mavisi', [215, 60], { d: 6, b: 21, hv: 29, ac: 56, bas: 9, k: 0.62 }], ['Okyanus', [195, 65], { d: 6, b: 20, hv: 28, ac: 54, bas: 9, k: 0.62 }],
    ['Zümrüt', [160, 50], { d: 6, b: 19, hv: 27, ac: 52, bas: 9, k: 0.62 }], ['Orman', [135, 35], { d: 6, b: 18, hv: 26, ac: 54, bas: 9, k: 0.62 }],
    ['Şarap', [345, 52], { d: 7, b: 22, hv: 30, ac: 60, bas: 10, k: 0.65 }], ['Kızıl', [4, 60], { d: 7, b: 22, hv: 30, ac: 58, bas: 10, k: 0.65 }],
    ['Bakır', [20, 55], { d: 7, b: 21, hv: 29, ac: 56, bas: 10, k: 0.65 }], ['Amber', [38, 65], { d: 7, b: 20, hv: 28, ac: 55, bas: 10, k: 0.65 }],
    ['Mor Gece', [280, 42], { d: 7, b: 22, hv: 30, ac: 64, bas: 10, k: 0.65 }], ['Gül', [330, 45], { d: 7, b: 22, hv: 30, ac: 62, bas: 10, k: 0.65 }]];
  const KLASIK_TEMA = 10;               // ilk 10 tema klasik, sonrakiler koyu (kayıtlı tema numaraları değişmesin diye sona eklenir)
  // Ayarı hiç kaydedilmemiş (yeni kurulum) client'ta açılacak tema; kullanıcı başka bir tane seçince o saklanır
  const ILK_TEMA = 'Gece';
  let temaNo = parseInt(ls('kic-tema', String(Math.max(0, TEMALAR.findIndex(t => t[0] === ILK_TEMA)))), 10) || 0;
  if (!TEMALAR[temaNo]) temaNo = 0;
  function temaUygula() {
    let st = document.getElementById('kic-tema');
    const t = TEMALAR[temaNo];
    if (!t || !t[1]) { if (st) st.remove(); temaRenkle(); return; }
    const [h, s] = t[1], o = Object.assign({ d: 11, b: 28, hv: 37, ac: 50, bas: 17, k: 1 }, t[2]);
    const d = `hsl(${h},${Math.round(s * 0.45)}%,${o.d}%)`, b = `hsl(${h},${s}%,${o.b}%)`, hv = `hsl(${h},${s}%,${o.hv}%)`, ac = `hsl(${h},${Math.min(s + 15, 80)}%,${o.ac}%)`;
    if (!st) {
      const kok = document.head || document.documentElement;
      if (!kok) return;                                    // sayfa daha oluşmadı, interval tekrar dener
      st = document.createElement('style'); st.id = 'kic-tema'; kok.appendChild(st);
    }
    const ib = `hsl(${h},${Math.round(s * 0.45)}%,${Math.max(2, Math.round(o.d * 0.6))}%)`, nt = `hsl(${h},${Math.min(s, 45)}%,78%)`;   // ib: yazı kutuları, nt: açıklama yazıları
    st.textContent = `:root{--kic-b:${b};--kic-h:${hv};--kic-a:${ac};--kic-i:${ib};--kic-t:${nt}}
      .kic-ayar input:not([type=range]):not([type=checkbox]):not([type=color]),.kic-ayar textarea{background:${ib}!important;border-color:${b}!important;color:#fff!important}
      .kic-ayar select{background:${b}!important;border-color:${hv}!important;color:#fff!important}
      .kic-ayar select:hover{background:${hv}!important}
      .dialog,#hx-panel,#hr-panel,#hx-fav{background:${d}!important}
      button:not([disabled]):not([data-kic-sw]){background:${b}!important}
      button:not([disabled]):not([data-kic-sw]):hover{background:${hv}!important}
      button[disabled]:not([data-kic-sw]){background:hsl(${h},${Math.round(s * 0.35)}%,${Math.max(o.b - 6, 4)}%)!important}
      .dialog h1,h1,#hx-panel h3,#hr-panel h3{border-bottom-color:${ac}!important}`;
    st.textContent += `
      input[type=range]{-webkit-appearance:none!important;appearance:none!important;background:transparent!important;border:0!important;height:16px!important;padding:0!important;cursor:pointer}
      input[type=range]::-webkit-slider-runnable-track{-webkit-appearance:none!important;height:4px!important;border:0!important;border-radius:2px!important;background:${hv}!important}
      input[type=range]::-webkit-slider-thumb{-webkit-appearance:none!important;appearance:none!important;width:14px!important;height:14px!important;margin-top:-5px!important;border:0!important;border-radius:50%!important;background:${ac}!important;box-shadow:none!important}
      [data-kic-bas],[data-kic-bas] *{background:hsl(${h},${Math.round(s * 0.5)}%,${o.bas}%)!important}`;
    temaRenkle();
  }

  // Oda listesi başlık satırı (Name / Players / Pass / Distance): tabloyu bilmeden bulup işaretler
  function listeBasligi() {
    if (!listeAcik() || document.querySelector('[data-kic-bas]')) return;
    const t = $$('th,td,div,span').find(e => e.children.length === 0 && e.textContent.trim() === 'Distance');
    if (!t) return;
    let row = t.parentElement;
    while (row && row.parentElement && row.parentElement.textContent.replace(/\s/g, '').length < 40) row = row.parentElement;
    if (row && row.tagName !== 'BODY' && !row.dataset.kicBas) row.dataset.kicBas = 1;
  }

  // Haxball'ın kendi mavi alanları (Nick satırı, Replays vb.): sınıfını bilmesek de mavi tonlu arka planı tema rengine çevirir
  const KORU = '.red,.blue,.spectators,.spec,[data-hook*="red-" i],[data-hook*="blue-" i],[data-hook*="spec" i],[data-kic-sw],.sw,.hx,canvas,#kic-kamera-panel .nokta';   // kamera listesindeki kırmızı / mavi takım noktaları tema rengine boyanmaz
  function renkAyir(c) {
    const m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+))?/.exec(c || ''); if (!m) return null;
    const [r, g, b] = [m[1], m[2], m[3]].map(x => x / 255), a = m[4] === undefined ? 1 : +m[4];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, sat = 0;
    if (d) {
      sat = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return { h, s: sat, l, a };
  }
  // Haxball ayarlarındaki "... enabled / disabled" satırları: üstüne gelince rengi değişmesin
  function sadeSatirlar() {
    for (const el of $$('.dialog *:not([data-kic-sade])')) {
      const y = el.textContent;
      if (y.length > 48 || !/^\s*[A-Za-z][A-Za-z ]*(enabled|disabled)\s*$/i.test(y)) continue;
      el.dataset.kicSade = 1; el.style.removeProperty('background-color');
    }
    if (!document.getElementById('kic-sade-css') && document.head) {
      const st = document.createElement('style'); st.id = 'kic-sade-css';
      st.textContent = 'html .dialog [data-kic-sade],html .dialog [data-kic-sade]:hover{background:transparent!important;cursor:pointer}';
      document.head.appendChild(st);
    }
  }
  const TEMA_SEC = '*';
  const ATLA = /^(TR|TD|TBODY|THEAD|TFOOT|SCRIPT|STYLE|LINK|META|HEAD|HTML|BODY|CANVAS|IMG|SVG|PATH|IFRAME|OPTION|BR)$/;
  function secAcik() { const a = document.activeElement; return !!a && a.tagName === 'SELECT'; }   // açılır liste açıkken sayfaya dokunma (yoksa liste hemen kapanır)
  function temaRenkle(kok = document) {
    if (secAcik()) return;
    if (kok === document) { try { listeBasligi(); } catch (e) {} }
    const t = TEMALAR[temaNo], aktif = t && t[1];
    const liste = kok.querySelectorAll(TEMA_SEC);
    for (const el of (kok.nodeType === 1 && kok.matches(TEMA_SEC) ? [kok, ...liste] : liste)) {
      if (ATLA.test(el.tagName) || el.type === 'color' || el.type === 'range' || el.type === 'checkbox') continue;
      if (el.dataset.kicSade) continue;
      if (el.classList.contains('elem') || el.closest('.pick-stadium-view [data-hook="list"]')) { if (el.style.backgroundColor) el.style.removeProperty('background-color'); continue; }   // harita listesi satırları: üstüne gelince çıkan renk kalıcı olmasın
      if (el.tagName === 'BUTTON' && !el.matches(KORU)) continue;      // butonlar sadece CSS kuralıyla boyanır (açık / kapalı hâli kendiliğinden değişir)
      if (el.dataset.kicO === undefined) {
        if (el.style.backgroundColor || (el.tagName === 'BUTTON' ? el.matches(KORU) : el.closest(KORU))) { el.dataset.kicO = ''; continue; }
      }
      if (el.dataset.kicO === '') { if (el.style.backgroundColor || (el.tagName === 'BUTTON' ? el.matches(KORU) : el.closest(KORU))) continue; }
      let o = el.dataset.kicO;
      if (!o) {
        if (el.matches(':hover:not(br)')) continue;          // üstüne gelince çıkan geçici renk kalıcı olmasın
        const c = renkAyir(getComputedStyle(el).backgroundColor);
        const gri = c && el.tagName === 'BUTTON' && c.a >= 0.98 && c.s < 0.08 && c.l >= 0.15 && c.l <= 0.5;   // gri butonlar (Join Room, Reset, Red/Blue...)
        if (!gri && (!c || c.a < 0.98 || c.h < 175 || c.h > 245 || c.s < 0.08 || c.l < 0.04 || c.l > 0.6)) { el.dataset.kicO = ''; continue; }
        o = el.dataset.kicO = getComputedStyle(el).backgroundColor;
        if (gri) el.dataset.kicG = 1;
      }
      if (!aktif) { el.style.removeProperty('background-color'); continue; }
      const c = renkAyir(o);
      if (el.dataset.kicG) { el.style.setProperty('background-color', `hsl(${t[1][0]},${Math.round(t[1][1] * 0.6)}%,${Math.max(14, Math.round(c.l * 80))}%)`, 'important'); continue; }
      el.style.setProperty('background-color', `hsl(${t[1][0]},${Math.min(90, Math.round(c.s * 100 * t[1][1] / (c.s >= 0.3 ? 55 : 38)))}%,${Math.round(c.l * 100 * ((t[2] && t[2].k) || 1))}%)`, 'important');
    }
  }
  // Yeni eklenen düğümleri ekrana çizilmeden önce boyar; panel görünürlüğü de anında güncellenir
  let kare = 0;
  const panelGorun = () => { if (panel) panel.style.display = listeAcik() ? '' : 'none'; else panelKur(); };
  new MutationObserver(kayitlar => {
    const aktif = TEMALAR[temaNo] && TEMALAR[temaNo][1];
    try { sadeSatirlar(); } catch (e) {}
    if (aktif) for (const k of kayitlar) for (const n of k.addedNodes) {
      if (n.nodeType === 1 && !/^(TR|TD|TH|TBODY|THEAD)$/.test(n.tagName)) { try { temaRenkle(n); } catch (e) {} }
    }
    // Haxball ekranına eklenen kendi parçalarımız: ilk çizimden önce hazır olsun
    try { if (listeAcik()) linkKutusu(); } catch (e) {}
    try { istemciSekmesiEkle(); } catch (e) {}
    try { panelGorun(); } catch (e) {}
    if (!kare) kare = requestAnimationFrame(() => { kare = 0; try { if (aktif) listeBasligi(); } catch (e) {} });
  }).observe(document, { childList: true, subtree: true });
  try { temaUygula(); } catch (e) { console.error('[Iced Client] tema:', e); }
  if (!document.documentElement) {
    const o = new MutationObserver(() => { if (document.documentElement) { o.disconnect(); try { temaUygula(); } catch (e) {} } });
    o.observe(document, { childList: true });
  }
  setInterval(() => { try { if (TEMALAR[temaNo] && TEMALAR[temaNo][1]) temaRenkle(); } catch (e) {} }, 2000);
  // Tema ilk anda uygulanır (sayaç yok): şimdi, sayfa kurulunca ve tam yüklenince; hazır duran öğeler 2 sn'lik turu beklemeden hemen boyanır
  const temaIlk = () => { try { temaUygula(); if (TEMALAR[temaNo] && TEMALAR[temaNo][1]) temaRenkle(); } catch (e) {} };
  temaIlk();
  document.addEventListener('DOMContentLoaded', temaIlk, { once: true });
  window.addEventListener('load', temaIlk, { once: true });

  // ---------- Oyun zoomu ve sohbet saydamlığı ----------
  const sinirla = (v, a, b, v0) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : v0;
  let oyunZoom = kanvasZoom;
  // Eski sürümler zoomu sayfa zoomu olarak kaydetmişti (menüleri de kaydırıyordu): bir kere sıfırla
  try { if (window.__kicIpc && sinirla(window.__kicIpc.zoomAl().ayar, 0.3, 3, 1) !== 1) window.__kicIpc.zoomYaz(1); } catch (e) {}
  let chatOp = sinirla(parseFloat(ls('kic-chat', '')), 0, 1, null);   // null = Haxball'un kendi ayarı

  // Oyun zoomu: Haxball'un çizim matrisine ölçek çarpanı eklenir (sayfa düzenine dokunmaz)
  // Karede ilk resetTransform -> ilk translate(genişlik/2) -> hemen ardından gelen scale(h,h) ana sahne ölçeğidir
  (function () {
    const P = CanvasRenderingContext2D.prototype, rt = P.resetTransform, tr = P.translate, sc = P.scale;
    const durum = new WeakMap();   // her canvas'ın kendi durumu var: başka canvas karışıp zoomu bozmasın
    const d = c => { let s = durum.get(c); if (!s) durum.set(c, s = { kare: false, ilk: false, hazir: false }); return s; };
    P.resetTransform = function () {
      const s = d(this.canvas);
      if (!s.kare) { s.kare = true; s.ilk = true; queueMicrotask(() => { s.kare = false; }); } else s.ilk = false;
      s.hazir = false; return rt.apply(this, arguments);
    };
    P.translate = function (x, y) {
      const s = d(this.canvas);
      s.hazir = s.ilk && kanvasZoom !== 1 && this.canvas.width > 300 && x === this.canvas.width / 2;
      s.ilk = false; return tr.apply(this, arguments);
    };
    P.scale = function (a, b) {
      const s = d(this.canvas);
      if (s.hazir) { s.hazir = false; if (a === b) { a *= kanvasZoom; b = a; } }
      return sc.call(this, a, b);
    };
  })();
  const zoomUygula = () => {};

  // Chat yazı boyutu (%)
  const chatBoyOku = () => { try { return Math.min(150, Math.max(50, +localStorage.getItem('kic-chat-boy') || 100)); } catch (e) { return 100; } };
  function chatBoyUygula() {
    let st = document.getElementById('kic-chat-boy-stil');
    const boy = chatBoyOku();
    if (!st) {
      if (!document.head) return;
      st = document.createElement('style'); st.id = 'kic-chat-boy-stil'; document.head.appendChild(st);
    }
    const css = boy === 100 ? '' : `.chatbox-view [data-hook="log"]{font-size:${boy}%!important}`;
    if (st.textContent !== css) st.textContent = css;
  }
  if (document.head) chatBoyUygula(); else document.addEventListener('DOMContentLoaded', chatBoyUygula, { once: true });

  // Oda linki: "Link" butonuna basınca pencere hiç görünmeden link kopyalanır, butonun üstünde yazı çıkar
  const linkYazisi = (r, yazi) => {
    const d = document.createElement('div'); d.textContent = yazi;
    d.style.cssText = `position:fixed;left:${r.left + r.width / 2}px;top:${r.top - 6}px;transform:translate(-50%,-100%);z-index:2147483000;background:#1a2125;color:#fff;border:1px solid #2d3a40;border-radius:5px;padding:5px 10px;font:13px "Open Sans",Arial,sans-serif;white-space:nowrap;pointer-events:none`;
    document.body.appendChild(d); setTimeout(() => d.remove(), 750);
  };
  document.addEventListener('click', e => {
    if (window.__kicSessiz) return;                      // Discord için sessiz link okuması: panoya yazma, yazı çıkarma
    const b = e.target.closest && e.target.closest('button');
    if (!b || !(b.dataset.hook === 'link-btn' || /^\s*(copy link|link)\s*$/i.test(b.textContent))) return;
    const r = b.getBoundingClientRect();
    let pencere = null, hedef = null, onceki = '', bitti = false;
    const bul = () => [...document.querySelectorAll('.dialog')].find(p => p.querySelector('input') && [...p.querySelectorAll('button')].some(x => /copy to clipboard/i.test(x.textContent) || x.dataset.hook === 'copy'));
    const gizle = () => {                                    // link daha gelmeden, pencere ekrana çizilmeden gizlenir
      if (pencere || !(pencere = bul())) return;
      const ust = pencere.parentElement;
      hedef = ust && ust !== document.body && ust.children.length === 1 ? ust : pencere;   // arkadaki karartma da
      onceki = hedef.style.visibility; hedef.style.visibility = 'hidden';
    };
    const mo = new MutationObserver(gizle);
    mo.observe(document.body, { childList: true, subtree: true });
    const son = Date.now() + 3000;
    const bekle = () => {                                    // sadece tıklamadan sonra, link gelene kadar
      if (bitti) return;
      gizle();
      const inp = pencere && pencere.querySelector('input');
      const var_ = inp && /haxball\.com\/play\?c=/.test(inp.value);
      if (!var_ && Date.now() < son) return void setTimeout(bekle, 20);
      bitti = true; mo.disconnect();
      let oldu = false;
      if (var_) {
        const yaz = ev => { ev.clipboardData.setData('text/plain', inp.value); ev.preventDefault(); ev.stopImmediatePropagation(); oldu = true; };
        window.addEventListener('copy', yaz, true);
        try { document.execCommand('copy'); } catch (er) {}
        window.removeEventListener('copy', yaz, true);
      }
      const kapat = oldu && [...pencere.querySelectorAll('button')].find(x => x.dataset.hook === 'close' || /^\s*close\s*$/i.test(x.textContent));
      if (kapat) kapat.click();
      if (hedef) { const h = hedef; setTimeout(() => { h.style.visibility = onceki; }, kapat ? 100 : 0); }
      linkYazisi(r, oldu ? 'Oda linki kopyalandı' : 'Kopyalanamadı');
    };
    setTimeout(bekle, 0);
  }, true);

  function chatUygula() {
    let st = document.getElementById('kic-chat-stil');
    if (chatOp === null) { if (st) st.remove(); return; }
    if (!st) {
      const kok = document.head || document.documentElement; if (!kok) return;
      st = document.createElement('style'); st.id = 'kic-chat-stil'; kok.appendChild(st);
    }
    const css = `.chatbox-view{opacity:1!important}`;   // yazılar tam görünür, sadece arka plan saydamlaşır
    if (st.textContent !== css) st.textContent = css;
  }
  function chatArka() {
    if (secAcik()) return;
    for (const el of $$('.chatbox-view, .chatbox-view *')) {
      if (el.tagName === 'CANVAS' || el.tagName === 'IMG' || el.tagName === 'INPUT') continue;
      if (el.closest('.autocompletebox, [class*="autocomplete"]')) continue;      // # ve @ ile açılan oyuncu listesi hep net görünür
      if (el.querySelector('input') && !el.classList.contains('chatbox-view') && el.children.length < 3) continue;   // yazı yazma çubuğu hep görünür
      if (el.dataset.kicCb === undefined || el.style.backgroundColor !== (el.dataset.kicV || '')) {
        const m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+))?/.exec(getComputedStyle(el).backgroundColor);
        el.dataset.kicCb = m && (m[4] === undefined || +m[4] > 0) ? `${m[1]},${m[2]},${m[3]},${m[4] === undefined ? 1 : m[4]}` : '';
      }
      if (!el.dataset.kicCb) continue;
      const [rr, g, b, a] = el.dataset.kicCb.split(',');
      const k = chatOp;
      const v = `rgba(${rr},${g},${b},${(a * k).toFixed(3)})`;
      if (el.style.backgroundColor !== v) el.style.setProperty('background-color', v, 'important');
      el.dataset.kicV = el.style.backgroundColor;
    }
  }
  const chatKaydet = v => { chatOp = sinirla(v, 0, 1, 1); try { localStorage.setItem('kic-chat', chatOp); } catch (e) {} chatUygula(); };

  // Haxball'un kendi "Chat opacity" kaydırıcısı
  const chatKaydirici = r => {
    for (let a = r.parentElement, i = 0; a && i < 3; a = a.parentElement, i++)
      if (a.textContent.includes('Chat opacity')) return a.querySelectorAll('input[type=range]').length === 1;
    return false;
  };
  document.addEventListener('input', e => {
    const r = e.target;
    if (e.isTrusted && r.type === 'range' && !r.dataset.kicChat && chatKaydirici(r)) chatKaydet(parseFloat(r.value));
  }, true);

  setInterval(() => {
    try {
      if (secAcik()) return;
      zoomUygula(); chatUygula();
      if (chatOp === null) return;
      chatArka();
      for (const r of $$('input[type=range]'))
        if (!r.dataset.kicChat && document.activeElement !== r && chatKaydirici(r) && +r.value !== chatOp) r.value = chatOp;
    } catch (e) { hataYaz('zoom/chat', e); }
  }, 300);

  // Chat arka planı: Haxball yeni mesajda satırları yeniden çizince anında tekrar uygula (300 ms'lik boşlukta opaklık 1'e kaçmasın)
  (function gozle() {
    if (!document.body) return setTimeout(gozle, 200);
    let bekliyor = false;
    new MutationObserver(() => {
      if (chatOp === null || bekliyor) return;
      bekliyor = true;
      queueMicrotask(() => { bekliyor = false; try { chatArka(); } catch (e) {} });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  })();

  // Q / E: Haxball'un Settings > Video > "Viewport Mode" seçimini bir önceki / bir sonraki yapar (1-2-3-4 tuşları aynen çalışır).
  // Ayar penceresi görünmeden açılır, seçim değiştirilir ve pencere kapanır. Tuşlar Client > Input'tan değiştirilir. Zamanlayıcı yok: sadece tuş olayı.
  const viewModeSelect = kok => [...(kok || document).querySelectorAll('select')].find(x => [...x.options].some(o => /^\s*Dynamic\s*$/i.test(o.text)));
  function viewModeUygula(adim, sel) {
    // "Dynamic" ve "Restricted 840x410" modları atlanır (sadece Full ... Zoom modları arasında gezilir)
    const atla = o => /dynamic|restricted/i.test(o.text);
    let i = sel.selectedIndex, j = i;
    do { j += adim; } while (j >= 0 && j < sel.options.length && atla(sel.options[j]));
    if (j >= 0 && j < sel.options.length) i = j;
    if (i !== sel.selectedIndex) { sel.selectedIndex = i; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    try { bildirim('Kamera: ' + sel.options[i].text.trim()); } catch (e) {}
  }
  let vmMesgul = false;
  function viewModeDegistir(adim) {
    const acik = viewModeSelect(); if (acik) return viewModeUygula(adim, acik);          // ayar penceresi zaten açıksa doğrudan
    const g = document.querySelector('[data-hook="settings"]'); if (!g || vmMesgul) return;
    vmMesgul = true;
    const mo = new MutationObserver(() => {
      const top = document.querySelector('.settings-view'); if (!top) return;
      let sel = viewModeSelect(top);
      if (!sel) { const vb = [...top.querySelectorAll('button')].find(b => b.textContent.trim() === 'Video'); if (vb) { vb.click(); sel = viewModeSelect(top); } }
      if (!sel) return;
      mo.disconnect(); vmMesgul = false;
      const kok = top.closest('.dialog') || top;
      kok.style.visibility = 'hidden'; kok.style.pointerEvents = 'none';           // ekrana çizilmeden değiştirilip kapatılır
      try { viewModeUygula(adim, sel); } finally {
        const c = top.querySelector('[data-hook="close"]') || [...top.querySelectorAll('button')].find(x => /^close$/i.test(x.textContent.trim()));
        if (c) c.click();
        setTimeout(() => { kok.style.visibility = ''; kok.style.pointerEvents = ''; }, 150);
      }
    });
    mo.observe(document, { childList: true, subtree: true });
    setTimeout(() => { mo.disconnect(); vmMesgul = false; }, 2000);
    g.click();
  }
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;   // yazarken çalışmasın
    if (e.code === 'Digit0' || e.code === 'Numpad0') { e.preventDefault(); e.stopImmediatePropagation(); return; }              // 0 tuşu oyunun küçük kamerasını açmasın
    const k = e.code === ls('kic-zoom-kucult', 'KeyQ') ? -1 : e.code === ls('kic-zoom-buyut', 'KeyE') ? 1 : 0;
    if (!k || !odadaMi()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) viewModeDegistir(k);
  }, true);

  function zoomChatAyarlari() {
    const kap = document.createElement('div');
    const baslik = y => { const d = document.createElement('div'); d.textContent = y; d.style.cssText = 'margin:14px 2px 6px;font-weight:bold'; return d; };
    const satir = () => { const d = document.createElement('div'); d.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:2px'; return d; };
    const dugmeStil = 'background:#244967;color:#fff;border:2px solid transparent;border-radius:4px;padding:4px 9px;cursor:pointer;font:inherit';

    const zs = satir(), inp = document.createElement('input');
    inp.type = 'number'; inp.min = 0.3; inp.max = 3; inp.step = 0.05; inp.title = 'Özel zoom';
    inp.style.cssText = 'width:70px;background:#111518;color:#fff;border:1px solid #2d3a40;border-radius:4px;padding:4px;font:inherit';
    const dugmeler = [0.5, 0.6, 0.75, 0.9, 1].map(v => {
      const b = document.createElement('button'); b.textContent = v + 'x'; b.style.cssText = dugmeStil;
      b.onclick = () => ayarla(v); zs.appendChild(b); return [v, b];
    });
    const isaret = () => { dugmeler.forEach(([v, b]) => { b.style.borderColor = v === oyunZoom ? '#fff' : 'transparent'; }); inp.value = oyunZoom; };
    const ayarla = v => {
      oyunZoom = kanvasZoom = sinirla(v, 0.3, 3, 1); try { localStorage.setItem('kic-oyun-zoom', String(oyunZoom)); } catch (e) {}
      isaret(); zoomUygula();
    };
    
    inp.onchange = () => ayarla(parseFloat(inp.value));
    for (const ad of ['keydown', 'keyup', 'keypress']) inp.addEventListener(ad, e => e.stopPropagation());
    zs.appendChild(inp); isaret();

    const cs = satir(), r = document.createElement('input'), yz = document.createElement('span');
    r.type = 'range'; r.min = 0; r.max = 1; r.step = 0.05; r.dataset.kicChat = 1; r.style.flex = '1'; kicSl(r);
    r.value = chatOp === null ? 1 : chatOp;
    const yaz = () => { yz.textContent = Math.round(r.value * 100) + '%'; };
    r.oninput = () => { chatKaydet(parseFloat(r.value)); yaz(); };
    yaz(); cs.append(r, yz);

    const bs = satir(), br = document.createElement('input'), by = document.createElement('span');
    br.type = 'range'; br.min = 50; br.max = 150; br.step = 5; br.dataset.kicChat = 1; br.style.flex = '1'; kicSl(br);
    br.value = chatBoyOku();
    const boyYaz = () => { by.textContent = br.value + '%'; };
    br.oninput = () => { try { localStorage.setItem('kic-chat-boy', br.value); } catch (e) {} chatBoyUygula(); boyYaz(); };
    boyYaz(); bs.append(br, by);

    kap.append(baslik('Zoom'), zs, baslik('Chat yazı boyutu'), bs);
    return kap;
  }

  // Klip kalitesi: çözünürlük ve kare hızı seçimi
  function klipKaliteAyari() {
    const kap = document.createElement('div');
    const bas = document.createElement('div'); bas.textContent = 'Klip kalitesi'; bas.style.cssText = 'margin:14px 2px 6px;font-weight:bold';
    const satir = document.createElement('div'); satir.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:2px';
    const kutu = (anahtar, secenekler, al) => {          // yan yana iki açılır kutu
      const s = document.createElement('select');
      s.style.cssText = 'background:#1f2437;color:#fff;border:1px solid #3a4260;border-radius:4px;padding:4px 8px;cursor:pointer;font:inherit';
      for (const [v, ad] of secenekler) s.add(new Option(ad, v));
      s.value = al();
      s.onchange = () => { try { localStorage.setItem(anahtar, s.value); } catch (e) {} };
      s.onkeydown = e => e.stopPropagation();
      satir.appendChild(s);
    };
    kutu('kic-klip-h', [[720, '720p'], [1080, '1080p']], klipYuk);
    kutu('kic-klip-fps', [[30, '30 fps'], [60, '60 fps'], [120, '120 fps']], klipFps);
    const not = document.createElement('div'); not.style.cssText = 'margin:6px 2px;color:var(--kic-t,#9ab);font-size:12px';
    not.textContent = 'Klip tuşuyla alınan kayıtlar bu kaliteyle kaydedilir. Yüksek kalite daha çok işlemci kullanır. Kayıt, oyunun çizdiği kare hızını geçemez (oyun 75 fps çiziyorsa 120 seçmek fark etmez).';
    kap.append(bas, satir, not);
    return kap;
  }
  // ---------- Zoom'dan etkilenmeyen arayüz: Ayarlar, sol üst Menü, skorbord, ping/fps, sohbet, sağ üst menü ----------
  // Sayfa zoomu (Ctrl -) her şeyi küçültür; bu öğelere ters zoom verilerek ekranda hep normal boyutta kalmaları sağlanır.
  // Sadece oyun sahası (canvas) zoomdan etkilenir.
  let zoomDeger = 1, ctrlZoom = 1, ayarZoomDeger = 1;      // zoomDeger: toplam (ters zoom için), ctrlZoom: sadece Ctrl - zoomu (yazı için)
  const zoomOku = () => { try { const r = window.__kicIpc.zoomAl(); ctrlZoom = sinirla(r.ctrl, 0.3, 3, 1); ayarZoomDeger = sinirla(r.ayar, 0.3, 3, 1); return sinirla(r.toplam, 0.05, 9, 1); } catch (e) { return 1; } };
  function zoomYazisi() {
    // Oyun iframe içindeyse yazı iframe'de, değilse üst sayfada gösterilir (iki kere çıkmasın)
    if (window === window.top && $('iframe')) return null;
    let y = document.getElementById('kic-zoom-yazi');
    if (!y && document.body) {
      y = document.createElement('div'); y.id = 'kic-zoom-yazi';
      y.style.cssText = 'position:fixed;top:12px;left:94px;z-index:100002;pointer-events:none;color:#fff;opacity:.45;font:bold 13px "Open Sans",Arial,sans-serif;text-shadow:0 1px 3px #000;user-select:none';
      document.body.appendChild(y);
    }
    return y;
  }
  // Kaydırılan alan, onu kesen pencerenin ve ekranın altından taşmasın
  function kaydirmaBoyu(g) {
    if (!g.getClientRects().length) return;
    const yer = g.scrollTop;
    const altSinir = () => {
      let alt = window.innerHeight - 8;
      for (let p = g.parentElement; p && p !== document.body; p = p.parentElement) {
        const st = getComputedStyle(p);
        if (st.overflowY !== 'visible' || p.classList.contains('dialog'))
          alt = Math.min(alt, p.getBoundingClientRect().bottom - (parseFloat(st.paddingBottom) || 0) * (p.currentCSSZoom || 1));
      }
      return alt;
    };
    const KAP = 430, alt0 = altSinir(), r0 = g.getBoundingClientRect();
    if (g.dataset.kicKb && Math.abs(+g.dataset.kicKb - alt0) < 0.5 && r0.bottom <= alt0 + 0.5 && r0.height <= KAP + 0.5) return;   // değişen bir şey yoksa dokunma (kaydırma takılmasın)
    g.style.maxHeight = 'none';
    let boy = Math.min(KAP, altSinir() - g.getBoundingClientRect().top);
    for (let i = 0; i < 6; i++) {               // pencere ortalanıyorsa boy değişince yeri de değişir: tekrar ölç
      g.style.maxHeight = Math.max(80, boy) / (g.currentCSSZoom || 1) + 'px';
      const tasma = g.getBoundingClientRect().bottom - altSinir();
      if (tasma <= 0.5) break;
      boy -= tasma;
    }
    g.scrollTop = yer; g.dataset.kicKb = String(altSinir());
  }
  function zoomSabitle() {
    const z = zoomDeger, ters = Math.abs(z - 1) < 0.005 ? '' : String(1 / z);
    const hedefler = $$('.dialog');       // tüm pencereler (ayarlar, odadan çık, link, stadyum seç...)
    // Forma / desen / avatar pencereleri ve oto giriş paneli de sabit boyutta kalsın (iç kutunun boyutu vw/vh yerine piksel olarak verilir)
    const BOYUT = { '#hr-pencere .ic': [900, 620, 0.92, 0.88], '#hr-avatar .ic': [900, 620, 0.92, 0.88], '#hr-desen-galeri .dg-ic': [820, 560, 0.94, 0.84] };
    for (const [q, [w, h, vw, vh]] of Object.entries(BOYUT)) for (const el of $$(q)) {
      hedefler.push(el);
      el.style.width = ters ? Math.min(w, vw * window.innerWidth * z) + 'px' : '';
      el.style.height = ters ? Math.min(h, vh * window.innerHeight * z) + 'px' : '';
    }
    hedefler.push(...$$('#hx-panel'));
    for (const q of ['#hr-simge', '#hr-panel', '.game-state-view .bar', '.stats-view', '.chatbox-view', '.game-view > .buttons', '.room-view > .container']) hedefler.push(...$$(q));
    for (const g of $$('[data-kic-kaydir]')) kaydirmaBoyu(g);
    if (!document.getElementById('kic-scroll-css') && document.head) {
      const st = document.createElement('style'); st.id = 'kic-scroll-css';
      st.textContent = '[data-kic-kaydir]::-webkit-scrollbar{width:8px}[data-kic-kaydir]::-webkit-scrollbar-track{background:rgba(255,255,255,.08);border-radius:4px}[data-kic-kaydir]::-webkit-scrollbar-thumb{background:var(--kic-b,#5a7d9c);border-radius:4px}';
      document.head.appendChild(st);
    }
    const y = zoomYazisi();
    if (y) {
      const yuzde = Math.round(ctrlZoom * 100), t = '%' + yuzde;       // %100'de yazı gizlenir
      if (y.textContent !== t) y.textContent = t;
      const g = yuzde === 100 ? 'none' : '';
      if (y.style.display !== g) y.style.display = g;
      hedefler.push(y);
    }
    // Ana menü ekranları (nick girişi, oda listesi, oda oluştur...): hiçbir zoom'dan etkilenmesin
    const tersA = ters;      // Ctrl - ve Client zoomu birlikte: menüler hiç küçülmez, sadece oyun sahası etkilenir
    const dolu = new Set(hedefler);
    for (const v of ['choose-nickname', 'roomlist', 'create-room', 'connecting', 'disconnected', 'room-password', 'simple-dialog', 'unsupported-browser'])
      for (const el of $$(`.${v}-view > *`)) {
        if (dolu.has(el)) continue;
        if (el.dataset.kicZa !== tersA) { el.style.zoom = tersA; el.dataset.kicZa = tersA; }
      }
    // Zoom'lu bir elemanın içindeki eleman tekrar zoomlanmasın
    const hs = new Set(hedefler), ms = new Set($$('[data-kic-za]'));
    const atada = el => { for (let p = el.parentElement; p; p = p.parentElement) if (hs.has(p) || ms.has(p)) return true; return false; };
    for (const el of hedefler) {
      const hh = atada(el) ? '' : ters;
      if (el.dataset.kicZ !== hh) { el.style.zoom = hh; el.dataset.kicZ = hh; }
      if (el.id === 'hr-panel') el.style.maxHeight = ters ? Math.max(120, window.innerHeight * z - 50) + 'px' : '';
    }
  }
  let zoomOkuSon = 0;
  const zoomYenile = hafif => { if (!hafif || Date.now() - zoomOkuSon > 2000) { zoomOkuSon = Date.now(); zoomDeger = zoomOku(); } zoomSabitle(); };   // hafif: zamanlayıcıdan gelen çağrı, ana sürece senkron soru az sorulsun
  try { zoomDeger = zoomOku(); } catch (e) {}      // açılışta ilk çizimden önce doğru değer
  setInterval(() => { try { zoomYenile(true); } catch (e) { hataYaz('zoomsabit', e); } }, 500);
  window.addEventListener('resize', () => { try { zoomYenile(); } catch (e) {} });
  // Yeni pencere / öğe eklenince ilk çizimden önce uygula (sonradan boyut değişmesin)
  (function gozleZoom() {
    if (!document.documentElement) return setTimeout(gozleZoom, 50);
    let bekliyor = false;
    new MutationObserver(() => {
      if (bekliyor) return; bekliyor = true;
      queueMicrotask(() => { bekliyor = false; try { zoomSabitle(); } catch (e) {} });
    }).observe(document.documentElement, { childList: true, subtree: true });
  })();

  // ---------- İndirme klasörleri (rec ve klip) ----------
  function klasorAyari() {
    const kap = document.createElement('div');
    const bas = document.createElement('div'); bas.textContent = 'İndirme klasörleri'; bas.style.cssText = 'margin:14px 2px 6px;font-weight:bold';
    kap.appendChild(bas);
    const ipc = window.__kicIpc;
    if (!ipc || !ipc.klasorAl) { const n = document.createElement('div'); n.textContent = 'Klasör seçimi bu ortamda kullanılamıyor.'; n.style.cssText = 'color:var(--kic-t,#9ab);font-size:12px;margin:2px'; kap.appendChild(n); return kap; }
    const dugme = 'background:#244967;color:#fff;border:0;border-radius:4px;padding:4px 10px;cursor:pointer;font:inherit;white-space:nowrap';
    const satir = (ad, tur) => {
      const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:8px;align-items:center;padding:5px 2px';
      const yz = document.createElement('span'); yz.textContent = ad; yz.style.cssText = 'width:84px;flex:none';
      const yol = document.createElement('span'); yol.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--kic-t,#9ab);font-size:12px;direction:rtl;text-align:left';
      const bdi = document.createElement('button'); bdi.textContent = 'Değiştir'; bdi.style.cssText = dugme;
      const bsf = document.createElement('button'); bsf.textContent = 'Sıfırla'; bsf.style.cssText = dugme + ';background:#3a3f44';
      const yaz = () => { try { const k = ipc.klasorAl()[tur]; yol.textContent = '‎' + k; yol.title = k; } catch (e) {} };
      bdi.onclick = async () => { try { if (await ipc.klasorSec(tur)) yaz(); } catch (e) {} };
      bsf.onclick = async () => { try { await ipc.klasorSifirla(tur); yaz(); } catch (e) {} };
      yaz(); d.append(yz, yol, bdi, bsf); kap.appendChild(d);
    };
    satir('Rec klasörü', 'rec'); satir('Klip klasörü', 'klip');
    return kap;
  }

  // ---------- Makro: tetik tuşu basılı tutulunca hedef tuşa seçilen hızda tekrar tekrar basar ----------
  const kisit = (v, a, b, v0) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : v0;
  const makro = { tetik: ls('kic-makro-tus', ''), hedef: 'KeyX', hiz: 15 };      // hız: saniyedeki basış sayısı
  try { const m = JSON.parse(ls('kic-makro', 'null')); if (m) { if (typeof m.hedef === 'string' && m.hedef) makro.hedef = m.hedef; makro.hiz = kisit(+m.hiz, 1, 30, 15); } } catch (e) {}
  const makroKaydet = () => { try { localStorage.setItem('kic-makro', JSON.stringify({ hedef: makro.hedef, hiz: makro.hiz })); localStorage.setItem('kic-makro-tus', makro.tetik); } catch (e) {} };
  let makroZaman = null;
  const makroGonder = tur => document.dispatchEvent(new KeyboardEvent(tur, { code: makro.hedef, bubbles: true, cancelable: true }));
  function makroDurdur() { if (!makroZaman) return; clearInterval(makroZaman); makroZaman = null; makroGonder('keyup'); }
  function makroBaslat() {
    if (makroZaman) return;
    const adim = () => {
      if (!odadaMi()) return makroDurdur();
      makroGonder('keydown'); setTimeout(() => makroGonder('keyup'), Math.min(35, 500 / makro.hiz));
    };
    adim(); makroZaman = setInterval(adim, 1000 / makro.hiz);
  }
  document.addEventListener('keydown', e => {
    if (!makro.tetik || e.code !== makro.tetik || !e.isTrusted || e.ctrlKey || e.altKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (!odadaMi() || $$('.dialog').some(d => d.getClientRects().length)) return;
    e.preventDefault(); e.stopPropagation();
    makroBaslat();
  }, true);
  document.addEventListener('keyup', e => { if (makro.tetik && e.code === makro.tetik && e.isTrusted) makroDurdur(); }, true);
  window.addEventListener('blur', makroDurdur);

  function makroAyari() {
    const kap = document.createElement('div');
    const bas = document.createElement('div'); bas.textContent = 'Makro'; bas.style.cssText = 'margin:14px 2px 4px;font-weight:bold';
    kap.append(bas);
    const dugme = 'background:#244967;color:#fff;border:0;border-radius:4px;padding:5px 12px;cursor:pointer;font:inherit;min-width:96px';
    const satir = (ad, govde) => {
      const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:10px;align-items:center;padding:4px 2px';
      const y = document.createElement('span'); y.textContent = ad; y.style.cssText = 'flex:1';
      d.append(y, govde); kap.appendChild(d);
    };
    const tusSec = (al, koy, uygun, bos) => {
      const b = document.createElement('button'); b.style.cssText = dugme;
      const yaz = () => { b.textContent = al() ? tusAdi(al()) : bos; };
      let dinle = null;
      const birak = () => { if (dinle) window.removeEventListener('keydown', dinle, true); dinle = null; dinlemeBitir(b); yaz(); };
      b.onclick = () => {
        if (dinle) return birak();
        b.textContent = 'Bir tuşa bas…';
        dinle = e => {
          if (!b.isConnected) return birak();
          e.preventDefault(); e.stopImmediatePropagation();
          if (e.code === 'Escape') return birak();
          if (/^(Control|Shift|Alt|Meta)/.test(e.code)) return;
          if (!uygun(e.code)) { b.textContent = tusAdi(e.code) + ' kullanımda'; return; }
          koy(e.code); makroKaydet(); birak();
        };
        window.addEventListener('keydown', dinle, true); dinlemeBaslat(b, birak);
      };
      yaz(); return b;
    };
    satir('Tetik tuşu (basılı tut)', tusSec(() => makro.tetik, v => { makro.tetik = v; makroDurdur(); }, k => !ksTusDolu(k, -1), 'Tuş seç'));
    satir('Basılacak tuş', tusSec(() => makro.hedef, v => { makro.hedef = v; }, k => k !== makro.tetik, 'Tuş seç'));
    const hiz = document.createElement('input'); hiz.type = 'number'; hiz.min = 1; hiz.max = 30; hiz.step = 1; hiz.value = makro.hiz;
    hiz.style.cssText = 'width:70px;background:#111518;color:#fff;border:1px solid #2d3a40;border-radius:4px;padding:5px;font:inherit';
    const tamam = document.createElement('span'); tamam.style.cssText = 'color:#8fd18f;font-weight:bold;width:70px;opacity:0;transition:opacity .25s';
    tamam.textContent = '✔ Kaydedildi';
    const uygula = () => { makro.hiz = Math.round(kisit(parseFloat(hiz.value), 1, 30, 15)); hiz.value = makro.hiz; makroKaydet(); };
    for (const ad of ['keydown', 'keyup', 'keypress']) hiz.addEventListener(ad, e => {
      e.stopPropagation();
      if (ad === 'keydown' && e.key === 'Enter') { e.preventDefault(); uygula(); tamam.style.opacity = 1; clearTimeout(tamam.z); tamam.z = setTimeout(() => { tamam.style.opacity = 0; }, 1500); hiz.blur(); }
    });
    hiz.onchange = uygula;
    const hizKutu = document.createElement('span'); hizKutu.style.cssText = 'display:flex;gap:8px;align-items:center'; hizKutu.append(tamam, hiz);
    satir('Hız', hizKutu);
    const sil = document.createElement('button'); sil.textContent = 'Makroyu kapat'; sil.style.cssText = dugme + ';background:#3a3f44;margin:4px 2px';
    sil.onclick = () => { makro.tetik = ''; makroDurdur(); makroKaydet(); kap.replaceWith(makroAyari()); };
    kap.appendChild(sil);
    return kap;
  }

  // ---------- Sohbet kısayolları: tuşa bas -> mesaj otomatik yazılır (örn. Y -> gg) ----------
  const KS_ANAHTAR = 'kic-sohbet-kisayol';
  let ksListe = [];
  try { const a = JSON.parse(ls(KS_ANAHTAR, '[]')); if (Array.isArray(a)) ksListe = a.filter(x => x && typeof x.kod === 'string' && typeof x.mesaj === 'string'); } catch (e) {}
  const ksKaydet = () => { try { localStorage.setItem(KS_ANAHTAR, JSON.stringify(ksListe)); } catch (e) {} };
  function ksTusDolu(kod, haric) {
    return DOLU_TUS.test(kod) || /^F\d+$/.test(kod) || !!tuslar()[kod]
      || Object.keys(TUS_VARSAYILAN).some(k => ls(k, TUS_VARSAYILAN[k]) === kod)
      || kod === makro.tetik
      || ksListe.some((x, i) => i !== haric && x.kod === kod);
  }
  function sohbeteYaz(mesaj) {
    const inp = $('.chatbox-view [data-hook="input"]') || $('[data-hook="input"]');
    if (!inp || !mesaj) return false;
    inp.value = mesaj.slice(0, 140);
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));   // Haxball Enter'da gönderir, kutuyu temizler
    return true;
  }
  document.addEventListener('keydown', e => {
    if (!ksListe.length || !e.isTrusted || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;   // yazarken çalışmasın
    const k = ksListe.find(x => x.kod === e.code && x.mesaj);
    if (!k || !odadaMi() || $$('.dialog').some(d => d.getClientRects().length)) return;
    e.preventDefault(); e.stopPropagation();
    sohbeteYaz(k.mesaj);
  }, true);

  function sohbetKisayollari() {
    const kap = document.createElement('div');
    const bas = document.createElement('div'); bas.textContent = 'Sohbet kısayolları'; bas.style.cssText = 'margin:14px 2px 4px;font-weight:bold';
    const not = document.createElement('div'); not.textContent = 'Odadayken tuşa basınca mesaj otomatik gönderilir (sohbete yazarken çalışmaz).'; not.style.cssText = 'color:var(--kic-t,#9ab);font-size:12px;margin:0 2px 6px';
    const liste = document.createElement('div');
    const ekle = document.createElement('button'); ekle.textContent = '+ Kısayol ekle';
    ekle.style.cssText = 'background:#244967;color:#fff;border:0;border-radius:4px;padding:5px 12px;cursor:pointer;font:inherit;margin:6px 2px';
    kap.append(bas, not, liste, ekle);
    const ciz = () => {
      liste.textContent = '';
      ksListe.forEach((k, i) => {
        const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:6px;align-items:center;padding:3px 2px';
        const tus = document.createElement('button');
        tus.style.cssText = 'background:#244967;color:#fff;border:0;border-radius:4px;padding:4px 8px;cursor:pointer;font:inherit;min-width:74px;flex:none';
        const tusCiz = () => { tus.textContent = k.kod ? 'Tuş: ' + tusAdi(k.kod) : 'Tuş seç'; };
        let dinle = null;
        const birak = () => { if (dinle) window.removeEventListener('keydown', dinle, true); dinle = null; dinlemeBitir(tus); tusCiz(); };
        tus.onclick = () => {
          if (dinle) return birak();
          tus.textContent = 'Bir tuşa bas…';
          dinle = e => {
            if (!d.isConnected) return birak();
            e.preventDefault(); e.stopImmediatePropagation();
            if (e.code === 'Escape') return birak();
            if (/^(Control|Shift|Alt|Meta)/.test(e.code)) return;
            if (ksTusDolu(e.code, i)) { tus.textContent = tusAdi(e.code) + ' kullanımda'; return; }
            k.kod = e.code; ksKaydet(); birak();
          };
          window.addEventListener('keydown', dinle, true); dinlemeBaslat(tus, birak);
        };
        tusCiz();
        const m = document.createElement('input'); m.type = 'text'; m.maxLength = 140; m.value = k.mesaj; m.placeholder = 'Mesaj (örn. gg)';
        m.style.cssText = 'flex:1;min-width:0;background:#111518;color:#fff;border:1px solid #2d3a40;border-radius:4px;padding:5px 7px;font:inherit';
        for (const ad of ['keydown', 'keyup', 'keypress']) m.addEventListener(ad, e => e.stopPropagation());   // yazarken oyun tuşları çalışmasın
        m.oninput = () => { k.mesaj = m.value; ksKaydet(); };
        const sil = document.createElement('button'); sil.textContent = '✕'; sil.title = 'Sil';
        sil.style.cssText = 'background:#3a3f44;color:#fff;border:0;border-radius:4px;padding:4px 9px;cursor:pointer;font:inherit;flex:none';
        sil.onclick = () => { ksListe.splice(i, 1); ksKaydet(); ciz(); };
        d.append(tus, m, sil); liste.appendChild(d);
      });
    };
    ekle.onclick = () => { ksListe.push({ kod: '', mesaj: '' }); ksKaydet(); ciz(); };
    ciz();
    return kap;
  }

  // ---------- Otomatik rec: her maç ayrı kayıt. Maç bitince kayıt kapanıp indirilir, yeni maç başlayınca yenisi açılır ----------
  // Haxball rec'i videoya çekmez, sadece maç olaylarını kaydeder: işlemciye neredeyse yük bindirmez.
  let otoRecAcik = ls('kic-otorec', '1') === '1';
  let otoAktif = false;                        // şu an bizim başlattığımız kayıt var mı
  let otoHazir = true;                         // bu maç için kayıt henüz başlatılmadı
  let otoSaha = null, otoSure = 0, otoToplam = 0;   // yeni maçı ayırt etmek için: saha, saat, toplam gol
  const otoDugme = () => $('[data-hook="rec-btn"]');
  const otoHaber = () => { try { window.__kicIpc.otoRec(); } catch (e) {} };
  // Oto rec çalışırken R'ye (ya da Rec düğmesine) basıp bitirirsen o kayıt da "Oto Rec" klasörüne gider
  document.addEventListener('click', e => {
    try {
      const b = e.target && e.target.closest && e.target.closest('[data-hook="rec-btn"]');
      if (b && otoAktif && b.classList.contains('active')) otoHaber();       // tıklanınca 'active' kalkar: şu an kayıt açık, bu tıklama onu bitirir
    } catch (er) {}
  }, true);
  // Oda adı rec dosyasının adında kullanılır
  let odaSon = '';
  function odaAdiYaz(ad) { if (ad === odaSon) return; odaSon = ad; try { window.__kicIpc.odaAdi(ad); } catch (e) {} odaLinkiPlanla(ad); }
  // Discord "Odaya Katıl" düğmesi için oda linki: odaya girince bir kez, pencere hiç görünmeden okunur (panoya yazılmaz)
  const linkBtnBul = () => $('[data-hook="link-btn"]') || $$('button').find(b => /^\s*(copy link|link)\s*$/i.test(b.textContent));
  function odaLinkiSessiz() {
    return new Promise(res => {
      let m = null, b = linkBtnBul();
      if (!b) { m = menuBul(); if (m) { m.click(); b = linkBtnBul(); } }
      if (!b) { if (m) m.click(); return res(''); }
      const bul = () => $$('.dialog').find(p => p.querySelector('input') && $$('button', p).some(x => /copy to clipboard/i.test(x.textContent) || x.dataset.hook === 'copy'));
      let hedef = null, onceki = '', bitti = false, t = 0, mo = null;
      const kapatBtn = p => $$('button', p).find(x => x.dataset.hook === 'close' || /^\s*close\s*$/i.test(x.textContent));
      const bitir = link => {
        if (bitti) return; bitti = true; clearTimeout(t); if (mo) mo.disconnect();
        const p = bul(); if (p) { const k = kapatBtn(p); if (k) k.click(); }
        if (hedef) { const h = hedef; setTimeout(() => { h.style.visibility = onceki; }, 100); }
        window.__kicSessiz = false;
        if (m) m.click();
        res(link || '');
      };
      const kontrol = () => {
        const p = bul(); if (!p || bitti) return;
        if (!hedef) { const ust = p.parentElement; hedef = ust && ust !== document.body && ust.children.length === 1 ? ust : p; onceki = hedef.style.visibility; hedef.style.visibility = 'hidden'; }
        const inp = p.querySelector('input');
        if (inp && /haxball\.com\/play\?c=/.test(inp.value)) bitir(inp.value.trim());
      };
      mo = new MutationObserver(kontrol); mo.observe(document.body, { childList: true, subtree: true });
      t = setTimeout(() => bitir(''), 2500);
      window.__kicSessiz = true;
      try { b.click(); } catch (e) { bitir(''); return; }
      kontrol();
    });
  }
  let linkZaman = 0;
  function odaLinkiPlanla(ad) {
    clearTimeout(linkZaman);
    if (!ad) { try { window.__kicIpc.odaLink(''); } catch (e) {} return; }
    let deneme = 0;
    const dene = async () => {
      if (odaSon !== ad) return;
      let link = ''; try { link = await odaLinkiSessiz(); } catch (e) {}
      if (odaSon !== ad) return;
      if (link) { try { window.__kicIpc.odaLink(link); } catch (e) {} }
      else if (++deneme < 4) linkZaman = setTimeout(dene, 4000);
    };
    linkZaman = setTimeout(dene, 1500);
  }
  function odaAdiOku() {
    const el = $('[data-hook="room-name"]');
    if (el && el.textContent.trim()) odaAdiYaz(el.textContent.trim());
    else if ($('.roomlist-view') || $('.connecting-view')) odaAdiYaz('');
  }
  setInterval(() => { try { odaAdiOku(); } catch (e) {} }, 500);
  // Rec düğmesi oda menüsünde: menü kapalıysa bir an açılıp iş yapılır ve aynı anda kapatılır (ekranda görünmez)
  function menuyle(is) {
    let m = null;
    if (!otoDugme()) { m = menuBul(); if (m) m.click(); }
    try { odaAdiOku(); return is(otoDugme()); } finally { if (m) m.click(); }
  }
  // Düğme hiç bulunamazsa false döner.
  function recAyarla(baslat) {
    return menuyle(b => {
      if (b && b.classList.contains('active') !== baslat) {
        if (!baslat) otoHaber();
        b.click();
      }
      return !!b;
    });
  }
  // Dizilim maplarında rec alınmaz: map adında bu kelimelerden biri geçiyorsa atlanır
  const DIZILIM = 'dizilim, diziliş, formation, lineup, penaltı, penalty';
  let dizilimKelime = ls('kic-dizilim', DIZILIM);
  // Süslü harfli map adları (ᴅɪᴢɪʟɪᴍ, 𝐃𝐢𝐳𝐢𝐥𝐢𝐦, D I Z I L I M...) düz harfe çevrilip öyle karşılaştırılır
  const KUCUK_BUYUK = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡʏᴢ', DUZ = 'abcdefghijklmnopqrstuvwyz';
  const sade = s => Array.from(String(s).normalize('NFKD'), h => { const i = Array.from(KUCUK_BUYUK).indexOf(h); return i < 0 ? h : DUZ[i]; }).join('')
    .replace(/\p{M}/gu, '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/[^\p{L}\p{N}]/gu, '');
  const stadyumAdi = () => { const el = $('[data-hook="stadium-name"]'); return el ? el.textContent.trim() : ''; };
  const dizilimMi = ad => !!ad && dizilimKelime.split(',').map(k => sade(k.trim())).some(k => k && sade(ad).includes(k));
  // "Hep şu takımda gör" bu maplerde çalışmaz (penaltı, dizilim vb.): oto rec listesinden ayrı bir liste
  let gorusHaricKelime = ls('kic-gorus-haric', DIZILIM);
  const gorusHaricMi = ad => !!ad && gorusHaricKelime.split(',').map(k => sade(k.trim())).some(k => k && sade(ad).includes(k));
  setInterval(() => { try { gorusHaricDurum = gorus.secim !== 'yok' && gorusHaricMi(stadyumAdi()); } catch (e) {} }, 500);
  function gorusHaricAyari() {
    const kap = document.createElement('div');
    const bas = document.createElement('div'); bas.textContent = 'Hep şu takımda gör çalışmayacak map adları (virgülle)'; bas.style.cssText = 'margin:8px 2px 6px';
    const g = document.createElement('input'); g.type = 'text'; g.value = gorusHaricKelime;
    g.style.cssText = 'width:100%;box-sizing:border-box;background:#111518;color:#fff;border:1px solid #2d3a40;border-radius:4px;padding:5px;font:inherit';
    for (const ad of ['keydown', 'keyup', 'keypress']) g.addEventListener(ad, e => e.stopPropagation());
    g.oninput = () => { gorusHaricKelime = g.value; try { localStorage.setItem('kic-gorus-haric', g.value); } catch (e) {} };
    kap.append(bas, g);
    return kap;
  }
  let otoAtlanan = '';                         // rec alınmayan dizilim mapı
  let leaveZaman = 0;                          // Leave'e basıldı, onay bekleniyor
  let odaGirisT = 0;                           // odaya girildiği an: kick / dolu oda / kopma olursa rec hiç başlamasın diye birkaç sn beklenir
  const GIRIS_BEKLE = 4000;
  function otoDurdur() {
    if (otoAktif && recAyarla(false)) otoAktif = false;
  }
  function macOku() {
    const start = $('[data-hook="start-btn"]');          // menü açıksa: oyun varken Start gizlenir
    const saha = $('.game-state-view');
    const oynaniyor = start ? start.hidden === true : !!(saha && saha.querySelector('canvas'));
    const sayi = h => parseInt(($(`[data-hook="${h}"]`) || {}).textContent, 10) || 0;
    const t = $('.game-timer-view') || $('[data-hook="timer"]');
    const r = t ? t.textContent.replace(/\D/g, '') : '';     // "02:15" -> "0215"
    const sure = r.length >= 3 ? parseInt(r.slice(0, -2), 10) * 60 + parseInt(r.slice(-2), 10) : 0;
    return { oynaniyor, saha, sure, toplam: sayi('red-score') + sayi('blue-score') };
  }
  function otoSifirla() { otoAtlanan = ''; leaveZaman = 0; otoHazir = true; otoSaha = null; otoSure = 0; otoToplam = 0; }
  let otoKapaniyor = false;
  let otoSonBakis = 0;
  function otoKontrol() {
    if (otoKapaniyor) return;
    if (!otoRecAcik) { otoDurdur(); otoSifirla(); return; }
    const rp = $('[data-hook="replay"]');      // atılınca / bağlantı kopunca Haxball'un "replay kaydet" düğmesi
    if (otoAktif && rp && !rp.hidden && rp.getClientRects().length) { otoHaber(); rp.click(); otoAktif = false; otoSifirla(); return; }
    // Yukarısı (atılma / kopma) her turda bakılır ki rec kaybolmasın; aşağısı (maç başladı / bitti vb.) 3 saniyede bir yeter
    if (Date.now() - otoSonBakis < 3000) return;
    otoSonBakis = Date.now();
    // Odada değilsek (ya da replay izleniyorsa) bir şey yapma
    if ($('.replay-controls-view') || (!$('.game-view') && !$('.room-view'))) { otoAktif = false; otoSifirla(); odaGirisT = 0; return; }
    if (!odaGirisT) odaGirisT = Date.now();
    if (leaveZaman) {                                   // onay penceresi açıkken yeni kayıt açma; vazgeçilirse devam
      const onay = $('.leave-room-view') || $$('button').some(b => b.textContent.trim() === 'Cancel' && b.getClientRects().length);
      if (onay || Date.now() - leaveZaman < 1000) return;
      leaveZaman = 0;
    }
    const mac = macOku();
    if (!mac.oynaniyor) { otoDurdur(); otoSifirla(); return; }          // maç bitti: kaydı kapat
    // Maç bitip hemen yenisi başladıysa: saha yenilenir, saat geri gider ya da skor sıfırlanır
    const yeniMac = (otoSaha && mac.saha && mac.saha !== otoSaha) || mac.sure < otoSure - 1 || (mac.toplam === 0 && otoToplam > 0);
    if (mac.saha) otoSaha = mac.saha;
    otoSure = mac.sure; otoToplam = mac.toplam;
    if (yeniMac) { otoDurdur(); otoHazir = true; return; }             // yeni kayıt bir sonraki turda açılır
    const st = stadyumAdi();
    if (otoAtlanan && st && st !== otoAtlanan) { otoAtlanan = ''; otoHazir = true; }      // dizilimden asıl mapa geçildi
    if (otoAktif && dizilimMi(st)) { otoDurdur(); otoHazir = false; otoAtlanan = st; return; }
    const atildi = $$('.dialog').some(d => d.getClientRects().length && /kicked|banned|disconnected|room is full|failed|connection/i.test(d.textContent));
    if (atildi) { odaGirisT = Date.now(); return; }                    // kick / dolu oda / kopma ekranı: rec başlatma
    if (otoHazir && Date.now() - odaGirisT >= GIRIS_BEKLE) menuyle(b => {
      if (!b) return;
      otoHazir = false;
      if (b.classList.contains('active')) return;                                        // açık kayda dokunma
      if (dizilimMi(stadyumAdi())) { otoAtlanan = stadyumAdi(); return; }
      b.click(); otoAktif = true;
    });
  }
  setInterval(() => { try { otoKontrol(); } catch (e) { hataYaz('otorec', e); } }, 300);
  // Pencere kapatılıyor: açık kayıt (oto ya da elle) bitirilip indirilir
  try {
    window.__kicIpc.kapaniyor(() => {
      otoKapaniyor = true;
      const d = $('[data-hook="replay"]');          // odadan atılmışsak kaydedilmemiş replay burada
      if (d) { if (!d.disabled && d.getClientRects().length) d.click(); return; }
      if ($('.game-view') || $('.room-view')) recAyarla(false);
    });
  } catch (e) {}
  // Leave'e basılınca oto rec hemen kaydedilir (odadan kendin çıkınca "Save replay" her zaman gelmiyor)
  document.addEventListener('click', e => {
    if (!otoAktif || !e.target.closest || !e.target.closest('[data-hook="leave-btn"]')) return;
    try { otoDurdur(); if (!otoAktif) { leaveZaman = Date.now(); otoHazir = true; } } catch (er) { hataYaz('otorec', er); }
  }, true);
  // Atılınca / bağlantı kopunca yukarıda "Save replay" ile kaydedilir
  try {                                        // her rec inince ekranda göster
    let sonIndi = '', sonIndiT = 0;
    window.__kicIpc.indirildi(b => {
      if (!document.querySelector('[class*="-view"]')) return;               // ana sayfa çerçevesi: bildirimi sadece oyun çerçevesi gösterir
      if (b.ad === sonIndi && Date.now() - sonIndiT < 4000) return;          // aynı dosya için ikinci haber
      sonIndi = b.ad; sonIndiT = Date.now();
      const harita = !!b.harita || /\.hbs$/i.test(b.ad || '');                // dışa aktarılan harita (.hbs)
      const resim = /\.png$/i.test(b.ad || '');                              // stats haritası indirmesi de aynı kanaldan haber verir
      const tur = harita ? 'Harita' : resim ? 'Resim' : 'Rec';
      bildirim(b.ok ? `✔ ${tur} kaydedildi: ${b.ad} (${b.kb} KB)` : `✖ ${tur} kaydedilemedi`);
      const d = $('[data-hook="replay"]');
      if (d && b.ok && b.oto && !resim && !harita) { d.textContent = '✔ Otomatik kaydedildi'; d.disabled = true; }
    });
  } catch (e) {}

  // ---------- Sohbete !bb yazınca odadan direkt çık ----------
  function hemenCik() {
    try { recAyarla(false); otoAktif = false; otoHazir = false; } catch (e) { hataYaz('bb', e); }    // açık rec önce kaydedilir
    if (!$('[data-hook="leave-btn"]')) { const m = menuBul(); if (m) m.click(); }
    const cik = $('[data-hook="leave-btn"]');
    if (cik) cik.click();
    let kalan = 16;
    const onayla = () => {                       // "emin misin" penceresi beklemeden onaylanır
      const o = $('[data-hook="leave"]') || $$('button').find(b => b.textContent.trim() === 'Leave' && b.dataset.hook !== 'leave-btn' && b.getClientRects().length);
      if (o) return o.click();
      if (!$('.game-view') && !$('.room-view') && !$('.leave-room-view')) return;      // zaten çıkıldı
      if (--kalan) setTimeout(onayla, 25);
      else location.reload();                    // düğme bulunamadıysa oyun sayfasını yenileyerek çık
    };
    onayla();
  }
  window.addEventListener('keydown', e => {
    const t = e.target;
    if (e.key !== 'Enter' || !t || !t.matches || !t.matches('[data-hook="input"]') || t.value.trim().toLowerCase() !== '!bb') return;
    e.preventDefault(); e.stopImmediatePropagation();      // mesaj odaya gitmez
    t.value = '';
    try { hemenCik(); } catch (er) { hataYaz('bb', er); }
  }, true);

  // Menüdeki Leave'e basınca "emin misin" penceresi çıkmadan odadan çıkılır
  document.addEventListener('click', e => {
    const b = e.isTrusted && e.target.closest && e.target.closest('[data-hook="leave-btn"]');
    if (!b || b.closest('.replay-controls-view')) return;
    try { recAyarla(false); otoAktif = false; otoHazir = false; } catch (er) { hataYaz('leave', er); }
    // Onay penceresi ekrana hiç çizilmesin: açıldığı anda gizlenir
    const mo = new MutationObserver(() => {
      const p = document.querySelector('.leave-room-view'); if (!p) return;
      mo.disconnect();
      const ust = p.parentElement, h = ust && ust !== document.body && ust.children.length === 1 ? ust : p;
      const onceki = h.style.visibility; h.style.visibility = 'hidden';
      setTimeout(() => { h.style.visibility = onceki; }, 1000);      // çıkılamadıysa pencere geri görünür
    });
    mo.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => mo.disconnect(), 1000);
    let kalan = 20;
    const onayla = () => {
      const o = $('[data-hook="leave"]') || $$('button').find(x => x.textContent.trim() === 'Leave' && x.dataset.hook !== 'leave-btn' && x.getClientRects().length);
      if (o) return o.click();
      if (--kalan > 0 && ($('.game-view') || $('.room-view') || $('.leave-room-view'))) setTimeout(onayla, 20);
    };
    setTimeout(onayla, 0);
  }, true);

  // ---------- Saha çizgisi kalınlığı ----------
  // Haxball saha çizgilerini 3, top ve oyuncu (avatar) kenarlarını 2 kalınlığında çizer: ikisi de inceltilir
  let cizgiKalin = parseFloat(ls('kic-cizgi', '1'));
  if (!(cizgiKalin >= 0.1 && cizgiKalin <= 1)) cizgiKalin = 1;
  window.kicCizgiK = cizgiKalin;      // script.js çizgi rengi kancası, inceltilmiş kalınlığı tanısın diye
  let avKalin = parseFloat(ls('kic-cizgi-av', String(cizgiKalin)));      // avatar/top kenarı: ayrı ayar (ilk açılışta saha çizgisiyle aynı)
  if (!(avKalin >= 0.1 && avKalin <= 1)) avKalin = 1;
  (function () {
    const P = CanvasRenderingContext2D.prototype, asil = P.stroke;
    P.stroke = function () {
      const lw = this.lineWidth, k = lw === 3 ? cizgiKalin : lw === 2 ? avKalin : 1;
      if (k < 1 && this.canvas.isConnected && this.canvas.width > 300) {
        this.lineWidth = lw * k;
        try { return asil.apply(this, arguments); } finally { this.lineWidth = lw; }
      }
      return asil.apply(this, arguments);
    };
  })();
  // ---------- Oyuncu halkası ----------
  // Haxball oyuncunun etrafına dolgusuz, beyaz, kalınlık 3, saydamlık 0.3 bir daire çizer (F12 ile ölçüldü). Ayar açıksa o stroke atlanır (sadece çizim anında bakılır).
  let halkaGizle = ls('kic-halka', '0') === '1';
  (function () {
    const P = CanvasRenderingContext2D.prototype, arcO = P.arc, fillO = P.fill, strokeO = P.stroke;
    let tamDaire = false;
    P.arc = function (x, y, r, a0, a1) { tamDaire = a0 === 0 && a1 === 2 * Math.PI; return arcO.apply(this, arguments); };
    P.fill = function () { tamDaire = false; return fillO.apply(this, arguments); };
    P.stroke = function () {
      if (tamDaire) {
        tamDaire = false;
        if (halkaGizle && this.lineWidth === 3 && this.strokeStyle === '#ffffff' && Math.abs(this.globalAlpha - 0.3) < 0.011 && this.canvas.isConnected && this.canvas.width > 300) return;
      }
      return strokeO.apply(this, arguments);
    };
  })();
  // ---------- Ayarlar açıkken oyun sahasının (yeşil zemin) kısılması ----------
  // Sadece CSS (ayar yok, zamanlayıcı yok): oyundaki Ayarlar penceresi varken sahanın canvas'ı koyulaşır, pencere kapanınca kendiliğinden geri gelir.
  try {
    const st = document.createElement('style'); st.id = 'kic-ayar-arka';
    st.textContent = '.game-view:has(.settings-view) canvas{filter:brightness(.4)!important}';
    const ekle = () => (document.head || document.documentElement) ? (document.head || document.documentElement).appendChild(st) : setTimeout(ekle, 100);
    ekle();
  } catch (e) {}
  function cizgiAyari() {
    const kap = document.createElement('div');
    const bas = document.createElement('div'); bas.textContent = 'Çizgi inceltme'; bas.style.cssText = 'margin:14px 2px 6px;font-weight:bold';
    const satir = document.createElement('div'); satir.style.cssText = 'display:flex;gap:6px;align-items:center;padding:2px';
    const r = document.createElement('input'), yz = document.createElement('span');
    r.type = 'range'; r.min = 0.1; r.max = 1; r.step = 0.05; r.value = cizgiKalin; r.style.flex = '1'; kicSl(r);
    const yaz = () => { yz.textContent = Math.round(cizgiKalin * 100) + '%'; };
    r.oninput = () => { cizgiKalin = parseFloat(r.value); window.kicCizgiK = cizgiKalin; try { localStorage.setItem('kic-cizgi', cizgiKalin); } catch (e) {} yaz(); };
    yaz(); satir.append(r, yz); kap.append(bas, satir);
    const bas2 = document.createElement('div'); bas2.textContent = 'Avatar kenarı inceltme'; bas2.style.cssText = 'margin:10px 2px 6px;font-weight:bold';
    const satir2 = document.createElement('div'); satir2.style.cssText = 'display:flex;gap:6px;align-items:center;padding:2px';
    const r2 = document.createElement('input'), yz2 = document.createElement('span');
    r2.type = 'range'; r2.min = 0.1; r2.max = 1; r2.step = 0.05; r2.value = avKalin; r2.style.flex = '1'; kicSl(r2);
    const yaz2 = () => { yz2.textContent = Math.round(avKalin * 100) + '%'; };
    r2.oninput = () => { avKalin = parseFloat(r2.value); try { localStorage.setItem('kic-cizgi-av', avKalin); } catch (e) {} yaz2(); };
    yaz2(); satir2.append(r2, yz2); kap.append(bas2, satir2);
    return kap;
  }

  // Client ayarlarındaki kaydırıcılar: yuvarlak köşeli, dolgulu çubuk ve yuvarlak tutamak
  function kicSl() {}   // ayrı beyaz stil yok: tüm kaydırıcılar temanın mavi stilini kullanır

  // ---------- Gol yazısı ("Red Scores!") ve gol sesleri ----------
  const GOL_STIL = { orj: 'Klasik', modern: 'Modern', neon: 'Neon', cerceve: 'Çerçeveli', afis: 'Afiş', minimal: 'Minimal' };
  let golStil = ls('kic-gol-stil', 'orj'); if (!GOL_STIL[golStil]) golStil = 'orj';
  let golDil = ls('kic-gol-dil', 'orj'), golRenk = ls('kic-gol-renk', 'takim');
  let golBoyut = sinirla(parseFloat(ls('kic-gol-boyut', '100')), 50, 200, 100);
  const GOL_TR = { 'Red': 'KIRMIZI', 'Blue': 'MAVİ', 'Scores!': 'GOL!', 'Red is': 'KIRMIZI', 'Blue is': 'MAVİ', 'Victorious!': 'KAZANDI!', 'Time is': 'SÜRE', 'Up!': 'DOLDU!', 'Game': 'OYUN', 'Paused': 'DURDU' };
  const golCeviri = t => golDil === 'tr' ? (GOL_TR[t] || t) : t;
  function temaRenk() {                                   // yazıda kullanılacak tema vurgusu (varsayılan temada null)
    const t = TEMALAR[temaNo]; if (!t || !t[1]) return null;
    return `hsl(${t[1][0]},${Math.min(t[1][1] + 15, 85)}%,${Math.max((t[2] && t[2].ac) || 50, 62)}%)`;
  }
  const rgbYap = c => { if (/^#|^hsl/i.test(String(c))) return String(c); const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(String(c)); return m ? `rgb(${m[1]},${m[2]},${m[3]})` : '#fff'; };
  // "Takım rengi": skor tablosundaki takım karesinde o an hangi forma renkleri varsa onlar kullanılır
  const formaOnb = {};
  function skorForma(c) {
    const m = /^#([0-9a-f]{2})[0-9a-f]{2}([0-9a-f]{2})$/i.exec(String(c));
    if (!m) return null;
    const kir = parseInt(m[1], 16), mav = parseInt(m[2], 16);
    if (Math.abs(kir - mav) < 60) return null;                       // beyaz yazılar (süre, duraklatma) takım yazısı değil
    const takim = kir > mav ? 'red' : 'blue', son = formaOnb[takim];
    if (son && Date.now() - son.t < 500) return son.f;
    let f = null;
    const el = document.querySelector('.game-state-view .teamicon.' + takim) || document.querySelector('.teamicon.' + takim);
    if (el instanceof HTMLCanvasElement) {
      const x = el.getContext('2d'), renkler = [];
      for (let i = 0; i < 9; i++) {
        const d = x.getImageData(Math.floor(el.width * (i + .5) / 9), el.height >> 1, 1, 1).data, v = `rgb(${d[0]}, ${d[1]}, ${d[2]})`;
        if (d[3] > 200 && renkler[renkler.length - 1] !== v) renkler.push(v);
      }
      if (renkler.length) f = { renkler, aci: 90 };
    } else if (el) {
      const g = getComputedStyle(el), img = g.backgroundImage, renkler = [];
      if (/linear-gradient/.test(img)) {
        for (const v of img.match(/rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]{6}/gi) || []) if (renkler[renkler.length - 1] !== v) renkler.push(v);
      } else if (!/rgba\(.*, 0\)$|transparent/.test(g.backgroundColor)) renkler.push(g.backgroundColor);
      const aci = /(-?[\d.]+)deg/.exec(img);
      if (renkler.length) f = { renkler, aci: aci ? +aci[1] : (/linear-gradient/.test(img) ? 180 : 90) };
    }
    formaOnb[takim] = { t: Date.now(), f };
    return f;
  }
  const acikMi = l => l.reduce((a, v) => { const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(v); return a + (m ? .3 * m[1] + .59 * m[2] + .11 * m[3] : 128); }, 0) / l.length > 170;
  // Tek satır yazıyı (merkez cx,cy; 70px'lik taban ölçü) seçilen stille çizer
  function golCiz(c, t, renk, cx, cy, stil, forma) {
    // formada birden çok renk varsa yazı skor karesindeki gibi şeritli boyanır
    const boya = () => {
      if (!forma || forma.renkler.length < 2) return renk;
      const a = forma.aci * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
      const boy = Math.abs(dx) * c.measureText(t).width + Math.abs(dy) * 52, n = forma.renkler.length;
      const g = c.createLinearGradient(cx - dx * boy / 2, cy - dy * boy / 2, cx + dx * boy / 2, cy + dy * boy / 2);
      forma.renkler.forEach((v, i) => { g.addColorStop(i / n, v); g.addColorStop((i + 1) / n, v); });
      return g;
    };
    const AB = "'Arial Black','Arial Bold',Gadget,sans-serif", OS = '"Open Sans",Arial,sans-serif';
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    try { c.letterSpacing = '0px'; } catch (e) {}
    if (stil === 'modern') {
      t = t.toUpperCase(); c.font = `800 62px ${OS}`; try { c.letterSpacing = '4px'; } catch (e) {}
      c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = 16; c.shadowOffsetY = 5; c.fillStyle = boya(); c.fillText(t, cx + 2, cy);
    } else if (stil === 'neon') {
      t = t.toUpperCase(); c.font = `700 64px ${OS}`; try { c.letterSpacing = '3px'; } catch (e) {}
      c.fillStyle = boya(); c.shadowColor = renk; c.shadowBlur = 34; c.fillText(t, cx + 1, cy); c.fillText(t, cx + 1, cy);
      c.shadowBlur = 10; c.fillStyle = '#fff'; c.fillText(t, cx + 1, cy);
    } else if (stil === 'cerceve') {
      c.font = `900 70px ${AB}`; c.lineWidth = 12; c.strokeStyle = '#000'; c.strokeText(t, cx, cy);
      c.lineWidth = 3; c.strokeStyle = '#fff'; c.strokeText(t, cx, cy); c.fillStyle = boya(); c.fillText(t, cx, cy);
    } else if (stil === 'afis') {
      t = t.toUpperCase(); c.font = `800 50px ${OS}`; try { c.letterSpacing = '2px'; } catch (e) {}
      const w = c.measureText(t).width + 56, h = 72;
      c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 14; c.shadowOffsetY = 4; c.fillStyle = boya();
      c.beginPath(); (c.roundRect ? c.roundRect(cx - w / 2, cy - h / 2, w, h, 14) : c.rect(cx - w / 2, cy - h / 2, w, h)); c.fill();
      c.shadowColor = 'transparent'; c.fillStyle = forma && acikMi(forma.renkler) ? '#111' : '#fff'; c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 4; c.shadowOffsetY = 2; c.fillText(t, cx + 1, cy + 1);
    } else if (stil === 'minimal') {
      t = t.toUpperCase(); c.font = `300 56px ${OS}`; try { c.letterSpacing = '10px'; } catch (e) {}
      const w = c.measureText(t).width;
      c.shadowColor = renk; c.shadowBlur = 14; c.fillStyle = '#fff'; c.fillText(t, cx + 5, cy);
      c.shadowBlur = 0; c.fillStyle = boya(); c.fillRect(cx - w / 2 + 5, cy + 36, w - 10, 4);
    } else {
      c.font = `900 70px ${AB}`; c.fillStyle = 'rgba(0,0,0,.9)'; c.fillText(t, cx + 5, cy + 7); c.fillStyle = boya(); c.fillText(t, cx, cy);
    }
    c.restore();
  }
  (function () {
    const P = CanvasRenderingContext2D.prototype, ft = P.fillText, di = P.drawImage;
    // Haxball yazıyı küçük bir canvas'a çizip sahneye basar: o canvas'ın metni ve rengi not edilir
    P.fillText = function (t) {
      const cv = this.canvas;
      if (cv.height === 90 && !cv.isConnected && /70px/.test(this.font)) { cv.kicT = String(t); cv.kicC = this.fillStyle; }
      return ft.apply(this, arguments);
    };
    P.drawImage = function (img) {
      if (img && img.kicT !== undefined && this.canvas.width > 300) {
        try {
          const cv = this.canvas, w = cv.getBoundingClientRect().width || cv.width;
          const s = Math.min(8, Math.max(0.25, cv.width / w)) * golBoyut / 100;       // kalite/çözünürlük ne olursa olsun ekranda aynı boyut
          const tema = golRenk === 'tema' && temaRenk();
          let forma = null; if (!tema) try { forma = skorForma(img.kicC); } catch (e) {}
          const renk = tema || (forma ? forma.renkler[0] : rgbYap(img.kicC));
          if (img.kicT === 'Red' || img.kicT === 'Blue') try { golMuzik(img.kicT === 'Red' ? 'red' : 'blue'); } catch (e) { hataYaz('muzik', e); }
          this.save(); this.transform(s, 0, 0, s, 0, 0);
          golCiz(this, golCeviri(img.kicT), renk, arguments[1] + img.width / 2, arguments[2] + img.height / 2, golStil, forma);
          this.restore(); return;
        } catch (e) { hataYaz('gol', e); }
      }
      return di.apply(this, arguments);
    };
  })();

  // Gol sesleri (kısa sentezler); ses seviyesi % olarak
  const GOL_SES = { yok: 'Haxball (normal)', mackolik: 'Maçkolik gol', korna: 'Stadyum borusu', tribun: 'Tribün tezahürü', zil: 'Gol zili', fanfar: 'Fanfar' };
  let golSecim = ls('kic-gol-ses', 'yok'); if (!GOL_SES[golSecim]) golSecim = 'yok';
  let golVol = sinirla(parseFloat(ls('kic-gol-vol', '100')), 0, 150, 100);
  let sesOnizleme = false;
  const SR = 44100, sesOnb = {}; let tohumS = 7;
  const rndS = () => { tohumS = (tohumS * 16807) % 2147483647; return tohumS / 1073741823.5 - 1; };
  const sesUret = (sn, f) => {
    const N = Math.round(SR * sn), b = new AudioBuffer({ length: N, sampleRate: SR }), d = b.getChannelData(0); let tepe = 0; tohumS = 7;
    for (let i = 0; i < N; i++) d[i] = f(i / SR);
    for (let i = 0; i < N; i++) tepe = Math.max(tepe, Math.abs(d[i]));
    const g = tepe ? .8 / tepe : 1;
    for (let i = 0; i < N; i++) d[i] *= g * Math.min(1, i / 60) * Math.min(1, (N - i) / 500);
    return b;
  };
  const SENTEZ = {
    korna: () => sesUret(1.2, t => { const e = Math.min(1, t / .05) * Math.min(1, (1.2 - t) / .35), v = 1 + .012 * Math.sin(2 * Math.PI * 5.5 * t); let s = 0; for (const f of [233, 311]) for (let k = 1; k <= 7; k++) s += Math.sin(2 * Math.PI * f * k * t * v) / k; return s * e; }),
    tribun: () => { let y1 = 0, y2 = 0; return sesUret(2.6, t => { const n = rndS(); y1 += .25 * (n - y1); y2 += .12 * (y1 - y2); return (y1 * .6 + y2 * 1.4) * Math.min(1, t / .4) * Math.exp(-Math.max(0, t - .6) * 1.25) * (1 + .25 * Math.sin(2 * Math.PI * 6.5 * t)); }); },
    zil: () => sesUret(1.8, t => { const vur = (t0, g) => { const u = t - t0; if (u < 0) return 0; let v = 0; [[1, 3], [2.76, 5], [5.4, 8], [8.93, 13]].forEach(([m, dk], i) => { v += Math.sin(2 * Math.PI * 740 * m * u) * Math.exp(-u * dk) / (i + 1); }); return v * g; }; return vur(0, 1) + vur(.3, .8); }),
    fanfar: () => sesUret(1.1, t => { let s = 0; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { const u = t - i * .1; if (u < 0) return; const e = Math.min(1, u / .01) * (i === 3 ? Math.exp(-u * 3.2) : Math.exp(-u * 9)); s += (Math.sin(2 * Math.PI * f * u) + .4 * Math.sin(4 * Math.PI * f * u) + .2 * Math.sin(6 * Math.PI * f * u)) * e; }); return s; }),
  };
  const sentez = ad => OZEL[ad] ? ozelOnb[ad] || null : sesOnb[ad] || (sesOnb[ad] = SENTEZ[ad]());
  function olcekKopya(b, v) {
    const k = new AudioBuffer({ numberOfChannels: b.numberOfChannels, length: b.length, sampleRate: b.sampleRate });
    for (let c = 0; c < b.numberOfChannels; c++) { const s = b.getChannelData(c), d = k.getChannelData(c); for (let i = 0; i < s.length; i++) d[i] = Math.max(-1, Math.min(1, s[i] * v)); }
    return k;
  }
  // Yüklenen özel sesler (kırpılmış, küçük mp3'ler); kullanılmadan önce çözülür
  const OZEL = {
    kick1: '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iiHhimGADRUzJdwUMBALCBqgpdpl5fFW5wnZjrkUi2GJUyqIejFUuAsdj8NQVE0xDQ+BEuNoSdCibuSi//OCxPgvJBI4NOMM2KHWkUfzQk2QhFPl6x59FVCbbTFVhrRwq20mYgo2wuXFeFjkwYcKc05GWQZuyVujR9S+Imolkkq+3CSUwdCRZhZqgrJ8ezl0bG6ick5xFknnS0cNRi00S0WQIylmtcl4Ukro9Is6wXHQCprmnXkonIt4U9yxyWgQcsJVvaT4c4lsyx88UOJ7yJEij/4wJkrHR2pMQU1FMy4xMBA1810dBaSRHQGIlLVAniUmnKfwiOZFA2HshBMCh4BsGxMMXOH0AUmsKE7/84LE/zLUFiwI0wzYVh0XSORfWJ0lJjQc1AicJHgQclxx9oaNNBaGFqXP0Ce2HmL2ndCqogFEqMJAoYJt5uuSQ9klM+JgjQVR5uGM4lGkO9bSRetlN7raPwo7CVz6uNy1SVbWzbOxlW818lR+MyOFL0yjqu729Z//jYzea3vivMbFvto2nM/wX4eefdWiqX183tXutOo5pgzPyNMWhwRgYLgwvkhNai1lLKBI03VwVIuzCJa2Zc0Mqau3H2WK/bSQNLRVdB15hBEAXhMPbgnFpv/zgsTvLOQSKDLbDFiIZ4nI1RyOioUyY9hyxaHHUGjxKPld9YuTUR5x1kSCAMYFQeJIJEiRRtmPIKiNNpN0WSFYYvS0QUAjcpLaw2RcZRRJKLRKbTwWKgqFakNfCQf50iSrfaqjWeJ++iVaS24nscl8wk/tNF6TEEZKijKo1uxSSS6htp1CtLmtNgk0LK5qLkLmUf4+M7kYg0pKkqSqNBwo3yjgcSi0TtIPNOfFgrMV0ySLQzKGdOU40Sk8wuYDR0AEPxWRe0+IIHUQTBUhE7Uw//OCxP8y1BYMAOMNDJRkfPXXPFURXFxkfelPYFx0JUdTk6PoVuEoGx8u6a1ZdgXQrrTpJJq2tutVglCUqZWrnFRVGlBYYcSKm60UKm7Cx0hyDU4lZWBYWFqKZijpFTRYeKpezMsqMBUEV8KMFrJFa1ZmFjv5ZoZmskGt9iptQwdCpqB0d8C1MzaqqlWqrAtayq7FC1wtM6rRQsv+ULNZQsd7NIc1wQs0GzDgGHwssYJpiAID0uFnts4LwO+2ZxnJdJ6Xpeh94cDoEgkIRoaGyAn/84LE9zKcFewA4xDcxYmISx1VJNJNJNJMqWOqI2HsyWTUbPExCWKlThdAfMolUqnB7KyqSadWh/2yoasslQ1YKGBgwQcQOJYKCBA46GX///rLDI1aWOTLLUMSBBQwMECBhHGNZbLLLLZUNWVgwME6OR/mrLKiGTBQwMEHByo5H5kyhgoIGCDAwgcQOJDBQoYGCDAyuCVpA0xBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zgsTwLcPdGKrKRtlVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
    kick2: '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VUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//OCxDsAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/84LEOwAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zgsQ7AAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//OCxDsAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/84LEOwAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zgsQ7AAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
    kick3: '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NUxBTUVVCf5k/owntH8kYzYIhigltGGmDgYRIEgy+MqoBj4/ScDJQSOQHMgVuTdlUFVn2c2XwFDN2Qz8//OCxOwsG/4MFvZMNfQ1JcI2/LjhoYDFFhzMS8+3SKSfW2XTw64KTn5jSjOGFBUWifUYch6V2OQnHzsyRz+7lUlVPki2wv2Tzfj4vCSE5K4aI2P4QaK9m41QXVIOfa2fXi3pTs/hndSz+gTO8l4z08ZCyy92JpnmOmQmX9V9pzkR5bSal8Lq/jkcHMV8sg6C3tj4Tk11kVZTPCfzOYKF01FBJzoK6AA2M/iAx0KZKOhAkCwKERZJXTWl3E5CYiSipcyCTU1XwnJVDRDIsJmSa2D/84LE+i+kFfQq9ow4mj4/kOZuwQH4nG4oakiQrPZlH78jVLPQrU1GVLNuRZcJIkU8qp3iyLETVs/YwWVz1J8CJ8N2PtZ6GEo3Gp5qFRlUlhcCJuOxjHJbBEq4RCbFn5hCSyVQ5vpChrZaQwRLSRIrySqyRMrBZrVmpbLYxSaIX4RCpF5SjLrTQs5aHSFDUhUajaJNnx/8VSWCeRZSaXmljGFUgqAGNjEAy+yx0rUBS+FXKCr6cNzAHCCQCwIw8kwdhBKhGBqPJgbE0rHZqZFU7P/zgsT/MvQV5BT3EgyySk6I+SuKl0Lio5SKz0rJEZ6mPRJPEnHqJGmDgUtBIiUmicXaJ1oki1JHWpI2FonGJESrRq8lrVRcJGlqSNhc0+y2zVonFWjTxRE6EjYWaVqMxqJ1qJCS1JFwlLbstslWiSKWic+VLZRcJGtsvFS1okjbVT5T5VPlS2onFLlrynjKfKeEjS0EpbZouwYNKolMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//OCxPcws/WUAtMMmVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/84LEOwAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zgsQ7AAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
    kick4: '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e2ZnI9g6ZvD+z0zLrSpMQU1FMy4xMDBVGFaoQMYlnA3Di9zF3D8OIfTQUgxwZMHBjAAnGvAz8wXHVvR5//OCxP80RBYMCP7YFInTB0WaqVJRzitGHDGGrpb23AqMm1MhaY1C5g4fpbWsKkL6Wo5IOQex5pJFknZUEkhCOOOiFLqthwdP42ia7VZVR1EqQLjEUoQ05Ttbvv1rmiTOb4GitGwV7TLxW1Ek8m5S9zfEx4vdR631JTDya6+ltYrgeUjjnHbut//+w0VHVA0cPPu44sRrSZbL4xhiAOGOCDsfNDg4+NIFQURBg6nm8dFMPMi+EADIQEDRtlri42BLgLNxNKSS2pLNELL0CLIQ6mr/84LE6CtEFhBU9tAQXWXVSfHWlZFJbJK17kgZVi20ik5uDmmoIHQ1roZ6xNybsmrmKNotPn3PNPlAjQoFqTqOyIPtLEZj52b1DKj+sn4naigmlBrIxqUkS1UgjUof1xVHJRhcNhd6lO0M5CqEyjUV570koNE6Fa9ddyIcak4UwkkRYHCZ6DC8SXYQjJOe+4xIeWJy1IYJBZrMKgJqXg0noozxHIy5Ao5Q8DSgwitZoNDK5icgaDQ4CskWAwzqApB7iVVlDCmzb4kFrVDFbbi1if/zgsT/MqwV9Aj20hQoy1Kc2uZhSBpayklz0DNugsmikpOTKFGnDUF1Au0kbaQkRdV02mVF0EVIrm2EiNA2xFK4H6uEEmYIlklaWfhlPXQRPhB8OjPT6GGlEcFkhViKK+akyr7QpIoJytTI3lORa70nzWuJtxWLk5uq4NNWyhXU1uKbOKYjYOMLAik3KNrTFWvdrpuPLtRQaqsimlT0cH0VTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVRDQV+/hCoevhN0ma06dRiWX//OCxPgx3A3sCu6SEUSaGAqXZtZFsWVtZqBj4BMwYmOlqFEszHhgJvYV/Qoloaqv92ZmDCrxhRkGNT4ezMwUgIVSjKFEhnAQFdeMzbHPgEKOM3VjMf0mZjXwoCFEqpNWq7AQo6GNY1UmlVAIUwEBQVVXv9KgJM2qqTUmdjUBJqQEJYCFNsa1aqqpMCFKUDMcCkxqqiYqTEFNRTMuMTAwqqqqqqqqkAH9qTdkE8HahQCANNRt3cgN6YMicUkUOhYZKQ3WURCNB8oUXSVWKjQHjAf/84LE1SZMFez0ykY0jpxMsVGg+MB46cTSKnA+Hho6cXSTOHThY6cXUTSAwIUBgR5h5RZQoDKPi2LKOLKuLZ2OLKuNztTtebP/dtypZ//s1LO7O005RZbO0nFlFllFs5xZRZZRZTlFlFmlFlOUWUWaUWU7FlFmlFxbOUWaUXFw7OaUXAZVFpEu+qZa3/slV/hNNFVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zgsTwLQtNHWzCTJ1VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
    kick5: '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eoGIbgG5v/6HoYy+GzgMATMsezW4HzJcqDAAYzAAbwMDyG5hAAjGmzrNbwutMOm9V1nj9WrstjwWkeBg//OCxP8w7BH4AP7MOEDJuUYPSdzjdLJaT2iMo3hazQfT/l5LI4o6yanlprnQBvfOuoLHko1JL25SRjy7B8OqwPFFHNrYVh6JpDQtAm52la4glVEyTkMxMhvve5CcamuKbcNrZko5+drUcJsmY7u2735p3KaT0aXFfEjhRA2OtXd9Iay+RjGQ9hvvaPrXFFn35w7s1M/lGhPUgyCIfT5OLSM9QS89tmByiClE4BZGggsEbOkmh4LU6mqKRsJlsBubUjUHvaOt61BJedEVtKwfrSn/84LE/zEkFfQC/0wYuZU1UEpKU/xXj1ErkxUUDKdsn2LYtBCUoze/ajleOISOc9rFtQEEEWWnkl4SqMVyiFzYeVm9hicYXWMRZc1/RhUjfWJZcsqlya4ZaaqHf45mWpjqzs+1UsktW5OSidSSTIZTYR0cSbkbaetIkmu0u3bDArabbZSSgo+azDBhtq1er5b4ed3OLoy+NZVoYnQW5vLNFmFyLYeU0IXA8+NqkMiEWBpYsuAXcsbD1k4piXJC9KkLTjbOLZjiWcmkJlFk6YTJ1P/zgsT+MRv9+Cz20hVqdKPiqF5FLlVLDraqNCSo00drzSlh3EE5IG8ON5TKU4Y0WsbhjCaJViuQsxVgugigvUGwNKraksw25JmcdRqkiN2tn7Vk1cMbpGaSls47Vpw1ZKJEvbGvcjinB+kyFyhqZ+tfjCySOtaxAgZJJydBy+ISmWqbRI6uFI5LPTmvSCKWFYHlepcGE7S3JvlU91d6MVkyQ0Iz5DJfAmPseTNzwuUYKAgI5UuhpkzOUBNcCZPcCx8UsxITJVmMCIm3FoXGltVV//OCxP0ybBXwEvaSCEM2akiRaqzGEpwImlcVFJLi200VaKmSIVCoVNR9NXmkJKkhZjHqoSwaUJtWRWoFkYJCbZWhLEwhaIWfaFmORgRNEJKWDS7QhEpYmnFYmpr0s0qykys9CoFjXWZWFRMia2JCRPZSaVQikUzxbY1qqG401sULORy0IpJYIt8clKRETKzQ4qKWbQ4qhZVQukqhWRSshJUt/9LIkUopCklZQikUoVSGTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/84LE9zW0FdgA9tIIqhpAqm41VBtiWIEkYzgIBjKBCBU46NGRVdyH7ilupXz1v+8yx0iodn/9F/qiL/+ijBo1DkdtzKlCmGjEUjs7GKIiSoUSEQoLCIUNEBowaICYmSyz/yNWCggYOWWWWykZNZL/yz/+y2f/8s+yyWX/y/VlBAwcssscy/ssDA4ZGmiq/KqaaaaKh1VMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zgsTDIcuNUVTBRv1VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
    mackolik: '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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tYxP+DENIivGCNF8pnRNKIMprIVVVVVVVVVVVVVVVVVVVVVVVVVVU0rHFMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tYxHuDwFgCAA4AACAAAAAAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tYxHoDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
  };
  const ozelOnb = {};
  async function ozelYukle(ad) {
    if (!OZEL[ad] || ozelOnb[ad]) return ozelOnb[ad] || null;
    try {
      const ham = Uint8Array.from(atob(OZEL[ad]), c => c.charCodeAt(0)).buffer;
      return (ozelOnb[ad] = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(ham));
    } catch (e) { hataYaz('ozel', e); return null; }
  }
  const golOnb = new Map();
  let mzAktif = ls('kic-gm-aktif', '0') === '1';            // gol müziği açıkken Haxball'un gol sesi susar
  const sessiz = new AudioBuffer({ length: 1, sampleRate: 44100 });
  function golTampon(b) {                       // Haxball'un gol sesi yerine çalınacak tampon
    if (mzAktif) return sessiz;
    if (golSecim === 'yok' && golVol === 100) return b;
    const kaynak = golSecim === 'yok' ? b : sentez(golSecim);
    if (!kaynak) return b;                          // özel ses henüz çözülmediyse Haxball'un kendisi çalar
    const k = golSecim + '|' + golVol;
    if (!golOnb.has(k)) { if (golOnb.size > 20) golOnb.clear(); golOnb.set(k, olcekKopya(kaynak, golVol / 100)); }
    return golOnb.get(k);
  }
  let sesBag = null;
  function sesCal(b, v) {
    try {
      sesBag = sesBag || new AudioContext(); sesBag.resume();
      const k = sesBag.createBufferSource(), g = sesBag.createGain();
      sesOnizleme = true; k.buffer = b; sesOnizleme = false;
      g.gain.value = v; k.connect(g); g.connect(sesBag.destination); k.start();
    } catch (e) { sesOnizleme = false; hataYaz('ses', e); }
  }
  const golDinle = async () => { await ozelYukle(golSecim); const b = golSecim === 'yok' ? golAsil : sentez(golSecim); if (b) sesCal(b, golVol / 100); };
  ozelYukle(golSecim);

  // ---------- Gol müziği: attığımızda / yediğimizde ayrı (kullanıcının mp3'ü, kırpılmış halde saklanır) ----------
  // Kendi takımımız: oda görünümündeki Red/Blue/Spectators listelerinden, nick'imizin hangisinde olduğuna bakılır
  const takimListe = new Set();
  try {
    const rc = Node.prototype.replaceChild;
    Node.prototype.replaceChild = function (yeni, eski) {
      try {
        const h = eski && eski.getAttribute && eski.getAttribute('data-hook');
        if (h === 'red-list' || h === 'blue-list' || h === 'spec-list') {
          if (h === 'red-list') takimListe.clear();                       // yeni oda görünümü: eskileri bırak
          yeni.setAttribute('data-kic-takim', h.slice(0, -5)); takimListe.add(yeni);
        }
      } catch (e) {}
      return rc.apply(this, arguments);
    };
  } catch (e) { hataYaz('muzik', e); }
  function benimTakim() {
    let ad = ''; try { ad = (localStorage.getItem('player_name') || '').trim(); } catch (e) {}
    if (!ad) return null;
    for (const l of takimListe) {
      for (const n of l.querySelectorAll('.player-list-item [data-hook="name"]')) if ((n.textContent || '').trim() === ad) return l.getAttribute('data-kic-takim');
    }
    return null;
  }
  // Seçilen mp3'ler tarayıcı veritabanında (IndexedDB) saklanır: istenince listeden tekrar seçilir
  let kutDb = null; const kutDinleyici = new Set();
  const kutAc = () => kutDb || (kutDb = new Promise((res, rej) => {
    const q = indexedDB.open('kic-muzik', 1);
    q.onupgradeneeded = () => { q.result.createObjectStore('m', { keyPath: 'id', autoIncrement: true }); q.result.createObjectStore('d'); };
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  }));
  const kutIstek = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function kutListe() { const db = await kutAc(); return (await kutIstek(db.transaction('m').objectStore('m').getAll())).sort((a, b) => b.t - a.t); }
  async function kutVeri(id) { const db = await kutAc(); return kutIstek(db.transaction('d').objectStore('d').get(id)); }
  async function kutEkle(ad, ab) {
    const var_ = (await kutListe()).find(x => x.ad === ad && x.boy === ab.byteLength); if (var_) return var_.id;
    const db = await kutAc();
    return new Promise((res, rej) => {
      const t = db.transaction(['m', 'd'], 'readwrite'), rq = t.objectStore('m').add({ ad, boy: ab.byteLength, t: Date.now() });
      rq.onsuccess = () => t.objectStore('d').put(ab, rq.result);
      t.oncomplete = () => res(rq.result); t.onerror = t.onabort = () => rej(t.error);
    });
  }
  async function kutSil(id) {
    const db = await kutAc();
    return new Promise((res, rej) => { const t = db.transaction(['m', 'd'], 'readwrite'); t.objectStore('m').delete(id); t.objectStore('d').delete(id); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });
  }
  const kutYenileTumu = () => Promise.all([...kutDinleyici].map(f => f()));
  const MZ_SR = 22050, MZ_MAX = 15;
  const MUZIK = { att: { buf: null, j: null }, yed: { buf: null, j: null } };
  const mzAnahtar = s => 'kic-gm-' + s;
  function mzTampon(j) {                                  // kayıtlı 16 bit mono PCM -> AudioBuffer
    const bin = atob(j.b64), n = bin.length >> 1, ab = new AudioBuffer({ length: n, sampleRate: j.sr }), d = ab.getChannelData(0);
    for (let i = 0; i < n; i++) { let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); if (v > 32767) v -= 65536; d[i] = v / 32768; }
    return ab;
  }
  function mzYukle(s) {
    try { const j = JSON.parse(localStorage.getItem(mzAnahtar(s)) || 'null'); if (j && j.b64) { MUZIK[s].j = j; MUZIK[s].buf = mzTampon(j); } }
    catch (e) { hataYaz('muzik', e); }
  }
  function mzKaydet(s) { try { localStorage.setItem(mzAnahtar(s), JSON.stringify(MUZIK[s].j)); return true; } catch (e) { return false; } }
  function mzKirp(ham, bas, sure) {                       // ham AudioBuffer'dan [bas, bas+sure] sn'yi mono 22 kHz 16 bit yapar
    sure = Math.min(MZ_MAX, Math.max(0.5, sure)); bas = Math.max(0, bas);
    const ks = ham.sampleRate, adim = ks / MZ_SR, b0 = Math.floor(bas * ks);
    const n = Math.min(Math.floor(sure * MZ_SR), Math.floor((ham.length - b0) / adim));
    if (n <= 0) return null;
    const kan = []; for (let c = 0; c < ham.numberOfChannels; c++) kan.push(ham.getChannelData(c));
    const cikis = new Int16Array(n), son = Math.min(n, Math.floor(MZ_SR * 0.3));
    for (let i = 0; i < n; i++) {
      const x0 = b0 + Math.floor(i * adim), x1 = Math.min(ham.length, Math.max(x0 + 1, b0 + Math.floor((i + 1) * adim)));
      let t = 0, k = 0; for (let x = x0; x < x1; x++) { for (const d of kan) t += d[x]; k += kan.length; }
      let v = k ? t / k : 0; if (i >= n - son) v *= (n - i) / son;           // sonda ani kesilme olmasın
      cikis[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
    }
    const bayt = new Uint8Array(cikis.buffer); let b64 = '';
    for (let i = 0; i < bayt.length; i += 8192) b64 += String.fromCharCode.apply(null, bayt.subarray(i, i + 8192));
    return btoa(b64);
  }
  let mzKaynak = null;
  function mzCal(s) {
    const m = MUZIK[s]; if (!m.buf) return;
    try {
      sesBag = sesBag || new AudioContext(); sesBag.resume();
      if (mzKaynak) try { mzKaynak.stop(); } catch (e) {}
      const k = sesBag.createBufferSource(), g = sesBag.createGain();
      k.buffer = m.buf; g.gain.value = (m.j.vol === undefined ? 100 : m.j.vol) / 100;
      k.connect(g); g.connect(sesBag.destination); k.start(); mzKaynak = k;
    } catch (e) { hataYaz('muzik', e); }
  }
  let mzSon = 0;
  function golMuzik(takim) {                              // gol yazısı her karede çizilir: yalnızca ilk karede tetikle
    const simdi = Date.now(), yeni = simdi - mzSon > 2000; mzSon = simdi;
    if (!yeni || !mzAktif || (!MUZIK.att.buf && !MUZIK.yed.buf)) return;
    const ben = benimTakim(); if (ben !== 'red' && ben !== 'blue') return;     // izleyiciysek ya da takım bulunamadıysa çalma
    mzCal(ben === takim ? 'att' : 'yed');
  }
  mzYukle('att'); mzYukle('yed');

  // Client > Gol sekmesi
  function golAyarlari() {
    const kap = document.createElement('div');
    const bas = y => { const d = document.createElement('div'); d.textContent = y; d.style.cssText = 'margin:14px 2px 6px;font-weight:bold'; return d; };
    const kutu = () => { const d = document.createElement('div'); d.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:2px;margin:2px 0'; return d; };
    const dugme = (y, ek = '') => { const b = document.createElement('button'); b.textContent = y; b.dataset.kicSw = 1; b.style.cssText = 'background:var(--kic-b,#244967);color:#fff;border:2px solid transparent;border-radius:5px;padding:5px 12px;cursor:pointer;font:inherit;' + ek; return b; };
    const kaydet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
    // yazı stilleri: her biri önizlemeli
    const izg = document.createElement('div'); izg.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px';
    const tuvaller = {};
    const onizle = () => {
      for (const [k, cv] of Object.entries(tuvaller)) {
        const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
        c.save(); c.scale(.52, .52);
        golCiz(c, golCeviri('Scores!'), golRenk === 'tema' && temaRenk() || 'rgb(229,110,86)', cv.width / 2 / .52, cv.height / 2 / .52, k);
        c.restore();
        cv.parentElement.style.borderColor = k === golStil ? '#fff' : 'transparent';
      }
    };
    for (const [k, ad] of Object.entries(GOL_STIL)) {
      const b = dugme('', 'display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px');
      const cv = document.createElement('canvas'); cv.width = 168; cv.height = 62; cv.style.cssText = 'background:rgba(0,0,0,.35);border-radius:4px';
      const e = document.createElement('span'); e.textContent = ad; e.style.cssText = 'font-size:12px';
      b.append(cv, e); tuvaller[k] = cv;
      b.onclick = () => { golStil = k; kaydet('kic-gol-stil', k); onizle(); };
      izg.appendChild(b);
    }
    const secenek = (baslik, liste, al, koy) => {
      const k = kutu(), yz = document.createElement('span'); yz.textContent = baslik; yz.style.cssText = 'min-width:56px'; k.appendChild(yz);
      const bt = liste.map(([v, ad]) => { const b = dugme(ad); b.onclick = () => { koy(v); isaretle(); onizle(); }; k.appendChild(b); return [v, b]; });
      const isaretle = () => bt.forEach(([v, b]) => { b.style.borderColor = v === al() ? '#fff' : 'transparent'; });
      isaretle(); return k;
    };
    const kaydirici = (baslik, al, koy, max) => {
      const k = kutu(), yz = document.createElement('span'); yz.textContent = baslik; yz.style.cssText = 'min-width:56px';
      const r = document.createElement('input'); r.type = 'range'; r.min = max === 200 ? 50 : 0; r.max = max; r.step = 5; r.value = al(); r.dataset.kicChat = 1; r.style.cssText = 'flex:1;min-width:120px'; kicSl(r);
      const y = document.createElement('span'); y.style.cssText = 'width:44px;text-align:right';
      const yaz = () => { y.textContent = r.value + '%'; };
      r.oninput = () => { koy(+r.value); yaz(); }; yaz(); k.append(yz, r, y); return k;
    };
    const sesSatiri = (baslik, liste, al, koy, dinle) => {
      const k = kutu(), yz = document.createElement('span'); yz.textContent = baslik; yz.style.cssText = 'min-width:56px';
      const s = document.createElement('select'); s.style.cssText = 'background:var(--kic-b,#2b4b66);color:#fff;border:0;border-radius:3px;padding:4px;font:inherit;flex:1';
      for (const [v, ad] of Object.entries(liste)) s.add(new Option(ad, v)); s.value = al();
      s.onchange = async () => { koy(s.value); await ozelYukle(s.value); dinle(); };
      const p = dugme('▶', 'padding:4px 10px'); p.title = 'Dinle'; p.onclick = dinle; k.append(yz, s, p); return k;
    };
    kap.append(bas('Gol yazısı (Red Scores!)'), izg,
      secenek('Dil', [['orj', 'Orijinal'], ['tr', 'Türkçe']], () => golDil, v => { golDil = v; kaydet('kic-gol-dil', v); }),
      secenek('Renk', [['takim', 'Takım rengi'], ['tema', 'Tema rengi']], () => golRenk, v => { golRenk = v; kaydet('kic-gol-renk', v); }),
      kaydirici('Boyut', () => golBoyut, v => { golBoyut = v; kaydet('kic-gol-boyut', v); }, 200),
      bas('Sesler'),
      sesSatiri('Gol sesi', GOL_SES, () => golSecim, v => { golSecim = v; kaydet('kic-gol-ses', v); }, golDinle),
      kaydirici('Gol sesi', () => golVol, v => { golVol = v; kaydet('kic-gol-vol', v); }, 150));
    // gol müziği: dosya seç, nereden kaç saniye alınacağı, ses
    const mzSatiri = (slot, baslik) => {
      const m = MUZIK[slot], k = document.createElement('div'); k.style.cssText = 'margin:6px 0;padding:8px;border-radius:6px;background:rgba(0,0,0,.2)';
      const ust = kutu();
      const durum = document.createElement('span'); durum.style.cssText = 'flex:1;font-size:12px;opacity:.85;min-width:80px';
      const dosya = document.createElement('input'); dosya.type = 'file'; dosya.accept = 'audio/*,.mp3,.wav,.ogg,.m4a'; dosya.style.display = 'none';
      const sec = dugme('Dosya seç', 'padding:4px 10px'), dinle = dugme('▶', 'padding:4px 10px'), sil = dugme('Sil', 'padding:4px 10px');
      ust.append(durum, sec, dinle, sil, dosya);
      // dalga şekli + aralık seçici (Discord gibi: uçları ya da içini sürükle)
      const cv = document.createElement('canvas'); cv.width = 360; cv.height = 64; cv.style.cssText = 'width:100%;height:64px;display:block;border-radius:4px;background:rgba(0,0,0,.35);touch-action:none;cursor:pointer;margin-top:6px';
      const bilgi = document.createElement('div'); bilgi.style.cssText = 'font-size:12px;opacity:.85;margin:3px 2px'; 
      let ham = null, zirve = null, kid = m.j && m.j.kid || null, bas = m.j && m.j.bas || 0, sure = m.j && m.j.sure || 6;
      const sn = s => Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0');
      const yaz = t => { durum.textContent = t; };
      const goster = () => yaz(m.buf ? (m.j.ad || 'ses') + ' • ' + (m.buf.length / m.buf.sampleRate).toFixed(1) + ' sn' : 'Seçilmedi');
      const ciz = () => {
        const c = cv.getContext('2d'), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H);
        if (!ham) { c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '13px "Open Sans",Arial,sans-serif'; c.textAlign = 'center'; c.fillText(m.buf ? 'Aralığı değiştirmek için dosyayı seç / kütüphaneden seç' : 'Dosya seç ya da kütüphaneden seç', W / 2, H / 2 + 4); bilgi.textContent = ''; return; }
        const d = ham.duration, x0 = bas / d * W, x1 = (bas + sure) / d * W;
        c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(x0, 0, x1 - x0, H);
        for (let x = 0; x < W; x++) { const v = zirve[x] * (H / 2 - 4); c.fillStyle = x >= x0 && x <= x1 ? '#fff' : 'rgba(255,255,255,.4)'; c.fillRect(x, H / 2 - v, 1, Math.max(1, v * 2)); }
        c.fillStyle = '#fff'; c.fillRect(Math.max(0, x0 - 2), 0, 4, H); c.fillRect(Math.min(W - 4, x1 - 2), 0, 4, H);
        bilgi.textContent = sn(bas) + ' – ' + sn(bas + sure) + '  (' + sure.toFixed(1) + ' sn, en fazla ' + MZ_MAX + ')  •  toplam ' + sn(d);
      };
      const hamKur = (b, id) => {
        ham = b; kid = id; const kan = b.getChannelData(0), W = cv.width, adim = Math.max(1, Math.floor(kan.length / W)); zirve = new Float32Array(W); let en = 0.0001;
        for (let x = 0; x < W; x++) { let t = 0; for (let i = x * adim, s = Math.max(1, adim >> 6); i < Math.min(kan.length, (x + 1) * adim); i += s) t = Math.max(t, Math.abs(kan[i])); zirve[x] = t; en = Math.max(en, t); }
        for (let x = 0; x < W; x++) zirve[x] /= en;
      };
      const uygula = (cal) => {
        if (!ham) return;
        const b64 = mzKirp(ham, bas, sure); if (!b64) { yaz('Aralık dosyanın dışında'); return; }
        const j = { sr: MZ_SR, b64, bas, sure, vol: m.j ? m.j.vol : 100, ad: (m.j && m.j.ad) || '', kid };
        const eskiJ = m.j; m.j = j; if (!mzKaydet(slot)) { m.j = eskiJ; yaz('Kaydedilemedi (yer yok)'); return; }
        m.buf = mzTampon(j); goster(); if (cal) mzCal(slot);
      };
      const coz = async ab => new OfflineAudioContext(1, 1, 44100).decodeAudioData(ab);
      const yeniDosya = (b, id, adi) => {
        hamKur(b, id); bas = 0; sure = Math.min(6, b.duration);
        if (!m.j) m.j = { vol: 100 }; m.j.ad = (adi || '').slice(0, 40); ciz(); uygula(true);
      };
      // aralık sürükleme
      let tut = null;
      const zaman = e => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(ham.duration, (e.clientX - r.left) / r.width * ham.duration)); };
      cv.onpointerdown = e => {
        if (!ham) return; e.preventDefault(); cv.setPointerCapture(e.pointerId);
        const t = zaman(e), tol = 10 / cv.getBoundingClientRect().width * ham.duration;
        if (Math.abs(t - bas) <= tol) tut = { tur: 'b' }; else if (Math.abs(t - (bas + sure)) <= tol) tut = { tur: 's' };
        else if (t > bas && t < bas + sure) tut = { tur: 'o', fark: t - bas };
        else { tut = { tur: 'o', fark: sure / 2 }; bas = Math.max(0, Math.min(ham.duration - sure, t - sure / 2)); ciz(); }
      };
      cv.onpointermove = e => {
        if (!tut || !ham) return; const t = zaman(e), d = ham.duration;
        if (tut.tur === 'b') { const son = bas + sure, yb = Math.max(Math.max(0, son - MZ_MAX), Math.min(son - 0.5, t)); bas = yb; sure = son - yb; }
        else if (tut.tur === 's') { const son = Math.max(bas + 0.5, Math.min(d, bas + MZ_MAX, t)); sure = son - bas; }
        else bas = Math.max(0, Math.min(d - sure, t - tut.fark));
        ciz();
      };
      cv.onpointerup = cv.onpointercancel = () => { if (tut) { tut = null; uygula(true); } };
      // kütüphaneden seçilen dosyayı bu satıra yükler
      k.kutuphaneden = async (id, adi) => {
        yaz('Yükleniyor...');
        try { const ab = await kutVeri(id); yeniDosya(await coz(ab), id, adi); }
        catch (e) { yaz('Dosya açılamadı'); hataYaz('muzik', e); }
      };
      k.kidAl = () => kid;
      k.unut = id => { if (kid === id) { kid = null; ham = null; ciz(); } };
      sec.onclick = () => dosya.click();
      dosya.onchange = async () => {
        const f = dosya.files && dosya.files[0]; if (!f) return;
        yaz('Yükleniyor...');
        try {
          const ab = await f.arrayBuffer(); let id = null;
          if (ab.byteLength <= 25 * 1048576) try { id = await kutEkle(f.name, ab.slice(0)); } catch (e) { hataYaz('muzik', e); }
          yeniDosya(await coz(ab), id, f.name); await kutYenileTumu();
        } catch (e) { ham = null; ciz(); yaz('Dosya çözülemedi'); hataYaz('muzik', e); }
        dosya.value = '';
      };
      dinle.onclick = () => mzCal(slot);
      sil.onclick = () => { try { localStorage.removeItem(mzAnahtar(slot)); } catch (e) {} m.buf = null; m.j = null; ham = null; kid = null; goster(); ciz(); kutYenileTumu(); };
      const vol = kaydirici('Ses', () => (m.j && m.j.vol !== undefined ? m.j.vol : 100), v => { if (m.j) { m.j.vol = v; mzKaydet(slot); } }, 150);
      k.append(ust, cv, bilgi, vol); goster(); ciz();
      if (kid) kutVeri(kid).then(ab => ab && coz(ab)).then(b => { if (b && !ham) { hamKur(b, kid); ciz(); } }).catch(() => {});
      return k;
    };
    // Gol müziği: "Desenler" gibi açılan pencere (üstte Gol Atınca / Gol Yiyince, altta müzik kütüphanesi)
    const mzKap = document.createElement('div');
    const mzAc = dugme('🎵 Gol müziği…', 'width:100%;text-align:left;margin-top:14px;font-weight:bold;padding:8px 12px');
    const mzTop = dugme('', 'display:block;padding:6px 18px;margin:8px auto');
    const mzYaz = () => { mzTop.textContent = mzAktif ? '✅ Aktif' : '❌ Pasif'; };
    mzTop.onclick = () => { mzAktif = !mzAktif; kaydet('kic-gm-aktif', mzAktif ? '1' : '0'); mzYaz(); };
    let mzPen = null;
    const mzPencere = () => {
      if (mzPen) return;
      const ov = mzPen = document.createElement('div'); ov.setAttribute('data-kic-pen', '1');
      ov.style.cssText = 'position:fixed;inset:0;z-index:2147482500;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font:14px "Open Sans",Arial,sans-serif;color:#fff';
      const pn = document.createElement('div');
      pn.style.cssText = 'width:560px;max-width:94vw;max-height:90vh;overflow:auto;background:#12161d;border:1px solid #2a3040;border-radius:8px;padding:14px 16px;box-shadow:0 8px 32px rgba(0,0,0,.6)';
      pn.addEventListener('keydown', e => e.stopPropagation()); pn.addEventListener('keyup', e => e.stopPropagation());
      const bs = document.createElement('div'); bs.style.cssText = 'display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #2a3040;padding-bottom:8px;margin-bottom:10px';
      const bt = document.createElement('span'); bt.textContent = '🎵 Gol müziği'; bt.style.cssText = 'font-size:18px;font-weight:600';
      const kpt = dugme('✕ Kapat', 'padding:6px 14px;font-weight:bold');
      const kapat = () => { ov.remove(); mzPen = null; kutDinleyici.delete(gridYaz); };
      kpt.onclick = kapat; ov.onmousedown = e => { if (e.target === ov) kapat(); };
      bs.append(bt, kpt);
      const sk = document.createElement('div'); sk.style.cssText = 'display:flex;gap:8px;margin-bottom:8px';
      const SLOT = [['att', 'Gol Atınca'], ['yed', 'Gol Yiyince']], satir = {}, sb = {};
      let secili = 'att';
      const sSec = s => { secili = s; for (const [a] of SLOT) { satir[a].style.display = a === s ? 'block' : 'none'; sb[a].style.borderColor = a === s ? '#fff' : 'transparent'; } gridYaz(); };
      for (const [a, y] of SLOT) { const b = dugme(y, 'flex:1;padding:12px;font-weight:bold'); b.onclick = () => sSec(a); sb[a] = b; sk.appendChild(b); }
      const akt = document.createElement('div'); const mzTop2 = dugme('', 'display:block;padding:6px 18px;margin:2px auto 8px');
      const mzYaz2 = () => { mzTop2.textContent = mzAktif ? '✅ Aktif' : '❌ Pasif'; };
      mzTop2.onclick = () => { mzAktif = !mzAktif; kaydet('kic-gm-aktif', mzAktif ? '1' : '0'); mzYaz(); mzYaz2(); }; mzYaz2(); akt.append(mzTop2);
      const govde = document.createElement('div');
      for (const [a, y] of SLOT) { satir[a] = mzSatiri(a, y); govde.appendChild(satir[a]); }
      const kb = document.createElement('div'); kb.textContent = '🎼 Müzikler'; kb.style.cssText = 'margin:12px 2px 6px;font-weight:bold';
      const grid = document.createElement('div'); grid.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:190px;overflow:auto';
      const gridYaz = async () => {
        let liste = []; try { liste = await kutListe(); } catch (e) {}
        grid.textContent = '';
        if (!liste.length) { const e = document.createElement('div'); e.textContent = 'Henüz müzik yok. "Dosya seç" ile bir mp3 ekle, burada kalır.'; e.style.cssText = 'opacity:.6;font-size:12px;padding:6px 2px'; grid.appendChild(e); }
        for (const x of liste) {
          const r = document.createElement('div'); r.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:6px;background:rgba(255,255,255,.05);border:1px solid ' + (satir[secili].kidAl() === x.id ? '#fff' : 'transparent');
          const n = document.createElement('span'); n.textContent = x.ad; n.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
          const bo = document.createElement('span'); bo.textContent = x.boy < 1048576 ? Math.round(x.boy / 1024) + ' KB' : (x.boy / 1048576).toFixed(1) + ' MB'; bo.style.cssText = 'font-size:12px;opacity:.6';
          const se = dugme('Seç', 'padding:4px 12px'), sl = dugme('🗑', 'padding:4px 9px'); sl.title = 'Kütüphaneden sil';
          se.title = SLOT.find(z => z[0] === secili)[1] + ' için seç';
          se.onclick = async () => { await satir[secili].kutuphaneden(x.id, x.ad); gridYaz(); };
          sl.onclick = async () => { try { await kutSil(x.id); for (const [a] of SLOT) satir[a].unut(x.id); await kutYenileTumu(); } catch (e) { hataYaz('muzik', e); } };
          r.append(n, bo, se, sl); grid.appendChild(r);
        }
      };
      kutDinleyici.add(gridYaz);
      pn.append(bs, sk, akt, govde, kb, grid); ov.appendChild(pn); document.body.appendChild(ov);
      sSec('att');
    };
    mzAc.onclick = mzPencere; mzYaz();
    mzKap.append(mzAc);
    kap.append(mzKap);
    onizle();
    return kap;
  }

  // ---------- Vuruş sesi (Settings > Sound) ----------
  // Haxball sesleri res.dat (zip) içinden okur. Vuruş sesi oradaki dosyayla karşılaştırılarak bulunur, çalınırken seçilenle değiştirilir.
  const VURUS = { yok: 'Haxball (normal)', kadife: 'Kadife', kick1: 'Futbol vuruşu', kick2: 'Davul vuruşu', kick3: 'Tok vuruş', kick4: 'Bas vuruşu', kick5: 'TR-909' };
  let vurusSecim = ls('kic-vurus', 'yok'); if (!VURUS[vurusSecim]) vurusSecim = 'yok';
  const cozulen = [];                  // Haxball'un çözdüğü sesler: { veri, ses }
  let vurusAsil = null, golAsil = null, vurusAriyor = false, bulSay = 0;
  const vurusHazir = {};
  // Her ses üç katman: topun gövdesi (alçalan bas), ayağın deriye şaklaması (süzülmüş gürültü) ve ilk temas
  const KATMAN = {      // süre, gövde [baş Hz, son Hz, sönme, güç], şaklama [Hz, keskinlik, sönme, güç], temas, ses seviyesi
    kadife:  { sn: .14, govde: [130, 85, 38, 1.0], deri: [450, .7, 85, .22], temas: 0, ses: .5 },
  };
  function vurusUret(ad) {
    if (OZEL[ad]) return ozelOnb[ad] || null;
    if (vurusHazir[ad]) return vurusHazir[ad];
    const HZ = 44100, K = KATMAN[ad], N = Math.round(HZ * K.sn);
    const b = new AudioBuffer({ length: N, sampleRate: HZ }), d = b.getChannelData(0);
    let tohum = 12345;                                   // her seferinde aynı ses çıksın
    const gurultu = () => { tohum = (tohum * 16807) % 2147483647; return tohum / 1073741823.5 - 1; };
    // bant geçiren süzgeç
    const w = 2 * Math.PI * K.deri[0] / HZ, alfa = Math.sin(w) / (2 * K.deri[1]), a0 = 1 + alfa;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, faz = 0, alcak = 0;
    const [f0, f1, gs, gg] = K.govde;
    for (let i = 0; i < N; i++) {
      const t = i / HZ;
      faz += 2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t * 60)) / HZ;
      const govde = (Math.sin(faz) + .25 * Math.sin(faz * 1.6) * Math.exp(-t * 60)) * Math.exp(-t * gs) * gg;
      const x = gurultu(), y = (alfa * x - alfa * x2 + 2 * Math.cos(w) * y1 - (1 - alfa) * y2) / a0;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      alcak += .5 * (x - alcak);
      const v = govde + y * Math.exp(-t * K.deri[2]) * K.deri[3] * 1.6 + alcak * Math.exp(-t * 600) * K.temas;
      d[i] = Math.tanh(v * 1.3) * Math.min(1, i / 30) * Math.min(1, (N - i) / 300);
    }
    let tepe = 0; for (let i = 0; i < N; i++) tepe = Math.max(tepe, Math.abs(d[i]));
    for (let i = 0; i < N; i++) d[i] *= K.ses / tepe;
    return (vurusHazir[ad] = b);
  }
  // zip içinde adında "kick" geçen ses dosyası
  async function zipDosya(ab, re) {
    const v = new DataView(ab); let son = ab.byteLength - 22;
    while (son >= 0 && v.getUint32(son, true) !== 0x06054b50) son--;
    if (son < 0) return null;
    let p = v.getUint32(son + 16, true);
    for (let n = v.getUint16(son + 10, true); n > 0; n--) {
      const yontem = v.getUint16(p + 10, true), boy = v.getUint32(p + 20, true), adBoy = v.getUint16(p + 28, true), yerel = v.getUint32(p + 42, true);
      const ad = new TextDecoder().decode(new Uint8Array(ab, p + 46, adBoy));
      if (re.test(ad)) {
        const bas = yerel + 30 + v.getUint16(yerel + 26, true) + v.getUint16(yerel + 28, true);
        const ham = ab.slice(bas, bas + boy);
        if (yontem === 0) return new Uint8Array(ham);
        return new Uint8Array(await new Response(new Blob([ham]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      }
      p += 46 + adBoy + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return null;
  }
  async function vurusBul() {
    if ((vurusAsil && golAsil) || vurusAriyor || !cozulen.length || bulSay >= 8) return;
    vurusAriyor = true; bulSay++;
    try {
      const kayit = performance.getEntriesByType('resource').find(r => /res\.dat/i.test(r.name));
      const ab = await (await fetch(kayit ? kayit.name : 'res.dat')).arrayBuffer();
      const bul = async re => { const v = await zipDosya(ab, re); const es = v && cozulen.find(c => c.veri.length === v.length && c.veri.every((x, i) => x === v[i])); return es ? await es.ses : null; };
      vurusAsil = vurusAsil || await bul(/kick[^/]*\.(ogg|wav|mp3)$/i);
      golAsil = golAsil || await bul(/goal[^/]*\.(ogg|wav|mp3)$/i);
    } catch (e) { hataYaz('vurus', e); }
    vurusAriyor = false;
  }
  try {
    const AC = window.BaseAudioContext || window.AudioContext, cozAsil = AC.prototype.decodeAudioData;
    AC.prototype.decodeAudioData = function (ab) {
      let veri = null; try { veri = new Uint8Array(ab.slice(0)); } catch (e) {}    // asıl tampon çözülürken boşalır
      const ses = cozAsil.apply(this, arguments);
      if (veri && cozulen.length < 20) { cozulen.push({ veri, ses }); setTimeout(vurusBul, 500); }
      return ses;
    };
    const tanim = Object.getOwnPropertyDescriptor(AudioBufferSourceNode.prototype, 'buffer');
    Object.defineProperty(AudioBufferSourceNode.prototype, 'buffer', {
      configurable: true, enumerable: true, get: tanim.get,
      set(b) {
        if (b && b === vurusAsil && vurusSecim !== 'yok') b = vurusUret(vurusSecim) || b;
        else if (b && b === golAsil && !sesOnizleme) b = golTampon(b);     // gol sesi çalınıyor: seçilene / yüzdeye çevir
        tanim.set.call(this, b);
      },
    });
  } catch (e) { hataYaz('vurus', e); }
  ozelYukle(vurusSecim);
  let deneme = null;
  async function vurusDinle() {
    try {
      await ozelYukle(vurusSecim);
      deneme = deneme || new AudioContext();
      const k = deneme.createBufferSource(), g = deneme.createGain();
      k.buffer = vurusSecim === 'yok' ? vurusAsil : vurusUret(vurusSecim);
      if (!k.buffer) return;
      g.gain.value = .5; k.connect(g); g.connect(deneme.destination); deneme.resume(); k.start();
    } catch (e) { hataYaz('vurus', e); }
  }
  // Settings > Sound sekmesinde "Crowd" düğmesinin altına satır eklenir
  function vurusSatiri() {
    if (document.getElementById('kic-vurus') || !document.querySelector('.settings-view')) return;   // bütün sayfayı sadece ayar penceresi açıkken tara
    let son = null;
    for (const el of $$('div,button,label,li')) if (/^\s*Crowd sound.{0,3}(enabled|disabled)?\s*$/i.test(el.textContent)) son = el;
    if (!son) return;
    vurusBul();
    const d = document.createElement('div'); d.id = 'kic-vurus'; d.style.cssText = 'display:flex;gap:10px;align-items:center;margin:8px 2px';
    const yz = document.createElement('span'); yz.textContent = 'Vuruş sesi';
    const sec = document.createElement('select'); sec.style.cssText = 'background:var(--kic-b,#2b4b66);color:#fff;border:0;border-radius:3px;padding:4px;font:inherit';
    for (const [k, ad] of Object.entries(VURUS)) sec.add(new Option(ad, k));
    sec.value = vurusSecim;
    sec.onchange = () => { vurusSecim = sec.value; ozelYukle(vurusSecim); try { localStorage.setItem('kic-vurus', vurusSecim); } catch (e) {} vurusDinle(); };
    const dinle = document.createElement('button'); dinle.textContent = '▶'; dinle.title = 'Dinle'; dinle.onclick = vurusDinle;
    const uyari = document.createElement('span'); uyari.style.cssText = 'color:#e88;font-size:12px';
    setTimeout(() => { if (!vurusAsil) uyari.textContent = 'Vuruş sesi bulunamadı'; }, 2500);
    d.append(yz, sec, dinle, uyari);
    son.after(d);
  }
  setInterval(() => { try { vurusSatiri(); } catch (e) { hataYaz('vurus', e); } }, 500);
  // Settings açılır açılmaz (ekrana çizilmeden) satır eklensin, zamanlayıcıyı beklemesin
  new MutationObserver(kayitlar => {
    if (!kayitlar.some(k => [...k.addedNodes].some(n => n.nodeType === 1 && n.textContent.includes('Crowd')))) return;
    try { vurusSatiri(); } catch (e) { hataYaz('vurus', e); }
    try { istemciSekmesiEkle(); } catch (e) { hataYaz('sekme', e); }
  }).observe(document, { childList: true, subtree: true });

  // "Konumum değişmesin": Haxball'ın listesinden ülke seçilince yalnızca bayrak değişir, enlem / boylam gerçek konumda kalır
  const konumSabit = () => { try { return localStorage.getItem('kic-konum-sabit') === '1'; } catch (e) { return false; } };
  const gercekKonumla = deger => {
    try {
      const yeni = JSON.parse(deger), g = JSON.parse(localStorage.getItem('geo'));
      if (yeni && g && isFinite(g.lat) && isFinite(g.lon)) return JSON.stringify(Object.assign(yeni, { lat: g.lat, lon: g.lon }));
    } catch (e) {}
    return deger;
  };
  const ULKE_KONUM = 'ad 42.5 1.5,ae 24 54,af 33 65,ag 17 -61.8,ai 18.2 -63,al 41 20,am 40 45,ao -12.5 18.5,ar -34 -64,as -14.3 -170,at 47.3 13.3,au -27 133,aw 12.5 -70,az 40.5 47.5,ba 44 18,bb 13.2 -59.5,bd 24 90,be 50.8 4,bf 13 -2,bg 43 25,bh 26 50.5,bi -3.5 30,bj 9.5 2.25,bm 32.3 -64.8,bn 4.5 114.7,bo -17 -65,br -10 -55,bs 24.3 -76,bt 27.5 90.5,bw -22 24,by 53 28,bz 17.3 -88.8,ca 60 -95,cd 0 25,cf 7 21,cg -1 15,ch 47 8,ci 8 -5,ck -21.2 -159.8,cl -30 -71,cm 6 12,cn 35 105,co 4 -72,cr 10 -84,cu 21.5 -80,cv 16 -24,cy 35 33,cz 49.8 15.5,de 51 9,dj 11.5 43,dk 56 10,dm 15.4 -61.3,do 19 -70.7,dz 28 3,ec -2 -77.5,ee 59 26,eg 27 30,eh 24.5 -13,er 15 39,es 40 -4,et 8 38,fi 64 26,fj -18 175,fm 6.9 158.2,fo 62 -7,fr 46 2,ga -1 11.8,gb 54 -2,gd 12.1 -61.7,ge 42 43.5,gf 4 -53,gh 8 -2,gi 36.1 -5.4,gl 72 -40,gm 13.5 -16.5,gn 11 -10,gp 16.3 -61.6,gq 2 10,gr 39 22,gt 15.5 -90.3,gu 13.5 144.8,gw 12 -15,gy 5 -59,hk 22.3 114.2,hn 15 -86.5,hr 45.2 15.5,ht 19 -72.4,hu 47 20,id -5 120,ie 53 -8,il 31.5 34.8,in 20 77,iq 33 44,ir 32 53,is 65 -18,it 42.8 12.8,jm 18.3 -77.5,jo 31 36,jp 36 138,ke 1 38,kg 41 75,kh 13 105,ki 1.4 173,km -12.2 44.3,kn 17.3 -62.8,kp 40 127,kr 37 127.5,kw 29.3 47.7,ky 19.5 -80.5,kz 48 68,la 18 105,lb 33.8 35.8,lc 13.9 -61,li 47.2 9.5,lk 7 81,lr 6.5 -9.5,ls -29.5 28.5,lt 56 24,lu 49.8 6.2,lv 57 25,ly 25 17,ma 32 -5,mc 43.7 7.4,md 47 29,me 42.5 19.3,mg -20 47,mh 9 168,mk 41.8 22,ml 17 -4,mm 22 98,mn 46 105,mo 22.2 113.5,mq 14.7 -61,mr 20 -12,ms 16.8 -62.2,mt 35.9 14.4,mu -20.3 57.5,mv 3.2 73,mw -13.5 34,mx 23 -102,my 2.5 112.5,mz -18.3 35,na -22 17,nc -21.5 165.5,ne 16 8,ng 10 8,ni 13 -85,nl 52.5 5.8,no 62 10,np 28 84,nr -0.5 166.9,nu -19 -169.9,nz -41 174,om 21 57,pa 9 -80,pe -10 -76,pf -15 -140,pg -6 147,ph 13 122,pk 30 70,pl 52 20,pm 46.8 -56.3,pr 18.3 -66.5,ps 32 35.2,pt 39.5 -8,pw 7.5 134.5,py -23 -58,qa 25.5 51.3,re -21.1 55.6,ro 46 25,rs 44 21,ru 60 100,rw -2 30,sa 25 45,sb -8 159,sc -4.6 55.7,sd 15 30,se 62 15,sg 1.4 103.8,sh -15.9 -5.7,si 46 15,sk 48.7 19.5,sl 8.5 -11.5,sm 43.8 12.4,sn 14 -14,so 10 49,sr 4 -56,ss 7 30,st 1 7,sv 13.8 -88.9,sy 35 38,sz -26.5 31.5,tc 21.8 -71.6,td 15 19,tg 8 1.2,th 15 100,tj 39 71,tk -9 -172,tl -8.8 125.9,tm 40 60,tn 34 9,to -20 -175,tr 39 35,tt 11 -61,tv -8 178,tw 23.5 121,tz -6 35,ua 49 32,ug 1 32,us 38 -97,uy -33 -56,uz 41 64,va 41.9 12.5,vc 13.3 -61.2,ve 8 -66,vg 18.5 -64.5,vi 18.3 -64.8,vn 16 106,vu -16 167,wf -13.3 -176.2,ws -13.6 -172.3,xk 42.6 20.9,ye 15 48,yt -12.8 45.2,za -29 24,zm -15 30,zw -20 30';
  const eskiYaz = Storage.prototype.setItem;
  const yenile = () => setTimeout(() => { if (!document.querySelector('.game-view, .room-view')) window.top.location.reload(); }, 150);
  // Seçilen ülkenin kendi konumu saklanır: düğme kapatılınca geri konur
  const ulkeSakla = v => { try { if (v && gercekKonumla(v) !== v) eskiYaz.call(localStorage, 'kic-geo-ulke', v); } catch (e) {} };
  const sabitle = () => {
    const v = localStorage.getItem('geo_override'); if (!v) return;
    ulkeSakla(v); eskiYaz.call(localStorage, 'geo_override', gercekKonumla(v));
  };
  Storage.prototype.setItem = function (k, v) {
    if (k !== 'geo_override') return eskiYaz.call(this, k, v);
    ulkeSakla(v);
    if (!konumSabit()) return eskiYaz.call(this, k, v);
    eskiYaz.call(this, k, gercekKonumla(v));
    yenile();                              // oyun konumu hafızada tutar: yenilenince kayıtlı gerçek konum okunur
  };
  try { if (konumSabit()) sabitle(); } catch (e) {}      // açılışta, oyun okumadan önce
  document.addEventListener('click', () => setTimeout(() => {          // Settings > Misc açılınca düğme eklenir
    const o = [...document.querySelectorAll('button')].find(b => /override/i.test(b.textContent) && !b.dataset.kicKonum);
    if (!o || o.parentElement.querySelector('[data-kic-konum]')) return;
    const b = document.createElement('button'); b.dataset.kicKonum = 1; b.className = o.className; b.style.cssText = 'display:block;width:100%;margin-top:6px';
    const ciz = () => { b.textContent = (konumSabit() ? '✔' : '✖') + ' Konum değişmesin'; };
    b.onclick = () => {
      try {
        const ac = !konumSabit(); eskiYaz.call(localStorage, 'kic-konum-sabit', ac ? '1' : '0');
        const v = localStorage.getItem('geo_override');
        if (v && ac) sabitle();
        else if (v) {                                  // kapatınca ülkenin kendi konumuna dönülür
          const u = localStorage.getItem('kic-geo-ulke');
          let yeni = u && JSON.parse(u).code === JSON.parse(v).code ? u : null;
          if (!yeni) {                                 // saklı konum yoksa ülkenin yaklaşık merkezi kullanılır
            const code = JSON.parse(v).code, k = ULKE_KONUM.split(',').find(x => x.startsWith(code + ' '));
            if (k) { const [, lat, lon] = k.split(' '); yeni = JSON.stringify({ lat: +lat, lon: +lon, code }); }
          }
          if (yeni) eskiYaz.call(localStorage, 'geo_override', yeni);
        }
        if (v) yenile();
      } catch (e) {}
      ciz();
    };
    ciz(); o.insertAdjacentElement('afterend', b);
  }, 0), true);

  function dizilimAyari() {
    const kap = document.createElement('div');
    const bas = document.createElement('div'); bas.textContent = 'Oto rec alınmayacak map adları (virgülle)'; bas.style.cssText = 'margin:12px 2px 6px';
    const g = document.createElement('input'); g.type = 'text'; g.value = dizilimKelime;
    g.style.cssText = 'width:100%;box-sizing:border-box;background:#111518;color:#fff;border:1px solid #2d3a40;border-radius:4px;padding:5px;font:inherit';
    for (const ad of ['keydown', 'keyup', 'keypress']) g.addEventListener(ad, e => e.stopPropagation());
    g.oninput = () => { dizilimKelime = g.value; try { localStorage.setItem('kic-dizilim', g.value); } catch (e) {} };
    kap.append(bas, g);
    return kap;
  }

  // ---------- Haxball Settings penceresine "Client" sekmesi ----------
  function istemciIcerigi(taban) {          // taban: Haxball'ın kendi sekme çubuğu ve sekme butonu sınıfları (varsa aynısı kullanılır)
    const kap = document.createElement('div'); kap.className = 'kic-ayar';
    kap.style.cssText = 'padding:6px 4px;font-size:14px';
    // Haxball ayarları gibi alt kategoriler
    const KAT = [['genel', 'Genel'], ['input', 'Input'], ['video', 'Video'], ['gol', 'Gol'], ['tema', 'Tema'], ['detay', 'Detay']];
    const bolum = {}, kbar = document.createElement('div'), govde = document.createElement('div');
    if (taban) kbar.className = taban.kap;
    else kbar.style.cssText = 'text-align:center;margin:2px 0 10px';
    kbar.style.cssText += ';display:flex;flex-wrap:wrap;justify-content:center;gap:3px;overflow:visible';       // 6 sekme sığmazsa alt satıra geçsin, kesilmesin
    govde.setAttribute('data-kic-kaydir', '1'); govde.style.cssText = 'overflow-y:auto;overflow-x:hidden;padding-right:6px';
    for (const [k] of KAT) { bolum[k] = document.createElement('div'); govde.appendChild(bolum[k]); }
    const kbtn = {};
    const kSec = k => {
      try { localStorage.setItem('kic-kat', k); } catch (e) {}
      for (const r of bolum[k].querySelectorAll('input[type=range]:not(.kic-sl)')) { try { kicSl(r); } catch (e) {} }   // çubuklar sekme açılırken hemen biçimlensin
      for (const [a] of KAT) { bolum[a].style.display = a === k ? 'block' : 'none'; kbtn[a].classList.toggle('selected', a === k); if (!taban) kbtn[a].style.outline = a === k ? '2px solid #fff' : 'none'; }
      try { kaydirmaBoyu(govde); } catch (e) {}       // yükseklik sekme değişince hemen hesaplanır (sonradan zıplamasın)
    };
    for (const [k, ad] of KAT) {
      const b = document.createElement('button'); b.textContent = ad; kbtn[k] = b;
      if (taban) { b.className = taban.btn; b.style.cssText = 'padding:5px 8px;margin:0;font-size:13px;flex:none'; }
      else b.style.cssText = 'color:#fff;border:0;border-radius:4px;margin:0;padding:5px 8px;cursor:pointer;font:bold 13px "Open Sans",Arial,sans-serif';
      b.onclick = () => kSec(k); kbar.appendChild(b);
    }
    kap.append(kbar, govde);
    const kaydetAyar = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) {} };
    const satir = (yazi, al, koy, hedef = bolum.genel) => {
      const d = document.createElement('div');
      d.style.cssText = 'display:flex;gap:10px;align-items:center;padding:7px 2px;cursor:pointer;user-select:none';
      const ik = document.createElement('span'); ik.style.cssText = 'width:16px;text-align:center';
      const yz = document.createElement('span'); yz.textContent = yazi;
      const ciz = () => { ik.textContent = al() ? '✔' : '✖'; };
      d.onclick = () => { koy(!al()); ciz(); };
      ciz(); d.append(ik, yz); hedef.appendChild(d);
    };
    satir('Show empty filtresini hep kapalı tut', () => emptyKapali, v => { emptyKapali = v; kaydetAyar('hx-fe', v); });
    satir('Show locked filtresini hep kapalı tut', () => passKapali, v => { passKapali = v; kaydetAyar('hx-fp', v); });
    satir('Show full filtresini hep kapalı tut', () => fullKapali, v => { fullKapali = v; kaydetAyar('hx-ff', v); });
    satir('Maç başına otomatik rec ("Oto Rec" klasörüne kaydedilir)', () => otoRecAcik, v => { otoRecAcik = v; kaydetAyar('kic-otorec', v); });
    bolum.input.appendChild(avatarSatiri());
    bolum.input.appendChild(tusSatiri('Rec (kayıt) tuşu', 'kic-rec-tus'));
    bolum.input.appendChild(tusSatiri('Klip tuşu', 'kic-klip-tus'));
    bolum.input.appendChild(tusSatiri('Kamera küçült tuşu', 'kic-zoom-kucult'));
    bolum.input.appendChild(tusSatiri('Kamera büyüt tuşu', 'kic-zoom-buyut'));
    bolum.input.appendChild(makroAyari());
    bolum.input.appendChild(sohbetKisayollari());
    bolum.genel.appendChild(dizilimAyari());
    // ---- Detaylar sekmesi ----
    bolum.detay.appendChild(klasorAyari());
    const kaydirSatir = (yazi, anahtar, min, max, varsayilan) => {
      const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:10px;align-items:center;padding:7px 2px;user-select:none';
      const yz = document.createElement('span'); yz.textContent = yazi; yz.style.cssText = 'flex:0 0 100px;white-space:nowrap';
      const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = 5; r.style.cssText = 'flex:1;min-width:0';
      const sv = document.createElement('span'); sv.style.cssText = 'flex:none;width:40px;text-align:right';
      let v = varsayilan; try { const n = parseFloat(localStorage.getItem(anahtar)); if (isFinite(n)) v = Math.min(max, Math.max(min, n)); } catch (e) {}
      r.value = v; sv.textContent = v + '%';
      let bekle = 0;
      r.oninput = () => {
        sv.textContent = r.value + '%'; try { localStorage.setItem(anahtar, r.value); } catch (e) {}
        if (!bekle) bekle = requestAnimationFrame(() => { bekle = 0; window.dispatchEvent(new Event('kic-avatar')); });
      };
      r.onkeydown = e => e.stopPropagation();
      const sifir = document.createElement('button'); sifir.textContent = 'Sıfırla'; sifir.style.cssText = 'flex:none;background:#244967;color:#fff;border:0;border-radius:4px;padding:4px 8px;cursor:pointer;font:inherit';
      sifir.onclick = () => { r.value = varsayilan; r.oninput(); };
      d.append(yz, r, sv, sifir); bolum.detay.appendChild(d);
    };
    kaydirSatir('Avatar opaklığı', 'kic-av-opak', 10, 100, 100);
    kaydirSatir('Avatar boyutu', 'kic-av-boyut', 50, 200, 100);
    satir('Oto store: yüklenen haritaları otomatik kaydet (/store)', () => ls('kic-otostore', '0') === '1', v => { kaydetAyar('kic-otostore', v); try { window.__kicStoreAyar(!!v); } catch (e) {} }, bolum.detay);
    satir('Otomatik güncelleme', () => { try { return window.__kicIpc.guncelAl(); } catch (e) { return false; } }, v => { try { window.__kicIpc.guncelYaz(v); } catch (e) {} }, bolum.detay);
    satir('Discord durumu göster', () => { try { return window.__kicIpc.dcAl()['rpc'] !== false; } catch (e) { return true; } }, v => { try { window.__kicIpc.dcYaz('rpc', v); } catch (e) {} }, bolum.detay);
    satir('Discord oda adını göster', () => { try { return window.__kicIpc.dcAl()['oda'] !== false; } catch (e) { return true; } }, v => { try { window.__kicIpc.dcYaz('oda', v); } catch (e) {} }, bolum.detay);
    satir('Discord Odaya Katıl düğmesi', () => { try { return window.__kicIpc.dcAl()['link'] !== false; } catch (e) { return true; } }, v => { try { window.__kicIpc.dcYaz('link', v); } catch (e) {} }, bolum.detay);

    bolum.video.appendChild(gorusSatiri());
    bolum.video.appendChild(gorusHaricAyari());
    bolum.video.appendChild(cizgiAyari());
    satir('Oyuncu halkasını gizle', () => halkaGizle, v => { halkaGizle = v; kaydetAyar('kic-halka', v); }, bolum.video);
    satir('Oyun durunca ekran solmasın', () => { try { return localStorage.getItem('kic-solma') === '1'; } catch (e) { return false; } }, v => { kaydetAyar('kic-solma', v); window.dispatchEvent(new Event('kic-avatar')); }, bolum.video);
    satir('Top kimden çıkıyor göstergesi', () => { try { return localStorage.getItem('kic-topyazi') !== '0'; } catch (e) { return true; } }, v => { kaydetAyar('kic-topyazi', v); window.dispatchEvent(new Event('kic-topyazi')); }, bolum.video);
    bolum.video.appendChild(klipKaliteAyari());
    const ad = document.createElement('div'); ad.style.cssText = 'margin:8px 2px;color:var(--kic-t,#9ab)';
    const renk = t => t[1] ? `hsl(${t[1][0]},${Math.max(t[1][1], 8)}%,${(t[2] && t[2].b) || (t[1][1] ? 38 : 30)}%)` : '#244967';
    const butonlar = [];
    const grup = (baslik, bas, son) => {
      const bs = document.createElement('div'); bs.textContent = baslik; bs.style.cssText = 'margin:8px 2px 6px;font-weight:bold';
      const izg = document.createElement('div'); izg.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:2px';
      for (let i = bas; i < son; i++) {
        const t = TEMALAR[i], b = document.createElement('button'); b.dataset.kicSw = 1; b.title = t[0]; b.textContent = t[0];
        b.style.cssText = `height:38px;border:2px solid transparent;border-radius:6px;cursor:pointer;color:#fff;font:600 11px "Open Sans",Arial,sans-serif;text-shadow:0 1px 2px #000a;padding:0 2px;background:${renk(t)}`;
        b.onclick = () => { temaNo = i; try { localStorage.setItem('kic-tema', i); } catch (e) {} temaUygula(); isaret(); };
        izg.appendChild(b); butonlar[i] = b;
      }
      bolum.tema.append(bs, izg);
    };
    grup('Klasik', 0, KLASIK_TEMA); grup('Koyu temalar', KLASIK_TEMA, TEMALAR.length);
    const isaret = () => { butonlar.forEach((b, i) => { b.style.borderColor = i === temaNo ? '#fff' : 'transparent'; }); ad.textContent = 'Seçili: ' + TEMALAR[temaNo][0]; };
    isaret();
    bolum.video.appendChild(zoomChatAyarlari());
    bolum.gol.appendChild(golAyarlari());
    bolum.tema.append(ad);
    let ilk = 'genel'; try { ilk = localStorage.getItem('kic-kat') || 'genel'; } catch (e) {}
    kSec(bolum[ilk] ? ilk : 'genel');
    return kap;
  }
  let sekmeSon = null;
  // Settings penceresinin en üstüne "Settings | Client" seçimi: Settings = Haxball'ın kendi ayarları, Client = client ayarları
  function istemciSekmesiEkle() {
    if (secAcik()) return;
    const ekliMi = t => t.previousElementSibling && t.previousElementSibling.dataset.kicUst;
    if (sekmeSon && sekmeSon.isConnected && ekliMi(sekmeSon)) return;   // duruyorsa tarama yok
    const sound = $$('button').find(b => b.textContent.trim() === 'Sound' && b.parentElement && b.parentElement.textContent.includes('Video'));
    if (!sound) return;
    const tabs = sound.parentElement;
    if (ekliMi(tabs)) { sekmeSon = tabs; return; }
    sekmeSon = tabs;
    const ust = tabs.cloneNode(false);
    ust.dataset.kicUst = 1; ust.removeAttribute('data-hook');
    ust.style.cssText = 'margin:4px 0 12px;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,.18);text-align:center';   // genel kategori: alt sekmelerden ayrı
    const yap = ad => {
      const b = sound.cloneNode(false); b.removeAttribute('data-hook'); b.textContent = ad; b.classList.remove('selected');
      b.style.cssText = 'font-size:17px;padding:9px 30px;margin:0 3px;border-radius:7px;letter-spacing:.3px';       // alt sekmelerden büyük
      return b;
    };
    const vurgu = (a, k) => { a.style.boxShadow = 'inset 0 -3px 0 #fff'; k.style.boxShadow = 'none'; };
    const bS = yap('Settings'), bC = yap('Client');
    ust.append(bS, bC);
    tabs.insertAdjacentElement('beforebegin', ust);
    const icerik = istemciIcerigi({ kap: tabs.className, btn: sound.className.replace(/\bselected\b/g, '').trim() });
    icerik.style.display = 'none';
    tabs.insertAdjacentElement('afterend', icerik);
    const digerleri = () => { const r = []; for (let e = icerik.nextElementSibling; e; e = e.nextElementSibling) r.push(e); return r; };
    const ayarlar = () => {
      icerik.style.display = 'none'; tabs.style.display = '';
      digerleri().forEach(e => { if ('kicOnc' in e.dataset) { e.style.display = e.dataset.kicOnc; delete e.dataset.kicOnc; } });
      bS.classList.add('selected'); bC.classList.remove('selected'); vurgu(bS, bC);
    };
    const client = () => {
      tabs.style.display = 'none';
      digerleri().forEach(e => { if (!('kicOnc' in e.dataset)) e.dataset.kicOnc = e.style.display; e.style.display = 'none'; });
      icerik.style.display = 'block';
      for (const g of icerik.querySelectorAll('[data-kic-kaydir]')) { try { kaydirmaBoyu(g); } catch (e) {} }   // yükseklik ilk çizimden önce hesaplanır
      bC.classList.add('selected'); bS.classList.remove('selected'); vurgu(bC, bS);
    };
    bS.onclick = ayarlar; bC.onclick = client;
    bS.classList.add('selected'); vurgu(bS, bC);
  }
  const hataYaz = (ad, e) => { hataYaz.g = hataYaz.g || {}; if (!hataYaz.g[ad]) { hataYaz.g[ad] = 1; console.error('[Iced Client] oda ' + ad + ':', e); } };
  setInterval(() => { try { istemciSekmesiEkle(); } catch (e) { hataYaz('sekme', e); } }, 600);

  // Nick ekranındaki "Ayarlar" butonu: Client ayarları penceresi doğrudan açılır (oda listesine geçmeden)
  let istemciPenceresi = null;
  window.addEventListener('kic-ayarlar', e => {
    if (!istemciPenceresi) {
      const p = istemciPenceresi = document.createElement('div');
      p.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:100000;width:400px;max-width:92vw;' +
        'background:#1a2125;color:#fff;border-radius:5px;padding:10px;box-shadow:0 2px 12px rgba(0,0,0,.6);font:14px "Open Sans",Arial,sans-serif';
      p.className = 'dialog'; p.id = 'kic-istemci';
      const bas = document.createElement('div');
      bas.style.cssText = 'display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #c13535;padding-bottom:6px;margin-bottom:10px';
      bas.innerHTML = '<span style="font-size:22px;font-weight:bold">Client</span>';
      const kapat = document.createElement('button');
      kapat.textContent = 'Close';
      kapat.style.cssText = 'background:#244967;color:#fff;border:0;border-radius:4px;padding:6px 14px;font:bold 14px "Open Sans",Arial,sans-serif;cursor:pointer';
      kapat.onclick = () => {
        p.style.display = 'none';
        const m = document.getElementById('hr-panel'); if (m) m.style.display = 'none';   // Ayarlar ile birlikte açılan sol menü de kapanır
        nickYerlestir();
      };
      bas.appendChild(kapat);
      p.append(bas, istemciIcerigi());
      document.body.appendChild(p);
    }
    istemciPenceresi.style.display = (e.detail && e.detail.ac) ? 'block' : 'none';
    nickYerlestir();
    for (const g of istemciPenceresi.querySelectorAll('[data-kic-kaydir]')) { try { kaydirmaBoyu(g); } catch (e) {} }
  });

  // Client ayarları penceresi hep ekranın ortasında açılır; nick kutusu ve logoya dokunulmaz
  function nickYerlestir() {
    const p = istemciPenceresi; if (!p) return;
    if (p.dataset.kicOrta) return;
    p.dataset.kicOrta = '1';
    Object.assign(p.style, { top: 'max(8px, calc((100vh - 480px) / 2))', left: '50%', transform: 'translateX(-50%)', maxHeight: 'calc(100vh - max(8px, calc((100vh - 480px) / 2)) - 8px)', overflowY: 'auto', boxSizing: 'border-box' });   // üst kenar sabit: sekme değişince sadece alt taraf uzar/kısalır
  }
  // Ayar pencerelerinde bir yere tıklayınca sol üst menü kapanmasın
  let menuAcikKalsin = null;                 // tıklamadan hemen önce not edilir, menüyü kapatan kod çalıştıktan sonra geri açılır
  window.addEventListener('mousedown', e => {
    const m = document.getElementById('hr-panel'), t = e.target;
    menuAcikKalsin = null;
    if (!m || m.style.display !== 'block' || m.contains(t) || !t.closest) return;
    const acik = istemciPenceresi && istemciPenceresi.style.display !== 'none';
    if (acik || t.closest('.dialog, .settings-view, [data-kic-pen]')) menuAcikKalsin = m;
  }, true);
  window.addEventListener('mousedown', () => { if (menuAcikKalsin) { menuAcikKalsin.style.display = 'block'; menuAcikKalsin = null; } });

  // ---------- Hızlı ban / kick: oyuncu listesinde (Esc menüsü) her ismin yanında B ve K, yalnızca admin iken ----------
  // Haxball'un kendi yolu otomatik gezilir: oyuncuya sağ tık -> Kick -> (Ban istenirse "Ban from rejoining: Yes") -> Kick
  let hizliMesgul = false;
  function hizliAt(oge, ban) {
    if (hizliMesgul) return; hizliMesgul = true;
    const de = document.documentElement; de.classList.add('kic-hizli');
    const bitir = () => { clearInterval(t); setTimeout(() => { de.classList.remove('kic-hizli'); hizliMesgul = false; }, 250); };
    let evre = 0, n = 0;
    oge.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, view: window }));
    const t = setInterval(() => {
      try {
        if (++n > 75) return bitir();                                                    // ~1.5 sn içinde olmadıysa vazgeç
        if (evre === 0) {
          const kb = $('.dialog:not(.kick-player-view) [data-hook="admin"]');
          const d = kb && kb.closest('.dialog'), k = d && d.querySelector('[data-hook="kick"]');
          if (k) { k.click(); evre = 1; }
        } else {
          const d = $('.kick-player-view'); if (!d) return;
          if (ban) { const bb = d.querySelector('[data-hook="ban-btn"]'), tx = d.querySelector('[data-hook="ban-text"]'); if (bb && tx && tx.textContent !== 'Yes') bb.click(); }
          const tx = d.querySelector('[data-hook="ban-text"]');
          if (ban && (!tx || tx.textContent !== 'Yes')) return;
          d.querySelector('[data-hook="kick"]').click(); bitir();
        }
      } catch (e) { hataYaz('hizli', e); bitir(); }
    }, 20);
  }
  function hizliDugmeler() {
    const oda = $('.room-view.admin');
    if (!oda) return;
    if (!document.getElementById('kic-hizli-css') && document.head) {
      const st = document.createElement('style'); st.id = 'kic-hizli-css';
      st.textContent = 'html.kic-hizli .dialog{visibility:hidden!important}.kic-bk{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-left:4px;padding:0;border:0;border-radius:3px;color:#fff;font:bold 10px \"Open Sans\",Arial,sans-serif;line-height:1;text-align:center;cursor:pointer}.kic-bk:hover{filter:brightness(1.25)}';
      document.head.appendChild(st);
    }
    let ben = ''; try { ben = (localStorage.getItem('player_name') || '').trim(); } catch (e) {}
    for (const it of $$('.player-list-item', oda)) {
      const nm = it.querySelector('[data-hook="name"]');
      if (ben && nm && (nm.textContent || '').trim() === ben) { for (const e of $$('.kic-bk', it)) e.remove(); continue; }   // kendimizi atamayız
      if (it.querySelector('.kic-bk')) continue;
      for (const [yazi, renk, ban, ipucu] of [['B', '#d33a3a', true, 'Banla'], ['K', '#2b6cd0', false, 'Kickle']]) {
        const b = document.createElement('button'); b.className = 'kic-bk'; b.textContent = yazi; b.title = ipucu; b.dataset.kicSw = 1; b.style.background = renk;
        for (const ev of ['mousedown', 'mouseup', 'dblclick', 'dragstart']) b.addEventListener(ev, e => e.stopPropagation());
        b.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); hizliAt(it, ban); });
        it.appendChild(b);
      }
    }
  }
  setInterval(() => { try { hizliDugmeler(); } catch (e) { hataYaz('hizli', e); } }, 400);

  // ---------- Replay çizim aracı: duraklatıp sahaya kalem / ok / daire çiz (sadece sende görünür) ----------
  const cz = { acik: false, sekiller: [], arac: 'k', renk: '#ff3b3b', cv: null, bar: null, btn: null, anlik: null, opak: Math.min(1, Math.max(0.2, (parseFloat(ls('kic-ciz-opak', '100')) || 100) / 100)) };
  const CZ_RENK = ['#ff3b3b', '#3b8bff', '#ffd23b', '#ffffff', '#3bd46b'];
  function czYerles() {
    const ctrl = $('.replay-controls-view'); if (!ctrl || !cz.cv) return;
    const h = Math.max(50, Math.round(ctrl.getBoundingClientRect().top)), w = window.innerWidth, d = window.devicePixelRatio || 1;
    const st = cz.cv.style; st.width = w + 'px'; st.height = h + 'px';
    if (cz.cv.width !== Math.round(w * d) || cz.cv.height !== Math.round(h * d)) { cz.cv.width = Math.round(w * d); cz.cv.height = Math.round(h * d); }
    czCiz();
  }
  function czCiz() {
    const cv = cz.cv; if (!cv) return;
    const c = cv.getContext('2d'), W = cv.width, H = cv.height, d = window.devicePixelRatio || 1;
    c.clearRect(0, 0, W, H); c.lineCap = 'round'; c.lineJoin = 'round'; c.globalAlpha = cz.opak;      // opaklık tüm çizimlere birden uygulanır
    for (const s of cz.anlik ? cz.sekiller.concat([cz.anlik]) : cz.sekiller) {
      const p = s.p.map(([x, y]) => [x * W, y * H]); if (!p.length) continue;
      c.strokeStyle = c.fillStyle = s.c; c.lineWidth = 4 * d;
      c.beginPath();
      if (s.t === 'x') {
        if (!s.s) continue;
        c.font = `700 ${22 * d}px "Open Sans",Arial,sans-serif`; c.textBaseline = 'middle'; c.lineWidth = 4 * d; c.strokeStyle = '#000c'; c.lineJoin = 'round';
        c.strokeText(s.s, p[0][0], p[0][1]); c.fillText(s.s, p[0][0], p[0][1]);
      } else if (s.t === 'c' && p.length > 1) { c.moveTo(p[0][0], p[0][1]); c.lineTo(p[1][0], p[1][1]); c.stroke(); }
      else if (s.t === 'm' && p.length > 1) {
        const [x0, y0] = p[0], [x1, y1] = p[1], a = Math.atan2(y1 - y0, x1 - x0), T = 8 * d;
        c.moveTo(x0, y0); c.lineTo(x1, y1);
        for (const [x, y] of [[x0, y0], [x1, y1]]) { c.moveTo(x - T * Math.sin(a), y + T * Math.cos(a)); c.lineTo(x + T * Math.sin(a), y - T * Math.cos(a)); }
        c.stroke();
        const yz = s.u == null ? Math.round(Math.hypot(x1 - x0, y1 - y0) / d) + ' px' : Math.round(s.u) + ' birim';
        c.font = `700 ${15 * d}px "Open Sans",Arial,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - 18 * d, tw = c.measureText(yz).width + 14 * d;
        c.globalAlpha = Math.min(1, cz.opak + .2); c.fillStyle = '#0d1318e6'; c.fillRect(mx - tw / 2, my - 11 * d, tw, 22 * d);
        c.fillStyle = '#fff'; c.fillText(yz, mx, my); c.textAlign = 'start'; c.globalAlpha = cz.opak;
      }
      else if (s.t === 'k') { c.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]); if (p.length === 1) c.lineTo(p[0][0] + .1, p[0][1]); c.stroke(); }
      else if (s.t === 'o' && p.length > 1) {
        const [x0, y0] = p[0], [x1, y1] = p[p.length - 1], a = Math.atan2(y1 - y0, x1 - x0), L = 16 * d;
        c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - L * Math.cos(a - .45), y1 - L * Math.sin(a - .45)); c.lineTo(x1 - L * Math.cos(a + .45), y1 - L * Math.sin(a + .45)); c.closePath(); c.fill();
      } else if (s.t === 'd' && p.length > 1) {        // başladığın nokta dairenin kenarı, sürüklediğin nokta karşı kenarı (çap)
        const [x0, y0] = p[0], [x1, y1] = p[p.length - 1];
        c.arc((x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2, 0, 7); c.stroke();
      }
    }
  }
  // Mesafe: ekrandaki piksel -> oyun birimi (oyun sahnesinin ölçeğinden); ölçek yoksa null (piksel gösterilir)
  function czBirim(a, b) {
    try {
      const o = window.__kicOlcek, cv = cz.cv; if (!o || !o.cv || !o.cv.isConnected || !(o.a > 0)) return null;
      const r = o.cv.getBoundingClientRect(); if (!r.width) return null;
      const cr = cv.getBoundingClientRect();
      const css = Math.hypot((b[0] - a[0]) * cr.width, (b[1] - a[1]) * cr.height);
      return css * (o.cv.width / r.width) / o.a;
    } catch (e) { return null; }
  }
  // Yazı aracı: tıklanan yere küçük kutu açılır, Enter ile yazı eklenir
  function czYazi(x, y, n) {
    czYaziBitir(true);
    const i = cz.yazi = document.createElement('input'); i.type = 'text'; i.maxLength = 60; i.placeholder = 'Yaz, Enter';
    i.style.cssText = `position:fixed;left:${x}px;top:${y - 14}px;z-index:42;width:180px;background:rgba(0,0,0,.7);color:${cz.renk};border:1px solid #fff6;border-radius:4px;padding:3px 6px;font:700 18px "Open Sans",Arial,sans-serif;outline:none`;
    cz.yaziN = n;
    for (const ad of ['keydown', 'keyup', 'keypress']) i.addEventListener(ad, e => {
      e.stopPropagation();
      if (ad === 'keydown') { if (e.key === 'Enter') { e.preventDefault(); czYaziBitir(true); } else if (e.key === 'Escape') { e.preventDefault(); czYaziBitir(false); } }
    });
    i.addEventListener('blur', () => czYaziBitir(true));
    document.body.appendChild(i); setTimeout(() => i.focus(), 0);
  }
  function czYaziBitir(kaydet) {
    const i = cz.yazi; if (!i) return; cz.yazi = null;
    const m = i.value.trim(), n = cz.yaziN; i.remove();
    if (kaydet && m && n) { cz.sekiller.push({ t: 'x', c: cz.renk, p: [n], s: m }); czCiz(); }
  }
  function czAc() {
    if (cz.acik) return;
    cz.acik = true;
    const ic = $('.replay-controls-view [data-hook="playicon"]'), oyn = $('.replay-controls-view [data-hook="play"]');
    if (ic && oyn && ic.classList.contains('icon-pause')) oyn.click();           // çizerken replay dursun
    if (!cz.cv) {
      const cv = cz.cv = document.createElement('canvas'); cv.id = 'kic-ciz';
      cv.style.cssText = 'position:fixed;left:0;top:0;z-index:40;cursor:crosshair;touch-action:none';
      const nokta = e => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
      cv.addEventListener('pointerdown', e => {
        if (!cz.acik || e.button !== 0) return;
        if (cz.arac === 't') { e.preventDefault(); e.stopPropagation(); czYazi(e.clientX, e.clientY, nokta(e)); return; }
        czYaziBitir(true);
        e.preventDefault(); e.stopPropagation(); cv.setPointerCapture(e.pointerId);
        cz.anlik = { t: cz.arac, c: cz.renk, p: [nokta(e)] }; czCiz();
      });
      cv.addEventListener('pointermove', e => {
        const s = cz.anlik; if (!s) return;
        const n = nokta(e);
        if (s.t === 'k') { const son = s.p[s.p.length - 1]; if (Math.hypot((n[0] - son[0]) * cv.width, (n[1] - son[1]) * cv.height) > 2) s.p.push(n); }
        else { s.p[1] = n; if (s.t === 'm') s.u = czBirim(s.p[0], s.p[1]); }
        czCiz();
      });
      const bitir = () => { if (cz.anlik) { cz.sekiller.push(cz.anlik); cz.anlik = null; czCiz(); } };
      cv.addEventListener('pointerup', bitir); cv.addEventListener('pointercancel', bitir);
      for (const ad of ['contextmenu']) cv.addEventListener(ad, e => e.preventDefault());
      document.body.appendChild(cv);
    }
    cz.cv.style.display = 'block'; cz.cv.style.pointerEvents = 'auto';
    if (!cz.bar) {
      const b = cz.bar = document.createElement('div'); b.id = 'kic-ciz-bar';
      b.style.cssText = 'position:fixed;top:58px;left:50%;transform:translateX(-50%);z-index:41;display:flex;flex-wrap:wrap;justify-content:center;max-width:96vw;gap:6px;align-items:center;padding:6px 8px;border-radius:10px;background:rgba(14,19,24,.92);border:1px solid #fff2;box-shadow:0 4px 18px rgba(0,0,0,.5);font:13px "Open Sans",Arial,sans-serif;color:#fff;user-select:none';
      const dug = (yz, baslik, tik) => { const x = document.createElement('button'); x.textContent = yz; x.title = baslik; x.style.cssText = 'background:rgba(255,255,255,.09);color:#fff;border:1px solid transparent;border-radius:6px;padding:4px 9px;cursor:pointer;font:bold 13px "Open Sans",Arial,sans-serif'; x.onclick = tik; b.appendChild(x); return x; };
      const araclar = {};
      const aracSec = a => { czYaziBitir(true); cz.arac = a; if (cz.cv) cz.cv.style.cursor = a === 't' ? 'text' : 'crosshair'; for (const k in araclar) araclar[k].style.borderColor = k === a ? '#fff' : 'transparent'; };
      araclar.k = dug('✏️ Kalem', 'Serbest çizim', () => aracSec('k'));
      araclar.o = dug('➜ Ok', 'Ok çiz', () => aracSec('o'));
      araclar.d = dug('◯ Daire', 'Daire çiz', () => aracSec('d'));
      araclar.c = dug('／ Çizgi', 'Düz çizgi çiz', () => aracSec('c'));
      araclar.m = dug('📏 Mesafe', 'Mesafe ölç (oyun birimi, yaklaşık)', () => aracSec('m'));
      araclar.t = dug('T Yazı', 'Sahaya yazı yaz: tıkla, yaz, Enter', () => aracSec('t'));
      const renkler = [];
      const renkSec = r => { cz.renk = r; for (const x of renkler) x.style.outline = x.dataset.r === r ? '2px solid #fff' : 'none'; };
      for (const r of CZ_RENK) { const x = document.createElement('span'); x.dataset.r = r; x.style.cssText = `width:20px;height:20px;border-radius:50%;background:${r};cursor:pointer;outline-offset:1px;border:1px solid #0008`; x.onclick = () => renkSec(r); b.appendChild(x); renkler.push(x); }
      const ol = document.createElement('span'); ol.textContent = 'Opaklık'; ol.style.cssText = 'font-size:12px;opacity:.8;margin-left:4px';
      const sl = document.createElement('input'); sl.type = 'range'; sl.min = 20; sl.max = 100; sl.step = 5; sl.value = Math.round(cz.opak * 100); sl.style.cssText = 'width:80px;margin:0 4px';
      sl.title = 'Tüm çizimlerin opaklığı';
      sl.oninput = () => { cz.opak = sl.value / 100; try { localStorage.setItem('kic-ciz-opak', sl.value); } catch (e) {} czCiz(); };
      for (const ad of ['keydown', 'keyup']) sl.addEventListener(ad, e => e.stopPropagation());
      b.append(ol, sl); try { kicSl(sl); } catch (e) {}
      dug('↶', 'Son çizimi geri al (Ctrl+Z)', () => { cz.sekiller.pop(); czCiz(); });
      dug('🗑', 'Hepsini sil', () => { czYaziBitir(false); cz.sekiller = []; cz.anlik = null; czCiz(); });
      dug('✖ Kapat', 'Çizim aracını kapat (çizimler silinir)', czKapat);
      aracSec(cz.arac); renkSec(cz.renk);
      document.body.appendChild(b);
    }
    cz.bar.style.display = 'flex';
    czYerles(); czDugmeYaz();
  }
  function czKapat() {
    czYaziBitir(false);
    cz.acik = false; cz.anlik = null; cz.sekiller = [];       // kapatınca çizimler de silinir
    if (cz.bar) cz.bar.style.display = 'none';
    if (cz.cv) { czCiz(); cz.cv.style.pointerEvents = 'none'; cz.cv.style.display = 'none'; }
    czDugmeYaz();
  }
  // Replay'den çıkınca (Leave) çizim katmanı, araç çubuğu ve gol okları 0,6 sn'lik turu beklemeden hemen kalkar
  function czTemizle() {
    if (!cz.cv && !cz.bar) return;
    czYaziBitir(false); cz.sekiller = []; cz.anlik = null; cz.acik = false;
    if (cz.cv) cz.cv.remove(); if (cz.bar) cz.bar.remove(); cz.cv = cz.bar = cz.btn = null;
  }
  function replayCikis() { try { czTemizle(); } catch (e) {} try { if (golKap) golKap.style.display = 'none'; golBalonGizle(); } catch (e) {} }
  function czDugmeYaz() { if (cz.btn) { cz.btn.textContent = '✏️ Çiz'; cz.btn.style.outline = cz.acik ? '2px solid #fff' : ''; } }
  const czDongu = () => {
    try {
      const ctrl = $('.replay-controls-view');
      if (!ctrl) {                                   // replay bitti: her şeyi temizle
        czTemizle();
        return;
      }
      const yer = $('[data-hook="leave"]', ctrl); if (!yer) return;
      if (!cz.btn || !cz.btn.isConnected) {
        const b = cz.btn = document.createElement('button'); b.id = 'kic-ciz-btn'; b.title = 'Sahaya çizim yap';
        b.onclick = () => (cz.acik ? czKapat() : czAc());
        const stats = [...ctrl.querySelectorAll('button')].find(x => /stats/i.test(x.textContent));
        (stats || yer).before(b); czDugmeYaz();
      }
      if (cz.cv && cz.cv.style.display !== 'none') czYerles();
    } catch (e) { hataYaz('replayciz', e); }
  };
  setInterval(czDongu, 600);
  new MutationObserver(() => {                       // çubuk ekrana girdiği anda düğme de eklenir (sonradan belirmesin)
    if (!$('.replay-controls-view')) { if (cz.cv || cz.bar || (golKap && golKap.style.display !== 'none')) replayCikis(); return; }   // replay kalktığı anda her şey temizlenir
    if (!cz.btn || !cz.btn.isConnected) czDongu();
  }).observe(document, { childList: true, subtree: true });
  window.addEventListener('resize', () => { try { czYerles(); } catch (e) {} });

  // ---------- Replay kısayolları: Boşluk oynat/durdur, A / ← 5 sn geri, D / → 5 sn ileri, W / ↑ hızlandır, S / ↓ yavaşlat ----------
  document.addEventListener('keydown', e => {
    try {
      if (e.ctrlKey || e.altKey || e.metaKey || !$('.replay-controls-view')) return;
      const t = e.target, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (e.code === 'Space') {
        const oyn = $('.replay-controls-view [data-hook="play"]'); if (!oyn) return;
        e.preventDefault(); e.stopPropagation(); if (e.repeat) return;
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        oyn.click(); return;
      }
      if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyS' || e.code === 'ArrowDown') {
        const hb = $('.replay-controls-view [data-hook="' + ((e.code === 'KeyW' || e.code === 'ArrowUp') ? 'spdup' : 'spddn') + '"]'); if (!hb) return;
        e.preventDefault(); e.stopPropagation(); if (e.repeat) return;
        hb.click(); return;
      }
      const yon = (e.code === 'KeyA' || e.code === 'ArrowLeft') ? -1 : (e.code === 'KeyD' || e.code === 'ArrowRight') ? 1 : 0;
      if (!yon) return;
      const r = window.__kicRp && window.__kicRp.r;
      if (!r || typeof r.Qr !== 'function' || !(r.Bf > 0)) return;
      e.preventDefault(); e.stopPropagation();
      const toplam = r.Bf * r.uh;
      r.Qr(Math.max(1, Math.min(toplam, r.Ub + yon * 5000)));        // süre ms cinsinden: 5000 = 5 sn
    } catch (er) { hataYaz('replaykisa', er); }
  }, true);
  document.addEventListener('keydown', e => {
    if (cz.acik && e.ctrlKey && !e.shiftKey && e.code === 'KeyZ') { e.preventDefault(); e.stopPropagation(); cz.sekiller.pop(); czCiz(); }
  }, true);

  // Ctrl+F: oda listesinde oda aramayı, harita seçme penceresinde harita aramayı açar
  window.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.code !== 'KeyF') return;
    let inp = document.querySelector('.pick-stadium-view input[placeholder="Harita ara..."]');
    if (!inp) {
      const ab = [...document.querySelectorAll('button')].find(x => x.textContent.startsWith('Oda Arama') && x.getClientRects().length);
      if (!ab) return;
      if (ab.textContent.includes('❌')) ab.click();            // arama kapalıysa aç
      inp = ab.parentElement.querySelector('input');
    }
    if (!inp) return;
    e.preventDefault(); e.stopImmediatePropagation();          // tek başına F (favori ekle) çalışmasın
    inp.focus(); inp.select();
  }, true);

  // ---------- Harita seçme penceresinde arama ----------
  function haritaAraKur() {
    try {
      const d = $('.pick-stadium-view');
      if (!d || d.dataset.kicAra) return;
      const liste = d.querySelector('[data-hook="list"]'), baslik = d.querySelector('h1'); if (!liste || !baslik) return;
      d.dataset.kicAra = 1;
      const inp = document.createElement('input'); inp.type = 'text'; inp.placeholder = 'Harita ara...'; inp.spellcheck = false; inp.autocomplete = 'off';
      inp.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin:0 0 8px;background:rgba(0,0,0,.35);color:#fff;border:1px solid #fff3;border-radius:4px;padding:6px 8px;font:14px "Open Sans",Arial,sans-serif';
      const say = document.createElement('div'); say.style.cssText = 'font-size:12px;opacity:.7;margin:-4px 2px 6px;min-height:14px';
      const suz = () => {
        const q = katla(inp.value.trim()); let n = 0, t = 0;
        for (const e of liste.querySelectorAll('.elem')) { t++; const g = !q || katla(e.textContent).includes(q); e.style.display = g ? '' : 'none'; if (g) n++; }
        say.textContent = q ? n + ' / ' + t + ' harita' : '';
      };
      for (const ad of ['keydown', 'keyup', 'keypress']) inp.addEventListener(ad, e => e.stopPropagation());
      inp.addEventListener('input', suz);
      new MutationObserver(() => { if (inp.value) suz(); }).observe(liste, { childList: true });
      baslik.after(inp, say); inp.focus(); setTimeout(() => inp.focus(), 50);
    } catch (e) { hataYaz('harita-ara', e); }
  }
  // Pencere ekrana eklendiği anda (çizilmeden önce) arama kutusu da eklenir; tarama / sayaç yok.
  // Pencere parça parça kurulsa bile kutu hazır olduğu ilk değişiklikte eklenir.
  try {
    new MutationObserver(() => { try { if (document.querySelector('.pick-stadium-view:not([data-kic-ara])')) haritaAraKur(); } catch (e) {} }).observe(document, { childList: true, subtree: true });
  } catch (e) { hataYaz('harita-ara-izle', e); }
  haritaAraKur();

  // ---------- Oto store: harita yüklenince (ve odaya girince) /store ile haritayı kendi listene kaydeder ----------
  // /store komutu Haxball'un kendi komutudur, yalnızca sende çalışır, odaya mesaj gitmez
  let otoStoreB = ls('kic-otostore', '0') === '1';                        // ayar değişince ayar satırı günceller (her seferinde localStorage okunmaz)
  const otoStoreAcik = () => otoStoreB;
  const STORE_MESAJ = /^(Stadium stored|Can't store default stadium\.?|Couldn't store stadium)$/;
  let storeGizle = 0, storeOda = null; let storeGorulen; try { storeGorulen = new Set(JSON.parse(localStorage.getItem('kic-storeh') || '[]')); } catch (e) { storeGorulen = new Set(); }
  let storeSon = 0, storeOdaSon = 0;
  function storeGonder() {
    if (!otoStoreAcik()) return;
    if (Date.now() - storeSon < 8000) return;      // arka arkaya tekrar gönderme
    storeSon = Date.now();
    storeGizle = Date.now() + 3000;
    sohbeteYaz('/store');
  }
  // Tek bir sohbet satırı: harita yüklendi satırıysa /store gönderilir, /store'un cevabı (kısa süre içinde) gizlenir
  function storeSatir(p, t) {
    if (storeGizle > Date.now() && STORE_MESAJ.test(t)) { p.style.display = 'none'; return; }
    const m = /^Stadium "(.*)" \(([0-9a-f]+)\) loaded/i.exec(t);
    if (m && !storeGorulen.has(m[2])) { storeGorulen.add(m[2]); try { localStorage.setItem('kic-storeh', JSON.stringify([...storeGorulen].slice(-500))); } catch (e) {} setTimeout(storeGonder, 600); }
  }
  // Sohbete yeni satır eklenince çalışır (tarama / sayaç yok); yazısı henüz boş olan satır yazısı gelince işlenir
  const storeIzle = new MutationObserver(() => {
    try {
      if (!otoStoreAcik() || !storeOda) return;
      for (const p of storeOda.querySelectorAll('p:not([data-kic-st])')) { const t = p.textContent.trim(); if (!t) continue; p.dataset.kicSt = 1; storeSatir(p, t); }
    } catch (e) { hataYaz('otostore', e); }
  });
  function storeBagla(log) {
    storeIzle.disconnect(); storeOda = log;
    if (!log) return;
    let sonH = null;
    for (const p of log.querySelectorAll('p')) { p.dataset.kicSt = 1; const mm = /^Stadium "(.*)" \(([0-9a-f]+)\) loaded/i.exec(p.textContent.trim()); if (mm) sonH = mm[2]; }
    // sohbet kutusu yeniden kurulunca (oyuna girip çıkma vb.) aynı harita tekrar kaydedilmesin: 3 dk içinde ya da son harita zaten kayıtlıysa atla
    if (Date.now() - storeOdaSon > 180000 && !(sonH && storeGorulen.has(sonH))) { storeOdaSon = Date.now(); setTimeout(storeGonder, 3000); }      // yeni oda: bir kez dene
    storeIzle.observe(log, { childList: true, subtree: true, characterData: true });
  }
  function storeKontrol() {             // oda sohbeti ekrana gelince ya da gidince
    if (!otoStoreAcik()) { if (storeOda) { storeIzle.disconnect(); storeOda = null; } return; }
    if (storeOda && storeOda.isConnected) return;
    const log = $('.chatbox-view [data-hook="log"]') || $('[data-hook="log"]');
    if (log !== storeOda) storeBagla(log);
  }
  new MutationObserver(() => { try { storeKontrol(); } catch (e) { hataYaz('otostore', e); } }).observe(document, { childList: true, subtree: true });
  window.__kicStoreAyar = v => { otoStoreB = v; storeKontrol(); };
  try { storeKontrol(); } catch (e) {}

  // ---------- Favori odalar ----------
  // Create Room'un altında "Favori ekle" ve "Favori odalar" butonları; Favori odalar'a basınca listede sadece favoriler kalır
  let favler = [], favGoster = false;
  try { favler = JSON.parse(localStorage.getItem('hx-fav') || '[]'); } catch (e) {}
  const favKaydet = () => { try { localStorage.setItem('hx-fav', JSON.stringify(favler)); } catch (e) {} };
  let favEkleBtn = null, favListeBtn = null;
  function favButonlari() {
    const cr = $('.roomlist-view [data-hook="create"]') || $$('.roomlist-view button').find(b => /^create room$/i.test(b.textContent.trim()));
    if (!cr) return;
    if (favEkleBtn && favEkleBtn.isConnected && favEkleBtn.parentElement === cr.parentElement && favListeBtn && favListeBtn.parentElement === cr.parentElement) return;
    for (const b of [favEkleBtn, favListeBtn]) if (b) b.remove();       // yanlış yerde / kopmuş kaldıysa yeniden kur
    const yap = () => { const b = cr.cloneNode(false); b.removeAttribute('data-hook'); b.style.marginTop = '8px'; Object.assign(b.style, { width: '0', minWidth: '100%', boxSizing: 'border-box', paddingLeft: '4px', paddingRight: '4px', whiteSpace: 'nowrap', overflow: 'hidden' }); return b; };   // sütunun genişliğini oyunun butonları belirler: yazı değişince liste oynamaz
    favEkleBtn = yap(); favListeBtn = yap();
    favEkleBtn.onclick = () => {
      if (!sonTiklanan) { favEkleBtn.textContent = 'Önce odaya tıkla'; return; }
      favler = favler.includes(sonTiklanan) ? favler.filter(f => f !== sonTiklanan) : favler.concat(sonTiklanan);
      favKaydet(); favFiltre();
    };
    // Aşağı kaydırılmış listede "Favori odalar"a basınca favoriler görünür alanın dışında kalmasın: listeyi başa al
    const basaAl = () => {
      const g = satirlar().find(t => t.style.display !== 'none');
      for (let e = g || satirlar()[0]; e; e = e.parentElement) if (e.scrollTop > 0) e.scrollTop = 0;
      if (g) g.scrollIntoView({ block: 'nearest' });
    };
    favListeBtn.onclick = () => { favGoster = !favGoster; favFiltre(); if (favGoster) { basaAl(); setTimeout(basaAl, 60); setTimeout(basaAl, 250); } };
    cr.after(favEkleBtn, favListeBtn);
  }
  function favFiltre() {
    favButonlari();
    for (const tr of satirlar()) {
      const f = favler.includes(odaAdi(tr));
      const gizle = favGoster && !f;
      if (tr.style.display !== (gizle ? 'none' : '')) tr.style.display = gizle ? 'none' : '';
    }
    if (odaSuz.aktif) odaSuzUygula();      // favori filtresi satırları açar; arama süzmesi üstüne tekrar uygulanır
    if (favEkleBtn && favEkleBtn.isConnected) {
      const T = window.__kicT || (x => x);
      const t1 = T(sonTiklanan && favler.includes(sonTiklanan) ? '★ Favori çıkar' : '★ Favori ekle') + ' (F)';
      const t2 = T(favGoster ? 'Tüm odalar' : `Favori odalar (${favler.length})`);
      const onceki = T('Önce odaya tıkla');
      if (favEkleBtn.textContent !== t1 && favEkleBtn.textContent !== onceki) favEkleBtn.textContent = t1;
      else if (favEkleBtn.textContent === onceki && sonTiklanan) favEkleBtn.textContent = t1;
      if (favListeBtn.textContent !== t2) favListeBtn.textContent = t2;
    }
  }
  // Odaya tıklayıp F: favoriye ekle / çıkar (yazı kutusuna yazarken çalışmaz)
  document.addEventListener('keydown', e => {
    if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if (e.target && e.target.closest && e.target.closest('input, textarea, select')) return;
    if (!listeAcik() || !favEkleBtn || !favEkleBtn.isConnected) return;
    e.preventDefault(); favEkleBtn.click();
  });
  new MutationObserver(() => { try { if (listeAcik()) favFiltre(); } catch (e) { hataYaz('favori', e); } }).observe(document, { childList: true, subtree: true });
  document.addEventListener('click', () => setTimeout(() => { try { favFiltre(); } catch (e) {} }, 0), true);
  setInterval(() => { try { if (listeAcik()) favFiltre(); } catch (e) { hataYaz('favori', e); } }, 500);
})();
