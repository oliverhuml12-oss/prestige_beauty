-- Novinky (stránka novinky.html + pruh na úvodní stránce) a jejich správa v adminu.
-- Spustit jednou v Supabase: SQL Editor → vložit celý soubor → Run. Jde spustit i opakovaně.
-- Potřebuje funkci public.is_admin() ze schema.sql.

create table if not exists public.news (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 1 and 160),
  subtitle     text check (char_length(subtitle) <= 300),
  body         text check (char_length(body) <= 20000),
  image_url    text,
  image_path   text,            -- cesta souboru v úložišti "novinky" (kvůli mazání)
  published    boolean not null default true,
  published_on date not null default current_date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists news_published_on_idx on public.news (published_on desc, created_at desc);

alter table public.news enable row level security;

-- Veřejnost čte jen zveřejněné novinky, admin vidí i skryté.
drop policy if exists "novinky čte kdokoli" on public.news;
create policy "novinky čte kdokoli" on public.news
  for select to anon, authenticated using (published or public.is_admin());

drop policy if exists "admin přidává novinky" on public.news;
create policy "admin přidává novinky" on public.news
  for insert to authenticated with check (public.is_admin());

drop policy if exists "admin mění novinky" on public.news;
create policy "admin mění novinky" on public.news
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin maže novinky" on public.news;
create policy "admin maže novinky" on public.news
  for delete to authenticated using (public.is_admin());

grant select on public.news to anon, authenticated;
grant insert, update, delete on public.news to authenticated;

create or replace function public.news_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists news_touch on public.news;
create trigger news_touch before update on public.news
  for each row execute function public.news_touch();

-- Fotky: veřejné úložiště "novinky" (max 5 MB, jen obrázky). Nahrávat a mazat smí jen admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('novinky', 'novinky', true, 5242880, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admin nahrává fotky novinek" on storage.objects;
create policy "admin nahrává fotky novinek" on storage.objects
  for insert to authenticated with check (bucket_id = 'novinky' and public.is_admin());

drop policy if exists "admin mění fotky novinek" on storage.objects;
create policy "admin mění fotky novinek" on storage.objects
  for update to authenticated using (bucket_id = 'novinky' and public.is_admin());

drop policy if exists "admin maže fotky novinek" on storage.objects;
create policy "admin maže fotky novinek" on storage.objects
  for delete to authenticated using (bucket_id = 'novinky' and public.is_admin());

-- Mazání souborů v Supabase Storage potřebuje i právo je číst.
drop policy if exists "admin čte fotky novinek" on storage.objects;
create policy "admin čte fotky novinek" on storage.objects
  for select to authenticated using (bucket_id = 'novinky' and public.is_admin());
