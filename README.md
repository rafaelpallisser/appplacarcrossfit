# Placar do Campeonato (CrossFit)

Placar ao vivo para campeonatos: provas com uma ou mais pontuações, lançamento de resultados pelos organizadores e leaderboard público que atualiza a cada 10 segundos.

- **Público (sem login):** a página inicial mostra o ranking por divisão.
- **Organizadores (com login e aprovação):** cadastram provas e atletas e lançam os resultados em `/admin`.
- **Stack:** Next.js (Vercel) + Supabase (banco e login). Tudo no plano gratuito para começar.

## Regras de pontuação

- Cada pontuação de uma prova é ranqueada separadamente, dentro da divisão.
- Pontos da prova = soma dos pontos de cada pontuação × peso. Total do campeonato = soma das provas.
- Prova sem nenhum resultado lançado ainda não entra na soma. Atleta sem resultado numa prova que já tem lançamentos recebe 0 nela.
- **Tempo ou reps (time cap):** quem terminou fica à frente (menor tempo vence). Quem não terminou é ordenado pelas reps feitas (maior vence).
- O painel **"Sistema de pontuação"** em `/admin` escolhe, por campeonato, entre dois modos:
  - **Tabela B (padrão):** 1º = 100, 2º = 95, 3º = 90... de 5 em 5 (mínimo 0). Maior total lidera. Desempate: mais 1º lugares nas provas, depois mais 2º lugares, e assim por diante.
  - **Soma das colocações:** 1º = 1 ponto, 2º = 2 pontos... Menor total lidera. Desempate conta 1º/2º/3º lugares entre as pontuações individuais, com critérios extras do regulamento quando o cadastro tem 3 provas de 2 pontuações cada. Nesse modo, o placar mostra cada pontuação em sua própria coluna (rotulada "1A"/"1B"/"2A"/"2B"/"3A"/"3B"...), não uma coluna combinada por prova.
- Em `/admin/lancar`, cada prova tem um botão **"Visível/Oculta no placar público"**. Provas novas começam ocultas: o organizador lança os resultados tranquilo e só habilita a exibição quando terminar — assim o público nunca vê pontuações incompletas. Provas já existentes continuam visíveis como sempre.
- Se dois ou mais atletas lançarem exatamente o mesmo valor numa pontuação, `/admin/lancar` mostra automaticamente um campo de ordem e um campo de critério só para eles — isso tira a divisão de colocação naquela pontuação e o critério escolhido aparece no placar público.
- Em qualquer modo, se dois ou mais atletas continuarem empatados depois de todos os critérios automáticos (raro, já que as colocações de prova deixam de dividir), o placar marca a posição com `*` e o organizador pode resolver preenchendo "Desempate" em `/admin/atletas`.

### Como digitar os resultados

| Tipo | Exemplo | Observação |
|---|---|---|
| Tempo | `07:30` ou `1:02:03` | Sempre com `:` |
| Tempo ou reps | `07:30` ou `92` | Com `:` = terminou naquele tempo. Só número = não terminou, fez essas reps. |
| Reps | `92` | Se a pontuação tiver "reps por round", aceita `5+12` (rounds + reps) |
| Carga, distância, pontos | `102,5` | Aceita vírgula |

Campo vazio apaga o resultado. Enter salva e vai para o próximo atleta.

## Logo da box e cartões para redes sociais

- Em `/admin`, no painel **"Logo da box"**, envie uma imagem (PNG, JPG ou WEBP, até 3 MB). Ela aparece no topo do admin e do placar público, e também nos cartões abaixo.
- Em `/meu-horario`, depois de encontrar o atleta, dois painéis geram imagens para baixar e postar nas redes sociais: **"Compartilhar resultado"** (colocação final, categoria e nome do campeonato) e **"Compartilhar meus horários"** (prova, horário, bateria e raia de cada uma das baterias do atleta — só aparece se ele já tiver bateria cadastrada).

## Publicação passo a passo

### 1. Supabase (banco e login)

1. Crie uma conta em supabase.com e um projeto novo. Escolha a região **South America (São Paulo)**.
2. No menu **SQL Editor**, cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. No mesmo **SQL Editor**, cole todo o conteúdo de `supabase/baterias.sql`, depois `supabase/pontuacao-regulamento.sql`, `supabase/desempate-pontuacao.sql`, `supabase/logo.sql`, `supabase/visibilidade-prova.sql` e `supabase/prova-raia.sql`, clicando em **Run** a cada um.
4. Em **Project Settings > API**, copie a **Project URL** e a chave **anon** (ou **publishable**). Nunca use a `service_role`.
5. (Opcional) Em **Authentication > Providers > Email**, desligue **Confirm email** se quiser que os organizadores entrem sem confirmar o e-mail.

