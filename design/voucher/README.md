# Podklady dárkového poukazu

Zdroj grafiky, kterou PDF (`public/voucher-pdf.js`) i náhled na `poukazy.html` jen skládají dohromady.

- `bg.html`: pozadí poukazu 595,28 × 396,85 pt bez textů (fotka polic `public/assets/police.webp` s teplým laděním, krémový přechod, zlaté saténové stuhy, zlaté logo `logo-gold.png`, linka pod nadpisem, podklad patičky).
- `brush.html`: tah štětcem pod věnováním (320 × 66 pt, průhledný).
- `bake.js` (`node design/voucher/bake.js`, potřebuje Playwright): vyrenderuje `bake-bg.png` a `bake-brush.png`.
  Potom `bake-bg.png` zmenšit na 2400 × 1600 → `public/assets/voucher-bg.jpg` (JPEG ~88) a `bake-brush.png` → `public/assets/voucher-brush.png`.
- Písma: Cinzel 600/700 a Playfair Display 600 / Italic jako statické řezy v `public/assets/fonts/`
  (z proměnných fontů Google Fonts přes `fonttools varLib.instancer … wght=700`), protože pdf-lib proměnné fonty neumí.
- Zlaté přechody textu a štítku: `public/assets/voucher-gold.png`, `voucher-gold-dark.png`, `voucher-pill.png` (svislé proužky 4 px).
