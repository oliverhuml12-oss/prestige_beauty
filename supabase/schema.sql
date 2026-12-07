-- Prestige Beauty: dárkové poukazy (MVP)
-- Spusťte celé v Supabase: SQL Editor → New query → vložit → Run.
-- Skript jde spustit znovu (nic nesmaže, ceník jen aktualizuje).

-- 1) Ceník procedur, na které jde koupit poukaz.
--    Ceny upravujte tady (Table Editor → voucher_procedures). Web si je načítá odsud
--    a cenu objednávky počítá databáze, takže ji nikdo nepodvrhne z prohlížeče.
create table if not exists public.voucher_procedures (
  id      text primary key,
  name    text not null,
  variant text,
  price   integer not null check (price > 0),
  sort    integer not null default 0,
  active  boolean not null default true
);

insert into public.voucher_procedures (id, name, variant, price, sort) values
  ('relax-60',         'Relax head spa',                 '60 minut',           1890, 10),
  ('relax-90',         'Relax head spa',                 '90 minut',           2890, 11),
  ('idenel-60',        'Prestige by Idenel',             '60 minut',           2990, 20),
  ('idenel-90',        'Prestige by Idenel',             '90 minut',           3990, 21),
  ('parove-60',        'Prestige by Idenel pro dva',     '60 minut, pro dva',  4990, 30),
  ('parove-90',        'Prestige by Idenel pro dva',     '90 minut, pro dva',  6490, 31),
  ('parove-relax-60',  'Relax head spa pro dva',         '60 minut, pro dva',  3490, 32),
  ('parove-relax-90',  'Relax head spa pro dva',         '90 minut, pro dva',  4990, 33),
  ('peptaxel-jalu',    'Peptaxel + Meso Queen Jalu',     null,                 4800, 40),
  ('peptaxel-glutagen','Peptaxel + Glutagen',            null,                 5700, 41),
  ('peptaxel-exo19',   'Peptaxel + Richesse EXO19',      null,                 6900, 42),
  ('peptaxel-collaone','Peptaxel + Colla’One',           null,                 6900, 43),
  ('renasculpt-1',     'RenaSculpt',                     '1 partie, 30 minut', 1790, 50),
  ('maderoterapie-30', 'Přístrojová maderoterapie',      '30 minut',           1490, 60)
on conflict (id) do update set
  name = excluded.name, variant = excluded.variant, price = excluded.price, sort = excluded.sort;

-- 2) Kdo je admin. Uživatele vytvoříte v Authentication → Users, pak ho sem přidáte (viz README).
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

-- 3) Objednávky poukazů.
create sequence if not exists public.voucher_order_no start 1001;

create table if not exists public.vouchers (
  id             uuid primary key default gen_random_uuid(),
  order_no       bigint not null unique default nextval('public.voucher_order_no'), -- číslo objednávky = variabilní symbol
  code           text not null unique,                                             -- kód na poukazu, zákazník ho uvidí až v PDF
  created_at     timestamptz not null default now(),
  kind           text not null check (kind in ('value', 'procedure')),
  procedure_id   text references public.voucher_procedures (id),
  procedure_name text,           -- název a varianta v době objednávky (kdyby se ceník změnil)
  price          integer not null check (price > 0),
  buyer_name     text not null,
  buyer_email    text not null,
  buyer_phone    text,
  paid           boolean not null default false,
  paid_at        timestamptz,
  issued_at      timestamptz,    -- kdy se poprvé vygenerovalo PDF
  valid_until    date,
  redeemed_at    timestamptz,    -- kdy byl poukaz v salonu uplatněn
  dedication     text            -- věnování na poukaz, např. "Pro Janu"
);
alter table public.vouchers add column if not exists dedication text;
alter table public.vouchers add column if not exists redeemed_at timestamptz;
alter sequence public.voucher_order_no owned by public.vouchers.order_no;
create index if not exists vouchers_created_at_idx on public.vouchers (created_at desc);

-- 4) Zabezpečení: veřejnost nesmí číst ani měnit tabulky přímo.
alter table public.voucher_procedures enable row level security;
alter table public.admins             enable row level security;
alter table public.vouchers           enable row level security;

