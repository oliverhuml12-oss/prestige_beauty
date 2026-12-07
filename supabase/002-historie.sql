-- Historie změn poukazů: kdo, co a kdy změnil. Zapisuje ji sama databáze (trigger),
-- takže ji nejde obejít ani upravit z prohlížeče. Admin ji jen čte.
-- Spusťte jednou v SQL Editoru (jde spustit i znovu).

create table if not exists public.voucher_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  voucher_id uuid,          -- bez vazby, aby záznam zůstal i po smazání objednávky
  order_no   bigint,
  user_id    uuid,
  user_email text,          -- prázdné = zákazník z webu
  action     text not null, -- created / paid / unpaid / issued / redeemed / unredeemed / deleted
  detail     text
);
create index if not exists voucher_log_at_idx on public.voucher_log (at desc);

alter table public.voucher_log enable row level security;
revoke all on public.voucher_log from anon, authenticated;
grant select on public.voucher_log to authenticated;
drop policy if exists "admin čte historii" on public.voucher_log;
create policy "admin čte historii" on public.voucher_log
  for select to authenticated using (public.is_admin());

create or replace function public.log_voucher_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_email text;
  v_row   public.vouchers;
begin
  if v_uid is not null then
    select email into v_email from auth.users where id = v_uid;
  end if;

  if tg_op = 'INSERT' then
    insert into voucher_log (voucher_id, order_no, user_id, user_email, action, detail)
    values (new.id, new.order_no, v_uid, v_email, 'created',
            coalesce(new.procedure_name, 'Hodnota') || ', ' || new.price || ' Kč, ' || new.buyer_name);
    return new;
  end if;

  if tg_op = 'DELETE' then
    insert into voucher_log (voucher_id, order_no, user_id, user_email, action, detail)
    values (old.id, old.order_no, v_uid, v_email, 'deleted',
            coalesce(old.procedure_name, 'Hodnota') || ', ' || old.price || ' Kč, ' || old.buyer_name || ', ' || old.buyer_email);
    return old;
  end if;

  if new.paid is distinct from old.paid then
    insert into voucher_log (voucher_id, order_no, user_id, user_email, action)
    values (new.id, new.order_no, v_uid, v_email, case when new.paid then 'paid' else 'unpaid' end);
  end if;
  if old.issued_at is null and new.issued_at is not null then
    insert into voucher_log (voucher_id, order_no, user_id, user_email, action, detail)
    values (new.id, new.order_no, v_uid, v_email, 'issued', new.code || ', platí do ' || to_char(new.valid_until, 'FMDD. FMMM. YYYY'));
  end if;
  if new.dedication is distinct from old.dedication then
    insert into voucher_log (voucher_id, order_no, user_id, user_email, action, detail)
    values (new.id, new.order_no, v_uid, v_email, 'dedication', coalesce(new.dedication, '(bez věnování)'));
  end if;
  if new.redeemed_at is distinct from old.redeemed_at then
    insert into voucher_log (voucher_id, order_no, user_id, user_email, action)
    values (new.id, new.order_no, v_uid, v_email, case when new.redeemed_at is not null then 'redeemed' else 'unredeemed' end);
  end if;
  return new;
end;
$$;

revoke all on function public.log_voucher_change() from public, anon, authenticated;

drop trigger if exists vouchers_log on public.vouchers;
create trigger vouchers_log
  after insert or update or delete on public.vouchers
  for each row execute function public.log_voucher_change();
