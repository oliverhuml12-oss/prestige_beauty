# Prestige Beauty Salon

Static homepage (design direction A · Len), served by Cloudflare Workers from `public/`.

- `public/index.html`: hero slider (HeadSpa, Pleť, Tělo, Poukazy), service categories, reviews, about and contact
- `public/styles.css`: styles; colours from the brand manual (taupe #C39B7C, linen #FFF1E6)
- `public/headspa.html`: HeadSpa category page (intro, expandable rituals with duration / pro dva options, FAQ). Skeleton for the other category pages.
- `public/main.js`: tab switching for the hero slider; ritual accordion and price switching on category pages
- `public/poukazy.html` + `voucher.js`: gift voucher order form (amount or treatment, buyer details) → Supabase
- `public/admin.html` + `admin.js` + `voucher-pdf.js`: voucher admin (Supabase Auth login, paid / used checkboxes, PDF voucher). Libraries self-hosted in `public/vendor/`, PDF fonts in `public/assets/fonts/`
- `design/voucher/`: zdroj grafiky poukazu (stuhy, tah štětcem) a skript, který z ní dělá `voucher-bg.jpg` a `voucher-brush.png`
- `src/worker.js`: serves the admin only on admin.<domain> (404 for /admin on the main domain; workers.dev keeps /admin for previews)
- `public/config.js`: Supabase URL + public key. Setup steps in `supabase/README.md`, schema in `supabase/schema.sql`
- Colour `--olive` is a rare highlight (small tags only).

Preview locally: `npx wrangler dev`, or `python3 -m http.server -d public`.

Before launch: replace the sample reviews with real Google reviews, point the "Rezervovat" buttons at the booking system, and remove `noindex`.
