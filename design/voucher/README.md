# Dárkový poukaz – šablony

Grafika poukazu je Oliverova šablona z InDesignu (DL, 210 × 95 mm), převzatá 1:1:

- `public/assets/voucher/dl-web.pdf` – poukaz bez věnování, `dl-web-venovani.pdf` – s tahem štětcem pro věnování.
- `public/assets/voucher/dl-web.jpg`, `dl-web-venovani.jpg` – tytéž stránky vyrenderované pro náhled na webu:
  `pdftoppm -r 220 -jpeg -jpegopt quality=86 -singlefile dl-web.pdf dl-web`.

`public/voucher-pdf.js` vloží šablonu do PDF jako vektorovou stránku (pdf-lib `embedPdf`) a dopíše jen proměnné texty:
procedura nebo částka (Cinzel 900, měděný přechod `voucher-copper.png`), délka (Cinzel 700), věnování (EB Garamond Italic)
a kód poukazu svisle vedle textu o platnosti (Open Sans). Rozložení počítá `plan()`, které používá i náhled (`voucher.js`).

Při nové verzi šablony z InDesignu stačí vyměnit oba PDF a znovu vyrenderovat JPG; pokud se posune volné místo pro texty,
upravit `L.band`, `L.cx`, `L.ded` a `L.code` ve `voucher-pdf.js`.

## Tisková verze

`public/assets/voucher/dl-print.pdf` je Oliverův tiskový export (3 stránky, 637,276 × 311,291 pt, spadávka, ořezové značky,
TrimBox 21 pt od kraje): přední strana, zadní strana s QR a stránka pro fólii. Z přední strany je odstraněná vzorová částka
„10.000 KČ“ (v obsahu stránky operátory 3499–4231 původního souboru: blok `/MC2` s texturou písma a efekty + `Do /Fm17`),
nic jiného se nezměnilo. Skript:

```python
import pikepdf
pdf = pikepdf.open('press.pdf'); p = pdf.pages[0]
ops = pikepdf.parse_content_stream(p)
p.Contents = pdf.make_stream(pikepdf.unparse_content_stream([x for i, x in enumerate(ops) if not 3499 <= i < 4232]))
pdf.remove_unreferenced_resources(); pdf.save('dl-print.pdf', compress_streams=True)
```

Admin (tlačítko „Tisková verze“) zkopíruje všechny 3 stránky beze změny (`copyPages`) a na přední stranu dopíše texty
posunuté o 21 pt; volné místo je `L.printBand` (přední tisková strana nemá kontakty, částka sedí níž).
Pro poukaz s věnováním zatím tiskový podklad není (tlačítko je neaktivní s nápovědou).
