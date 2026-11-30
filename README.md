# Prestige Beauty Salon

Static homepage (design direction A · Len), served by Cloudflare Workers from `public/`.

- `public/index.html`: hero slider (HeadSpa, Pleť, Tělo, Poukazy), service categories, reviews, about and contact
- `public/styles.css`: styles; colours from the brand manual (taupe #C39B7C, linen #FFF1E6)
- `public/headspa.html`: HeadSpa category page (intro, expandable rituals with duration / pro dva options, FAQ). Skeleton for the other category pages.
- `public/main.js`: tab switching for the hero slider; ritual accordion and price switching on category pages
- Colour `--olive` is a rare highlight (small tags only).

Preview locally: `npx wrangler dev`, or `python3 -m http.server -d public`.

Before launch: replace the sample reviews with real Google reviews, point the "Rezervovat" buttons at the booking system, and remove `noindex`.
