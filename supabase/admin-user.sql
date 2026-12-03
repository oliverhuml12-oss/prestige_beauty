-- Testovací admin: přihlášení "admin" / "admin" (v adminu stačí napsat jméno, doménu doplní config.js).
-- Supabase přes dashboard tak krátké heslo nepovolí, proto se účet zakládá přímo tady.
-- Pro ostrý provoz heslo změňte: Authentication → Users → uživatel → Send password recovery,
-- nebo spusťte znovu s jiným heslem v proměnné v_pass.
do $$
declare
  v_email text := 'admin@prestigebeautysalon.cz';
  v_pass  text := 'admin';
  v_id    uuid;
begin
  select id into v_id from auth.users where email = v_email;

  if v_id is null then
    v_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
      extensions.crypt(v_pass, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text,
            jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
            'email', now(), now(), now());
  else
    update auth.users set encrypted_password = extensions.crypt(v_pass, extensions.gen_salt('bf')), updated_at = now()
    where id = v_id;
  end if;

  insert into public.admins (user_id) values (v_id) on conflict do nothing;
end $$;
