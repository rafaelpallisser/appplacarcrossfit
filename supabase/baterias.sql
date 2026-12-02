alter table campeonato add column if not exists data_evento date;
alter table campeonato add column if not exists atraso_min int not null default 0;

create table if not exists baterias (
  id uuid primary key default gen_random_uuid(),
  campeonato_id uuid not null references campeonato(id) on delete cascade,
  prova_id uuid not null references provas(id) on delete cascade,
  numero int not null,
  divisao text not null,
  aquecimento time not null,
  inicio time not null,
  status text not null default 'agendada' check (status in ('agendada','em_andamento','concluida')),
  unique (campeonato_id, numero)
);

create table if not exists bateria_raias (
  id uuid primary key default gen_random_uuid(),
  bateria_id uuid not null references baterias(id) on delete cascade,
  raia int not null check (raia between 1 and 20),
  atleta_id uuid not null references atletas(id) on delete cascade,
  unique (bateria_id, raia),
  unique (bateria_id, atleta_id)
);

alter table baterias enable row level security;
alter table bateria_raias enable row level security;

drop policy if exists "leitura publica" on baterias;
create policy "leitura publica" on baterias for select using (true);
drop policy if exists "organizador grava" on baterias;
create policy "organizador grava" on baterias for all using (eh_organizador()) with check (eh_organizador());

drop policy if exists "leitura publica" on bateria_raias;
create policy "leitura publica" on bateria_raias for select using (true);
drop policy if exists "organizador grava" on bateria_raias;
create policy "organizador grava" on bateria_raias for all using (eh_organizador()) with check (eh_organizador());
