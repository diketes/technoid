/* Technoid – nowa strona główna.
   1) render…()  – wpisuje treść z js/dane.js (sklep) i js/tresci.js (FAQ); działa nawet bez GSAP,
   2) ruch()     – animacje: Lenis + GSAP (ScrollTrigger, SplitText, Flip, ScrambleText, DrawSVG).
   Łuk produktów, taśmociąg, paski i strumień w FAQ liczą się własną pętlą klatek (bez GSAP),
   więc kręcą się także wtedy, gdy biblioteka się nie wczyta. */
(() => {
  'use strict';

  const D = window.TECHNOID || {};
  const T = window.TECHNOID_TRESCI || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const mq = q => window.matchMedia(q);
  const RM = mq('(prefers-reduced-motion: reduce)').matches;
  const FINE = mq('(hover: hover) and (pointer: fine)').matches;
  const mobile = () => mq('(max-width: 920px)').matches;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const PRODUKTY = D.produkty || {};
  const P = id => PRODUKTY[String(id)] || null;
  const IDS = (D.kolejnosc || Object.keys(PRODUKTY)).map(String).filter(P);
  const SKLEP = D.sklep || 'https://technoid.pl';
  const PROG = (D.dostawa && D.dostawa.prog) || 99;
  const plural = (n, f) => { n = Math.abs(n); if (n === 1) return f[0]; const d = n % 10, s = n % 100; return (d >= 2 && d <= 4 && (s < 12 || s > 14)) ? f[1] : f[2]; };
  const OPINII = ['opinia', 'opinie', 'opinii'];
  const PRODUKTOW = ['produkt', 'produkty', 'produktów'];
  const norm = s => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const zl = n => n.toFixed(2).replace('.', ',') + ' zł';
  const setText = (sel, txt) => $$(sel).forEach(el => { el.textContent = txt; });
  const zdj = (p, i = 0) => (p && p.zdjecia && p.zdjecia[i]) || '';
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
  const G = () => window.gsap;

  /* ------------------------------------------------------------ wspólna pętla klatek */
  const klatki = new Set();
  const naKlatke = fn => { klatki.add(fn); return () => klatki.delete(fn); };
  let tPoprz = performance.now();
  const petla = t => {
    const dt = Math.min(64, t - tPoprz); tPoprz = t;
    klatki.forEach(fn => { try { fn(t / 1000, dt); } catch (e) { klatki.delete(fn); console.error(e); } });
    requestAnimationFrame(petla);
  };
  requestAnimationFrame(petla);
  const widocznosc = (el, cb, margin = '120px') => {
    if (!el || !('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(es => es.forEach(e => cb(e.isIntersecting)), { rootMargin: margin }).observe(el);
  };

  /* ------------------------------------------------------------ fragmenty HTML */
  function ocenaHtml(p, ocena, opinie) {
    const o = opinie != null ? +opinie : (p && p.opinie) || 0;
    const r = ocena != null ? ocena : (p && p.ocena) || 0;
    if (!o) return '';
    return `<span class="st" aria-hidden="true">★★★★★</span> ${esc(Number(String(r).replace(',', '.')).toFixed(1).replace('.', ','))} · ${o} ${plural(o, OPINII)}`;
  }
  const cenaHtml = p => `<b>${esc(p.cena)}</b>${p.cenaRegularna ? `<s>${esc(p.cenaRegularna)}</s>` : ''}${p.rabat ? `<em>−${p.rabat}%</em>` : ''}`;
  const najnizsza = p => (p && p.najnizsza) ? `Najniższa cena z 30 dni przed obniżką: ${p.najnizsza}` : '';
  const IK_STRZALKA = '<svg class="btn__ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>';

  function kartaHtml(p, o = {}) {
    if (!p) return '';
    const tag = o.tag ? `<span class="flag${/now/i.test(o.tag) ? ' flag--new' : ''}">${esc(o.tag)}</span>`
      : (p.nowosc ? '<span class="flag flag--new">Nowość</span>' : '');
    const rab = p.rabat ? `<span class="flag flag--disc">−${p.rabat}%</span>` : '';
    const z2 = zdj(p, 1);
    const nazwa = o.nazwa || p.nazwa;
    return `<article class="card" data-id="${esc(p.id)}" data-kat="${esc(p.kategoriaId)}">
  <div class="card__media" data-qv-open="${esc(p.id)}" role="button" tabindex="0" aria-label="Szybki podgląd: ${esc(p.krotka)}">
    <img class="card__img" src="${esc(zdj(p))}" alt="${esc(nazwa)}" loading="lazy" decoding="async">
    ${z2 ? `<img class="card__img2" src="${esc(z2)}" alt="" loading="lazy" decoding="async">` : ''}
    <i class="card__shine" aria-hidden="true"></i>
    <div class="card__flags">${rab}${tag}</div>
    <span class="card__qv" aria-hidden="true">Szybki podgląd</span>
  </div>
  <div class="card__body">
    <div class="card__cat">${esc(p.kategoria)}</div>
    <h3 class="card__name">${esc(nazwa)}</h3>
    ${p.opinie ? `<div class="card__rate">${ocenaHtml(p)}</div>` : ''}
    ${o.warianty || ''}
    <div class="price card__price">${cenaHtml(p)}</div>
    ${p.najnizsza ? `<div class="card__low">${esc(najnizsza(p))}</div>` : ''}
    <div class="card__foot"><a class="btn btn--ink btn--sm" href="${esc(p.link)}" target="_blank" rel="noopener" data-card-link><span class="btn__t" data-t="Do sklepu">Do sklepu</span>${IK_STRZALKA}</a></div>
  </div>
</article>`;
  }

  /* ------------------------------------------------------------ termin świąteczny */
  function terminSwiat() {
    const s = D.swieta;
    const m = s && /(\d{1,2})\.(\d{1,2})[^\d]+(\d{1,2}):(\d{2})/.exec(s.tytul || '');
    if (!m) return null;
    const teraz = new Date();
    return new Date(teraz.getFullYear(), +m[2] - 1, +m[1], +m[3], +m[4], 0);
  }
  const poTerminieSwiat = () => { const t = terminSwiat(); return !!t && Date.now() > t.getTime(); };
  const napisy = () => (D.napisy || []).filter(t => !(/wigili/i.test(t) && poTerminieSwiat()));

  /* ------------------------------------------------------------ wybór produktów do łuku */
  const NIE_W_LUKU = new Set(['112', '113', '170', '171', '182', '95']);
  const PREFEROWANE = () => [D.ofertaTygodnia && D.ofertaTygodnia.id, D.produktTygodnia && D.produktTygodnia.id,
    ...(D.listy || []).flatMap(l => l.produkty || []), ...IDS].filter(Boolean).map(String);
  function idsZWycinanka(max, pomin = NIE_W_LUKU) {
    const out = [], pliki = new Set();
    for (const id of PREFEROWANE()) {
      const p = P(id);
      if (!p || !p.wyciete || pliki.has(p.wyciete) || pomin.has(id)) continue;
      pliki.add(p.wyciete); out.push(id);
      if (out.length >= max) break;
    }
    return out;
  }

  /* ============================================================ RENDER */
  function renderTop() {
    const k = D.kontakt || {};
    const c = $('[data-topbar-claims]');
    if (c && D.pasekGorny && D.pasekGorny.length) c.innerHTML = D.pasekGorny.map(t => `<span class="c">${esc(t)}</span>`).join('');
    setText('[data-hours]', D.godziny || '');
    if (k.telefon) setText('[data-tel]', k.telefon);
    if (k.tel) $$('[data-tel-link]').forEach(a => { a.href = 'tel:' + k.tel; });
    if (k.email) { setText('[data-mail]', k.email); $$('[data-mail-link]').forEach(a => { a.href = 'mailto:' + k.email; }); }
    $$('[data-sklep]').forEach(a => { a.href = SKLEP + '/'; });
  }

  function renderHero() {
    setText('[data-hero-lead]', D.opisFirmy || '');
  }

  function renderOffer() {
    const sec = $('[data-offer]');
    const o = D.ofertaTygodnia;
    const p = o && P(o.id);
    if (!sec || !o || !p) { if (sec) sec.hidden = true; return; }
    setText('[data-offer-kicker]', cap(o.nadtytul) || 'Oferta tygodnia');
    $('[data-offer-title]').textContent = o.tytul || p.krotka;
    setText('[data-offer-lead]', o.opis || p.haslo || '');
    const r = $('[data-offer-rate]');
    r.innerHTML = ocenaHtml(p, o.ocena, o.opinie); r.href = p.link;
    const pkt = (p.punkty || []).filter(x => !/gwarancj/i.test(x)).slice(0, 4);
    $('[data-offer-pts]').innerHTML = pkt.map(x => `<li>${esc(x)}</li>`).join('');
    $('[data-offer-price]').textContent = p.cena || o.cena;
    $('[data-offer-old]').textContent = p.cenaRegularna || o.cenaRegularna || '';
    $('[data-offer-disc]').textContent = p.rabat ? `−${p.rabat}%` : '';
    $('[data-offer-low]').textContent = najnizsza(p);
    $('[data-offer-link]').href = p.link;
    $('[data-offer-open]').dataset.qvOpen = p.id;
    const img = $('[data-offer-img]');
    img.src = p.wyciete || o.zdjecie || zdj(p); img.alt = p.krotka;
    if (!p.wyciete) img.classList.add('is-box');
    const ost = (p.krotka || '').split(/\s+/).pop();
    $('[data-offer-ghost]').textContent = /\d/.test(ost) ? ost : 'TECHNOID';
    if (o.etykietaLicznika) setText('[data-offer-cdlabel]', cap(o.etykietaLicznika));
    licznik($('[data-offer-cd]'), o.koniec ? o.koniec * 1000 : 0, el => { el.hidden = true; });
  }

  function licznikKategorii() {
    const n = {};
    IDS.forEach(id => { const k = P(id).kategoriaId; n[k] = (n[k] || 0) + 1; });
    return n;
  }
  function kategorieObecne() {
    const n = licznikKategorii();
    const z = [];
    (D.kategorie || []).forEach(k => { if (n[k.id] && !z.some(x => x.id === k.id)) z.push({ id: k.id, nazwa: k.nazwa, n: n[k.id] }); });
    IDS.forEach(id => { const p = P(id); if (!z.some(x => x.id === p.kategoriaId)) z.push({ id: p.kategoriaId, nazwa: p.kategoria, n: n[p.kategoriaId] }); });
    return z;
  }

  function renderCats() {
    const n = licznikKategorii();
    const kats = D.kategorieWyroznione || [];
    if (D.kategorieTytul) setText('[data-cats-title]', D.kategorieTytul);
    $('[data-bento]').innerHTML = kats.map(k => {
      const zw = PREFEROWANE().map(P).find(p => p && p.kategoriaId === k.id && p.wyciete && !NIE_W_LUKU.has(p.id));
      const obraz = zw ? zw.wyciete : k.zdjecie;
      const ile = n[k.id] || 0;
      return `<a class="tile${k.ciemna ? ' tile--dark' : ''}" href="#sklep" data-filter-link="${esc(k.id)}">
  <div><div class="tile__name${k.nazwa.length > 12 ? ' tile__name--dl' : ''}">${esc(k.nazwa)}</div><div class="tile__sub">${esc(k.opis)}</div></div>
  ${obraz ? `<img class="tile__img" src="${esc(obraz)}" alt="" loading="lazy" decoding="async">` : ''}
  <div class="tile__foot"><span class="tile__count">${ile} ${plural(ile, PRODUKTOW)}</span><span class="tile__arrow" aria-hidden="true">→</span></div>
</a>`;
    }).join('');
    const wyr = new Set(kats.map(k => k.id));
    $('[data-cat-chips]').innerHTML = kategorieObecne().filter(k => !wyr.has(k.id))
      .map(k => `<a class="chip" href="#sklep" data-filter-link="${esc(k.id)}">${esc(k.nazwa)} <small>${k.n}</small></a>`).join('');
  }

  function renderBest() {
    const l = (D.listy || []).find(x => x.klucz === 'bestsellery') || (D.listy || [])[0];
    if (!l) { $('#bestsellery').hidden = true; return; }
    if (l.tytul) setText('[data-best-title]', l.tytul);
    $('[data-best-track]').innerHTML = l.produkty.map(P).filter(Boolean)
      .map((p, i) => `<div class="rail__slot"><span class="rail__rank" aria-hidden="true">${i + 1}</span>${kartaHtml(p, { tag: l.etykieta || 'Bestseller' })}</div>`).join('');
  }

  function renderDrone() {
    const sec = $('[data-drone]');
    const d = D.produktTygodnia;
    const p = d && P(d.id);
    if (!sec || !d || !p) { if (sec) sec.hidden = true; return; }
    $('[data-drone-title]').textContent = d.tytul || p.krotka;
    setText('[data-drone-lead]', d.opis || p.wstep || '');
    setText('[data-drone-bgword]', d.rabat ? `${d.rabat} ${d.rabatOpis || ''}`.trim() : 'TECHNOID');
    const kroki = d.kroki || [];
    $('[data-drone-list]').innerHTML = kroki.map((k, i) => {
      const liczba = /^\d+$/.test(k.wartosc) ? k.wartosc : '';
      return `<article class="dstep" data-step="${i}">
  <div class="dstep__num"><span${liczba ? ` data-count-to="${liczba}"` : ''}>${esc(k.wartosc)}</span>${k.jednostka ? `<small>${esc(k.jednostka)}</small>` : ''}</div>
  <div class="dstep__lab">${esc(k.etykieta)}</div>
  ${k.tekst ? `<p>${esc(k.tekst)}</p>` : ''}
</article>`;
    }).join('');
    $('[data-drone-dots]').innerHTML = kroki.map((k, i) => `<li><button class="ddot" type="button" data-dot="${i}"><span>${esc(k.etykieta)}</span><i></i></button></li>`).join('');
    $('[data-drone-price]').textContent = p.cena || d.cena;
    $('[data-drone-old]').textContent = p.cenaRegularna || d.cenaRegularna || '';
    $('[data-drone-disc]').textContent = p.rabat ? `−${p.rabat}%` : '';
    $('[data-drone-low]').textContent = najnizsza(p);
    $('[data-drone-link]').href = p.link;
    $('[data-drone-open]').dataset.qvOpen = p.id;
    const img = $('[data-drone-img]');
    img.src = p.wyciete || d.zdjecie || zdj(p); img.alt = p.krotka;
    if (!p.wyciete) img.classList.add('is-box');
  }

  const IKONY = [
    '<path d="M24 5 8 11v11c0 10 7 17 16 21 9-4 16-11 16-21V11z"/><path d="m17 24 5 5 9-10"/>',
    '<path d="M14 18h18a8 8 0 0 1 0 16H18"/><path d="m20 11-7 7 7 7"/>',
    '<path d="M4 12h24v20H4zM28 19h8l6 6v7H28z"/><circle cx="12" cy="35" r="4"/><circle cx="34" cy="35" r="4"/>',
    '<path d="M10 16h28l-2 24H12z"/><path d="M18 16v-3a6 6 0 0 1 12 0v3"/>'
  ];
  function renderPerks() {
    const z = D.zalety || [];
    $('[data-perks]').innerHTML = z.map((x, i) => `<div class="perk${x.ciemna ? ' perk--y' : ''}" data-r style="--d:${(i * 0.08).toFixed(2)}s">
  <svg class="perk__ic" viewBox="0 0 48 48" aria-hidden="true">${IKONY[i % IKONY.length]}</svg>
  <div class="perk__big${x.duzy.length > 10 ? ' perk__big--dl' : ''}" data-num>${esc(x.duzy).replace(/^(od \d{4})\s+/, '$1<br>')}</div>
  <div class="perk__t">${esc(x.tytul)}</div>
  <p class="perk__p">${esc(x.tekst)}</p>
</div>`).join('');
    const fly = $('[data-big-fly]');
    const zrodlo = P('97') && P('97').wyciete ? P('97') : P(idsZWycinanka(1)[0]);
    if (fly && zrodlo) fly.src = zrodlo.wyciete;
  }

  function renderBelt() {
    const l = (D.listy || []).find(x => x.klucz !== 'bestsellery' && /now|śwież|swiez/i.test(`${x.etykieta} ${x.tytul}`)) || (D.listy || [])[1];
    if (!l) { $('#nowosci').hidden = true; return; }
    if (l.tytul) setText('[data-new-title]', l.tytul);
    if (l.link) $('[data-new-link]').href = l.link;
    const ps = l.produkty.map(P).filter(Boolean);
    const zestaw = ps.map(p => `<button class="bitem" type="button" data-qv-open="${esc(p.id)}" aria-label="${esc(p.krotka)} – ${esc(p.cena)}">
  <span class="bitem__box"><img class="bitem__img${p.wyciete ? '' : ' bitem__img--box'}" src="${esc(p.wyciete || zdj(p))}" alt="" loading="lazy" decoding="async"><span class="bitem__tag">${esc(l.etykieta || 'Nowość')}</span><i class="bitem__sh"></i></span>
  <span class="bitem__label">${esc(p.krotka)}<b>${esc(p.cena)}</b></span>
</button>`).join('');
    $('[data-belt-items]').innerHTML = zestaw + zestaw;
  }

  /* ---------- cały sklep: fotele w kolorach jako jedna karta z próbkami */
  const KOLORY = { 'biało': '#f4f4f0', 'biały': '#f4f4f0', 'czarny': '#151515', 'czerwono': '#c40000', 'niebiesko': '#1f5fd6', 'szaro': '#8b8b8b', 'różowy': '#f4a6c8' };
  const GRUPUJ = new Set(['65']);
  function kolorWariantu(p) {
    const m = /Technoid\s+([a-ząćęłńóśźż]+(?:-[a-ząćęłńóśźż]+)?),/i.exec(p.nazwa);
    return m ? m[1].toLowerCase() : '';
  }
  function probka(kolor) {
    const cz = kolor.split('-').map(c => KOLORY[c] || KOLORY[c.replace(/o$/, 'y')] || '#999');
    return cz.length > 1 ? `linear-gradient(135deg, ${cz[0]} 50%, ${cz[1]} 50%)` : cz[0];
  }
  function kartySklepu() {
    const grupy = {}, out = [];
    IDS.forEach(id => {
      const p = P(id);
      if (GRUPUJ.has(p.kategoriaId)) {
        if (!grupy[p.kategoriaId]) { grupy[p.kategoriaId] = []; out.push({ grupa: p.kategoriaId }); }
        grupy[p.kategoriaId].push(p);
      } else out.push({ p });
    });
    return out.map((x, i) => {
      if (x.p) return { p: x.p, warianty: [x.p], i };
      const w = grupy[x.grupa];
      return { p: w[0], warianty: w, i };
    });
  }
  const SKLEP_STAN = { kat: 'all', q: '', sort: 'pop' };
  let kartyS = [];
  function renderShop() {
    kartyS = kartySklepu();
    const grid = $('[data-shop-grid]');
    grid.innerHTML = kartyS.map(k => {
      if (k.warianty.length < 2) return kartaHtml(k.p);
      const kol = kolorWariantu(k.p);
      const nazwa = k.p.nazwa.replace(' ' + kol, '').replace(/\s+,/, ',');
      const sw = `<div class="card__sw" role="group" aria-label="Kolor">${k.warianty.map((w, j) => {
        const c = kolorWariantu(w);
        return `<button type="button" class="${j === 0 ? 'is-on' : ''}" data-wariant="${esc(w.id)}" style="background:${probka(c)}" title="${esc(c)}" aria-label="Kolor: ${esc(c)}"></button>`;
      }).join('')}<span class="card__swl" data-wariant-nazwa>${esc(kol)}</span></div>`;
      return kartaHtml(k.p, { nazwa, warianty: sw });
    }).join('');
    kartyS.forEach((k, i) => {
      k.el = grid.children[i];
      k.szukaj = norm(k.warianty.map(w => `${w.nazwa} ${w.krotka} ${w.kategoria} ${(w.atrybuty || []).map(a => a.wartosc).join(' ')}`).join(' '));
    });
    const chips = $('[data-shop-chips]');
    chips.innerHTML = `<button type="button" class="chip is-on" data-kat="all">Wszystko <small>${IDS.length}</small></button>` +
      kategorieObecne().map(k => `<button type="button" class="chip" data-kat="${esc(k.id)}">${esc(k.nazwa)} <small>${k.n}</small></button>`).join('');
    setText('[data-shop-count]', String(IDS.length));
    setText('[data-shop-count-word]', plural(IDS.length, PRODUKTOW));
  }

  function renderXmas() {
    const sec = $('[data-xmas]');
    const s = D.swieta;
    const t = terminSwiat();
    if (!sec || !s || !t || poTerminieSwiat()) { if (sec) sec.hidden = true; return; }
    setText('[data-xmas-kicker]', s.nadtytul || '');
    $('[data-xmas-title]').textContent = s.tytul;
    const cta = (s.cta || 'Wybierz prezent').replace(/[→›>]+\s*$/, '').trim();
    const c = $('[data-xmas-cta]'); c.textContent = cta; c.dataset.t = cta;
    if (s.zdjecie) { const im = $('[data-xmas-img]'); im.src = s.zdjecie; im.alt = s.tytul; }
    licznik($('[data-xmas-cd]'), t.getTime(), () => { sec.hidden = true; });
  }

  function renderShip() {
    const d = D.dostawa || {};
    if (d.tytul) setText('[data-ship-title]', d.tytul);
    setText('[data-ship-text]', d.tekst || '');
    setText('[data-ship-max]', `${PROG} zł`);
  }

  function renderFaq() {
    const lista = T.faq || [];
    $('[data-faq]').innerHTML = lista.map((x, i) => `<details class="qa" data-r style="--d:${(i * 0.04).toFixed(2)}s">
  <summary>${esc(x.q)}<span class="qa__i" aria-hidden="true"></span></summary>
  <div class="qa__a">${x.a.map(t => `<p>${esc(t)}</p>`).join('')}${x.zrodlo ? `<p class="qa__src">Więcej: <a href="${esc(x.zrodlo.link)}" target="_blank" rel="noopener">${esc(x.zrodlo.tekst)}</a></p>` : ''}</div>
</details>`).join('');
  }

  function renderHelp() {
    const h = D.pomoc || {};
    $('[data-help-title]').textContent = h.tytul || 'Nie wiesz, który model wybrać? Napisz do nas';
    setText('[data-help-text]', h.tekst || '');
  }

  function renderFooter() {
    setText('[data-ftr-about]', D.opisFirmy || '');
    $('[data-pays]').innerHTML = (D.platnosci || []).map(x => `<span class="pay">${esc(x)}</span>`).join('');
    $('[data-ftr-cols]').innerHTML = (D.stopka || []).map(k => `<div><p class="ftr__h">${esc(k.tytul)}</p><ul>${k.linki.map(l => `<li><a href="${esc(l.link)}" target="_blank" rel="noopener">${esc(l.tekst)}</a></li>`).join('')}</ul></div>`).join('');
    const f = D.firma || {};
    $('[data-ftr-firma]').textContent = [f.nazwa, f.adres, f.nip && `NIP ${f.nip}`].filter(Boolean).join(' · ');
    $('[data-ftr-src]').textContent = `Podgląd nowej strony · produkty i ceny ze sklepu technoid.pl, stan na ${D.aktualizacja || '—'}`;
    const w = $('[data-ftr-word]');
    w.innerHTML = [...w.textContent].map(ch => `<span class="ch${ch === '.' ? ' ch--dot' : ''}">${esc(ch)}</span>`).join('');
  }

  /* ------------------------------------------------------------ licznik z przewijanymi cyframi */
  function licznik(root, koniecMs, poKoncu) {
    if (!root) return;
    if (!koniecMs || koniecMs < Date.now()) { poKoncu && poKoncu(root); return; }
    const kol = '0123456789'.split('').map(d => `<span>${d}</span>`).join('');
    const pola = {};
    $$('[data-u]', root).forEach(el => {
      el.innerHTML = '';
      pola[el.dataset.u] = { el, cyfry: [] };
    });
    const ustaw = (u, wart) => {
      const f = pola[u]; if (!f) return;
      const s = String(wart).padStart(2, '0');
      while (f.cyfry.length < s.length) {
        const d = document.createElement('span'); d.className = 'dg';
        d.innerHTML = `<span class="dg__col">${kol}</span>`;
        f.el.prepend(d); f.cyfry.unshift(d.firstChild);
      }
      while (f.cyfry.length > s.length) { f.cyfry.shift().parentNode.remove(); }
      [...s].forEach((c, i) => { f.cyfry[i].style.transform = `translateY(${-(+c)}em)`; });
    };
    const tik = () => {
      let r = Math.max(0, Math.floor((koniecMs - Date.now()) / 1000));
      if (r <= 0) { clearInterval(iv); poKoncu && poKoncu(root); return; }
      ustaw('d', Math.floor(r / 86400)); r %= 86400;
      ustaw('h', Math.floor(r / 3600)); r %= 3600;
      ustaw('m', Math.floor(r / 60)); ustaw('s', r % 60);
    };
    const iv = setInterval(tik, 1000);
    tik();
  }

  /* ============================================================ INTERFEJS (bez GSAP też działa) */
  let lenis = null;
  function przewinDo(cel, off) {
    const el = typeof cel === 'string' ? $(cel) : cel;
    if (!el) return;
    const hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr')) || 64;
    const o = off != null ? off : (el.id === 'start' ? 0 : -hdr + 1);
    if (lenis) lenis.scrollTo(el, { offset: o, duration: 1.4 });
    else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + o, behavior: RM ? 'auto' : 'smooth' });
  }

  function menu() {
    const b = $('[data-burger]'), m = $('[data-mnav]');
    if (!b || !m) return;
    const ustaw = on => {
      b.setAttribute('aria-expanded', String(on)); m.hidden = !on;
      document.documentElement.classList.toggle('menu-open', on);
      if (lenis) on ? lenis.stop() : lenis.start();
      if (on && G()) G().from($$('a', m), { y: 40, opacity: 0, stagger: .05, duration: .6, ease: 'power3.out' });
    };
    b.addEventListener('click', () => ustaw(m.hidden));
    m.addEventListener('click', e => { if (e.target.closest('a')) ustaw(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) ustaw(false); });
    menu.zamknij = () => ustaw(false);
  }

  function linki() {
    document.addEventListener('click', e => {
      const f = e.target.closest('[data-filter-link]');
      if (f) sklepFiltr(f.dataset.filterLink === 'all' ? 'all' : f.dataset.filterLink, true);
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      if (id.length < 2 || !$(id)) return;
      e.preventDefault();
      przewinDo(id);
    });
  }

  /* ---------- szybki podgląd produktu */
  const QV = {};
  function podglad() {
    const el = $('[data-qv]');
    if (!el) return;
    const panel = $('.qv__panel', el);
    let poprzedni = null;
    const otworz = id => {
      const p = P(id);
      if (!p) return;
      poprzedni = document.activeElement;
      $('[data-qv-cat]', el).textContent = p.kategoria;
      $('[data-qv-title]', el).textContent = p.nazwa;
      const r = $('[data-qv-rate]', el); r.innerHTML = ocenaHtml(p); r.href = p.link;
      $('[data-qv-price]', el).textContent = p.cena;
      $('[data-qv-old]', el).textContent = p.cenaRegularna || '';
      $('[data-qv-disc]', el).textContent = p.rabat ? `−${p.rabat}%` : '';
      $('[data-qv-low]', el).textContent = najnizsza(p);
      const fakty = [];
      if (p.dostepnosc) fakty.push([/wyczerp/i.test(p.dostepnosc) ? 'is-warn' : '', `Dostępność: ${p.dostepnosc}`]);
      if (p.wysylka) fakty.push(['', p.wysylka]);
      if (p.cenaF != null) fakty.push(['', p.cenaF >= PROG ? `Darmowa dostawa (zamówienie od ${PROG} zł)` : `Do darmowej dostawy brakuje ${zl(PROG - p.cenaF)}`]);
      fakty.push(['', 'Gwarancja do 7 lat · 90 dni na zwrot']);
      $('[data-qv-facts]', el).innerHTML = fakty.map(([c, t]) => `<li class="${c}">${esc(t)}</li>`).join('');
      $('[data-qv-lead]', el).textContent = p.wstep || '';
      $('[data-qv-pts]', el).innerHTML = (p.punkty || []).slice(0, 5).map(x => `<li>${esc(x)}</li>`).join('');
      $('[data-qv-attr]', el).innerHTML = (p.atrybuty || []).filter(a => !/^(Marka|Zawiera baterie)$/i.test(a.nazwa)).slice(0, 10)
        .map(a => `<tr><td>${esc(a.nazwa)}</td><td>${esc(a.wartosc)}</td></tr>`).join('');
      $('[data-qv-link]', el).href = p.link;
      const glowne = $('[data-qv-img]', el);
      const lista = (p.zdjecia || []).slice(0, 4);
      glowne.src = lista[0] || p.wyciete || ''; glowne.alt = p.nazwa;
      $('[data-qv-thumbs]', el).innerHTML = lista.length > 1 ? lista.map((z, i) => `<button type="button" class="${i ? '' : 'is-on'}" data-qv-thumb="${esc(z)}" aria-label="Zdjęcie ${i + 1}"><img src="${esc(z)}" alt="" loading="lazy"></button>`).join('') : '';
      el.hidden = false;
      panel.scrollTop = 0;
      if (lenis) lenis.stop(); else document.documentElement.style.overflow = 'hidden';
      const g = G();
      if (g && !RM) {
        g.fromTo($('.qv__veil', el), { opacity: 0 }, { opacity: 1, duration: .4 });
        g.fromTo(panel, { y: 50, scale: .96, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .7, ease: 'power4.out' });
        g.from($$('.qv__info > *', el), { y: 18, opacity: 0, stagger: .035, duration: .55, delay: .12, ease: 'power3.out' });
      }
      $('.qv__x', el).focus({ preventScroll: true });
    };
    const zamknij = () => {
      if (el.hidden) return;
      const koniec = () => {
        el.hidden = true;
        if (lenis) lenis.start(); else document.documentElement.style.overflow = '';
        if (poprzedni && poprzedni.focus) poprzedni.focus({ preventScroll: true });
      };
      const g = G();
      if (g && !RM) {
        g.to($('.qv__veil', el), { opacity: 0, duration: .3 });
        g.to(panel, { y: 30, opacity: 0, duration: .3, ease: 'power2.in', onComplete: koniec });
      } else koniec();
    };
    document.addEventListener('click', e => {
      const o = e.target.closest('[data-qv-open]');
      if (o && !e.target.closest('a')) { e.preventDefault(); otworz(o.dataset.qvOpen); return; }
      if (e.target.closest('[data-qv-close]')) { zamknij(); return; }
      const th = e.target.closest('[data-qv-thumb]');
      if (th) {
        const im = $('[data-qv-img]', el);
        $$('[data-qv-thumb]', el).forEach(b => b.classList.toggle('is-on', b === th));
        const g = G();
        if (g && !RM) g.to(im, { opacity: 0, duration: .15, onComplete: () => { im.src = th.dataset.qvThumb; g.to(im, { opacity: 1, duration: .3 }); } });
        else im.src = th.dataset.qvThumb;
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') zamknij();
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-qv-open][role="button"]')) { e.preventDefault(); otworz(e.target.dataset.qvOpen); }
      if (e.key === 'Tab' && !el.hidden) {
        const f = $$('a[href], button:not([disabled])', el).filter(x => x.offsetParent);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    QV.otworz = otworz;
  }

  /* ---------- cały sklep: filtry, szukanie, sortowanie (z animacją Flip, jeśli jest) */
  function sklepFiltr(kat, zKategorii) {
    SKLEP_STAN.kat = kat;
    if (zKategorii) { SKLEP_STAN.q = ''; const q = $('[data-shop-q]'); if (q) q.value = ''; }
    $$('[data-shop-chips] .chip').forEach(c => c.classList.toggle('is-on', c.dataset.kat === kat));
    sklepPokaz();
  }
  function sklepPokaz() {
    const grid = $('[data-shop-grid]');
    if (!grid || !kartyS.length) return;
    const g = G(), F = window.Flip;
    const stan = (g && F && !RM) ? F.getState($$('.card', grid)) : null;
    const q = norm(SKLEP_STAN.q).trim().split(/\s+/).filter(Boolean);
    const wid = kartyS.filter(k => (SKLEP_STAN.kat === 'all' || k.warianty.some(w => w.kategoriaId === SKLEP_STAN.kat)) && q.every(s => k.szukaj.includes(s)));
    const sorty = {
      pop: (a, b) => (b.p.opinie || 0) - (a.p.opinie || 0) || a.i - b.i,
      rabat: (a, b) => (b.p.rabat || 0) - (a.p.rabat || 0) || a.i - b.i,
      tanio: (a, b) => (a.p.cenaF || 0) - (b.p.cenaF || 0),
      drogo: (a, b) => (b.p.cenaF || 0) - (a.p.cenaF || 0)
    };
    const zest = new Set(wid);
    [...wid].sort(sorty[SKLEP_STAN.sort] || sorty.pop).forEach(k => grid.appendChild(k.el));
    kartyS.forEach(k => { if (!zest.has(k)) grid.appendChild(k.el); k.el.style.display = zest.has(k) ? '' : 'none'; });
    const ile = wid.reduce((s, k) => s + (SKLEP_STAN.kat === 'all' ? k.warianty.length : k.warianty.filter(w => w.kategoriaId === SKLEP_STAN.kat).length), 0);
    setText('[data-shop-count]', ile === IDS.length ? String(ile) : `${ile} z ${IDS.length}`);
    setText('[data-shop-count-word]', plural(IDS.length, PRODUKTOW));
    $('[data-shop-empty]').hidden = wid.length > 0;
    if (stan) {
      F.from(stan, {
        duration: .65, ease: 'power3.inOut', absolute: true, stagger: .015,
        onEnter: els => g.fromTo(els, { opacity: 0, scale: .86 }, { opacity: 1, scale: 1, duration: .5, ease: 'power3.out' }),
        onLeave: els => g.to(els, { opacity: 0, scale: .86, duration: .35 }),
        onComplete: () => window.ScrollTrigger && window.ScrollTrigger.refresh()
      });
    } else if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  }
  function sklep() {
    const chips = $('[data-shop-chips]');
    if (!chips) return;
    chips.addEventListener('click', e => { const c = e.target.closest('[data-kat]'); if (c) sklepFiltr(c.dataset.kat); });
    let tq;
    $('[data-shop-q]').addEventListener('input', e => { clearTimeout(tq); tq = setTimeout(() => { SKLEP_STAN.q = e.target.value; sklepPokaz(); }, 160); });
    $('[data-shop-sort]').addEventListener('change', e => { SKLEP_STAN.sort = e.target.value; sklepPokaz(); });
    $('[data-shop-reset]').addEventListener('click', () => { const q = $('[data-shop-q]'); q.value = ''; SKLEP_STAN.q = ''; sklepFiltr('all'); });
    // próbki kolorów (fotele)
    $('[data-shop-grid]').addEventListener('click', e => {
      const b = e.target.closest('[data-wariant]');
      if (!b) return;
      const p = P(b.dataset.wariant), karta = b.closest('.card');
      if (!p || !karta) return;
      $$('[data-wariant]', karta).forEach(x => x.classList.toggle('is-on', x === b));
      const im = $('.card__img', karta), im2 = $('.card__img2', karta);
      const zmien = () => { im.src = zdj(p); if (im2) im2.src = zdj(p, 1) || zdj(p); };
      if (RM) zmien();
      else { im.style.opacity = '0'; setTimeout(() => { zmien(); im.style.opacity = ''; }, 220); }
      $('.card__media', karta).dataset.qvOpen = p.id;
      $('[data-card-link]', karta).href = p.link;
      karta.dataset.id = p.id;
      const n = $('[data-wariant-nazwa]', karta); if (n) n.textContent = kolorWariantu(p);
    });
  }

  /* ============================================================ ŁUK PRODUKTÓW (studio) */
  const LUK = {};
  function luk() {
    const hero = $('.hero'), ring = $('[data-ring]'), stage = $('[data-ring-stage]'), ped = $('.pedestal');
    if (!hero || !ring || !stage || !ped) return;
    const ids = idsZWycinanka(mobile() ? 9 : 12);
    if (ids.length < 3) { ring.hidden = true; return; }
    const items = ids.map((id, i) => {
      const p = P(id);
      const el = document.createElement('div');
      el.className = 'ring__item';
      el.dataset.i = i;
      el.innerHTML = `<span class="ring__bob"><img class="ring__img" src="${esc(p.wyciete)}" alt="${esc(p.krotka)}" draggable="false" decoding="async"></span><i class="ring__shadow" aria-hidden="true"></i>`;
      stage.appendChild(el);
      return { el, bob: el.firstElementChild, p, id, ph: i * 2.399, tilt: (((i * 37) % 17) - 8) * 0.9 };
    });
    const n = items.length;
    const st = { rot: 0, vel: 0, target: 0, intro: RM ? 1 : 0, drag: false, vis: true, hover: false, sel: -1, pokazany: -1 };
    // rząd produktów jak w filmie: przód na postumencie, kolejne mniejsze i wyżej, po całej szerokości
    let W = 0, H = 0, cx = 0, frontY = 0, odst = 0, dodatek = 0, lift = 0, size = 0;
    const jednostka = () => Math.max(60, odst + dodatek * 0.5); // ile pikseli przeciągnięcia = jeden produkt
    const OKRES = 3600, PRZERWA = 5000;
    let nastepny = performance.now() + OKRES + 2400;
    const timer = $('[data-ring-timer]');
    setText('[data-ring-total]', String(n).padStart(2, '0'));

    function mierz() {
      W = hero.clientWidth; H = hero.clientHeight;
      const mob = mobile();
      size = mob ? clamp(W * 0.44, 140, 210) : clamp(Math.min(W * 0.19, H * 0.34), 150, 320);
      ring.style.setProperty('--it', size + 'px');
      cx = W / 2;
      frontY = ped.offsetTop - size * 0.3;
      odst = mob ? W * 0.3 : clamp(W * 0.1, 120, 200);
      dodatek = size * (mob ? 0.28 : 0.36);
      lift = mob ? size * 0.62 : Math.min(H * 0.2, size * 0.8);
    }
    mierz();
    window.addEventListener('resize', mierz);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(mierz);

    function pokaz(i) {
      st.pokazany = i;
      const p = items[i].p;
      items.forEach((it, j) => it.el.classList.toggle('is-front', j === i));
      setText('[data-ring-cat]', p.kategoria);
      setText('[data-ring-title]', p.krotka);
      $('[data-ring-price]').textContent = p.cena;
      $('[data-ring-old]').textContent = p.cenaRegularna || '';
      $('[data-ring-disc]').textContent = p.rabat ? `−${p.rabat}%` : '';
      $('[data-ring-low]').textContent = najnizsza(p);
      $('[data-ring-link]').href = p.link;
      setText('[data-ring-idx]', String(i + 1).padStart(2, '0'));
      const name = $('[data-ring-name]');
      const g = G();
      if (g && !RM) {
        g.fromTo(['[data-ring-title]', '.pick__price', '[data-ring-low]'], { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: .5, stagger: .05, ease: 'power3.out', overwrite: true });
        if (window.ScrambleTextPlugin) g.to(name, { duration: .8, scrambleText: { text: p.krotka.toUpperCase(), chars: 'TECHNOID0123456789', speed: .6 }, overwrite: true });
        else name.textContent = p.krotka.toUpperCase();
      } else name.textContent = p.krotka.toUpperCase();
    }
    pokaz(0); // panel wypełniony od razu, także w trakcie obrotu na wejściu
    const najblizszy = i => { const r = Math.round(st.target); let d = (((i - r) % n) + n) % n; if (d > n / 2) d -= n; return r + d; };
    const ruchUzytkownika = () => { nastepny = performance.now() + PRZERWA; };
    LUK.idz = d => { st.target = Math.round(st.target) + d; ruchUzytkownika(); };
    LUK.st = st;
    LUK.wejscie = () => {
      st.rot = RM ? 0 : -n * 0.85; st.target = 0; st.vel = 0;
      const g = G();
      if (g) g.to(st, { intro: 1, duration: 1.8, ease: 'power3.out' }); else st.intro = 1;
      nastepny = performance.now() + OKRES + 1800;
    };

    $('[data-ring-prev]').addEventListener('click', () => LUK.idz(-1));
    $('[data-ring-next]').addEventListener('click', () => LUK.idz(1));
    $('[data-ring-open]').addEventListener('click', () => QV.otworz && QV.otworz(items[st.pokazany >= 0 ? st.pokazany : 0].id));
    const pick = $('[data-pick]');
    pick.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') st.hover = true; });
    pick.addEventListener('pointerleave', () => { st.hover = false; });
    ring.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') st.hover = !!e.target.closest('.ring__item'); });
    ring.addEventListener('pointerleave', () => { st.hover = false; });

    // przeciąganie / przesuwanie palcem
    let sx = 0, sr = 0, lx = 0, lt = 0, v = 0, moved = 0, pid = null, podPalcem = null;
    ring.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      podPalcem = e.target.closest('.ring__item');
      pid = e.pointerId; st.drag = true; sx = lx = e.clientX; sr = st.rot; lt = performance.now(); v = 0; moved = 0;
      ring.classList.add('is-drag');
      try { ring.setPointerCapture(pid); } catch (_) { /* nic */ }
    });
    ring.addEventListener('pointermove', e => {
      if (!st.drag || e.pointerId !== pid) return;
      const dx = e.clientX - sx;
      moved = Math.max(moved, Math.abs(dx));
      const jedn = jednostka();
      st.rot = sr - dx / jedn; st.target = st.rot; st.vel = 0;
      const now = performance.now(); v = (e.clientX - lx) / Math.max(1, now - lt); lx = e.clientX; lt = now;
    });
    const koniec = e => {
      if (!st.drag) return;
      st.drag = false; ring.classList.remove('is-drag');
      const jedn = jednostka();
      if (moved < 6) {
        const it = podPalcem;
        if (it) {
          const i = +it.dataset.i;
          if (i === st.pokazany && Math.abs(st.vel) < 1) QV.otworz && QV.otworz(items[i].id);
          else st.target = najblizszy(i);
        }
      } else {
        st.target = Math.round(st.rot - v * 260 / jedn);
        st.vel = -v * 1000 / jedn * 0.5;
      }
      ruchUzytkownika();
    };
    ring.addEventListener('pointerup', koniec);
    ring.addEventListener('pointercancel', koniec);
    widocznosc(hero, on => { st.vis = on; }, '0px');

    naKlatke((t, dtMs) => {
      if (!st.vis) return;
      const dt = Math.min(0.05, dtMs / 1000);
      if (!st.drag) {
        const k = 15, c = 2 * Math.sqrt(k);
        st.vel += (k * (st.target - st.rot) - c * st.vel) * dt;
        st.rot += st.vel * dt;
      }
      const now = performance.now();
      const auto = !RM && !st.drag && !st.hover && document.visibilityState === 'visible' && window.scrollY < H * 0.4 && !document.querySelector('.qv:not([hidden])');
      if (auto) {
        if (now >= nastepny) { st.target = Math.round(st.target) + 1; nastepny = now + OKRES; }
      } else if (nastepny - now < 1500) nastepny = now + 1500;
      if (timer) timer.style.transform = `scaleX(${clamp(1 - (nastepny - now) / OKRES, 0, 1).toFixed(3)})`;
      const spread = clamp(window.scrollY / (H * 0.8), 0, 1);
      const sel = ((Math.round(st.rot) % n) + n) % n;
      if (sel !== st.sel) st.sel = sel;
      if (st.pokazany !== sel && Math.abs(st.vel) < 0.8 && Math.abs(st.target - st.rot) < 0.45 && !st.drag) pokaz(sel); // panel zmienia się, gdy produkt dojeżdża
      const pol = n / 2;
      const rozst = (1 + spread * 0.8) * (0.4 + 0.6 * st.intro);
      for (let i = 0; i < n; i++) {
        const it = items[i];
        let o = (((i - st.rot) % n) + n) % n;           // położenie w rzędzie: 0 = przód, ujemne w lewo
        if (o >= pol) o -= n;
        const ao = Math.abs(o);
        const przod = Math.max(0, 1 - ao);
        const x = cx + (o * odst + Math.sign(o) * dodatek * Math.min(ao, 1)) * rozst;
        const y = frontY - lift * (1 - 1 / (1 + ao * 1.4)) - spread * H * 0.16 + (1 - st.intro) * 50;
        const sc = (0.44 + 0.56 * Math.exp(-ao * 0.85) + przod * 0.1) * (0.6 + 0.4 * st.intro) * (1 + spread * 0.1);
        const brzeg = clamp((pol - ao) / 1.4, 0, 1);  // znika na końcu rzędu, zanim przeskoczy na drugą stronę
        const op = clamp(brzeg * (1 - clamp(ao - 2.2, 0, 3) * 0.14) * st.intro * (1 - spread * 1.1), 0, 1);
        const ry = clamp(-o * 16, -50, 50) + Math.sin(t * 0.7 + it.ph) * 7 * (1 - przod);
        const rz = clamp(o * -4, -18, 18) * (1 - przod * 0.6) + it.tilt * 0.5 * (1 - przod) + Math.sin(t * 0.9 + it.ph) * 2;
        it.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) perspective(900px) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
        it.el.style.opacity = op.toFixed(3);
        it.el.style.visibility = op < 0.01 ? 'hidden' : '';
        it.el.style.zIndex = String(Math.round(100 - ao * 10));
        it.bob.style.transform = `translate3d(0,${(Math.sin(t * 1.25 + it.ph) * 8).toFixed(1)}px,0)`;
      }
    });
  }

  /* ============================================================ PASKI */
  function paski() {
    const lista = napisy();
    const wyc = idsZWycinanka(8, new Set()).map(P);
    const romb = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 0 10 5 5 10 0 5z"/></svg>';
    const pasy = $$('[data-band]').map((b, bi) => {
      const track = $('[data-band-track]', b);
      const baza = lista.map((t, i) => {
        const w = bi === 1 && wyc.length ? wyc[i % wyc.length] : null;
        return `<span class="band__it">${w ? `<img class="band__img" src="${esc(w.wyciete)}" alt="" loading="lazy">` : ''}${esc(t)}${romb}</span>`;
      }).join('');
      track.innerHTML = baza;
      let ile = 1;
      while (track.scrollWidth < b.offsetWidth * 1.1 && ile < 8) { track.insertAdjacentHTML('beforeend', baza); ile++; }
      const blok = track.innerHTML;
      track.innerHTML = blok + blok;
      return { b, track, dir: +(b.dataset.bandDir || 1), x: 0, w: track.scrollWidth / 2 };
    });
    const mierz = () => pasy.forEach(o => { o.w = o.track.scrollWidth / 2 || 1; });
    window.addEventListener('resize', mierz);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(mierz);
    let vis = true, vel = 0, kier = 1, ostY = window.scrollY;
    widocznosc($('.bands'), on => { vis = on; });
    naKlatke((t, dt) => {
      const y = window.scrollY, dy = y - ostY; ostY = y;
      vel = lerp(vel, Math.abs(dy), 0.1);
      if (Math.abs(dy) > 1) kier = dy > 0 ? 1 : -1;
      if (!vis) return;
      const sp = (RM ? 0.02 : 0.055) + Math.min(vel * 0.012, 0.5);
      pasy.forEach(o => {
        o.x -= sp * dt * o.dir * kier;
        if (o.x <= -o.w) o.x += o.w;
        if (o.x > 0) o.x -= o.w;
        o.track.style.transform = `translate3d(${o.x.toFixed(1)}px,0,0)`;
      });
    });
  }

  /* ============================================================ TAŚMOCIĄG (nowości) */
  function tasma() {
    const m = $('[data-belt]'), box = $('[data-belt-items]');
    if (!m || !box) return;
    const it = $$('.bitem', box);
    if (!it.length) return;
    let iw = 200, odst = 80, cala = 1, x = 0, v = 0.06, cel = 0.06, vis = false;
    const mierz = () => { iw = it[0].offsetWidth || 200; odst = Math.max(40, iw * 0.42); cala = it.length * (iw + odst); };
    mierz();
    window.addEventListener('resize', mierz);
    widocznosc(m, on => { vis = on; });
    m.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { cel = 0; m.closest('.belt').classList.add('is-paused'); } });
    m.addEventListener('pointerleave', () => { cel = RM ? 0 : 0.06; m.closest('.belt').classList.remove('is-paused'); });
    if (RM) cel = v = 0;
    naKlatke((t, dt) => {
      if (!vis) return;
      v = lerp(v, cel, 0.08);
      x -= v * dt;
      for (let i = 0; i < it.length; i++) {
        const px = (((i * (iw + odst) + x) % cala) + cala) % cala - iw - odst;
        const kol = Math.sin(t * 2 + i) * (v > 0.01 ? 1.5 : 0);
        it[i].style.transform = `translate3d(${px.toFixed(1)}px,0,0) rotate(${kol.toFixed(2)}deg)`;
      }
    });
  }

  /* ============================================================ STRUMIEŃ PRODUKTÓW (FAQ) */
  function strumien() {
    const box = $('[data-stream]'), sec = $('#faq');
    if (!box || !sec) return;
    const ps = idsZWycinanka(16, new Set(['112', '113'])).map(P);
    if (!ps.length) return;
    const N = mobile() ? 8 : 14;
    const el = [];
    for (let i = 0; i < N; i++) {
      const p = ps[i % ps.length];
      const d = document.createElement('div');
      d.className = 'sitem';
      d.innerHTML = `<img src="${esc(p.wyciete)}" alt="" loading="lazy" decoding="async">`;
      box.appendChild(d);
      el.push({ d, t: i / N, off: ((i * 0.618) % 1) - 0.5, rot: ((i * 53) % 60) - 30, sp: 0.85 + ((i * 0.37) % 0.4), sc: 0.75 + ((i * 0.29) % 0.5) });
    }
    let vis = false, p = 0, ps_ = 0;
    widocznosc(sec, on => { vis = on; });
    naKlatke(() => {
      if (!vis) return;
      const r = sec.getBoundingClientRect();
      const vh = window.innerHeight;
      p = clamp((vh - r.top) / (r.height + vh), 0, 1);
      ps_ = lerp(ps_, p, 0.1);
      const W = sec.clientWidth, H = sec.clientHeight;
      el.forEach(o => {
        const tt = (o.t + ps_ * 1.35 * o.sp) % 1;
        const x = lerp(-0.25, 1.1, tt) * W + o.off * H * 0.35 * 0.7;
        const y = lerp(1.0, -0.2, tt) * H + o.off * H * 0.35;
        const rot = o.rot + ps_ * 220 * (o.sp - 0.6);
        o.d.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${rot.toFixed(1)}deg) scale(${o.sc.toFixed(3)})`;
        o.d.style.opacity = (Math.sin(tt * Math.PI) * 0.95).toFixed(3);
      });
    });
  }

  /* ============================================================ ŚNIEG */
  function snieg() {
    const cv = $('[data-snow]'), sec = $('[data-xmas]');
    if (!cv || !sec || sec.hidden || RM) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let W = 0, H = 0, vis = false;
    const pl = Array.from({ length: mobile() ? 70 : 140 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.4, v: 0.02 + Math.random() * 0.05, ph: Math.random() * 6.28 }));
    const mierz = () => { W = cv.width = sec.clientWidth; H = cv.height = sec.clientHeight; };
    mierz(); window.addEventListener('resize', mierz);
    widocznosc(sec, on => { vis = on; });
    naKlatke((t, dt) => {
      if (!vis) return;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      pl.forEach(f => {
        f.y += f.v * dt / 1000 * (0.6 + f.r * 0.3);
        f.x += Math.sin(t * 0.8 + f.ph) * 0.00035 * f.r;
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        ctx.globalAlpha = 0.35 + f.r / 4;
        ctx.beginPath(); ctx.arc(f.x * W, f.y * H, f.r, 0, 6.283); ctx.fill();
      });
      ctx.globalAlpha = 1;
    });
  }

  /* ============================================================ LATARKA (oferta) */
  function latarka() {
    const sec = $('[data-offer]');
    if (!sec || sec.hidden) return;
    const st = { x: .68, y: .42, tx: .68, ty: .42, r: 340, tr: 340, user: 0, vis: false };
    const zoom = $('[data-offer-zoom]');
    const ustawZoom = () => { const v = +zoom.value; st.tr = lerp(470, 150, v / 100); zoom.style.setProperty('--zv', v + '%'); };
    if (zoom) { zoom.addEventListener('input', ustawZoom); ustawZoom(); }
    sec.addEventListener('pointermove', e => {
      const r = sec.getBoundingClientRect();
      st.tx = (e.clientX - r.left) / r.width; st.ty = (e.clientY - r.top) / r.height; st.user = performance.now();
    });
    widocznosc(sec, on => { st.vis = on; });
    const pkt = $$('[data-offer-pts] li');
    const img = $('[data-offer-img]');
    let licz = 0;
    naKlatke(t => {
      if (!st.vis) return;
      if (performance.now() - st.user > 2600) {
        st.tx = 0.6 + Math.sin(t * 0.45) * 0.26; st.ty = 0.46 + Math.sin(t * 0.83) * 0.22;
      }
      st.x = lerp(st.x, st.tx, 0.1); st.y = lerp(st.y, st.ty, 0.1); st.r = lerp(st.r, st.tr, 0.12);
      sec.style.setProperty('--mx', (st.x * 100).toFixed(2) + '%');
      sec.style.setProperty('--my', (st.y * 100).toFixed(2) + '%');
      sec.style.setProperty('--rad', st.r.toFixed(0) + 'px');
      if (img) img.style.transform = `perspective(900px) rotateY(${((st.x - 0.5) * 18).toFixed(2)}deg) rotateX(${((0.5 - st.y) * 12).toFixed(2)}deg) translateY(${(Math.sin(t * 1.1) * 10).toFixed(1)}px)`;
      if (++licz % 6 === 0 && pkt.length) {
        const r = sec.getBoundingClientRect();
        const mx = r.left + st.x * r.width, my = r.top + st.y * r.height;
        pkt.forEach(li => { const b = li.getBoundingClientRect(); const dx = Math.max(b.left - mx, 0, mx - b.right), dy = Math.max(b.top - my, 0, my - b.bottom); li.classList.toggle('is-lit', Math.hypot(dx, dy) < st.r * 0.45); });
      }
    });
  }

  /* ============================================================ RUCH (GSAP) */
  function ruch() {
    const g = window.gsap, ST = window.ScrollTrigger;
    const pl = ['ScrollTrigger', 'SplitText', 'Flip', 'ScrambleTextPlugin', 'CustomEase', 'DrawSVGPlugin'].map(n => window[n]).filter(Boolean);
    g.registerPlugin(...pl);
    if (!RM && window.Lenis) {
      lenis = new window.Lenis({ lerp: 0.105, smoothWheel: true, wheelMultiplier: 1 });
      if (ST) lenis.on('scroll', ST.update);
      g.ticker.add(t => lenis.raf(t * 1000));
      g.ticker.lagSmoothing(0);
    }
    document.documentElement.classList.toggle('lenis-on', !!lenis);

    naglowek();
    przyciski();
    if (ST) {
      naglowki();
      kickery();
      sekcjeST();
    }
    ladowanie(() => wejscieHero());
    window.addEventListener('load', () => ST && ST.refresh());
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ST && ST.refresh());
  }

  function ladowanie(gotowe) {
    const root = document.documentElement;
    const g = window.gsap;
    const el = $('.loader');
    if (!el || !root.classList.contains('is-loading')) { gotowe(); return; }
    const num = $('[data-loader-num]'), bar = $('.loader__bar i'), wipe = $('.loader__wipe'), inn = $('.loader__in');
    const byl = sessionStorage.getItem('tn-wizyta') === '1';
    try { sessionStorage.setItem('tn-wizyta', '1'); } catch (_) { /* tryb prywatny */ }
    const obrazy = $$('.ring__img').slice(0, 8);
    let zal = 0; const razem = obrazy.length + 1;
    const st = { p: 0 };
    const pokaz = () => { num.textContent = Math.round(st.p); bar.style.transform = `scaleX(${st.p / 100})`; };
    const odswiez = () => g.to(st, { p: (zal / razem) * 100, duration: .4, overwrite: true, onUpdate: pokaz });
    obrazy.forEach(im => {
      if (im.complete) zal++;
      else ['load', 'error'].forEach(ev => im.addEventListener(ev, () => { zal++; odswiez(); }, { once: true }));
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { zal++; odswiez(); }); else zal++;
    odswiez();
    g.from('.loader__logo', { y: 30, opacity: 0, duration: .6, ease: 'power3.out' });
    const start = performance.now();
    const min = RM ? 0 : (byl ? 250 : 750), maks = byl ? 1200 : 2200;
    let koniec = false;
    const zakoncz = () => {
      if (koniec) return; koniec = true;
      g.to(st, {
        p: 100, duration: .25, overwrite: true, onUpdate: pokaz, onComplete: () => {
          g.set(wipe, { yPercent: 101 });
          const tl = g.timeline({ onComplete: schowaj });
          tl.to(wipe, { yPercent: 0, duration: .55, ease: 'power4.inOut' })
            .set(inn, { autoAlpha: 0 })
            .to(el, { yPercent: -100, duration: .75, ease: 'power4.inOut' })
            .add(() => { try { gotowe(); } catch (e) { console.error(e); } }, '-=0.5');
        }
      });
    };
    let schowany = false;
    const schowaj = () => {
      if (schowany) return; schowany = true;
      root.classList.remove('is-loading'); el.remove();
    };
    // bezpiecznik: gdyby animacja się zacięła, po 5 s strona i tak się odsłania
    setTimeout(() => { if (!schowany) { schowaj(); try { gotowe(); } catch (e) { console.error(e); } } }, 5000);
    const iv = setInterval(() => {
      const t = performance.now() - start;
      if ((zal >= razem && t > min) || t > maks) { clearInterval(iv); zakoncz(); }
    }, 60);
  }

  function wejscieHero() {
    const g = window.gsap;
    if (LUK.wejscie) LUK.wejscie();
    if (RM) return;
    const tl = g.timeline({ defaults: { ease: 'power4.out' } });
    const w = $('.hero__wordIn');
    if (window.SplitText && w) {
      const s = window.SplitText.create(w, { type: 'chars', charsClass: 'split-ch' });
      w.classList.add('is-split'); // gradient przechodzi z napisu na litery (background-clip nie działa przez transformacje)
      tl.from(s.chars, { yPercent: 120, rotationX: -80, transformPerspective: 800, opacity: 0, stagger: .05, duration: 1.3 }, 0);
    }
    const k = $('.hero .kicker');
    if (k && window.ScrambleTextPlugin) {
      tl.fromTo(k, { '--kl': 0 }, { '--kl': 1, duration: 1, ease: 'power3.inOut' }, .6)
        .to(k, { duration: 1.2, scrambleText: { text: k.textContent, chars: 'ABCDEFGHIJKLMNOPRSTUWZ0123456789', speed: .5, revealDelay: .2 } }, .6);
    }
    tl.from('.lamp', { y: -260, duration: 1.4, ease: 'elastic.out(1, .75)' }, .1)
      .fromTo('.lamp__beam', { opacity: 0 }, { keyframes: [{ opacity: 1, duration: .06 }, { opacity: .15, duration: .08 }, { opacity: 1, duration: .05 }, { opacity: 0, duration: .12 }, { opacity: 1, duration: .35 }], ease: 'none' }, .9)
      .from('.pedestal', { y: 120, opacity: 0, duration: 1.2 }, .3)
      .from('.hero__info > *', { y: 30, opacity: 0, stagger: .08, duration: 1 }, .7)
      .from('.pick', { x: 40, opacity: 0, duration: 1 }, .9)
      .from('.hero__scroll', { opacity: 0, duration: .8 }, 1.4);
  }

  function naglowek() {
    const g = window.gsap, ST = window.ScrollTrigger;
    const h = $('[data-hdr]'), bar = $('.progress i');
    let ost = window.scrollY, akum = 0;
    const naScroll = y => {
      h.classList.toggle('is-scrolled', y > 30);
      const dy = y - ost; ost = y;
      akum = (dy > 0) === (akum > 0) ? akum + dy : dy;
      if (akum > 14 && y > 640) h.classList.add('is-hidden');
      if (akum < -10 || y < 200) h.classList.remove('is-hidden');
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (bar) bar.style.transform = `scaleX(${max > 0 ? (y / max).toFixed(4) : 0})`;
    };
    if (lenis) lenis.on('scroll', e => naScroll(e.scroll)); else window.addEventListener('scroll', () => naScroll(window.scrollY), { passive: true });
    naScroll(window.scrollY);
    if (ST) {
      const ciemne = ['#oferta', '#gwarancja', '#swieta', '#kontakt', '.ftr'].map(s => $(s)).filter(x => x && !x.hidden);
      const aktywne = new Set();
      ciemne.forEach(el => ST.create({
        trigger: el, start: 'top top+=34', end: 'bottom top+=34',
        onToggle: s => { s.isActive ? aktywne.add(el) : aktywne.delete(el); h.classList.toggle('is-dark', aktywne.size > 0); }
      }));
      $$('.nav a').forEach(a => {
        const cel = $(a.getAttribute('href'));
        if (cel) ST.create({ trigger: cel, start: 'top 50%', end: 'bottom 50%', onToggle: s => a.classList.toggle('is-cur', s.isActive) });
      });
    }
    const nav = $('.nav'), pill = $('.nav__pill');
    if (nav && pill && FINE) {
      $$('.nav a').forEach(a => a.addEventListener('mouseenter', () => {
        g.to(pill, { x: a.offsetLeft, width: a.offsetWidth, opacity: 1, duration: .45, ease: 'power3.out' });
        $$('.nav a').forEach(b => b.classList.toggle('is-hot', b === a));
      }));
      nav.addEventListener('mouseleave', () => { g.to(pill, { opacity: 0, duration: .3 }); $$('.nav a').forEach(b => b.classList.remove('is-hot')); });
    }
  }

  function przyciski() {
    const g = window.gsap;
    $$('.btn__t').forEach(t => {
      if (t.querySelector('.btn__r')) return;
      const s = document.createElement('span'); s.className = 'btn__r'; s.textContent = t.textContent; t.textContent = ''; t.appendChild(s);
    });
    document.addEventListener('pointerdown', e => {
      const b = e.target.closest('.btn');
      if (!b || RM) return;
      const r = b.getBoundingClientRect();
      const s = document.createElement('span'); s.className = 'ripple';
      s.style.left = (e.clientX - r.left) + 'px'; s.style.top = (e.clientY - r.top) + 'px';
      b.appendChild(s); setTimeout(() => s.remove(), 750);
    });
    if (!FINE || RM) return;
    $$('[data-magnet], .hero__cta .btn, .offer__btns .btn, .drone__btns .btn').forEach(b => {
      const qx = g.quickTo(b, 'x', { duration: .6, ease: 'power3' }), qy = g.quickTo(b, 'y', { duration: .6, ease: 'power3' });
      b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); qx((e.clientX - r.left - r.width / 2) * 0.28); qy((e.clientY - r.top - r.height / 2) * 0.35); });
      b.addEventListener('pointerleave', () => { qx(0); qy(0); });
    });
    // przechylanie kafli kategorii z poświatą za myszą
    $$('.tile').forEach(t => {
      g.set(t, { transformPerspective: 1000 });
      const rx = g.quickTo(t, 'rotationX', { duration: .7, ease: 'power3' }), ry = g.quickTo(t, 'rotationY', { duration: .7, ease: 'power3' });
      t.addEventListener('pointermove', e => {
        const r = t.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        ry((px - .5) * 10); rx((.5 - py) * 8);
        t.style.setProperty('--tx', (px * 100).toFixed(1) + '%'); t.style.setProperty('--ty', (py * 100).toFixed(1) + '%');
      });
      t.addEventListener('pointerleave', () => { rx(0); ry(0); });
    });
    // litery stopki podskakują pod myszą
    $$('.ftr__word .ch').forEach(ch => ch.addEventListener('pointerenter', () => g.fromTo(ch, { y: 0 }, { y: -26, duration: .22, yoyo: true, repeat: 1, ease: 'power2.out' })));
  }

  function naglowki() {
    const g = window.gsap, S = window.SplitText;
    if (!S || RM) return;
    $$('[data-split]').forEach(el => {
      if (!el.textContent.trim() || el.closest('[hidden]')) return;
      S.create(el, {
        type: 'lines,words,chars', linesClass: 'split-line', charsClass: 'split-ch', autoSplit: true,
        onSplit: self => g.from(self.chars, {
          yPercent: 115, rotationX: -75, transformPerspective: 700, transformOrigin: '50% 100%', opacity: 0,
          duration: .9, ease: 'power4.out', stagger: .014,
          scrollTrigger: { trigger: el, start: 'top 90%', once: true }
        })
      });
    });
  }

  function kickery() {
    const g = window.gsap;
    if (RM) return;
    $$('.kicker').forEach(k => {
      if (k.closest('[hidden]') || k.closest('.hero')) return;
      const span = $('span', k);
      const tl = g.timeline({ scrollTrigger: { trigger: k, start: 'top 92%', once: true } });
      tl.fromTo(k, { '--kl': 0 }, { '--kl': 1, duration: 1, ease: 'power3.inOut' }, 0);
      if (span && window.ScrambleTextPlugin) tl.to(span, { duration: 1.1, scrambleText: { text: span.textContent, chars: 'ABCDEFGHIJKLMNOPRSTUWZ0123456789', speed: .5, revealDelay: .2 } }, 0);
    });
  }

  /* wejścia oparte o CSS – działają także bez GSAP */
  function odslony() {
    const IO = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); IO.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' }) : null;
    $$('[data-r], [data-reveal-clip], .perk').forEach(el => IO ? IO.observe(el) : el.classList.add('is-in'));
  }

  function sekcjeST() {
    const g = window.gsap, ST = window.ScrollTrigger;
    if (RM) return;

    // studio: napis i lampa odjeżdżają przy przewijaniu
    g.to('.hero__word', { yPercent: -40, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    g.to('.lamp', { y: -120, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    g.to(['.pedestal', '.hero__info', '.pick'], { y: 90, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: '25% top', end: '80% top', scrub: true } });

    // kategorie: kafle wstają w 3D
    if ($('.bento .tile')) g.from('.bento .tile', { y: 70, rotationX: 32, transformPerspective: 1100, transformOrigin: '50% 100%', opacity: 0, duration: 1, stagger: .07, ease: 'power4.out', scrollTrigger: { trigger: '.bento', start: 'top 85%', once: true } });
    if ($('.chips--cats .chip')) g.from('.chips--cats .chip', { y: 20, opacity: 0, duration: .5, stagger: .03, ease: 'power3.out', scrollTrigger: { trigger: '.chips--cats', start: 'top 92%', once: true } });

    // bestsellery: karty wjeżdżają z prawej, numery rosną
    const tor = $('[data-best-track]');
    if (tor && tor.children.length) {
      g.from($$('.rail__slot', tor), { x: 160, opacity: 0, duration: 1.1, stagger: .07, ease: 'power4.out', scrollTrigger: { trigger: tor, start: 'top 85%', once: true } });
      g.from($$('.rail__rank', tor), { yPercent: 60, opacity: 0, duration: 1.2, stagger: .07, delay: .25, ease: 'power4.out', scrollTrigger: { trigger: tor, start: 'top 85%', once: true } });
    }
    szyna();
    dron();
    wielkiNapis();
    if ($('.bitem')) g.from('.belt__machine', { opacity: 0, y: 60, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.belt__machine', start: 'top 88%', once: true } });

    // sklep: karty wskakują po kolei
    const siatka = $('[data-shop-grid]');
    if (siatka) ST.batch($$('.card', siatka), { start: 'top 92%', once: true, onEnter: b => g.from(b, { y: 50, opacity: 0, duration: .8, stagger: .06, ease: 'power3.out' }) });

    // święta: zdjęcie w paralaksie
    if ($('[data-xmas]') && !$('[data-xmas]').hidden) {
      g.fromTo('[data-xmas-img]', { yPercent: -12 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: '[data-xmas]', start: 'top bottom', end: 'bottom top', scrub: true } });
    }
    dostawa();
    faq();
    // stopka: wielki napis wjeżdża literami
    const ch = $$('.ftr__word .ch');
    if (ch.length) g.from(ch, { yPercent: 100, opacity: 0, duration: 1, stagger: .045, ease: 'power4.out', scrollTrigger: { trigger: '.ftr__word', start: 'top 95%', once: true } });
    if ($('.help__radar')) g.from('.help__radar', { scale: .6, opacity: 0, duration: 1.4, ease: 'elastic.out(1,.7)', scrollTrigger: { trigger: '.help', start: 'top 75%', once: true } });
  }

  function szyna() {
    const g = window.gsap;
    const r = $('[data-rail]');
    if (!r) return;
    const tor = $('[data-best-track]'), bar = $('[data-rail-bar]'), prev = $('[data-rail-prev]'), next = $('[data-rail-next]');
    const upd = () => {
      const max = r.scrollWidth - r.clientWidth;
      const p = max > 0 ? r.scrollLeft / max : 1;
      if (bar) bar.style.transform = `scaleX(${(0.14 + p * 0.86).toFixed(3)})`;
      if (prev) prev.disabled = r.scrollLeft < 4;
      if (next) next.disabled = r.scrollLeft > max - 4;
    };
    r.addEventListener('scroll', upd, { passive: true }); upd(); window.addEventListener('resize', upd);
    const krok = () => { const c = $('.rail__slot', r); return c ? (c.offsetWidth + 20) * (mobile() ? 1 : 2) : 600; };
    if (next) next.addEventListener('click', () => g.to(r, { scrollLeft: r.scrollLeft + krok(), duration: .9, ease: 'power3.inOut' }));
    if (prev) prev.addEventListener('click', () => g.to(r, { scrollLeft: r.scrollLeft - krok(), duration: .9, ease: 'power3.inOut' }));
    let wdol = false, sx = 0, sl = 0, moved = 0, lx = 0, lt = 0, v = 0;
    r.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      wdol = true; sx = lx = e.clientX; sl = r.scrollLeft; moved = 0; v = 0; lt = performance.now(); g.killTweensOf(r);
    });
    window.addEventListener('pointermove', e => {
      if (!wdol) return;
      const dx = e.clientX - sx; moved = Math.max(moved, Math.abs(dx));
      if (moved > 6) r.classList.add('is-drag');
      r.scrollLeft = sl - dx;
      const now = performance.now(); v = (e.clientX - lx) / Math.max(1, now - lt); lx = e.clientX; lt = now;
    });
    window.addEventListener('pointerup', () => {
      if (!wdol) return; wdol = false;
      setTimeout(() => r.classList.remove('is-drag'), 0);
      if (Math.abs(v) > 0.15) g.to(r, { scrollLeft: r.scrollLeft - v * 380, duration: .9, ease: 'power3.out' });
    });
    r.addEventListener('click', e => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); moved = 0; } }, true);
    // „galaretka”: tor pochyla się przy szybkim przesuwaniu
    let ost = r.scrollLeft, skos = 0;
    naKlatke(() => {
      const dv = r.scrollLeft - ost; ost = r.scrollLeft;
      skos = lerp(skos, clamp(-dv * 0.22, -7, 7), 0.14);
      if (Math.abs(skos) > 0.01 && tor) tor.style.transform = `skewX(${skos.toFixed(2)}deg)`;
    });
  }

  function dron() {
    const g = window.gsap, ST = window.ScrollTrigger;
    const sec = $('[data-drone]');
    if (!sec || sec.hidden) return;
    const img = $('[data-drone-img]');
    const lot = document.createElement('div'); lot.className = 'drone__float';
    img.parentNode.insertBefore(lot, img); lot.appendChild(img);
    g.to(lot, { y: -18, duration: 2.3, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    g.to(lot, { rotation: 1.6, duration: 3.1, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    // sekcja „rośnie” z zaokrąglonej karty
    g.fromTo(sec, { '--gx': '4vw', '--gr': '56px' }, { '--gx': '0vw', '--gr': '0px', ease: 'none', scrollTrigger: { trigger: sec, start: 'top bottom', end: 'top 15%', scrub: true } });
    // taśma kompasu i drabinka wysokości w HUD
    const svg = $('.hud');
    const NS = 'http://www.w3.org/2000/svg';
    const defs = document.createElementNS(NS, 'defs');
    defs.innerHTML = '<clipPath id="hudT"><rect x="200" y="58" width="200" height="26"/></clipPath><clipPath id="hudA"><rect x="512" y="200" width="44" height="200"/></clipPath>';
    svg.prepend(defs);
    const tape = $('[data-hud-tape]'), alt = $('[data-hud-alt]');
    const kier = ['N', '15', '30', '45', 'NE', '60', '75', 'E', '105', '120', 'SE', '150', '165', 'S', '195', '210', 'SW', '240', '255', 'W', '285', '300', 'NW', '330', '345'];
    tape.setAttribute('clip-path', 'url(#hudT)');
    const tIn = document.createElementNS(NS, 'g');
    tIn.innerHTML = [...kier, ...kier].map((k, i) => `<text x="${206 + i * 34}" y="76">${k}</text>`).join('');
    tape.appendChild(tIn);
    alt.setAttribute('clip-path', 'url(#hudA)');
    const aIn = document.createElementNS(NS, 'g');
    aIn.innerHTML = Array.from({ length: 24 }, (_, i) => `<text x="518" y="${392 - i * 28}">${i * 10}</text>`).join('');
    alt.appendChild(aIn);
    g.to(tIn, { x: -kier.length * 34, ease: 'none', scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true } });
    g.to(aIn, { y: 360, ease: 'none', scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true } });

    const kroki = $$('.dstep', sec), kropki = $$('[data-dot]', sec);
    const POZY = [
      { x: 0, y: 0, rotation: -3, scale: .94, rotationY: 0 },
      { x: 0, y: -40, rotation: 4, scale: .62, rotationY: -10 },
      { x: 10, y: 10, rotation: -2, scale: 1.04, rotationY: 8 },
      { x: 70, y: -10, rotation: -15, scale: .96, rotationY: 16 },
      { x: -30, y: 30, rotation: 1, scale: .82, rotationY: -4 }
    ];
    const hud = { a: $('[data-hud-a]'), b: $('[data-hud-b]'), c: $('[data-hud-c]'), d: $('[data-hud-d]') };
    const hz = $('[data-hud-horizon]');
    const odcz = { dyst: 0, v: 0, lot: 0 };
    const pokazHud = () => {
      hud.a.textContent = `DYST ${String(Math.round(odcz.dyst)).padStart(4, '0')} m`;
      hud.b.textContent = `V ${String(Math.round(odcz.v)).padStart(2, '0')} km/h`;
      hud.c.textContent = `LOT ${String(Math.round(odcz.lot)).padStart(2, '0')} min`;
    };
    let akt = -2;
    const ustaw = i => {
      if (i === akt) return; akt = i;
      const poza = POZY[clamp(i + 1, 0, POZY.length - 1)];
      g.to(img, { ...poza, transformPerspective: 1000, duration: 1.15, ease: 'power3.inOut', overwrite: 'auto' });
      if (hz) g.to(hz, { rotation: poza.rotation * 1.4, svgOrigin: '300 300', duration: 1.1, ease: 'power3.inOut' });
      kroki.forEach((k, j) => k.classList.toggle('is-on', j === i));
      kropki.forEach((k, j) => k.classList.toggle('is-on', j === i));
      const cele = [{ dyst: 2000 }, { lot: 30 }, { v: 45 }, {}][i] || {};
      if (Object.keys(cele).length) g.to(odcz, { ...cele, duration: 1.4, ease: 'power2.out', onUpdate: pokazHud });
      hud.d.textContent = i === 3 ? 'GPS ●●●● RTH' : 'GPS ●●●○';
      sec.classList.toggle('is-fast', i === 2);
    };
    // duże liczby kroków liczą się od zera, gdy wjeżdżają na ekran
    $$('[data-count-to]', sec).forEach(el => {
      const cel = +el.dataset.countTo, o = { v: 0 };
      el.textContent = '0';
      ST.create({ trigger: el, start: 'top 88%', once: true, onEnter: () => g.to(o, { v: cel, duration: 1.4, ease: 'power3.out', onUpdate: () => { el.textContent = String(Math.round(o.v)); } }) });
    });
    ST.create({ trigger: $('.drone__intro', sec), start: 'top bottom', end: 'bottom 50%', onToggle: s => s.isActive && ustaw(-1) });
    kroki.forEach((k, i) => ST.create({ trigger: k, start: 'top 50%', end: 'bottom 50%', onToggle: s => s.isActive && ustaw(i) }));
    ST.create({ trigger: $('.drone__buy', sec), start: 'top 70%', onEnter: () => ustaw(-1), onLeaveBack: () => ustaw(kroki.length - 1) });
    kropki.forEach((k, i) => k.addEventListener('click', () => przewinDo(kroki[i], -window.innerHeight * 0.3)));
    ustaw(-1);
  }

  function wielkiNapis() {
    const g = window.gsap, ST = window.ScrollTrigger;
    const sec = $('#gwarancja');
    if (!sec) return;
    const cv = $('[data-smoke]');
    if (cv && window.TechnoidDym) {
      window.TechnoidDym.skala(mobile() ? 0.35 : 0.5);
      ST.create({ trigger: sec, start: 'top bottom', end: 'bottom top', onToggle: s => s.isActive ? window.TechnoidDym.start(cv) : window.TechnoidDym.stop() });
      sec.addEventListener('pointermove', e => { const r = sec.getBoundingClientRect(); window.TechnoidDym.mysz((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height); });
    }
    const [l1, l2] = $$('[data-big-line]', sec);
    const sc = { trigger: sec, start: 'top bottom', end: 'bottom top', scrub: true };
    if (l1) g.fromTo(l1, { xPercent: 9 }, { xPercent: -9, ease: 'none', scrollTrigger: sc });
    if (l2) g.fromTo(l2, { xPercent: -9 }, { xPercent: 9, ease: 'none', scrollTrigger: { ...sc } });
    const fly = $('[data-big-fly]');
    if (fly && fly.getAttribute('src')) {
      g.fromTo(fly, { x: () => -window.innerWidth * 0.35, y: () => sec.offsetHeight * 0.32, rotation: -38, scale: .75 },
        { x: () => window.innerWidth * 1.05, y: () => -sec.offsetHeight * 0.02, rotation: 28, scale: 1.12, ease: 'none',
          scrollTrigger: { trigger: sec, start: 'top 85%', end: 'bottom 15%', scrub: 1, invalidateOnRefresh: true } });
    }
    // zalety: liczby liczą się od zera, ikony się rysują
    $$('.perk', sec).forEach(p => {
      const big = $('[data-num]', p);
      const m = big && /\d+/.exec(big.textContent);
      const tl = g.timeline({ scrollTrigger: { trigger: p, start: 'top 88%', once: true } });
      if (window.DrawSVGPlugin) tl.from($$('.perk__ic path, .perk__ic circle', p), { drawSVG: '0%', duration: 1.3, stagger: .12, ease: 'power2.inOut' }, 0);
      if (m && +m[0] < 1000) {
        const cel = +m[0], pre = big.textContent.slice(0, m.index), post = big.textContent.slice(m.index + m[0].length);
        const o = { v: 0 };
        tl.to(o, { v: cel, duration: 1.4, ease: 'power3.out', onUpdate: () => { big.textContent = pre + Math.round(o.v) + post; } }, .1);
      }
    });
  }

  function dostawa() {
    const g = window.gsap, ST = window.ScrollTrigger;
    const sec = $('[data-ship]');
    if (!sec) return;
    const val = $('[data-ship-val]');
    let bum = false;
    ST.create({
      trigger: sec, start: 'top 80%', end: 'center 45%', scrub: .6,
      onUpdate: s => {
        const p = s.progress;
        sec.style.setProperty('--sp', p.toFixed(4));
        sec.style.setProperty('--sv', clamp(Math.abs(s.getVelocity()) / 1200, 0, 1).toFixed(2));
        val.textContent = `${Math.round(p * PROG)} zł`;
        const done = p > 0.995;
        sec.classList.toggle('is-done', done);
        if (done && !bum) { bum = true; konfetti($('.ship__bar')); }
        if (p < 0.6) bum = false;
      }
    });
  }

  function konfetti(gdzie) {
    const g = window.gsap;
    if (!gdzie || RM) return;
    for (let i = 0; i < 26; i++) {
      const c = document.createElement('i');
      c.className = 'konf';
      c.style.background = i % 3 ? '#111' : '#fff';
      gdzie.appendChild(c);
      g.fromTo(c, { x: 0, y: 0, rotation: 0, opacity: 1 }, {
        x: (Math.random() - 0.75) * 340, y: -60 - Math.random() * 180, rotation: Math.random() * 720 - 360, opacity: 0,
        duration: 1.2 + Math.random() * 0.6, ease: 'power3.out', onComplete: () => c.remove()
      });
    }
  }

  function faq() {
    const g = window.gsap;
    $$('.qa').forEach(d => {
      const s = $('summary', d), a = $('.qa__a', d);
      s.addEventListener('click', e => {
        if (RM) return;
        e.preventDefault();
        if (d.open) {
          g.to(a, { height: 0, opacity: 0, duration: .35, ease: 'power2.inOut', onComplete: () => { d.open = false; g.set(a, { clearProps: 'height,opacity' }); window.ScrollTrigger.refresh(); } });
        } else {
          d.open = true;
          g.fromTo(a, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: .5, ease: 'power3.out', onComplete: () => { g.set(a, { clearProps: 'height' }); window.ScrollTrigger.refresh(); } });
        }
      });
    });
  }

  /* ============================================================ START */
  function start() {
    [renderTop, renderHero, renderOffer, renderCats, renderBest, renderDrone, renderPerks, renderBelt, renderShop, renderXmas, renderShip, renderFaq, renderHelp, renderFooter]
      .forEach(f => { try { f(); } catch (e) { console.error('Błąd w', f.name, e); } });
    [odslony, menu, linki, podglad, sklep, luk, paski, tasma, strumien, snieg, latarka]
      .forEach(f => { try { f(); } catch (e) { console.error('Błąd w', f.name, e); } });
    if (window.gsap) {
      try { ruch(); } catch (e) { console.error('Błąd animacji', e); document.documentElement.classList.remove('is-loading'); if (LUK.wejscie) LUK.wejscie(); }
    } else {
      document.documentElement.classList.remove('is-loading');
      if (LUK.wejscie) LUK.wejscie();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
