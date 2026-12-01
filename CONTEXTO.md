# Contexto do projeto (para continuar o desenvolvimento em outra ferramenta)

Leia este arquivo antes de alterar o código. O README.md explica como publicar. Este explica por que o código é como é.

## Objetivo

Placar de campeonato de CrossFit para um primeiro evento, sem cobrança de inscrição. Inscrições já estão feitas. O app só precisa de: cadastro de provas (cada prova com uma ou mais pontuações), lançamento de resultados e leaderboard visível para todos (atletas, coaches e público). Se der certo, o plano é migrar para hospedagem paga.

Dono do projeto: Rafael. Idioma da interface e da conversa: português do Brasil.

## Decisões já tomadas (não mudar sem combinar)

- **Stack:** Next.js (App Router) na Vercel + Supabase (Postgres e Auth). Tudo gratuito por enquanto. Sem Tailwind: CSS puro em `src/app/globals.css`.
- **Acesso:** placar público sem login. Organizadores criam conta, ficam "pendentes" e o admin aprova em `/admin/organizadores`.
- **Placar:** atualiza a cada 10 s por consulta a `/api/placar` (cache de 10 s na CDN). Sem Realtime no público, para não estourar o limite de 200 conexões do Supabase gratuito.
- **Pontuação (tabela B):** 1º = 100, 2º = 95, 3º = 90... de 5 em 5, mínimo 0. Maior total lidera.
- **Desempate:** mais 1º lugares nas provas (colocação na prova), depois 2º, 3º... Persistindo, divide a posição.
- **Várias pontuações por prova:** cada uma é ranqueada separadamente por divisão. Pontos da prova = soma dos pontos × peso.
- **Time cap:** tipo `tempo_ou_reps`. Quem terminou vem à frente (menor tempo). Quem não terminou é ordenado por reps (maior vence). Em prova de rounds, "reps por round" permite lançar `rounds+reps` (ex.: `5+12`).
- **Divisões:** texto livre no cadastro do atleta ("Amador Masculino").
- **Termo:** "prova" (não "workout").
- **Visual:** preto, amarelo (#f6c90e) e branco, títulos em Barlow Condensed itálico caixa alta, inspirado nas artes do campeonato. Só tema escuro.
- **Marca/nome do campeonato:** vem da tabela `campeonato` (editável em `/admin`).

## Onde está cada coisa

```
supabase/schema.sql          tabelas, RLS, gatilho que cria perfil "pendente", funções de papel
src/lib/ranking/             calcular.ts (placar), parse.ts (lançamento), format.ts (exibição), testes
src/lib/lerLista.ts          leitura da lista "Nome; Divisão" (+ teste)
src/lib/supabase/            client.ts (navegador, criado sob demanda), dados.ts (leitura paginada)
src/app/api/placar/route.ts  calcula o placar no servidor, Cache-Control s-maxage=10
src/components/Placar.tsx    placar público (polling de 10 s)
src/components/AdminProvider.tsx  sessão, perfil, carga de dados, navegação do admin
src/components/ProvaForm.tsx      formulário de prova e pontuações
src/app/admin/*              início, provas, atletas, lançar, organizadores
```

## Regras que o código assume

- O cálculo do ranking vive só em `src/lib/ranking/calcular.ts`. O navegador não recalcula nada.
- A segurança real está nas políticas RLS do `schema.sql` (todos leem, só organizador/admin grava, só admin muda papéis). Esconder botões na tela não é segurança.
- O Supabase devolve no máximo 1000 linhas por consulta: use `lerTudo` em `dados.ts` para qualquer leitura nova.
- Valores de tempo são guardados em segundos. `tempo_ou_reps` usa `terminou = true` (valor em segundos) ou `false` (valor em reps).
- Não usar `alert`/`confirm`. Confirmações são feitas na própria tela (dois cliques).

## Estado atual

- Passam: `npm test` (24 testes), `npx tsc --noEmit`, `npx next build`.
- Verificado visualmente: placar público no celular e no desktop, com dados de exemplo e Supabase simulado.
- **Não testado contra um Supabase real:** login, aprovação de organizadores, políticas RLS, telas de admin. O README tem uma conferência de segurança para fazer após publicar.

## Limites conhecidos / próximos passos possíveis

1. Organizadores não veem os lançamentos de outros juízes em tempo real (só ao trocar de prova ou clicar em "Atualizar dados"). Se vários juízes lançarem ao mesmo tempo, considerar Supabase Realtime só na área admin.
2. Correções de resultado não têm histórico (só `atualizado_em`). Considerar tabela de auditoria.
3. Divisões são texto livre: "Amador Masculino" e "amador masculino" viram divisões diferentes. Considerar cadastro de divisões.
4. Um campeonato por banco na interface (o esquema já tem `campeonato_id`).
5. Melhorias de mobile no placar: as colunas das provas ficam à direita e exigem rolagem horizontal.
6. Modo telão (tela cheia, fonte maior, rolagem automática entre divisões).
7. Hospedagem: Vercel Hobby é só para uso não comercial. Reavaliar ao cobrar inscrição ou ter patrocínio. Supabase gratuito pausa o projeto após 1 semana sem atividade.

## Exemplo de provas do campeonato (para teste manual)

- Prova 1 (Amador): EMOM com wall balls até 100 reps e hang clean. Sugestão: pontuação "Wall balls" do tipo `tempo_ou_reps` e pontuação "Hang clean" do tipo `reps`.
- Prova 2 (Amador masc./fem.): 4 blocos de 2 min on / 1 off, burpees over bar. Sugestão: uma pontuação `reps`.

O critério real de cada prova deve ser confirmado com o Rafael antes de cadastrar.
