# Dárkové poukazy: napojení na Supabase

Web: `poukazy.html` (objednávka), `admin.html` (správa, na webu není odkaz). Bez napojení stránka poukazů funguje jako náhled, ale objednávku neodešle.

## 1. Založit projekt
1. supabase.com → New project (region Frankfurt `eu-central-1`, kvůli GDPR a rychlosti).
2. SQL Editor → New query → vložit celý `schema.sql` → **Run**. Vytvoří tabulky, ceník procedur, zabezpečení a funkci pro objednávky.

## 2. Napojit web
Project Settings → API (nebo tlačítko **Connect**) → zkopírovat:
- **Project URL** → `supabaseUrl` v `public/config.js`
- **anon public** klíč (nebo **publishable** `sb_publishable_…`) → `supabaseKey`

Tyto dva údaje jsou veřejné, to je v pořádku. **Klíč `service_role` / `secret` nikdy do webu nedávejte.**

## 2b. Historie změn
SQL Editor → vložit `002-historie.sql` → Run. Od té chvíle databáze sama zapisuje každou novou objednávku, změnu Zaplaceno / Využito, vygenerování poukazu a smazání: kdo, co a kdy. V adminu je to pod **Historie změn**. Z prohlížeče ji nejde upravit ani smazat.

Historie ukazuje přihlášený účet. Když se všichni přihlašují jako `admin`, uvidíte jen „admin“. Kdo chce vidět konkrétní osobu, založí každému vlastní účet (níže).

## 2c. Věnování
SQL Editor → vložit `003-venovani.sql` → Run. Přidá věnování (zákazník ho může napsat ve formuláři, admin ho upraví) a zápis jeho změn do historie. Dokud to nespustíte, objednávky fungují dál, jen bez věnování.

## 2d. Novinky
SQL Editor → vložit `006-novinky.sql` → Run. Vytvoří tabulku novinek a úložiště fotek `novinky` (Storage). Pak v adminu přepněte nahoře na **Novinky** → **Přidat novinku**: nadpis, podnadpis, text (odstavce oddělte prázdným řádkem), fotka, datum a zaškrtnutí Zveřejnit na webu.
- Web: `novinky.html` (rozklikávací karty, nejnovější otevřená) a pruh s nejnovější novinkou pod hero na úvodní stránce. Dokud žádná zveřejněná novinka není, pruh se nezobrazí.
- Fotku admin před nahráním zmenší (max 1800 px, WebP). Při smazání novinky nebo výměně fotky se stará fotka z úložiště smaže.
- Odkaz na jednu novinku: `novinky.html#novinka-xxxxxxxx` (prvních 8 znaků id).

