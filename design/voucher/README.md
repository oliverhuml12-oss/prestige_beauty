# Podklady dárkového poukazu

Zdroj grafiky, kterou PDF (`public/voucher-pdf.js`) i náhled na `poukazy.html` jen skládají dohromady.

- `v.html`: celý poukaz v HTML/SVG (krémový závoj, zlaté stuhy, tah štětcem). `?t=RELAX|HEAD SPA&s=36&pill=60 MINUT&d=Pro Janu` ukáže ukázku.
- `voucher-bg.jpg`: fotka polic s přechodem do krémové (vstup).
- `bake.js` (`node design/voucher/bake.js`, potřebuje Playwright): vyrenderuje `bake-bg.png` (pozadí bez textů: fotka, stuhy, zlaté logo, linka pod nadpisem, podklad patičky) a `bake-brush.png` (tah štětcem, průhledný).
  Potom zmenšit na 2400 × 1600 → `public/assets/voucher-bg.jpg` a 1400 × 320 → `public/assets/voucher-brush.png`.
- `fonts/Cinzel.ttf` je proměnný font; web a PDF používají statické řezy `public/assets/fonts/Cinzel-500.ttf` a `Cinzel-600.ttf`
  (`fonttools varLib.instancer Cinzel.ttf wght=600 -o Cinzel-600.ttf`), protože pdf-lib proměnné fonty neumí.
