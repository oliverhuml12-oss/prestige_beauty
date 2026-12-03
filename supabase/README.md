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

## 3. Admin účet
1. Authentication → Users → **Add user → Create new user**
   - e-mail: `admin@prestigebeautysalon.cz` (do přihlášení pak stačí psát jen `admin`, doménu doplní `config.js`)
   - heslo: silné, aspoň 12 znaků. Supabase krátká hesla jako `admin` ani nepřijme (minimum je 6 znaků).
   - zaškrtnout **Auto Confirm User**
2. SQL Editor:
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'admin@prestigebeautysalon.cz';
   ```
3. Authentication → Sign In / Providers → vypnout **Allow new users to sign up**. (I kdyby zůstalo zapnuté, cizí účet data neuvidí, ale není důvod registrace nechávat otevřené.)

Dalšího admina přidáte stejně: vytvořit uživatele a vložit ho do `admins`.

## Jak to funguje
- Zákazník vybere částku (500 až 50 000 Kč) nebo ošetření, vyplní jméno, e-mail a telefon a odešle. Dostane číslo objednávky (od 1001), které slouží jako variabilní symbol.
- Cenu počítá databáze z tabulky `voucher_procedures`, z prohlížeče ji nejde podvrhnout. Ceny a nabídku upravíte v Table Editoru (`active = false` ošetření skryje).
- Veřejnost umí jen vytvořit objednávku. Číst, měnit a mazat objednávky smí jen přihlášený admin (Row Level Security).
- V adminu: zaškrtnout **Zaplaceno** → zpřístupní se **Stáhnout PDF**. Při prvním stažení se poukazu nastaví platnost (`voucherValidMonths` v `config.js`, teď 6 měsíců). Další stažení vytvoří stejný poukaz.
- Když zákazník poukaz uplatní v salonu, zaškrtněte **Využito** (dohledáte ho podle kódu ve vyhledávání). Poukaz pak nejde použít znovu bez povšimnutí.
- E-mail zákazníkovi (platební údaje, pak PDF) zatím posíláte ručně, e-mail v adminu je odkaz.
- Pojistka proti spamu: skryté pole pro roboty a max. 20 objednávek za 10 minut.

## Co zatím chybí (další kroky)
- Upozornění e-mailem, když přijde objednávka (Supabase Database Webhook + e-mailová služba).
- Automatický e-mail s platebními údaji / QR platbou a s PDF po zaplacení.
- Stránka se zásadami ochrany osobních údajů a obchodními podmínkami poukazů (platnost, vrácení).