## 2e. E-mail zákazníkovi s platebními údaji
Po objednávce pošle Worker (`src/order.js`) přes [Brevo](https://www.brevo.com) zákazníkovi poděkování, částku, číslo účtu, variabilní symbol a QR platbu. Zdarma do 300 e-mailů denně, bez zásahu do DNS. Pod e-mailem je v bezplatné verzi nálepka „Sent with Brevo“.
1. Založit účet na brevo.com. E-mail z registrace slouží jako odesílatel. U adres typu Gmail ho Brevo nahradí vlastní doménou (`jmeno@….t-sender-sib.com`), část před zavináčem zůstane vidět.
2. Settings → SMTP & API → API Keys & MCP → Generate API key, Expiry bez omezení. Klíč, který 90 dní nic neodešle, Brevo vypne.
3. Settings → Security → Authorized IPs → u API keys blokování vypnout (Deactivate for API). Cloudflare odesílá z měnících se IP adres a Brevo by je jinak časem začalo odmítat.
4. Cloudflare → Workers & Pages → prestige-beauty → Settings → Variables and Secrets → Add, typ **Secret**: `BREVO_API_KEY` (klíč) a `MAIL_FROM` (e-mail z registrace) → **Deploy**. Musí to být Secret, obyčejnou proměnnou by další nasazení webu smazalo.
5. Ve `wrangler.jsonc` vyplnit `BANK_ACCOUNT` (číslo účtu) a `PAYMENT_DAYS` (splatnost ve dnech). Číslo účtu s překlepem neprojde kontrolou a e-mail se neposílá.

Odpovědi zákazníků chodí na `MAIL_REPLY_TO`. Jestli Brevo e-mail převzalo, je vidět v upozornění na objednávku (řádek Platební údaje zákazníkovi). Doručení ukazuje Brevo → Transactional → Logs, chyby Cloudflare → Logs.
Kdyby e-maily padaly do spamu, pomůže ověřit v Brevu vlastní doménu a dát adresu na ní do `MAIL_FROM`.

## Admin na subdoméně admin.<doména>
Worker (`src/worker.js`) podává admin jen na `admin.<doména>/`. Na hlavní doméně vrací `/admin` chybu 404. Na `*.workers.dev` admin funguje dál pod `/admin` (náhled).
Nastavení v Cloudflare (doména musí mít DNS v Cloudflare): Workers & Pages → prestige-beauty → Settings → Domains & Routes → Add → Custom domain → `admin.<doména>` (stejně jako hlavní doména webu). DNS záznam a certifikát vytvoří Cloudflare sám.
Subdoména jen schová adresu, data chrání přihlášení a pravidla v Supabase.

## Kde jsou přihlašovací údaje
V Supabase projektu: **Authentication → Users**. Heslo je uložené jen jako hash (bcrypt), v kódu webu ani v gitu není. Heslo `admin` je ovšem napsané v `admin-user.sql`, a repozitář je veřejný, takže ho před ostrým provozem změňte.

## 3. Admin účet
**Test (admin / admin):** SQL Editor → vložit `admin-user.sql` → Run. Založí uživatele `admin@prestigebeautysalon.cz` s heslem `admin` a dá mu práva admina. V přihlášení stačí napsat `admin`.

Pro ostrý provoz heslo změňte (v `admin-user.sql` přepsat `v_pass` a spustit znovu): admin.html je veřejně dostupná a admin/admin by kdokoli uhodl a viděl kontakty kupujících.

Pak Authentication → Sign In / Providers → vypnout **Allow new users to sign up**. (I kdyby zůstalo zapnuté, cizí účet data neuvidí.)

Dalšího admina: Authentication → Users → Add user, a pak
```sql
insert into public.admins (user_id) select id from auth.users where email = 'jmeno@domena.cz';
```

## Jak to funguje
- Zákazník vybere částku (500 až 50 000 Kč) nebo ošetření, vyplní jméno, e-mail a telefon a odešle. Dostane číslo objednávky (od 1001), které slouží jako variabilní symbol.
- Cenu počítá databáze z tabulky `voucher_procedures`, z prohlížeče ji nejde podvrhnout. Ceny a nabídku upravíte v Table Editoru (`active = false` ošetření skryje).
- Veřejnost umí jen vytvořit objednávku. Číst, měnit a mazat objednávky smí jen přihlášený admin (Row Level Security).
- V adminu: zaškrtnout **Zaplaceno** → zpřístupní se **Stáhnout PDF**. Při prvním stažení se poukazu nastaví platnost (`voucherValidMonths` v `config.js`, teď 6 měsíců). Další stažení vytvoří stejný poukaz.
- Když zákazník poukaz uplatní v salonu, zaškrtněte **Využito** (dohledáte ho podle kódu ve vyhledávání). Poukaz pak nejde použít znovu bez povšimnutí.
- Platební údaje posílá zákazníkovi web sám (část 2e). PDF po zaplacení posíláte ručně, e-mail v adminu je odkaz.
- Pojistka proti spamu: skryté pole pro roboty a max. 20 objednávek za 10 minut.

## Co zatím chybí (další kroky)
- Automatický e-mail s PDF po zaplacení.
- Stránka se zásadami ochrany osobních údajů a obchodními podmínkami poukazů (platnost, vrácení).
