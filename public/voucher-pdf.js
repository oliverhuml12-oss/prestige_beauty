// Vykreslí dárkový poukaz do PDF (210 × 140 mm, na šířku). Styl krém + zlato:
// vlevo zlaté logo, nadpis a název procedury (Cinzel, zlatý přechod), zlatý štítek s délkou,
// vpravo fotka polic, věnování na tahu štětcem, dole kód, platnost a kontakt.
// Statické prvky (fotka, stuhy, logo, linka pod nadpisem, podklad patičky) jsou zapečené ve voucher-bg.jpg.
// Stejné rozměry používá živý náhled na poukazy.html (voucher.js + .vp v styles.css): měníte-li jedno, změňte i druhé.
// Volá admin.js; jde spustit i v Node pro test.
(function (root) {
  function kc(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' Kč'; }
  function czDate(iso) { var p = iso.split('-'); return +p[2] + '. ' + +p[1] + '. ' + p[0]; }

  // "60 minut, pro dva" → { pill: "60 MINUT", sub: "PRO DVA" }
  function splitVariant(variant) {
    var parts = variant ? variant.split(/,\s*/) : [];
    var pill = parts.filter(function (p) { return /minut/i.test(p); })[0] || '';
    var sub = parts.filter(function (p) { return p !== pill; }).join(', ');
    return { pill: pill.toUpperCase(), sub: sub.toUpperCase() };
  }

  // Rozměry v bodech PDF, y měřené od horního okraje (stejně jako v CSS náhledu).
  var L = {
    W: 595.28, H: 396.85, FOOT: 55, cx: 122, colW: 192,
    brand: { y: 96, size: 23.5, track: 1.2 },
    brandSub: { y: 109, size: 7.4, track: 2.7 },
    kicker: { y: 149, size: 19.5, track: 0.2 },
    titleTop: 178.5, titleTrack: 0.2, lead: 0.97, cap: 0.7,
    sub: { gap: 19, size: 8.8, track: 2.4 },
    pill: { h: 21, size: 11.5, track: 1.8, padL: 27.8, padR: 26, afterSub: 13, afterTitle: 22 },
    brush: { x: 252, y: 251, w: 320, h: 66 },
    ded: { cx: 412, cy: 284, max: 27, min: 13, maxW: 255 }
  };

  // Velikost a řádky názvu: nejdřív jeden řádek (42 → 30 pt), pak dva řádky (36 → 18 pt).
  function fitTitle(title, measure) {
    var colW = L.colW, size = 42, lines = [title];
    while (measure(title, size) > colW && size > 30) size -= 1;
    if (measure(title, size) <= colW) return { size: size, lines: lines };
    function wrap(sz) {
      var out = [], line = '';
      title.split(' ').forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (line && measure(t, sz) > colW) { out.push(line); line = w; } else line = t;
      });
      if (line) out.push(line);
      return out;
    }
    size = 36;
    do { lines = wrap(size); size -= 1; }
    while ((lines.length > 2 || lines.some(function (l) { return measure(l, size + 1) > colW; })) && size > 18);
    return { size: size + 1, lines: lines };
  }

  // Obsah poukazu podle typu: { title, sub, pill }
  function content(v) {
    if (v.kind === 'value') return { title: kc(v.price), sub: 'NA LIBOVOLNÉ OŠETŘENÍ', pill: '' };
    var m = String(v.procedure_name).match(/^(.*?)(?:,\s(.+))?$/);
    var sv = splitVariant(m[2]), title = m[1].toUpperCase();
    // "Relax head spa pro dva" + "pro dva": podtitul by název jen opakoval.
    if (sv.sub && title.indexOf(sv.sub) !== -1) sv.sub = '';
    return { title: title, sub: sv.sub, pill: sv.pill };
  }

  async function build(PDFLib, fontkit, A, v) {
    var rgb = PDFLib.rgb;
    var hex = function (h) { return rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255); };
    var C = {
      ink: hex('#2B211C'), soft: hex('#3A2E27'), sub: hex('#3A2E27'), label: hex('#5E4B3C'), pillInk: hex('#2E2014'),
      gold: hex('#C29A5A'), icon: hex('#A57B3E'), shadow: hex('#5A3C19'), white: hex('#FFFFFF')
    };

    var doc = await PDFLib.PDFDocument.create();
    doc.registerFontkit(fontkit);
    doc.setTitle('Dárkový poukaz ' + v.code);
    doc.setAuthor('Prestige Beauty Salon');
    var F = {
      brand: await doc.embedFont(A.cinzel600, { subset: true }),
      cinzel: await doc.embedFont(A.cinzel700, { subset: true }),
      serif: await doc.embedFont(A.serif, { subset: true }),
      ital: await doc.embedFont(A.ital, { subset: true })
    };
    var img = {
      bg: await doc.embedJpg(A.bg),
      brush: await doc.embedPng(A.brush),
      gold: await doc.embedPng(A.gold),
      goldDark: await doc.embedPng(A.goldDark),
      pill: await doc.embedPng(A.pill)
    };

    var W = L.W, H = L.H, FOOT = L.FOOT;
    var page = doc.addPage([W, H]);
    page.drawImage(img.bg, { x: 0, y: 0, width: W, height: H });
    var Y = function (top) { return H - top; };

    function width(str, font, size, track) {
      var chars = Array.from(str);
      return chars.reduce(function (s, ch) { return s + font.widthOfTextAtSize(ch, size); }, 0) + (track || 0) * (chars.length - 1);
    }
    // Text, volitelně s prostrkáním písmen; align: center (výchozí) / left.
    function text(str, font, size, x, y, color, track, align, opacity) {
      track = track || 0;
      var w = width(str, font, size, track);
      var start = align === 'left' ? x : x - w / 2;
      var o = opacity == null ? 1 : opacity;
      if (!track) { page.drawText(str, { x: start, y: y, size: size, font: font, color: color, opacity: o }); return w; }
      Array.from(str).forEach(function (ch) {
        page.drawText(ch, { x: start, y: y, size: size, font: font, color: color, opacity: o });
        start += font.widthOfTextAtSize(ch, size) + track;
      });
      return w;
    }
    // Zlatý text: řádky jako ořezová cesta, přes ně svislý zlatý přechod (voucher-gold.png).
    // box = { top, bottom } v PDF souřadnicích, přes který se přechod natáhne.
    function goldText(lines, font, size, track, baselines, box, grad, cx) {
      var O = PDFLib, key = page.node.newFontDictionary(font.name, font.ref);
      var ops = [O.pushGraphicsState(), O.beginText(), O.setFontAndSize(key, size), O.setCharacterSpacing(track),
        O.setTextRenderingMode(O.TextRenderingMode.Clip)];
      var minX = W, maxX = 0;
      lines.forEach(function (l, i) {
        var w = width(l, font, size, track), x = (cx == null ? L.cx : cx) - w / 2;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x + w);
        ops.push(O.setTextMatrix(1, 0, 0, 1, x, baselines[i]), O.showText(font.encodeText(l)));
      });
      ops.push(O.endText());
      page.pushOperators.apply(page, ops);
      page.drawImage(grad || img.gold, { x: minX - 2, y: box.bottom, width: maxX - minX + 4, height: box.top - box.bottom });
      page.pushOperators(O.popGraphicsState());
    }

    // ---- Levý sloupec ----
    var cx = L.cx;
    text('PRESTIGE', F.brand, L.brand.size, cx, Y(L.brand.y), C.ink, L.brand.track);
    text('BEAUTY SALON', F.brand, L.brandSub.size, cx, Y(L.brandSub.y), C.soft, L.brandSub.track);
    var k = L.kicker;
    goldText(['DÁRKOVÝ POUKAZ'], F.cinzel, k.size, k.track, [Y(k.y)], { top: Y(k.y - k.size * 1.05), bottom: Y(k.y + k.size * 0.05) }, img.goldDark);

    var c = content(v);
    var fit = fitTitle(c.title, function (s, sz) { return width(s, F.cinzel, sz, L.titleTrack); });
    var size = fit.size, step = size * L.lead;
    var first = L.titleTop + size * L.cap;
    var bases = fit.lines.map(function (l, i) { return first + i * step; });
    var last = bases[bases.length - 1];
    // Jemný stín pod zlatým názvem (v náhledu drop-shadow).
    fit.lines.forEach(function (l, i) {
      var w = width(l, F.cinzel, size, L.titleTrack);
      text(l, F.cinzel, size, cx - w / 2 + 0.2, Y(bases[i] + 0.6), C.shadow, L.titleTrack, 'left', 0.18);
    });
    goldText(fit.lines, F.cinzel, size, L.titleTrack, bases.map(Y), { top: Y(L.titleTop - size * 0.3), bottom: Y(last + size * 0.08) });

    var y = last;
    if (c.sub) { y += L.sub.gap; text(c.sub, F.brand, L.sub.size, cx, Y(y), C.sub, L.sub.track); }
    if (c.pill) {
      var P = L.pill;
      var top = y + (c.sub ? P.afterSub : P.afterTitle);
      var pw = width(c.pill, F.cinzel, P.size, P.track) + P.padL + P.padR;
      var px = cx - pw / 2;
      page.drawRectangle({ x: px, y: Y(top + P.h + 0.8), width: pw, height: P.h, color: C.shadow, opacity: 0.1 });
      page.drawImage(img.pill, { x: px, y: Y(top + P.h), width: pw, height: P.h });
      text(c.pill, F.cinzel, P.size, px + P.padL - P.track, Y(top + P.h / 2 + P.size * 0.36), C.pillInk, P.track, 'left');
    }

    // ---- Věnování na tahu štětcem ----
    if (v.dedication) {
      var D = L.ded, B = L.brush, dSize = D.max;
      while (F.ital.widthOfTextAtSize(v.dedication, dSize) > D.maxW && dSize > D.min) dSize -= 1;
      page.drawImage(img.brush, { x: B.x, y: Y(B.y + B.h), width: B.w, height: B.h });
      // Zlatě jako název procedury vlevo (světlý zlatý přechod), aby se věnování na světlém tahu neztrácelo.
      var dBase = D.cy + dSize * 0.3, O = PDFLib, dKey = page.node.newFontDictionary(F.ital.name, F.ital.ref);
      var dw = F.ital.widthOfTextAtSize(v.dedication, dSize);
      // Tenký zlatý obrys pod přechodem zesílí tahy kurzívy.
      page.pushOperators(O.pushGraphicsState(), O.setStrokingRgbColor(0.69, 0.52, 0.27), O.setLineWidth(dSize * 0.022),
        O.beginText(), O.setFontAndSize(dKey, dSize), O.setTextRenderingMode(O.TextRenderingMode.Outline),
        O.setTextMatrix(1, 0, 0, 1, D.cx - dw / 2, Y(dBase)), O.showText(F.ital.encodeText(v.dedication)), O.endText(), O.popGraphicsState());
      goldText([v.dedication], F.ital, dSize, 0, [Y(dBase)], { top: Y(dBase - dSize * 0.95), bottom: Y(dBase + dSize * 0.3) }, img.gold, D.cx);
    }

    // ---- Patička (podklad a zlatá linka jsou v pozadí) ----
    var midY = FOOT / 2;
    var ICON = {
      cal: 'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5',
      pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z M12 12.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      tel: 'M6.5 3.5l3 3-2 2.5c1.2 2.6 3.3 4.7 5.5 5.5l2.5-2 3 3-2 3C10 18 6 14 3.5 6.5z',
      web: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9 M12 3C9.5 5.6 8.2 8.6 8.2 12s1.3 6.4 3.8 9'
    };
    var VAL = 8.4, LAB = 5.8, LT = 0.9, IC = 16, GAP = 7;
    // Sloupce: kód, platnost, adresa, telefon, web. Šířky podle obsahu, volné místo rozdělit rovnoměrně.
    var items = [
      { code: true, w: 92 },
      { icon: 'cal', l1: 'PLATNOST DO', l2: czDate(v.valid_until), label: true },
      { icon: 'pin', l1: 'Husitská 106/1', l2: 'Praha 3' },
      { icon: 'tel', l1: '+420 799 022 333' },
      { icon: 'web', l1: 'prestigebeautysalon.cz' }
    ];
    items.forEach(function (it) {
      if (it.code) return;
      var t1 = it.label ? width(it.l1, F.cinzel, LAB, LT) : width(it.l1, F.serif, VAL);
      var t2 = it.l2 ? width(it.l2, F.serif, VAL) : 0;
      it.w = IC + GAP + Math.max(t1, t2);
    });
    var PAD = 20;
    var total = items.reduce(function (s, it) { return s + it.w; }, 0);
    var space = (W - 2 * PAD - total) / (items.length - 1);
    var x = PAD;
    items.forEach(function (it, i) {
      if (i > 0) {
        var lx = x - space / 2;
        page.drawLine({ start: { x: lx, y: 17 }, end: { x: lx, y: FOOT - 17 }, thickness: 0.7, color: C.gold });
      }
      if (it.code) {
        var c0 = x + it.w / 2;
        text('KÓD POUKAZU', F.cinzel, LAB, c0, midY + 11, C.label, LT);
        page.drawRectangle({ x: x, y: midY - 16, width: it.w, height: 21, color: C.white, opacity: 0.85, borderColor: C.gold, borderWidth: 0.8 });
        text(v.code, F.cinzel, 11, c0, midY - 9.5, C.ink, 1.2);
      } else {
        page.drawSvgPath(ICON[it.icon], { x: x - 0.5, y: midY + IC / 2, scale: IC / 24, borderColor: C.icon, borderWidth: 1.5 });
        var tx = x + IC + GAP;
        if (it.label) {
          text(it.l1, F.cinzel, LAB, tx, midY + 2, C.label, LT, 'left');
          text(it.l2, F.serif, VAL, tx, midY - 9, C.ink, 0, 'left');
        } else if (it.l2) {
          text(it.l1, F.serif, VAL, tx, midY + 1.5, C.ink, 0, 'left');
          text(it.l2, F.serif, VAL, tx, midY - 10, C.ink, 0, 'left');
        } else {
          text(it.l1, F.serif, VAL, tx, midY - 3.5, C.ink, 0, 'left');
        }
      }
      x += it.w + space;
    });

    return doc.save();
  }

  // Tisková verze: stejný poukaz na stránce se spadávkou 3 mm a ořezovými značkami
  // (TrimBox = formát poukazu 210 × 140 mm, BleedBox = +3 mm, okraj stránky pro značky).
  // Spadávku tvoří zrcadlené pokračování pozadí (voucher-bg.jpg) za hranou ořezu, takže na hraně nevznikne skok.
  var BLEED = 8.504, MARGIN = 21; // 3 mm; ořez začíná 21 pt od kraje stránky
  build.print = async function (PDFLib, fontkit, A, v) {
    var web = await build(PDFLib, fontkit, A, v);
    var doc = await PDFLib.PDFDocument.create();
    doc.setTitle('Dárkový poukaz ' + v.code + ' – tisk');
    doc.setAuthor('Prestige Beauty Salon');
    var W = L.W, H = L.H, M = MARGIN, B = BLEED;
    var page = doc.addPage([W + 2 * M, H + 2 * M]);
    page.setTrimBox(M, M, W, H);
    page.setBleedBox(M - B, M - B, W + 2 * B, H + 2 * B);

    // Spadávka: 8 zrcadlených kopií pozadí kolem ořezu, ořezaných na BleedBox.
    var bg = await doc.embedJpg(A.bg), O = PDFLib;
    page.pushOperators(O.pushGraphicsState(), O.rectangle(M - B, M - B, W + 2 * B, H + 2 * B), O.clip(), O.endPath());
    [-1, 0, 1].forEach(function (i) {
      [-1, 0, 1].forEach(function (j) {
        if (!i && !j) return;
        // Zrcadlo přes hranu: kopie vlevo/vpravo je převrácená vodorovně, nahoře/dole svisle.
        var x = i === 0 ? M : (i < 0 ? M : M + 2 * W), w = i === 0 ? W : -W;
        var y = j === 0 ? M : (j < 0 ? M : M + 2 * H), h = j === 0 ? H : -H;
        page.drawImage(bg, { x: x, y: y, width: w, height: h });
      });
    });
    page.pushOperators(O.popGraphicsState());

    // Samotný poukaz jako vektorová stránka přesně do ořezu.
    var front = (await doc.embedPdf(web, [0]))[0];
    page.drawPage(front, { x: M, y: M, width: W, height: H });

    // Ořezové značky (registrační černá, 0,25 pt), mimo spadávku.
    var reg = O.cmyk(1, 1, 1, 1), len = M - B - 2;
    [[M, M], [M + W, M], [M, M + H], [M + W, M + H]].forEach(function (c) {
      var sx = c[0] === M ? -1 : 1, sy = c[1] === M ? -1 : 1;
      page.drawLine({ start: { x: c[0] + sx * (B + 2), y: c[1] }, end: { x: c[0] + sx * (B + 2 + len), y: c[1] }, thickness: 0.25, color: reg });
      page.drawLine({ start: { x: c[0], y: c[1] + sy * (B + 2) }, end: { x: c[0], y: c[1] + sy * (B + 2 + len) }, thickness: 0.25, color: reg });
    });
    return doc.save();
  };

  build.layout = L;
  build.fitTitle = fitTitle;
  build.content = content;
  root.PrestigeVoucherPdf = build;
  if (typeof module !== 'undefined') module.exports = build;
})(typeof window !== 'undefined' ? window : globalThis);
