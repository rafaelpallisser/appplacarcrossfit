# Contexto do projeto (para continuar o desenvolvimento em outra ferramenta)

Leia este arquivo antes de alterar o código. O README.md explica como publicar. Este explica por que o código é como é.

## Objetivo

Placar de campeonato de CrossFit para um primeiro evento, sem cobrança de inscrição. Inscrições já estão feitas. O app só precisa de: cadastro de provas (cada prova com uma ou mais pontuações), lançamento de resultados e leaderboard visível para todos (atletas, coaches e público). Se der certo, o plano é migrar para hospedagem paga.

Dono do projeto: Rafael. Idioma da interface e da conversa: português do Brasil.

## Decisões já tomadas (não mudar sem combinar)

- **Stack:** Next.js (App Router) na Vercel + Supabase (Postgres e Auth). Tudo gratuito por enquanto. Sem Tailwind: CSS puro em `src/app/globals.css`.
- **Acesso:** placar público sem login. Organizadores criam conta, ficam "pendentes" e o admin aprova em `/admin/organizadores`.
- **Placar:** atualiza a cada 10 s por consulta a `/api/placar` (cache de 10 s na CDN). Sem Realtime no público, para não estourar o limite de 200 conexões do Supabase gratuito.
- **Sistema de pontuação (configurável por campeonato, `campeonato.sistema_pontuacao`):**
  - **Tabela B (padrão, `tabela_b`):** 1º = 100, 2º = 95, 3º = 90... de 5 em 5, mínimo 0. Maior total lidera. Desempate: mais 1º lugares nas provas (colocação na prova), depois 2º, 3º...
  - **Soma das colocações (`soma_colocacoes`, modo opcional do Regulamento Montano Games 2026):** 1º = 1 ponto, 2º = 2 pontos... Menor total lidera. Desempate conta 1º/2º/3º lugares entre os **scores individuais** (cada pontuação de cada prova), não por prova. Se o cadastro tiver exatamente 3 provas de 2 pontuações cada, usa também os critérios do regulamento identificados **por posição** (nunca pelo nome digitado): a prova de maior ordem é "Prova 3" (sua 1ª pontuação é "3A", a 2ª é "3B") — empate cai para "melhor 3A", depois "melhor 3B"; a 2ª prova por ordem é "Prova 2" ("2A"/"2B") — essas duas se desempatam uma pela outra. Critérios mais finos do regulamento (burpees por bloco em 1A/1B, splits em 2B) não são capturados pelo app — nesse caso ele só marca visualmente o empate (`*` ao lado da posição) e deixa o organizador resolver preenchendo `atletas.ordem_desempate_manual` em `/admin/atletas` (último critério, em qualquer modo; vazio = pior nessa comparação).
  - **Exibição por pontuação (só no modo `soma_colocacoes`):** como cada pontuação é independente de verdade (sua própria colocação e pontos), o placar público e `/meu-horario` mostram uma coluna por pontuação, não por prova — rotulada "1A"/"1B"/"2A"/"2B"/"3A"/"3B"... (mesma convenção posicional usada no desempate). A "colocação da prova" combinada (soma dos pontos das 2 pontuações) continua calculada internamente, só para alimentar o total geral — não é mais mostrada em tela nesse modo, pois não existe no regulamento. No modo `tabela_b` nada muda: a colocação por prova continua a mesma de sempre, pois é ela que entra no desempate oficial daquele modo. A agenda (baterias) continua só por prova, nos dois modos — as pontuações de uma prova sempre acontecem na mesma bateria.
  - Trocar o modo é feito em `/admin` ("Sistema de pontuação"); não afeta campeonatos já cadastrados, que continuam em `tabela_b` por padrão.
  - **Desempate manual por pontuação** (`resultados.ordem_desempate` + `resultados.observacao_desempate`, qualquer modo): quando dois ou mais atletas lançam exatamente o mesmo valor numa pontuação específica, `/admin/lancar` detecta o empate (mesmo valor + mesmo `terminou`) e mostra, só para os atletas envolvidos, um campo numérico (ordem entre eles, menor vence, vazio = pior) e um campo de texto livre (o critério usado). `compararResultados` em `calcular.ts` usa esse par como último critério quando o valor bruto empata, então a colocação daquela pontuação deixa de ser dividida. A observação aparece no placar público junto ao item daquela pontuação ("Desempate: ..."). Fica assim no lugar do campo final `atletas.ordem_desempate_manual`, que continua existindo mas só entra em ação no raríssimo caso de o total/contagem geral ainda empatar depois de todas as colocações de prova já resolvidas.
