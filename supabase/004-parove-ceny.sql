-- Prestige: nové ceny párového head spa (7. 12. 2026, schválil Jindra).
-- Supabase → SQL Editor → New query → vložit → Run. Jde spustit opakovaně.
insert into public.voucher_procedures (id, name, variant, price, sort) values
  ('parove-60',       'Prestige by Idenel pro dva', '60 minut, pro dva', 4990, 30),
  ('parove-90',       'Prestige by Idenel pro dva', '90 minut, pro dva', 6490, 31),
  ('parove-relax-60', 'Relax head spa pro dva',     '60 minut, pro dva', 3490, 32),
  ('parove-relax-90', 'Relax head spa pro dva',     '90 minut, pro dva', 4990, 33)
on conflict (id) do update set
  name = excluded.name, variant = excluded.variant, price = excluded.price, sort = excluded.sort;
