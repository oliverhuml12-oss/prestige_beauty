# Podklady dárkového poukazu

Zdroj grafiky, kterou PDF (`public/voucher-pdf.js`) i náhled na `poukazy.html` jen skládají dohromady.

- `bg.html`: pozadí poukazu 595,28 × 396,85 pt bez textů (fotka polic `public/assets/police.webp` s teplým laděním, krémový přechod, zlaté saténové stuhy, zlaté logo `logo-gold.png`, linka pod nadpisem, podklad patičky).
- `brush.py` (`python3 design/voucher/brush.py`, potřebuje numpy + Pillow): béžový tah štětcem pod věnováním (320 × 66 pt, 1280 × 264 px, průhledný) → `bake-brush.png`.
- `bake.js` (`node design/voucher/bake.js`, potřebuje Playwright): vyrenderuje `bake-bg.png`.
  Potom `bake-bg.png` zmenšit na 2400 × 1600 → `public/assets/voucher-bg.jpg` (JPEG ~88) a `bake-brush.png` → `public/assets/voucher-brush.png`.
- Písma: Cinzel 600/700, Playfair Display 600 a EB Garamond Italic (věnování, zúžené na latinku) jako statické řezy v `public/assets/fonts/`
  (z proměnných fontů Google Fonts přes `fonttools varLib.instancer … wght=700`), protože pdf-lib proměnné fonty neumí.
- Zlaté přechody textu a štítku: `public/assets/voucher-gold.png`, `voucher-gold-dark.png`, `voucher-pill.png` (svislé proužky 4 px).

## Tisková verze (předloha DL)

Tlačítko „Tisková verze“ v adminu nepoužívá design PDF pro zákazníka, ale Oliverovu tiskovou předlohu DL z InDesignu:
`public/assets/voucher/dl-print.pdf` (2 stránky, 637,276 × 311,291 pt, TrimBox 21 pt od kraje, spadávka a ořezové značky):
přední strana a zadní strana s QR. Stránka pro lak je vynechaná. Z přední strany je odstraněná vzorová částka „10.000 KČ“
(operátory 3499–4231 původního obsahu stránky: blok `/MC2` + `Do /Fm17`):

```python
import pikepdf
pdf = pikepdf.open('press.pdf'); p = pdf.pages[0]
ops = pikepdf.parse_content_stream(p)
p.Contents = pdf.make_stream(pikepdf.unparse_content_stream([x for i, x in enumerate(ops) if not 3499 <= i < 4232]))
del pdf.pages[2]
pdf.remove_unreferenced_resources(); pdf.save('dl-print.pdf', compress_streams=True)
```

`public/voucher-print.js` stránky zkopíruje beze změny (`copyPages`) a na přední stranu dopíše proceduru nebo částku
(Cinzel 900, měděný přechod `voucher-copper.png`), délku (Cinzel 700) a kód svisle u textu o platnosti (Open Sans).
Předloha nemá místo pro věnování, takže u poukazu s věnováním je tlačítko zatím neaktivní.