- **Várias pontuações por prova:** cada uma é ranqueada separadamente por divisão. Pontos da prova = soma dos pontos × peso.
- **Time cap:** tipo `tempo_ou_reps`. Quem terminou vem à frente (menor tempo). Quem não terminou é ordenado por reps (maior vence). Em prova de rounds, "reps por round" permite lançar `rounds+reps` (ex.: `5+12`).
- **Divisões:** texto livre no cadastro do atleta ("Amador Masculino").
- **Termo:** "prova" (não "workout").
- **Visual:** preto, amarelo (#f6c90e) e branco, títulos em Barlow Condensed itálico caixa alta, inspirado nas artes do campeonato. Só tema escuro.
- **Marca/nome do campeonato:** vem da tabela `campeonato` (editável em `/admin`).
- **Logo da box (`campeonato.logo_url`):** upload em `/admin` ("Logo da box", bucket público `logos` no Storage, política reaproveitando `eh_organizador()`). Aparece no topo do admin e do placar público (`.logo-box` em `globals.css`) e, se presente, no cartão de resultado gerado em `/meu-horario`. Opcional: sem logo enviada, tudo funciona igual, só sem a imagem.
- **Visibilidade da prova no placar (`provas.mostrar_no_placar`, migração `supabase/visibilidade-prova.sql`):** cada prova tem um sinalizador que decide se ela entra no cálculo do placar público (`calcularDivisao` em `calcular.ts` filtra `provasAtivas` por `mostrarNoPlacar`, além de já exigir ao menos um resultado lançado). O botão fica em `/admin/lancar`, junto da prova selecionada — o organizador alterna "Visível"/"Oculta" a qualquer momento. Provas novas (criadas em `ProvaForm.tsx`) nascem com `mostrar_no_placar = false`: o organizador lança os resultados com calma e só habilita quando terminar, evitando que o público veja pontuações pela metade. Provas já existentes (de antes dessa migração) continuam visíveis — o `default true` da coluna no banco preserva o comportamento de campeonatos já em andamento. A numeração posicional ("1A"/"2B", usada no modo `soma_colocacoes`) continua calculada a partir de TODAS as provas, visíveis ou não, para não embaralhar o desempate cruzado quando uma prova intermediária estiver oculta.
- **Cartões para redes sociais (`/meu-horario`):** o atleta gera e baixa imagens PNG (desenhadas no navegador via `<canvas>`), ambas com o mesmo visual das artes de divulgação. As peças de desenho comuns (faixas diagonais de canto, fita inclinada, régua no título, logo em anel, painel de nome+categoria) ficam em `src/components/cartao/canvasUtils.ts`, compartilhadas pelos dois cartões:
  - **Resultado** (`CartaoResultado.tsx`): nome do campeonato, colocação final, categoria e a logo da box (se houver).
  - **Meus horários** (`CartaoHorarios.tsx`): nome do campeonato na fita, "MEUS HORÁRIOS" como subtítulo, nome+categoria do atleta, e uma lista com uma faixa amarela por prova (prova + horário) e a bateria/raia embaixo — altura do canvas calculada dinamicamente a partir de quantas baterias o atleta tem (`minhasBaterias`), nunca corta conteúdo. Só aparece quando o atleta já tem ao menos uma bateria cadastrada. Usa `provaEfetivaDaRaia` (ver abaixo) para mostrar a prova certa quando a raia tem override.
  Em ambos, se a logo não puder ser desenhada no canvas (bloqueio de CORS), a imagem é gerada de novo sem ela em vez de falhar — nunca trava o fluxo principal.
- **Raia com atleta de outra categoria:** o select de cada raia (`ListaBaterias.tsx`) lista todos os atletas do campeonato, agrupados por categoria (`<optgroup>`) — a categoria da própria bateria aparece primeiro (igual ao comportamento de sempre), as demais em ordem alfabética depois. Não há restrição no banco: o vínculo é só atleta↔raia (`bateria_raias.atleta_id`), nunca filtrado por categoria.
- **Prova por raia (`bateria_raias.prova_id`, migração `supabase/prova-raia.sql`):** quando um atleta precisa fazer uma prova diferente da prova padrão da bateria (ex.: atleta atrasado faz a Prova 1 durante o horário da Prova 2 de outra categoria, porque é quando ele consegue chegar), a raia dele guarda essa prova "override" — nula por padrão (usa a prova da bateria, como sempre). `provaEfetivaDaRaia` (`src/lib/agenda/consulta.ts`) resolve isso: devolve a prova da própria raia quando ela tem override, senão a da bateria. É usada em `/meu-horario` (rótulo da prova e a busca da célula de resultado — crítico, pois sem isso o atleta veria o resultado da prova errada, ou nenhum) e em `AgendaAgora.tsx` (mostra "(Prova X)" ao lado do nome, só quando destoa da prova da bateria). Em `ListaBaterias.tsx`, o botão "Prova diferente aqui?" revela o select de override por raia (fica sempre visível depois de definido). Importação em CSV e geração automática da Prova 3 continuam assumindo uma prova só por bateria (fora de escopo combinado) — o organizador ajusta manualmente depois, na tela "Baterias".

## Onde está cada coisa

```
supabase/schema.sql          tabelas, RLS, gatilho que cria perfil "pendente", funções de papel
supabase/baterias.sql        tabelas baterias e bateria_raias; colunas data_evento e atraso_min em campeonato
supabase/pontuacao-regulamento.sql  coluna sistema_pontuacao em campeonato; ordem_desempate_manual em atletas
supabase/desempate-pontuacao.sql    colunas ordem_desempate e observacao_desempate em resultados
supabase/logo.sql             bucket "logos" (Storage) + coluna logo_url em campeonato
supabase/visibilidade-prova.sql  coluna mostrar_no_placar em provas
supabase/prova-raia.sql      coluna prova_id em bateria_raias (override de prova por raia)
src/components/CartaoResultado.tsx  gera e baixa a imagem de resultado (canvas) em /meu-horario
src/components/CartaoHorarios.tsx   gera e baixa a imagem "Meus horários" (canvas) em /meu-horario
src/components/cartao/canvasUtils.ts  peças de desenho compartilhadas pelos dois cartões acima
src/lib/ranking/             calcular.ts (placar), parse.ts (lançamento), format.ts (exibição), testes
src/lib/lerLista.ts          leitura da lista "Nome; Divisão" (+ teste)
src/lib/agenda/              lógica pura da agenda: types, tempo, consulta, csv, prova3, wire, index (barrel); testes ao lado
src/lib/supabase/            client.ts (navegador, criado sob demanda), dados.ts (leitura paginada)
src/lib/supabase/agenda-dados.ts  leitura paginada dos dados da agenda
src/app/api/placar/route.ts  calcula o placar no servidor, Cache-Control s-maxage=10
src/app/api/agenda/route.ts  agenda calculada no servidor, mesmo padrão de cache de 10 s do placar
src/components/Placar.tsx    placar público (polling de 10 s); renderiza o bloco AgendaAgora
src/components/AgendaAgora.tsx  bloco público "Agora e próximas" (baterias em andamento e seguintes)
src/components/AdminProvider.tsx  sessão, perfil, carga de dados, navegação do admin
src/components/ProvaForm.tsx      formulário de prova e pontuações
src/components/baterias/     ImportarCsv, ListaBaterias, ControleEvento, GerarProva3 (telas da agenda)
src/app/admin/*              início, provas, atletas, lançar, organizadores
src/app/admin/baterias/      agenda: importar CSV, editar baterias, controle do evento, gerar raias da Prova 3
src/app/meu-horario/         página pública em que o atleta vê a própria agenda e status
```

## Regras que o código assume

- O cálculo do ranking vive só em `src/lib/ranking/calcular.ts`. O navegador não recalcula nada.
- A segurança real está nas políticas RLS do `schema.sql` (todos leem, só organizador/admin grava, só admin muda papéis). Esconder botões na tela não é segurança.
- O Supabase devolve no máximo 1000 linhas por consulta: use `lerTudo` em `dados.ts` para qualquer leitura nova.
- Valores de tempo são guardados em segundos. `tempo_ou_reps` usa `terminou = true` (valor em segundos) ou `false` (valor em reps).
- Não usar `alert`/`confirm`. Confirmações são feitas na própria tela (dois cliques).

## Estado atual

- Passam: `npm test` (50 testes, ranking + agenda), `npx tsc --noEmit`, `npx next build`.
- Verificado visualmente: placar público no celular e no desktop, com dados de exemplo e Supabase simulado.
- **Agenda de baterias adicionada:** importação de CSV, edição de baterias, controle do evento (data, atraso, iniciar próxima bateria), geração das raias da Prova 3 por classificação, bloco público "Agora e próximas", página `/meu-horario`. Coberta por testes automatizados (módulo `src/lib/agenda/`), `tsc` e build.
- **Pendente, não verificado:** fluxo ponta a ponta numa execução real (navegador + Supabase real): importar o CSV real do evento → gerar raias da Prova 3 → conferir o bloco público e `/meu-horario`. O CSV real ainda não estava disponível durante o desenvolvimento. Fazer isso antes do evento, com `supabase/baterias.sql` já aplicado.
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
