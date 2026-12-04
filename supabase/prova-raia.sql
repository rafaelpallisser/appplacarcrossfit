-- Aditivo e idempotente — pode rodar de novo sem quebrar nada
-- Permite que uma raia específica registre o atleta numa prova diferente da
-- prova padrão da bateria (ex.: atleta atrasado faz a Prova 1 durante o
-- horário da Prova 2 de outra categoria, porque é quando ele consegue chegar).
-- Quando nulo (padrão), a raia usa a prova da própria bateria, como sempre.
alter table public.bateria_raias add column if not exists prova_id uuid references public.provas(id) on delete set null;