revoke all on public.voucher_procedures, public.admins, public.vouchers from anon, authenticated;
revoke all on sequence public.voucher_order_no from anon, authenticated;

-- Ceník smí číst kdokoli (jen aktivní položky), admin vidí vše.
grant select on public.voucher_procedures to anon, authenticated;
drop policy if exists "ceník čte kdokoli" on public.voucher_procedures;
create policy "ceník čte kdokoli" on public.voucher_procedures
  for select to anon, authenticated using (active or public.is_admin());

-- Objednávky vidí, mění a maže jen admin.
grant select, update, delete on public.vouchers to authenticated;
drop policy if exists "admin čte objednávky" on public.vouchers;
create policy "admin čte objednávky" on public.vouchers
  for select to authenticated using (public.is_admin());
drop policy if exists "admin mění objednávky" on public.vouchers;
create policy "admin mění objednávky" on public.vouchers
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin maže objednávky" on public.vouchers;
create policy "admin maže objednávky" on public.vouchers
  for delete to authenticated using (public.is_admin());

-- Admin smí zjistit, že je admin (stránka admin.html to ověřuje po přihlášení).
grant select on public.admins to authenticated;
drop policy if exists "admin vidí sám sebe" on public.admins;
create policy "admin vidí sám sebe" on public.admins
  for select to authenticated using (user_id = auth.uid());

-- 5) Jediná cesta, jak může veřejný web vytvořit objednávku.
--    Ověří údaje, cenu vezme z ceníku (nebo zkontroluje zadanou částku) a vrátí číslo objednávky.
drop function if exists public.order_voucher(text, integer, text, text, text, text);
create or replace function public.order_voucher(
  p_kind text,
  p_amount integer,
  p_procedure text,
  p_name text,
  p_email text,
  p_phone text,
  p_dedication text default null
) returns table (order_no bigint, price integer)
language plpgsql security definer set search_path = public
as $$
declare
  v_price integer;
  v_proc  text;
  v_code  text;
  v_no    bigint;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- bez 0/O a 1/I
  i int;
begin
  p_name  := nullif(btrim(p_name), '');
  p_email := lower(nullif(btrim(p_email), ''));
  p_phone := nullif(btrim(p_phone), '');
  p_dedication := nullif(btrim(p_dedication), '');

  if p_name is null or length(p_name) > 120 then raise exception 'invalid_name'; end if;
  if p_email is null or length(p_email) > 200 or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_email';
  end if;
  if p_phone is not null and (length(p_phone) > 30 or p_phone !~ '^[0-9+ ()/-]+$') then
    raise exception 'invalid_phone';
  end if;
  if p_dedication is not null and length(p_dedication) > 60 then raise exception 'invalid_dedication'; end if;

  if p_kind = 'value' then
    if p_amount is null or p_amount < 500 or p_amount > 50000 then raise exception 'invalid_amount'; end if;
    v_price := p_amount;
  elsif p_kind = 'procedure' then
    select vp.price, vp.name || coalesce(', ' || vp.variant, '')
      into v_price, v_proc
      from voucher_procedures vp where vp.id = p_procedure and vp.active;
    if v_price is null then raise exception 'invalid_procedure'; end if;
  else
    raise exception 'invalid_kind';
  end if;

  -- Hrubá pojistka proti spamu: max. 20 objednávek za 10 minut celkem.
  if (select count(*) from vouchers v where v.created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'too_many_orders';
  end if;

  loop
    v_code := 'PB-';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + (get_byte(uuid_send(gen_random_uuid()), 0) % 32), 1);
    end loop;
    exit when not exists (select 1 from vouchers v where v.code = v_code);
  end loop;

  insert into vouchers (code, kind, procedure_id, procedure_name, price, buyer_name, buyer_email, buyer_phone, dedication)
  values (v_code, p_kind, case when p_kind = 'procedure' then p_procedure end, v_proc, v_price, p_name, p_email, p_phone, p_dedication)
  returning vouchers.order_no into v_no;

  return query select v_no, v_price;
end;
$$;

revoke all on function public.order_voucher(text, integer, text, text, text, text, text) from public;
grant execute on function public.order_voucher(text, integer, text, text, text, text, text) to anon, authenticated;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;
