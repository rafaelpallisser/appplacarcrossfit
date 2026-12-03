-- Aditivo e idempotente — pode rodar de novo sem quebrar nada
-- Permite ao organizador ocultar os resultados de uma prova do placar público
-- enquanto ainda está lançando (evita mostrar pontuações incompletas).
alter table public.provas add column if not exists mostrar_no_placar boolean not null default true;
