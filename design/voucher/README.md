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
