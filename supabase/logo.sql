-- Logo da box: bucket público de Storage + coluna com a URL atual em campeonato.
-- Aditivo e idempotente — pode rodar de novo sem quebrar nada.

insert into storage.buckets (id, name, public)
values ('logos', 'logos', true)
on conflict (id) do nothing;

drop policy if exists "leitura publica logos" on storage.objects;
create policy "leitura publica logos" on storage.objects
  for select using (bucket_id = 'logos');

drop policy if exists "organizador grava logos" on storage.objects;
create policy "organizador grava logos" on storage.objects
  for all using (bucket_id = 'logos' and public.eh_organizador())
  with check (bucket_id = 'logos' and public.eh_organizador());

alter table public.campeonato add column if not exists logo_url text;