### 2. Teste no seu computador (opcional)

```bash
cp .env.example .env.local   # preencha com a URL e a chave do passo 1
npm install
npm run dev                  # abre em http://localhost:3000
npm test                     # testes do motor de ranking
```

### 3. GitHub

Crie um repositório e envie esta pasta. O `.gitignore` já deixa de fora `node_modules` e `.env.local`.

### 4. Vercel (hospedagem)

1. Em vercel.com, **Add New > Project** e importe o repositório.
2. Em **Environment Variables**, adicione `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` com os valores do passo 1.
3. Clique em **Deploy**.
4. (Recomendado) Em **Settings > Functions**, escolha a região **São Paulo (gru1)**, perto do banco e do público.
5. De volta ao Supabase, em **Authentication > URL Configuration**, coloque o endereço do site na Vercel em **Site URL**. Os links de confirmação de e-mail passam a funcionar.

### 5. Primeiro administrador

1. Abra o site, vá em **Área dos organizadores > Criar conta** e crie a sua conta.
2. No SQL Editor do Supabase, rode (com o seu e-mail):

```sql
update public.perfis set papel = 'admin' where email = 'seu@email.com';
```

3. Atualize a página `/admin`. Para os demais organizadores, peça que criem a conta e aprove em **Organizadores**.

## Conferência de segurança (faça logo após publicar)

1. Janela anônima, `/admin`: deve pedir login.
2. Conta recém-criada (ainda pendente): deve mostrar "Aguardando aprovação" e não conseguir gravar nada.
3. Teste de gravação sem login (troque URL e KEY pelos seus). Deve **falhar** com erro de política de segurança (RLS):

```bash
curl -i -X POST "$URL/rest/v1/provas" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{"nome":"teste","campeonato_id":"00000000-0000-0000-0000-000000000000"}'
```

4. O placar público (`/`) deve abrir sem login e mostrar os dados.

## Antes do evento

- **Supabase gratuito pausa o projeto após 1 semana sem atividade.** Abra o painel do Supabase (ou o placar) nos dias anteriores ao campeonato. Se pausar, o botão **Restore** no painel reativa.
- **Vercel Hobby é só para uso pessoal e não comercial.** Se o campeonato passar a ter cobrança ou patrocínio, mude para o plano Pro ou para outra hospedagem.
- Aprove os organizadores com antecedência e faça um lançamento de teste (apague depois).
- Abra o placar no celular, na rede 4G, para conferir a leitura.
- Faça uma cópia dos resultados no fim de cada prova: no Supabase, **Table Editor > resultados > Export to CSV**.

## Limites conhecidos desta versão

- Divisões são texto livre: "Amador Masculino" e "amador masculino" viram duas divisões. Padronize a lista.
- Correções de resultado não têm histórico (só a data da última alteração fica no banco).
- Os organizadores veem os lançamentos de outros juízes ao trocar de prova ou ao clicar em **Atualizar dados**, não em tempo real.
- Um campeonato por banco (a estrutura já aceita vários, mas a interface usa o primeiro).

## Estrutura

```
supabase/schema.sql          tabelas, regras de segurança (RLS) e perfis
supabase/baterias.sql        tabelas da agenda de baterias (baterias, bateria_raias) e colunas novas do campeonato
supabase/pontuacao-regulamento.sql  sistema de pontuação configurável por campeonato
supabase/desempate-pontuacao.sql    desempate manual por pontuação lançada
supabase/logo.sql            bucket de Storage para a logo da box + coluna em campeonato
supabase/visibilidade-prova.sql  coluna mostrar_no_placar em provas (ocultar/exibir resultados no placar público)
supabase/prova-raia.sql      coluna prova_id em bateria_raias (atleta faz uma prova diferente da prova padrão da bateria)
src/components/CartaoResultado.tsx  imagem de resultado gerada no navegador (canvas) em /meu-horario
src/lib/ranking/             cálculo do placar, leitura e formatação de resultados (com testes)
src/lib/agenda/              lógica da agenda de baterias: CSV, tempos, consulta, Prova 3 (com testes)
src/app/api/placar/          placar calculado no servidor, com cache de 10 s
src/app/api/agenda/          agenda calculada no servidor, com cache de 10 s
src/app/page.tsx             placar público (com o bloco "Agora e próximas")
src/app/meu-horario/         página pública em que o atleta vê a própria agenda e status
src/app/entrar/              login e criação de conta
src/app/admin/               início, provas, atletas, lançar, organizadores
src/app/admin/baterias/      agenda: importar CSV, editar baterias, controle do evento, gerar raias da Prova 3
```
