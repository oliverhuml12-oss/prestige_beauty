// Vykreslí dárkový poukaz do PDF (A5 na šířku). Bez věnování: logo, co poukaz obsahuje,
// kód, platnost a kontakt. Volá admin.js; jde spustit i v Node pro test.
(function (root) {
  function kc(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' Kč'; }
  function czDate(iso) { var p = iso.split('-'); return +p[2] + '. ' + +p[1] + '. ' + p[0]; }

  async function build(PDFLib, fontkit, assets, v) {
    var rgb = PDFLib.rgb;
    var hex = function (h) { return rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255); };
    var C = { bg: hex('#FBF6F1'), ink: hex('#2E2723'), soft: hex('#4D433D'), muted: hex('#6E625A'), accent: hex('#7A5C47'), gold: hex('#C9A46E') };

    var doc = await PDFLib.PDFDocument.create();
    doc.registerFontkit(fontkit);
    doc.setTitle('Dárkový poukaz ' + v.code);
    doc.setAuthor('Prestige Beauty Salon');
    var F = {
      logo: await doc.embedFont(assets[0], { subset: true }),
      proc: await doc.embedFont(assets[1], { subset: true }),
      text: await doc.embedFont(assets[2], { subset: true }),
      bold: await doc.embedFont(assets[3], { subset: true })
    };
    var logo = await doc.embedPng(assets[4]);

    var W = 595.28, H = 419.53, cx = W / 2;
    var page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.bg });
    page.drawRectangle({ x: 16, y: 16, width: W - 32, height: H - 32, borderColor: C.gold, borderWidth: 0.8 });

    // Text s prostrkáním písmen, vystředěný na x.
    function spaced(str, font, size, track, x, y, color, align) {
      var chars = Array.from(str);
      var width = chars.reduce(function (s, ch) { return s + font.widthOfTextAtSize(ch, size); }, 0) + track * (chars.length - 1);
      var start = align === 'left' ? x : align === 'right' ? x - width : x - width / 2;
      chars.forEach(function (ch) {
        page.drawText(ch, { x: start, y: y, size: size, font: font, color: color });
        start += font.widthOfTextAtSize(ch, size) + track;
      });
    }
    function centered(str, font, size, y, color, maxW) {
      if (maxW) while (font.widthOfTextAtSize(str, size) > maxW && size > 12) size -= 1;
      page.drawText(str, { x: cx - font.widthOfTextAtSize(str, size) / 2, y: y, size: size, font: font, color: color });
      return size;
    }

    // Hlavička
    var lh = 34, lw = lh * logo.width / logo.height;
    page.drawImage(logo, { x: cx - lw / 2, y: H - 46 - lh, width: lw, height: lh });
    spaced('PRESTIGE', F.logo, 17, 3.4, cx, H - 104, C.ink);
    spaced('BEAUTY SALON', F.bold, 6.2, 3.1, cx, H - 118, C.soft);

    // Co poukaz obsahuje
    spaced('DÁRKOVÝ POUKAZ', F.bold, 8.5, 2.6, cx, 262, C.accent);
    if (v.kind === 'value') {
      centered(kc(v.price), F.proc, 58, 196, C.ink);
      centered('na libovolné ošetření v salonu', F.text, 11, 172, C.soft);
    } else {
      var parts = String(v.procedure_name).split(/,\s(.+)/);
      centered(parts[0], F.proc, 44, 204, C.ink, W - 120);
      if (parts[1]) centered(parts[1], F.text, 12, 178, C.soft);
    }

    // Kód, platnost, rezervace
    page.drawLine({ start: { x: 72, y: 136 }, end: { x: W - 72, y: 136 }, thickness: 0.5, color: C.gold });
    var cols = [
      ['KÓD POUKAZU', v.code],
      ['PLATNOST DO', czDate(v.valid_until)],
      ['REZERVACE', '+420 799 022 333']
    ];
    var colW = (W - 144) / 3;
    cols.forEach(function (c, i) {
      var x = 72 + colW * i + colW / 2;
      spaced(c[0], F.bold, 6.2, 1.8, x, 112, C.muted);
      page.drawText(c[1], { x: x - F.bold.widthOfTextAtSize(c[1], 11.5) / 2, y: 94, size: 11.5, font: F.bold, color: C.ink });
    });

    centered('Při rezervaci uveďte kód poukazu  ·  Husitská 106/1, Praha 3  ·  prestigebeautysalon.cz', F.text, 7.5, 38, C.muted);

    return doc.save();
  }

  root.PrestigeVoucherPdf = build;
  if (typeof module !== 'undefined') module.exports = build;
})(typeof window !== 'undefined' ? window : globalThis);
