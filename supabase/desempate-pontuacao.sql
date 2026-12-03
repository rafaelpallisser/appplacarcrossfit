-- Desempate manual por pontuação: quando dois ou mais atletas lançam exatamente o
-- mesmo valor numa pontuação específica, o organizador define quem vem primeiro e
-- por quê (os critérios finos do regulamento não são calculados pelo app). Aditivo e
-- idempotente — pode rodar de novo sem quebrar nada.

alter table resultados add column if not exists ordem_desempate int;
alter table resultados add column if not exists observacao_desempate text;
