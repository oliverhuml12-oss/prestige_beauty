// Dárkový poukaz ve formátu DL (210 × 95 mm). Grafika je 1:1 Oliverova šablona z InDesignu
// (assets/voucher/dl-web.pdf, s věnováním dl-web-venovani.pdf), vložená do PDF jako vektorová stránka.
// Tento soubor jen dopisuje proměnné texty: proceduru nebo částku, délku, věnování a kód poukazu.
// Rozložení textů počítá plan(); stejnou funkci používá živý náhled na poukazy.html (voucher.js),
// takže náhled a PDF sedí. Volá admin.js; jde spustit i v Node pro test.
(function (root) {
  function kc(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' Kč'; }

  // Rozměry v bodech PDF, y měřené od horního okraje.
  var L = {
    W: 595.276, H: 269.291,
    cx: 126, colW: 205,                 // střed a šířka levého sloupce (pod „DÁRKOVÝ POUKAZ“)
    band: { top: 150, bottom: 221 },    // volné místo mezi linkou pod nadpisem a kontakty
    printBand: { top: 155, bottom: 236 }, // tisková přední strana nemá kontakty, částka sedí níž
    bleed: 21,                          // tisková verze: ořez (TrimBox) začíná 21 pt od kraje stránky
    value: { max: 44, min: 24, track: 0.5, colW: 215 },
    one: { max: 32, min: 22 }, two: { max: 25, min: 14 }, track: 0.4, lead: 1.02, cap: 0.7,
    dur: { size: 10, track: 2.2, gap: 13 },
    ded: { cx: 425, cy: 199, max: 24, min: 12, maxW: 250 },
    code: { x: 580.6, y: 169, size: 7.4 } // svisle vlevo od textu o platnosti, čte se zdola nahoru
  };

  // "60 minut, pro dva" → "60 MINUT · PRO DVA"; podtitul, který už je v názvu, vynechat.
  function content(v) {
    if (v.kind === 'value') return { title: kc(v.price), dur: '', value: true };
    var m = String(v.procedure_name || '').match(/^(.*?)(?:,\s(.+))?$/);
    var title = m[1].toUpperCase();
    var parts = (m[2] ? m[2].split(/,\s*/) : []).map(function (p) { return p.toUpperCase(); })
      .filter(function (p) { return title.indexOf(p) === -1; });
    parts.sort(function (a, b) { return /MINUT/.test(b) - /MINUT/.test(a); });
    return { title: title, dur: parts.join(' · '), value: false };
  }

  // measure(text, font, size, track) → šířka v pt; font: 'title' | 'sub' | 'ital' | 'sans'
  function plan(v, measure, band) {
    band = band || L.band;
    var c = content(v), colW = L.colW, lines = [c.title], size, track = L.track;
    if (c.value) {
      track = L.value.track;
      size = L.value.max;
      while (measure(c.title, 'title', size, track) > L.value.colW && size > L.value.min) size -= 1;
    } else {
      size = L.one.max;
      while (measure(c.title, 'title', size, track) > colW && size > L.one.min) size -= 1;
      if (measure(c.title, 'title', size, track) > colW) {
        var wrap = function (sz) {
          var out = [], line = '';
          c.title.split(' ').forEach(function (w) {
            var t = line ? line + ' ' + w : w;
            if (line && measure(t, 'title', sz, track) > colW) { out.push(line); line = w; } else line = t;
          });
          if (line) out.push(line);
          return out;
        };
        size = L.two.max;
        do { lines = wrap(size); size -= 1; }
        while ((lines.length > 2 || lines.some(function (l) { return measure(l, 'title', size + 1, track) > colW; })) && size > L.two.min);
        size += 1;
      }
    }
    var step = size * L.lead, D = L.dur;
    var height = size * L.cap + (lines.length - 1) * step + (c.dur ? D.gap + D.size * L.cap : 0);
    var top = (band.top + band.bottom) / 2 - height / 2;
    var bases = lines.map(function (l, i) { return top + size * L.cap + i * step; });
    var last = bases[bases.length - 1];
    var out = {
      title: { lines: lines, size: size, track: track, baselines: bases, box: { top: top - size * 0.32, bottom: last + size * 0.1 } },
      dur: c.dur ? { text: c.dur, size: D.size, track: D.track, baseline: last + D.gap + D.size * L.cap } : null,
      ded: null
    };
    if (v.dedication) {
      var E = L.ded, dSize = E.max;
      while (measure(v.dedication, 'ital', dSize, 0) > E.maxW && dSize > E.min) dSize -= 1;
      out.ded = { text: v.dedication, size: dSize, baseline: E.cy + dSize * 0.3 };
    }
    return out;
  }

  // print = false: webová verze (1 stránka bez spadávky, šablona s věnováním nebo bez).
  // print = true: kompletní tisková verze z assets/voucher/dl-print.pdf (3 stránky: přední se spadávkou
  // a ořezovými značkami, zadní s QR, stránka pro fólii); proměnné texty jdou jen na přední stranu.
  async function render(PDFLib, fontkit, A, v, print) {
    var rgb = PDFLib.rgb;
    var hex = function (h) { return rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255); };
    var C = { dur: hex('#8E3E26'), ink: hex('#2B211C'), code: hex('#52432F') };

    var doc = await PDFLib.PDFDocument.create();
    doc.registerFontkit(fontkit);
    doc.setTitle('Dárkový poukaz ' + v.code + (print ? ' – tisk' : ''));
    doc.setAuthor('Prestige Beauty Salon');
    var F = {
      title: await doc.embedFont(A.title, { subset: true }),
      sub: await doc.embedFont(A.sub, { subset: true }),
      ital: await doc.embedFont(A.ital, { subset: true }),
      sans: await doc.embedFont(A.sans, { subset: true })
    };
    var copper = await doc.embedPng(A.copper);

    var W = L.W, H = L.H, page, off = 0;
    if (print) {
      // Stránky se kopírují celé (CMYK, TrimBox/BleedBox, značky), nic se nepřevzorkovává.
      var src = await PDFLib.PDFDocument.load(A.print);
      var pages = await doc.copyPages(src, src.getPageIndices());
      pages.forEach(function (pg) { doc.addPage(pg); });
      page = pages[0];
      off = L.bleed;
    } else {
      var tpl = (await doc.embedPdf(v.dedication ? A.tplDed : A.tpl, [0]))[0];
      page = doc.addPage([W, H]);
      page.drawPage(tpl, { x: 0, y: 0, width: W, height: H });
    }
    var Y = function (top) { return off + H - top; }, X = function (x) { return off + x; };

    function width(str, font, size, track) {
      var chars = Array.from(str);
      return chars.reduce(function (s, ch) { return s + font.widthOfTextAtSize(ch, size); }, 0) + (track || 0) * (chars.length - 1);
    }
    var measure = function (s, f, size, track) { return width(s, F[f], size, track); };
    function centered(str, font, size, cx, y, color, track) {
      var x = X(cx) - width(str, font, size, track) / 2;
      Array.from(str).forEach(function (ch) {
        page.drawText(ch, { x: x, y: y, size: size, font: font, color: color });
        x += font.widthOfTextAtSize(ch, size) + (track || 0);
      });
    }
    // Měděný text: řádky jako ořezová cesta, přes ně svislý přechod (voucher-copper.png).
    function copperText(lines, font, size, track, baselines, box) {
      var O = PDFLib, key = page.node.newFontDictionary(font.name, font.ref);
      var ops = [O.pushGraphicsState(), O.beginText(), O.setFontAndSize(key, size), O.setCharacterSpacing(track),
        O.setTextRenderingMode(O.TextRenderingMode.Clip)];
      var minX = Infinity, maxX = 0;
      lines.forEach(function (l, i) {
        var w = width(l, font, size, track), x = X(L.cx) - w / 2;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x + w);
        ops.push(O.setTextMatrix(1, 0, 0, 1, x, baselines[i]), O.showText(font.encodeText(l)));
      });
      ops.push(O.endText());
      page.pushOperators.apply(page, ops);
      page.drawImage(copper, { x: minX - 2, y: box.bottom, width: maxX - minX + 4, height: box.top - box.bottom });
      page.pushOperators(O.popGraphicsState());
    }

    var p = plan(v, measure, print ? L.printBand : L.band), T = p.title;
    copperText(T.lines, F.title, T.size, T.track, T.baselines.map(Y), { top: Y(T.box.top), bottom: Y(T.box.bottom) });
    if (p.dur) centered(p.dur.text, F.sub, p.dur.size, L.cx, Y(p.dur.baseline), C.dur, p.dur.track);
    if (p.ded && !print) centered(p.ded.text, F.ital, p.ded.size, L.ded.cx, Y(p.ded.baseline), C.ink, 0);
    if (v.code) {
      page.drawText('Kód poukazu: ' + v.code, { x: X(L.code.x), y: Y(L.code.y), size: L.code.size, font: F.sans, color: C.code, rotate: PDFLib.degrees(90) });
    }
    return doc.save();
  }

  function build(PDFLib, fontkit, A, v) { return render(PDFLib, fontkit, A, v, false); }
  build.print = function (PDFLib, fontkit, A, v) { return render(PDFLib, fontkit, A, v, true); };
  build.layout = L;
  build.plan = plan;
  build.content = content;
  root.PrestigeVoucherPdf = build;
  if (typeof module !== 'undefined') module.exports = build;
})(typeof window !== 'undefined' ? window : globalThis);
