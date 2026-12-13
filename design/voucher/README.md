# Podklady dárkového poukazu

Zdroj grafiky, kterou PDF (`public/voucher-pdf.js`) i náhled na `poukazy.html` jen skládají dohromady.

- `bg.html`: pozadí poukazu 595,28 × 396,85 pt bez textů (fotka polic `public/assets/police.webp` s teplým laděním, krémový přechod, zlaté saténové stuhy, zlaté logo `logo-gold.png`, linka pod nadpisem, podklad patičky).
- `brush.py` (`python3 design/voucher/brush.py`, potřebuje numpy + Pillow): béžový tah štětcem pod věnováním (320 × 66 pt, 1280 × 264 px, průhledný) → `bake-brush.png`.
- `bake.js` (`node design/voucher/bake.js`, potřebuje Playwright): vyrenderuje `bake-bg.png`.
  Potom `bake-bg.png` zmenšit na 2400 × 1600 → `public/assets/voucher-bg.jpg` (JPEG ~88) a `bake-brush.png` → `public/assets/voucher-brush.png`.
- Písma: Cinzel 600/700, Playfair Display 600 a EB Garamond Italic (věnování, zúžené na latinku) jako statické řezy v `public/assets/fonts/`
  (z proměnných fontů Google Fonts přes `fonttools varLib.instancer … wght=700`), protože pdf-lib proměnné fonty neumí.
- Zlaté přechody textu a štítku: `public/assets/voucher-gold.png`, `voucher-gold-dark.png`, `voucher-pill.png` (svislé proužky 4 px).

## Tisková verze

V adminu tlačítko „Tisková verze“ (`PrestigeVoucherPdf.print` ve `public/voucher-pdf.js`): stejný poukaz jako PDF pro zákazníka,
vložený jako vektorová stránka do ořezu 210 × 140 mm, se spadávkou 3 mm (zrcadlené pokračování `voucher-bg.jpg`)
a ořezovými značkami. Stránka 637,28 × 438,85 pt, TrimBox 21 pt od kraje, BleedBox +3 mm.
