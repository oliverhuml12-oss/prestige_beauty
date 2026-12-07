-- Věnování na poukazu. Spusťte jednou v Supabase SQL Editoru (jde spustit i znovu).
-- Přidá sloupec, nový parametr objednávky (věnování z webu) a zápis změn věnování do historie.

alter table public.vouchers add column if not exists dedication text;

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
