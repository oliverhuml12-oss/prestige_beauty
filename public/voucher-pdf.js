// Vykreslí dárkový poukaz do PDF (210 × 140 mm, na šířku), rozložení podle původního poukazu salonu:
// vlevo logo, co poukaz obsahuje a délka, vpravo fotka polic s věnováním, dole kód, platnost a kontakt.
// Písma a barvy jako web. Volá admin.js; jde spustit i v Node pro test.
(function (root) {
  function kc(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' Kč'; }
  function czDate(iso) { var p = iso.split('-'); return +p[2] + '. ' + +p[1] + '. ' + p[0]; }

  // "60 minut, pro dva" → { pill: "60 MINUT", sub: "PRO DVA" }
  function splitVariant(variant) {
    var parts = variant ? variant.split(/,\s*/) : [];
    var pill = parts.filter(function (p) { return /minut/i.test(p); })[0] || '';
    var sub = parts.filter(function (p) { return p !== pill; }).join(', ');
    return { pill: pill.toUpperCase(), sub: sub.toUpperCase() };
  }

  async function build(PDFLib, fontkit, assets, v) {
    var rgb = PDFLib.rgb;
    var hex = function (h) { return rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255); };
    var C = {
      ink: hex('#2E2723'), soft: hex('#4D433D'), muted: hex('#6E625A'), accent: hex('#7A5C47'),
      gold: hex('#C9A46E'), goldDeep: hex('#A27D4D'), line: hex('#D9BFA9'), cream: hex('#FBF6F1'), white: hex('#FFFFFF')
    };

    var doc = await PDFLib.PDFDocument.create();
    doc.registerFontkit(fontkit);
    doc.setTitle('Dárkový poukaz ' + v.code);
    doc.setAuthor('Prestige Beauty Salon');
    var F = {
      logo: await doc.embedFont(assets[0], { subset: true }),
      proc: await doc.embedFont(assets[1], { subset: true }),
      text: await doc.embedFont(assets[2], { subset: true }),
      bold: await doc.embedFont(assets[3], { subset: true }),
      ital: await doc.embedFont(assets[5], { subset: true })
    };
    var logo = await doc.embedPng(assets[4]);
    var bg = await doc.embedJpg(assets[6]);

    var W = 595.28, H = 396.85;
    var FOOT = H * 0.165;
    var page = doc.addPage([W, H]);
    page.drawImage(bg, { x: 0, y: 0, width: W, height: H });

    function width(str, font, size, track) {
      var chars = Array.from(str);
      return chars.reduce(function (s, ch) { return s + font.widthOfTextAtSize(ch, size); }, 0) + (track || 0) * (chars.length - 1);
    }
    // Text, volitelně s prostrkáním písmen; align: center (výchozí) / left.
    function text(str, font, size, x, y, color, track, align) {
      track = track || 0;
      var w = width(str, font, size, track);
      var start = align === 'left' ? x : x - w / 2;
      if (!track) { page.drawText(str, { x: start, y: y, size: size, font: font, color: color }); return w; }
      Array.from(str).forEach(function (ch) {
        page.drawText(ch, { x: start, y: y, size: size, font: font, color: color });
        start += font.widthOfTextAtSize(ch, size) + track;
      });
      return w;
    }
    // Zalomí text do řádků široké max. maxW.
    function wrap(str, font, size, maxW) {
      var words = str.split(' '), lines = [], line = '';
      words.forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (line && font.widthOfTextAtSize(t, size) > maxW) { lines.push(line); line = w; } else line = t;
      });
      if (line) lines.push(line);
      return lines;
    }

    // ---- Levý sloupec ----
    var cx = W * 0.205, colW = W * 0.34;
    var lh = 46, lw = lh * logo.width / logo.height;
    page.drawImage(logo, { x: cx - lw / 2, y: H - 22 - lh, width: lw, height: lh });
    text('PRESTIGE', F.logo, 21, cx, H - 95, C.ink, 4.2);
    text('BEAUTY SALON', F.bold, 6.6, cx, H - 109, C.soft, 3.3);

    text('DÁRKOVÝ POUKAZ', F.logo, 15, cx, H - 146, C.accent, 1.6);
    page.drawLine({ start: { x: cx - 70, y: H - 157 }, end: { x: cx + 70, y: H - 157 }, thickness: 0.7, color: C.gold });

    var title, sub = '', pill = '';
    if (v.kind === 'value') {
      title = kc(v.price);
      sub = 'NA LIBOVOLNÉ OŠETŘENÍ';
    } else {
      var m = String(v.procedure_name).match(/^(.*?)(?:,\s(.+))?$/);
      title = m[1];
      var sv = splitVariant(m[2]);
      sub = sv.sub; pill = sv.pill;
    }
    // Nejdřív zkusit jeden řádek (až do 30 pt), teprve pak zalomit na dva.
    var size = 40, lines = [title];
    while (F.proc.widthOfTextAtSize(title, size) > colW && size > 30) size -= 1;
    if (F.proc.widthOfTextAtSize(title, size) > colW) {
      size = 36;
      do { lines = wrap(title, F.proc, size, colW); size -= 1; }
      while ((lines.length > 2 || lines.some(function (l) { return F.proc.widthOfTextAtSize(l, size + 1) > colW; })) && size > 18);
      size += 1;
    }
    var y = H - 157 - 8 - size * 0.86;
    lines.forEach(function (l) { text(l, F.proc, size, cx, y, C.ink); y -= size * 0.98; });
    y += size * 0.98;

    if (sub) { y -= 22; text(sub, F.bold, 8, cx, y, C.soft, 2.4); }
    if (pill) {
      y -= 34;
      var pw = width(pill, F.bold, 10, 2.2) + 44, ph = 24;
      page.drawRectangle({ x: cx - pw / 2, y: y - 8, width: pw, height: ph, color: C.gold, borderColor: hex('#E6CA93'), borderWidth: 0.8 });
      text(pill, F.bold, 10, cx, y, C.white, 2.2);
    }

    // ---- Věnování (vpravo dole nad patičkou) ----
    if (v.dedication) {
      var dSize = 28;
      while (F.ital.widthOfTextAtSize(v.dedication, dSize) > W * 0.48 && dSize > 14) dSize -= 1;
      var dW = F.ital.widthOfTextAtSize(v.dedication, dSize) + 72, dH = dSize + 30;
      // Střed mezi středem přechodu na pozadí (0,415 šířky, viz voucher-bg.jpg) a pravým okrajem.
      var dcx = (W * 0.415 + W) / 2, dy = FOOT + 22;
      var bx = dcx - dW / 2;
      // Plný krémový box s dvojitým zlatým rámečkem a malými kosočtverci uprostřed boků.
      page.drawRectangle({ x: bx, y: dy, width: dW, height: dH, color: C.cream, borderColor: C.gold, borderWidth: 1 });
      page.drawRectangle({ x: bx + 4, y: dy + 4, width: dW - 8, height: dH - 8, borderColor: C.line, borderWidth: 0.5 });
      [bx, bx + dW].forEach(function (x) {
        var cy = dy + dH / 2, r = 5;
        page.drawSvgPath('M 0 ' + (-r) + ' L ' + r + ' 0 L 0 ' + r + ' L ' + (-r) + ' 0 Z', { x: x, y: cy, color: C.gold });
      });
      text(v.dedication, F.ital, dSize, dcx, dy + (dH - dSize * 0.7) / 2, C.ink);
    }

    // ---- Patička ----
    page.drawRectangle({ x: 0, y: 0, width: W, height: FOOT, color: C.white });
    page.drawLine({ start: { x: 0, y: FOOT }, end: { x: W, y: FOOT }, thickness: 1, color: C.gold });
    var midY = FOOT / 2;
    var ICON = {
      cal: 'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5',
      pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z M12 12.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      tel: 'M6.5 3.5l3 3-2 2.5c1.2 2.6 3.3 4.7 5.5 5.5l2.5-2 3 3-2 3C10 18 6 14 3.5 6.5z',
      web: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9 M12 3C9.5 5.6 8.2 8.6 8.2 12s1.3 6.4 3.8 9'
    };
    var VAL = 9, LAB = 6, IC = 17, GAP = 8;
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
      var t1 = it.label ? width(it.l1, F.bold, LAB, 1.2) : width(it.l1, F.text, VAL);
      var t2 = it.l2 ? width(it.l2, it.label ? F.bold : F.text, VAL) : 0;
      it.w = IC + GAP + Math.max(t1, t2);
    });
    var PAD = 18;
    var total = items.reduce(function (s, it) { return s + it.w; }, 0);
    var space = (W - 2 * PAD - total) / (items.length - 1);
    var x = PAD;
    items.forEach(function (it, i) {
      if (i > 0) {
        var lx = x - space / 2;
        page.drawLine({ start: { x: lx, y: 14 }, end: { x: lx, y: FOOT - 14 }, thickness: 0.5, color: C.line });
      }
      if (it.code) {
        var c0 = x + it.w / 2;
        text('KÓD POUKAZU', F.bold, LAB, c0, midY + 12, C.muted, 1.2);
        page.drawRectangle({ x: x, y: midY - 18, width: it.w, height: 24, borderColor: C.gold, borderWidth: 0.8 });
        text(v.code, F.bold, 11, c0, midY - 10, C.ink, 0.8);
      } else {
        page.drawSvgPath(ICON[it.icon], { x: x - 0.5, y: midY + IC / 2, scale: IC / 24, borderColor: C.accent, borderWidth: 1.3 });
        var tx = x + IC + GAP;
        if (it.label) {
          text(it.l1, F.bold, LAB, tx, midY + 2, C.muted, 1.2, 'left');
          text(it.l2, F.bold, VAL, tx, midY - 10, C.ink, 0, 'left');
        } else if (it.l2) {
          text(it.l1, F.text, VAL, tx, midY + 1.5, C.ink, 0, 'left');
          text(it.l2, F.text, VAL, tx, midY - 10, C.ink, 0, 'left');
        } else {
          text(it.l1, F.text, VAL, tx, midY - 3.5, C.ink, 0, 'left');
        }
      }
      x += it.w + space;
    });

    return doc.save();
  }

  root.PrestigeVoucherPdf = build;
  if (typeof module !== 'undefined') module.exports = build;
})(typeof window !== 'undefined' ? window : globalThis);
