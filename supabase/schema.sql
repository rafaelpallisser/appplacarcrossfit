-- Placar CrossFit: esquema do banco (Supabase / Postgres).
-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar de novo sem quebrar nada.

-- ───────────── Tabelas ─────────────

create table if not exists public.campeonato (
  id uuid primary key default gen_random_uuid(),
  nome text not null default 'Campeonato',
  criado_em timestamptz not null default now()
);

insert into public.campeonato (nome)
select 'Campeonato'
where not exists (select 1 from public.campeonato);

create table if not exists public.provas (
  id uuid primary key default gen_random_uuid(),
  campeonato_id uuid not null references public.campeonato(id) on delete cascade,
  nome text not null,
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);

create table if not exists public.pontuacoes (
  id uuid primary key default gen_random_uuid(),
  prova_id uuid not null references public.provas(id) on delete cascade,
  nome text not null,
  tipo text not null check (tipo in ('tempo','reps','carga','distancia','pontos','tempo_ou_reps')),
  melhor text not null default 'maior' check (melhor in ('menor','maior')),
  peso numeric not null default 1 check (peso > 0),
  reps_por_round int check (reps_por_round is null or reps_por_round > 0),
  ordem int not null default 0
);

create table if not exists public.atletas (
  id uuid primary key default gen_random_uuid(),
  campeonato_id uuid not null references public.campeonato(id) on delete cascade,
  nome text not null,
  divisao text not null default ''
);

create table if not exists public.resultados (
  id uuid primary key default gen_random_uuid(),
  pontuacao_id uuid not null references public.pontuacoes(id) on delete cascade,
  atleta_id uuid not null references public.atletas(id) on delete cascade,
  valor numeric not null,
  terminou boolean,
  atualizado_em timestamptz not null default now(),
  unique (pontuacao_id, atleta_id)
);

create index if not exists resultados_atleta_idx on public.resultados (atleta_id);
create index if not exists pontuacoes_prova_idx on public.pontuacoes (prova_id);
create index if not exists provas_campeonato_idx on public.provas (campeonato_id);
create index if not exists atletas_campeonato_idx on public.atletas (campeonato_id);

create table if not exists public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  papel text not null default 'pendente' check (papel in ('pendente','organizador','admin')),
  criado_em timestamptz not null default now()
);

-- ───────────── Perfil automático para cada novo cadastro ─────────────

create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfis (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.criar_perfil();

-- Perfis de quem já tinha conta antes de rodar este script.
insert into public.perfis (id, email)
select id, email from auth.users
on conflict (id) do nothing;

-- ───────────── Funções de papel ─────────────

create or replace function public.papel_atual()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select papel from public.perfis where id = auth.uid()
$$;

create or replace function public.eh_organizador()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.papel_atual() in ('organizador','admin'), false)
$$;

create or replace function public.eh_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.papel_atual() = 'admin', false)
$$;

-- ───────────── Segurança (RLS) ─────────────
-- Todos leem o placar. Só organizador/admin grava. Só admin muda papéis.

alter table public.campeonato enable row level security;
alter table public.provas enable row level security;
alter table public.pontuacoes enable row level security;
alter table public.atletas enable row level security;
alter table public.resultados enable row level security;
alter table public.perfis enable row level security;

do $$
declare t text;
begin
  foreach t in array array['campeonato','provas','pontuacoes','atletas','resultados']
  loop
    execute format('drop policy if exists "leitura publica" on public.%I', t);
    execute format('create policy "leitura publica" on public.%I for select using (true)', t);

    execute format('drop policy if exists "organizador grava" on public.%I', t);
    execute format('create policy "organizador grava" on public.%I for all using (public.eh_organizador()) with check (public.eh_organizador())', t);
  end loop;
end $$;

drop policy if exists "ver proprio perfil ou admin" on public.perfis;
create policy "ver proprio perfil ou admin" on public.perfis
  for select using (id = auth.uid() or public.eh_admin());

drop policy if exists "admin altera perfis" on public.perfis;
create policy "admin altera perfis" on public.perfis
  for update using (public.eh_admin()) with check (public.eh_admin());

-- ───────────── Primeiro administrador ─────────────
-- 1) Crie sua conta pelo app (tela "Entrar" > "Criar conta").
-- 2) Rode a linha abaixo trocando pelo seu e-mail:
--
--   update public.perfis set papel = 'admin' where email = 'seu@email.com';
