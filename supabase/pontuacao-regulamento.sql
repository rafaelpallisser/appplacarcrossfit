-- Sistema de pontuação alternativo (regulamento): soma das colocações, menor vence.
-- Aditivo e idempotente — pode rodar de novo sem quebrar nada. Todo campeonato já
-- existente continua no modo "tabela_b" (comportamento de hoje) até o organizador
-- trocar manualmente em /admin.

alter table campeonato add column if not exists sistema_pontuacao text not null default 'tabela_b'
  check (sistema_pontuacao in ('tabela_b', 'soma_colocacoes'));

alter table atletas add column if not exists ordem_desempate_manual int;
