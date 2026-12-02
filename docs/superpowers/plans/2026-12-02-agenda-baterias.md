# Agenda de Baterias Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar a atletas e público uma agenda ao vivo de baterias (quando e em qual raia cada atleta compete), com importação da planilha do evento, controle manual do andamento pelos organizadores, geração automática das raias da Prova 3 por classificação, e duas novas visões públicas ("Agora e próximas" e "Meu horário").

**Architecture:** Um novo módulo puro `src/lib/agenda/` (tempo, consultas de estado, parser de CSV, distribuição da Prova 3) espelha o padrão já usado em `src/lib/ranking/`. Uma nova tabela `baterias`/`bateria_raias` (RLS: leitura pública, escrita só organizador) é lida por um novo `/api/agenda` (cache 10 s, igual a `/api/placar`) e por `AdminProvider` (que passa a carregar `agenda` junto de `dados`). A UI de admin fica em `/admin/baterias` com sub-componentes por responsabilidade; a UI pública ganha um bloco "Agora e próximas" dentro de `Placar.tsx` e uma página nova `/meu-horario`.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Supabase (Postgres + RLS), CSS puro, Vitest.

**Spec:** especificação colada pelo usuário em 2026-12-02 (sem arquivo próprio; resumo literal abaixo nas Global Constraints e em cada tarefa). CSV de exemplo (`baterias-montano-games.csv`) ainda não foi fornecido — será necessário para o teste manual de aceite, não para escrever o código.

## Global Constraints

- UI 100% em português (pt-BR).
- Mesmo visual preto/amarelo/branco já existente (tokens em `src/app/globals.css`); CSS puro, sem Tailwind.
- Não alterar `src/lib/ranking/**` — só consumir `calcularPlacar` e os tipos exportados.
- Sem `alert`/`confirm`; toda confirmação é inline, no padrão "dois cliques" já usado em `src/app/admin/provas/page.tsx` e `src/app/admin/atletas/page.tsx`.
- RLS: leitura pública em todas as tabelas novas; escrita só para quem `eh_organizador()` (mesmo padrão de `supabase/schema.sql`).
- Toda leitura de tabela nova usa paginação de 1000 linhas (reusar/exportar `lerTudo` de `src/lib/supabase/dados.ts`).
- Toda lógica de tempo/data vive em funções puras com teste Vitest; nenhum cálculo de horário dentro de componente.
- Fuso fixo `-03:00` (Brasil não tem horário de verão) — nunca usar o fuso do navegador.
- Data do evento: sábado, 2026-12-05 (valor a gravar em `campeonato.data_evento`).
- Ao final: `npm test`, `npx tsc --noEmit` e `npx next build` precisam passar limpos.

## Review Focus

- CSV com número de prova inexistente, nome de atleta não encontrado, ou atleta repetido na mesma bateria: deve aparecer listado na prévia e bloquear a gravação, nunca falhar silenciosamente ou gravar dados inconsistentes.
- `atraso_min` só pode deslocar baterias com `status !== 'concluida'`; aumentar o atraso depois que uma bateria já foi concluída não pode "voltar no tempo" dela.
- Divisão sem `data_evento` (`null`): não pode gerar `Invalid Date` nem mostrar contagem regressiva — só os horários "crus".
- `distribuirProva3` com menos atletas do que a capacidade total da divisão: os melhores colocados continuam caindo na última bateria (a que decide o resultado), não na primeira.
- `/meu-horario` com atleta sem nenhuma bateria, ou `?atleta=<id>` de um id inexistente: mostra um estado claro ("atleta não encontrado" / "sem bateria"), não trava a página nem lança excecão não tratada.

---

### Task 1: Banco de dados — tabelas de baterias e RLS

**Files:**
- Create: `supabase/baterias.sql`
- Modify: `README.md` (seção "Publicação passo a passo", citando o novo script)

**Interfaces:**
- Produces: tabelas `public.baterias`, `public.bateria_raias`, colunas `public.campeonato.data_evento` (date, nullable) e `public.campeonato.atraso_min` (int, default 0). Usadas por todas as tarefas seguintes via `src/lib/supabase/agenda-dados.ts`.

- [ ] **Step 1: Escrever `supabase/baterias.sql`**

Idempotente (como `schema.sql`, usar `if not exists` / `create or replace`). Conteúdo exato (colar como veio da especificação):

```sql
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
```

- [ ] **Step 2: Aplicar no projeto Supabase real via MCP**

Usar `mcp__supabase__apply_migration` (nome `baterias_schema`) com o conteúdo acima. Depois, `mcp__supabase__list_tables` para confirmar `rls_enabled: true` em `baterias` e `bateria_raias`, e `mcp__supabase__get_advisors("security")` para garantir que não apareceu nenhum alerta novo além dos já conhecidos.

- [ ] **Step 3: Citar o script no README**

Na seção "1. Supabase (banco e login)" do `README.md`, adicionar um passo: depois de colar `schema.sql`, colar também `supabase/baterias.sql` no SQL Editor.

- [ ] **Step 4: Commit**

```bash
git add supabase/baterias.sql README.md
git commit -m "feat: tabelas de baterias e raias com RLS"
```

---

### Task 2: Tipos da agenda e `horarioReal`

**Files:**
- Create: `src/lib/agenda/types.ts`
- Create: `src/lib/agenda/tempo.ts`
- Test: `src/lib/agenda/tempo.test.ts`

**Interfaces:**
- Produces (`types.ts`, usado por todas as tarefas seguintes):
  ```ts
  export type StatusBateria = "agendada" | "em_andamento" | "concluida";
  export interface RaiaOcupada { raia: number; atletaId: string; nome: string }
  export interface Bateria {
    id: string; campeonatoId: string; provaId: string; provaNome: string;
    numero: number; divisao: string; aquecimento: string; inicio: string;
    status: StatusBateria; raias: RaiaOcupada[];
  }
  export interface DadosAgenda { dataEvento: string | null; atrasoMin: number; baterias: Bateria[] }
  ```
  `aquecimento`/`inicio` são sempre strings `"HH:MM"`.
- Produces (`tempo.ts`):
  ```ts
  export interface InstantesBateria { aquecimento: Date | null; inicio: Date | null }
  export function horarioReal(bateria: Bateria, dataEvento: string | null, atrasoMin: number): InstantesBateria
  export function normalizarHora(texto: string): string // "08:00:00" ou "08:00" -> "08:00"
  ```

- [ ] **Step 1: Escrever os testes de `horarioReal`**

```ts
import { describe, expect, it } from "vitest";
import { horarioReal } from "./tempo";
import type { Bateria } from "./types";

const bateria = (over: Partial<Bateria> = {}): Bateria => ({
  id: "b1", campeonatoId: "c1", provaId: "p1", provaNome: "Prova 1",
  numero: 1, divisao: "Amador", aquecimento: "08:00", inicio: "08:10",
  status: "agendada", raias: [], ...over,
});

describe("horarioReal", () => {
  it("sem data_evento, devolve instantes nulos", () => {
    expect(horarioReal(bateria(), null, 0)).toEqual({ aquecimento: null, inicio: null });
  });

  it("usa o fuso -03:00 fixo", () => {
    const { inicio } = horarioReal(bateria(), "2026-12-05", 0);
    expect(inicio?.toISOString()).toBe("2026-12-05T11:10:00.000Z");
  });

  it("soma o atraso em baterias não concluídas", () => {
    const { inicio } = horarioReal(bateria({ status: "agendada" }), "2026-12-05", 10);
    expect(inicio?.toISOString()).toBe("2026-12-05T11:20:00.000Z");
  });

  it("não aplica atraso em bateria concluída", () => {
    const { inicio } = horarioReal(bateria({ status: "concluida" }), "2026-12-05", 10);
    expect(inicio?.toISOString()).toBe("2026-12-05T11:10:00.000Z");
  });

  it("aceita hora do Postgres com segundos (HH:MM:SS)", () => {
    const { inicio } = horarioReal(bateria({ inicio: "08:10:00" }), "2026-12-05", 0);
    expect(inicio?.toISOString()).toBe("2026-12-05T11:10:00.000Z");
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/agenda/tempo.test.ts`
Expected: FAIL (`Cannot find module './tempo'`).

- [ ] **Step 3: Implementar `types.ts` e `tempo.ts`**

`normalizarHora` corta para os 5 primeiros caracteres (`"HH:MM"`). `horarioReal` retorna `{aquecimento: null, inicio: null}` se `dataEvento` for `null`; caso contrário monta `new Date(`${dataEvento}T${normalizarHora(hora)}:00-03:00`)` para cada campo e, só quando `bateria.status !== "concluida"`, soma `atrasoMin * 60_000` ms.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/agenda/tempo.test.ts`
Expected: PASS (5 testes).

- [ ] **Step 5: Commit**

```bash
git add src/lib/agenda/types.ts src/lib/agenda/tempo.ts src/lib/agenda/tempo.test.ts
git commit -m "feat: tipos da agenda e horarioReal com fuso fixo -03:00"
```

---

### Task 3: `proximasBaterias`, `bateriasDoAtleta`, `estadoDoAtleta`

**Files:**
- Create: `src/lib/agenda/consulta.ts`
- Test: `src/lib/agenda/consulta.test.ts`

**Interfaces:**
- Consumes: `Bateria`, `StatusBateria` de `./types`; `horarioReal` de `./tempo`.
- Produces:
  ```ts
  export function proximasBaterias(baterias: Bateria[], n: number): Bateria[]
  export function bateriasDoAtleta(atletaId: string, baterias: Bateria[]): Bateria[]
  export type EstadoAtleta =
    | { tipo: "sem_bateria" }
    | { tipo: "concluida"; bateria: Bateria }
    | { tipo: "rolando"; bateria: Bateria }
    | { tipo: "proxima"; bateria: Bateria }
    | { tipo: "aquecer"; bateria: Bateria }
    | { tipo: "aguardando"; bateria: Bateria; antes: number };
  export function estadoDoAtleta(
    minhasBaterias: Bateria[],
    todasBaterias: Bateria[],
    agora: Date,
    dataEvento: string | null,
    atrasoMin: number,
  ): EstadoAtleta
  ```

- [ ] **Step 1: Escrever os testes**

```ts
import { describe, expect, it } from "vitest";
import { proximasBaterias, bateriasDoAtleta, estadoDoAtleta } from "./consulta";
import type { Bateria } from "./types";

const b = (numero: number, status: Bateria["status"], raias: Bateria["raias"] = []): Bateria => ({
  id: `b${numero}`, campeonatoId: "c1", provaId: "p1", provaNome: "Prova 1",
  numero, divisao: "Amador", aquecimento: "08:00", inicio: "08:10", status, raias,
});
const raia = (atletaId: string): Bateria["raias"][number] => ({ raia: 1, atletaId, nome: atletaId });

describe("proximasBaterias", () => {
  it("devolve só as agendadas, em ordem de numero, limitadas a n", () => {
    const bats = [b(1, "concluida"), b(2, "em_andamento"), b(3, "agendada"), b(4, "agendada"), b(5, "agendada")];
    expect(proximasBaterias(bats, 2).map((x) => x.numero)).toEqual([3, 4]);
  });
});

describe("bateriasDoAtleta", () => {
  it("filtra pelas baterias onde o atleta tem raia, em ordem de numero", () => {
    const bats = [b(2, "agendada", [raia("ana")]), b(1, "agendada", [raia("ana")]), b(3, "agendada", [raia("bia")])];
    expect(bateriasDoAtleta("ana", bats).map((x) => x.numero)).toEqual([1, 2]);
  });
});

describe("estadoDoAtleta", () => {
  it("sem_bateria quando a lista está vazia", () => {
    expect(estadoDoAtleta([], [], new Date(), null, 0)).toEqual({ tipo: "sem_bateria" });
  });

  it("concluida quando todas as baterias do atleta já terminaram", () => {
    const minhas = [b(1, "concluida")];
    expect(estadoDoAtleta(minhas, minhas, new Date(), null, 0).tipo).toBe("concluida");
  });

  it("rolando quando a bateria pendente está em_andamento", () => {
    const minhas = [b(2, "em_andamento")];
    expect(estadoDoAtleta(minhas, minhas, new Date(), null, 0).tipo).toBe("rolando");
  });

  it("proxima quando não há nenhuma bateria não concluída antes da dele", () => {
    const todas = [b(1, "concluida"), b(2, "agendada")];
    expect(estadoDoAtleta([todas[1]], todas, new Date(), null, 0).tipo).toBe("proxima");
  });

  it("aquecer quando o horário de aquecimento já chegou", () => {
    const todas = [b(1, "agendada"), b(2, "agendada")];
    const agora = new Date("2026-12-05T11:00:01.000Z"); // 08:00:01 local
    const r = estadoDoAtleta([todas[1]], todas, agora, "2026-12-05", 0);
    expect(r.tipo).toBe("aquecer");
  });

  it("aguardando com a contagem de baterias não concluídas antes da dele", () => {
    const todas = [b(1, "agendada"), b(2, "agendada"), b(3, "agendada")];
    const r = estadoDoAtleta([todas[2]], todas, new Date("2000-01-01"), "2026-12-05", 0);
    expect(r).toEqual({ tipo: "aguardando", bateria: todas[2], antes: 2 });
  });

  it("sem data_evento nunca entra em aquecer, só aguardando", () => {
    const todas = [b(1, "agendada"), b(2, "agendada")];
    const r = estadoDoAtleta([todas[1]], todas, new Date(), null, 0);
    expect(r.tipo).toBe("aguardando");
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/agenda/consulta.test.ts` → FAIL (módulo não existe).

- [ ] **Step 3: Implementar `consulta.ts`**

`proximasBaterias`: filtra `status === "agendada"`, ordena por `numero`, corta em `n`.
`bateriasDoAtleta`: filtra baterias com `raias.some(r => r.atletaId === atletaId)`, ordena por `numero`.
`estadoDoAtleta`: `pendente = minhasBaterias.find(b => b.status !== "concluida")`; sem `pendente` → `concluida` com a última de `minhasBaterias`; `pendente.status === "em_andamento"` → `rolando`; `antes = todasBaterias.filter(b => b.numero < pendente.numero && b.status !== "concluida").length`; `antes === 0` → `proxima`; senão calcula `horarioReal(pendente, dataEvento, atrasoMin).aquecimento` e, se existir e `agora >= aquecimento`, → `aquecer`; caso contrário → `aguardando` com `antes`.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/agenda/consulta.test.ts` → PASS (9 testes).

- [ ] **Step 5: Commit**

```bash
git add src/lib/agenda/consulta.ts src/lib/agenda/consulta.test.ts
git commit -m "feat: proximasBaterias, bateriasDoAtleta e estadoDoAtleta"
```

---

### Task 4: `parseCsvBaterias`

**Files:**
- Create: `src/lib/agenda/csv.ts`
- Test: `src/lib/agenda/csv.test.ts`

**Interfaces:**
- Consumes: `Atleta`, `Prova` de `@/lib/ranking` (tipos já existentes, não modificar o módulo).
- Produces:
  ```ts
  export function normalizarTexto(t: string): string // minúsculo, sem acento, sem espaço nas pontas
  export interface RaiaResolvida { raia: number; nomeAtleta: string; atletaId: string | null }
  export interface BateriaImportada {
    numero: number; provaNumero: number; provaId: string | null; provaNome: string | null;
    aquecimento: string; inicio: string; divisao: string;
    raias: RaiaResolvida[]; erros: string[];
  }
  export function parseCsvBaterias(texto: string, atletas: Atleta[], provas: Prova[]): BateriaImportada[]
  ```

- [ ] **Step 1: Escrever os testes**

```ts
import { describe, expect, it } from "vitest";
import { normalizarTexto, parseCsvBaterias } from "./csv";
import type { Atleta, Prova } from "@/lib/ranking";

const prova = (id: string, ordem: number): Prova => ({ id, nome: `Prova ${ordem}`, ordem, pontuacoes: [] });
const atleta = (id: string, nome: string, divisao: string): Atleta => ({ id, nome, divisao });

describe("normalizarTexto", () => {
  it("ignora acentos, caixa e espaços nas pontas", () => {
    expect(normalizarTexto("  João Ação  ")).toBe(normalizarTexto("joao acao"));
  });
});

describe("parseCsvBaterias", () => {
  const provas = [prova("p1", 1), prova("p2", 2)];
  const atletas = [atleta("a1", "João Silva", "Amador Masculino"), atleta("a2", "Maria Souza", "Amador Masculino")];

  it("casa prova pelo número (ordem) e atleta por nome, ignorando acento/caixa, dentro da divisão", () => {
    const csv = "1;8;08:00;08:10;Amador Masculino;joao SILVA;Maria Souza;;";
    const [b] = parseCsvBaterias(csv, atletas, provas);
    expect(b).toMatchObject({ numero: 8, provaNumero: 1, provaId: "p1", provaNome: "Prova 1", divisao: "Amador Masculino", erros: [] });
    expect(b.raias).toEqual([
      { raia: 1, nomeAtleta: "joao SILVA", atletaId: "a1" },
      { raia: 2, nomeAtleta: "Maria Souza", atletaId: "a2" },
    ]);
  });

  it("marca prova inexistente", () => {
    const [b] = parseCsvBaterias("9;1;08:00;08:10;Amador Masculino;;;;", atletas, provas);
    expect(b.provaId).toBeNull();
    expect(b.erros).toContain("Prova 9 não encontrada");
  });

  it("marca atleta não encontrado", () => {
    const [b] = parseCsvBaterias("1;1;08:00;08:10;Amador Masculino;Fulano;;;", atletas, provas);
    expect(b.raias[0].atletaId).toBeNull();
    expect(b.erros.some((e) => e.includes("Fulano"))).toBe(true);
  });

  it("marca atleta repetido na mesma bateria", () => {
    const [b] = parseCsvBaterias("1;1;08:00;08:10;Amador Masculino;João Silva;joao silva;;", atletas, provas);
    expect(b.erros.some((e) => e.toLowerCase().includes("repetid"))).toBe(true);
  });

  it("ignora linhas vazias e permite raias vazias (menos de 4)", () => {
    const linhas = parseCsvBaterias("\n1;1;08:00;08:10;Amador Masculino;João Silva;;;\n\n", atletas, provas);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].raias).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/agenda/csv.test.ts` → FAIL (módulo não existe).

- [ ] **Step 3: Implementar `csv.ts`**

`normalizarTexto`: `t.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")`.
`parseCsvBaterias`: divide `texto` em linhas (`split(/\r?\n/)`), ignora vazias; cada linha divide por `;` em até 9 colunas (`prova;bateria;aquecimento;inicio;divisao;raia1;raia2;raia3;raia4`); colunas de raia vazias são descartadas (não entram em `raias`); resolve `provaId`/`provaNome` por `provas.find(p => p.ordem === provaNumero)`, com erro `` `Prova ${provaNumero} não encontrada` `` quando não achar; para cada raia não vazia, procura em `atletas` um com `normalizarTexto(divisao)` igual e `normalizarTexto(nome)` igual ao da célula — sem achar, erro `` `Atleta não encontrado: "${nomeAtleta}"` ``; se o mesmo `atletaId` já apareceu em outra raia da mesma bateria, erro `` `Atleta repetido na bateria: ${nomeAtleta}` ``.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/agenda/csv.test.ts` → PASS (6 testes).

- [ ] **Step 5: Commit**

```bash
git add src/lib/agenda/csv.ts src/lib/agenda/csv.test.ts
git commit -m "feat: parseCsvBaterias com validacao de prova e atleta"
```

---

### Task 5: `distribuirProva3` e barril `index.ts`

**Files:**
- Create: `src/lib/agenda/prova3.ts`
- Create: `src/lib/agenda/index.ts`
- Test: `src/lib/agenda/prova3.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const MELHOR_NA_MAIOR_RAIA = true; // constante fácil de trocar
  export interface ClassificacaoAtleta { atletaId: string; nome: string; posicao: number }
  export interface CapacidadeBateria { numero: number; capacidade: number }
  export interface RaiaProva3 { atletaId: string; nome: string; posicao: number; bateriaNumero: number; raia: number }
  export function distribuirProva3(classificacao: ClassificacaoAtleta[], capacidades: CapacidadeBateria[]): RaiaProva3[]
  ```
  `classificacao` já vem ordenada do melhor (posicao 1) para o pior, com empates resolvidos (isso é responsabilidade de quem chama, não desta função). `capacidades` já vem ordenada por `numero` crescente.
- `index.ts` reexporta tudo de `./types`, `./tempo`, `./consulta`, `./csv`, `./prova3` (mesmo padrão de `src/lib/ranking/index.ts`).

- [ ] **Step 1: Escrever os testes**

```ts
import { describe, expect, it } from "vitest";
import { distribuirProva3 } from "./prova3";
import type { ClassificacaoAtleta, CapacidadeBateria } from "./prova3";

const atl = (posicao: number): ClassificacaoAtleta => ({ atletaId: `a${posicao}`, nome: `A${posicao}`, posicao });

describe("distribuirProva3", () => {
  it("encaixe exato: o 1º colocado vai para a maior raia da última bateria", () => {
    const classificacao = [atl(1), atl(2), atl(3), atl(4)];
    const capacidades: CapacidadeBateria[] = [{ numero: 25, capacidade: 2 }, { numero: 26, capacidade: 2 }];
    const r = distribuirProva3(classificacao, capacidades);
    const doMelhor = r.find((x) => x.atletaId === "a1")!;
    const doPior = r.find((x) => x.atletaId === "a4")!;
    expect(doMelhor).toMatchObject({ bateriaNumero: 26, raia: 2 });
    expect(doPior).toMatchObject({ bateriaNumero: 25, raia: 1 });
  });

  it("menos atletas que a capacidade: os piores slots ficam vazios, não os melhores", () => {
    const classificacao = [atl(1), atl(2)]; // só 2 atletas
    const capacidades: CapacidadeBateria[] = [{ numero: 25, capacidade: 2 }, { numero: 26, capacidade: 2 }]; // 4 vagas
    const r = distribuirProva3(classificacao, capacidades);
    expect(r).toHaveLength(2);
    expect(r.every((x) => x.bateriaNumero === 26)).toBe(true); // os 2 ocupam só a última bateria
    expect(r.find((x) => x.atletaId === "a1")?.raia).toBe(2); // melhor na maior raia
  });

  it("capacidade de dupla (3 duplas = capacidade 3)", () => {
    const classificacao = [atl(1), atl(2), atl(3)];
    const capacidades: CapacidadeBateria[] = [{ numero: 25, capacidade: 3 }];
    const r = distribuirProva3(classificacao, capacidades);
    expect(r).toHaveLength(3);
    expect(new Set(r.map((x) => x.raia))).toEqual(new Set([1, 2, 3]));
  });

  it("várias baterias: os piores ocupam as de numero menor", () => {
    const classificacao = [atl(1), atl(2), atl(3), atl(4), atl(5), atl(6)];
    const capacidades: CapacidadeBateria[] = [{ numero: 25, capacidade: 2 }, { numero: 26, capacidade: 2 }, { numero: 27, capacidade: 2 }];
    const r = distribuirProva3(classificacao, capacidades);
    expect(r.find((x) => x.atletaId === "a6")?.bateriaNumero).toBe(25);
    expect(r.find((x) => x.atletaId === "a1")?.bateriaNumero).toBe(27);
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/agenda/prova3.test.ts` → FAIL (módulo não existe).

- [ ] **Step 3: Implementar `prova3.ts`**

Algoritmo: monte `slots: {bateriaNumero, raia}[]` percorrendo `capacidades` em ordem (numero crescente) e, para cada uma, as raias de `1` até `capacidade` em ordem crescente (pior → melhor, já que `MELHOR_NA_MAIOR_RAIA` é `true`); isso deixa `slots` ordenado do pior slot possível ao melhor. Inverta `classificacao` para ficar pior → melhor (`[...classificacao].reverse()`). Pegue os últimos `min(slots.length, classificacao.length)` elementos de `slots` (os `slots.length - n` primeiros, piores, ficam de fora quando há menos atletas que vagas) e os últimos `min(...)` elementos da classificação invertida (se houver mais atletas que vagas, os piores excedentes ficam de fora). Combine os dois arrays posição a posição (ambos na mesma ordem pior→melhor) para montar `RaiaProva3[]`.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/agenda/prova3.test.ts` → PASS (4 testes).

- [ ] **Step 5: Criar `index.ts` e rodar a suíte inteira**

```ts
export * from "./types";
export * from "./tempo";
export * from "./consulta";
export * from "./csv";
export * from "./prova3";
```

Run: `npm test` → todos os testes (ranking + agenda) passam.

- [ ] **Step 6: Commit**

```bash
git add src/lib/agenda/prova3.ts src/lib/agenda/prova3.test.ts src/lib/agenda/index.ts
git commit -m "feat: distribuirProva3 e barril do modulo agenda"
```

---

### Task 6: Leitura paginada da agenda (`carregarAgenda`)

**Files:**
- Modify: `src/lib/supabase/dados.ts` (exportar `lerTudo`)
- Create: `src/lib/supabase/agenda-dados.ts`

**Interfaces:**
- Consumes: `lerTudo` (agora exportado) e `DadosCampeonato` de `./dados`; tipos de `@/lib/agenda`.
- Produces:
  ```ts
  export async function carregarAgenda(db: SupabaseClient, campeonato: DadosCampeonato): Promise<DadosAgenda>
  ```

- [ ] **Step 1: Exportar `lerTudo`**

Em `src/lib/supabase/dados.ts:35`, trocar `async function lerTudo` por `export async function lerTudo`.

- [ ] **Step 2: Implementar `carregarAgenda`**

Lê `campeonato.data_evento`/`campeonato.atraso_min` (uma linha, pelo `campeonato.campeonatoId` já carregado); com `lerTudo`, lê todas as linhas de `baterias` (`id,campeonato_id,prova_id,numero,divisao,aquecimento,inicio,status`) e de `bateria_raias` (`id,bateria_id,raia,atleta_id`). Monta `Bateria[]` juntando `provaNome` (de `campeonato.provas`, por `prova_id`) e `nome` de cada raia (de `campeonato.atletas`, por `atleta_id`); ordena as raias de cada bateria por `raia` crescente e normaliza `aquecimento`/`inicio` para `"HH:MM"`. Se `campeonato.campeonatoId` for `null`, devolve `{ dataEvento: null, atrasoMin: 0, baterias: [] }` sem consultar nada.

- [ ] **Step 3: Verificar tipos**

Run: `npx tsc --noEmit` → sem erros novos.

- [ ] **Step 4: Commit**

```bash
git add src/lib/supabase/dados.ts src/lib/supabase/agenda-dados.ts
git commit -m "feat: leitura paginada da agenda de baterias"
```

---

### Task 7: `/api/agenda` e mapeador de resposta

**Files:**
- Create: `src/app/api/agenda/route.ts`
- Create: `src/lib/agenda/wire.ts`
- Test: `src/lib/agenda/wire.test.ts`

**Interfaces:**
- Consumes: `carregarCampeonato`, `carregarAgenda`; tipos de `./types`.
- Produces (`wire.ts`):
  ```ts
  export interface RespostaAgenda {
    data_evento: string | null; atraso_min: number;
    baterias: Array<{
      id: string; numero: number; prova_id: string; prova_nome: string; divisao: string;
      aquecimento: string; inicio: string; status: StatusBateria;
      raias: Array<{ raia: number; atleta_id: string; nome: string }>;
    }>;
  }
  export function paraResposta(agenda: DadosAgenda): RespostaAgenda
  export function deResposta(resp: RespostaAgenda): DadosAgenda
  ```
  (Usadas por `/api/agenda` e, na Task 13/14, por `AgendaAgora` e `/meu-horario` para ir e voltar entre o JSON da API — `data_evento`/`atleta_id` em snake_case — e os tipos internos em camelCase.)

- [ ] **Step 1: Escrever o teste de ida e volta**

```ts
import { describe, expect, it } from "vitest";
import { paraResposta, deResposta } from "./wire";
import type { DadosAgenda } from "./types";

describe("wire da agenda", () => {
  it("paraResposta/deResposta é uma ida e volta sem perdas", () => {
    const agenda: DadosAgenda = {
      dataEvento: "2026-12-05", atrasoMin: 10,
      baterias: [{
        id: "b1", campeonatoId: "c1", provaId: "p1", provaNome: "Prova 1",
        numero: 1, divisao: "Amador", aquecimento: "08:00", inicio: "08:10",
        status: "agendada", raias: [{ raia: 1, atletaId: "a1", nome: "Ana" }],
      }],
    };
    expect(deResposta(paraResposta(agenda))).toEqual(agenda);
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/lib/agenda/wire.test.ts` → FAIL.

- [ ] **Step 3: Implementar `wire.ts`**

Conversão direta de nomes de campo (camelCase ↔ snake_case), sem lógica adicional.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/agenda/wire.test.ts` → PASS.

- [ ] **Step 5: Implementar `src/app/api/agenda/route.ts`**

Mesmo formato de `src/app/api/placar/route.ts`: `export const dynamic = "force-dynamic"`; `GET()` cria o client server-side, chama `carregarCampeonato`, depois `carregarAgenda(db, dados)`, devolve `Response.json(paraResposta(agenda), { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=20" } })`; mesmo tratamento de erro (`502`, `Cache-Control: no-store`) e de "Supabase não configurado" (`500`).

- [ ] **Step 6: Verificar build**

Run: `npx tsc --noEmit && npx next build` → sem erros.

- [ ] **Step 7: Commit**

```bash
git add src/app/api/agenda/route.ts src/lib/agenda/wire.ts src/lib/agenda/wire.test.ts
git commit -m "feat: rota /api/agenda com cache de 10s"
```

---

### Task 8: `AdminProvider` carrega a agenda e ganha o link "Baterias"

**Files:**
- Modify: `src/components/AdminProvider.tsx`

**Interfaces:**
- Consumes: `carregarAgenda` de `@/lib/supabase/agenda-dados`; `DadosAgenda` de `@/lib/agenda`.
- Produces: `useAdmin()` agora devolve `{ perfil, dados, agenda, recarregar }` (campo novo `agenda: DadosAgenda`). Usado pelas Tasks 9–13.

- [ ] **Step 1: Adicionar o estado e o carregamento da agenda**

Em `AdminProvider.tsx`: import `carregarAgenda` e `DadosAgenda`; `const VAZIO_AGENDA: DadosAgenda = { dataEvento: null, atrasoMin: 0, baterias: [] }`; `const [agenda, setAgenda] = useState<DadosAgenda>(VAZIO_AGENDA)`; dentro de `recarregar`, depois de `setDados(d)`, chamar `const a = await carregarAgenda(supabase(), d); setAgenda(a)`.

- [ ] **Step 2: Expor no contexto e adicionar o link de navegação**

Adicionar `agenda` ao tipo `Contexto` e ao valor passado em `Ctx.Provider`. Em `LINKS`, inserir `{ href: "/admin/baterias", rotulo: "Baterias" }` depois de `{ href: "/admin/lancar", rotulo: "Lançar" }`.

- [ ] **Step 3: Verificar tipos e build**

Run: `npx tsc --noEmit` → sem erros (nenhum outro arquivo usa `useAdmin()` de forma incompatível ainda, pois `agenda` é campo novo).

- [ ] **Step 4: Commit**

```bash
git add src/components/AdminProvider.tsx
git commit -m "feat: AdminProvider carrega a agenda de baterias"
```

---

### Task 9: `/admin/baterias` — casca da página e importação de CSV

**Files:**
- Create: `src/app/admin/baterias/page.tsx`
- Create: `src/components/baterias/ImportarCsv.tsx`

**Interfaces:**
- Consumes: `useAdmin()` (Task 8); `parseCsvBaterias`, `BateriaImportada` de `@/lib/agenda` (Task 4).
- Produces: `page.tsx` com estado `aba: "importar" | "baterias" | "controle" | "prova3"` e troca por abas (mesmo componente `.abas`/`.aba` já usado em `Placar.tsx`/`entrar/page.tsx`); as abas `"baterias"`, `"controle"`, `"prova3"` mostram um placeholder `<div className="msg">Em construção.</div>` até as Tasks 10–12 substituírem.
  ```ts
  interface ImportarCsvProps {
    campeonatoId: string; atletas: Atleta[]; provas: Prova[];
    aoImportar: () => Promise<void>;
  }
  ```

- [ ] **Step 1: Implementar `ImportarCsv.tsx`**

`textarea` para colar o CSV (mesmo padrão visual de `Atletas` em `src/app/admin/atletas/page.tsx`); `useMemo` chamando `parseCsvBaterias(texto, atletas, provas)` para a prévia; tabela mostrando, por linha: `numero`, `` `Prova ${provaNumero} → ${provaNome ?? "não encontrada"}` ``, `divisao`, `aquecimento`/`inicio`, e a lista de raias (nome + "não encontrado"/"repetido" quando aplicável); lista consolidada de erros abaixo; botão "Confirmar importação" **desabilitado** enquanto houver qualquer `erros.length > 0` em qualquer linha, ou a prévia estiver vazia.
Ao confirmar: `db.from("baterias").delete().eq("campeonato_id", campeonatoId)` (substitui import anterior) → `db.from("baterias").insert(linhas.map(l => ({ campeonato_id: campeonatoId, prova_id: l.provaId, numero: l.numero, divisao: l.divisao, aquecimento: l.aquecimento, inicio: l.inicio }))).select("id,numero")` → monta `Map<numero, bateriaId>` → monta todas as linhas de `bateria_raias` (`{ bateria_id, raia, atleta_id }` para cada raia com `atletaId` não nulo) e insere em lotes de 200 (mesmo padrão de `src/app/admin/atletas/page.tsx:55`). Chama `aoImportar()` ao final; mostra mensagem de sucesso/erro inline (`.msg ok`/`.msg erro`), nunca `alert`.

- [ ] **Step 2: Implementar a casca de `page.tsx`**

`"use client"`; usa `useAdmin()` para `dados`, `agenda`, `recarregar`; renderiza `<h2>Baterias</h2>` + abas; aba `"importar"` renderiza `<ImportarCsv campeonatoId={dados.campeonatoId!} atletas={dados.atletas} provas={dados.provas} aoImportar={recarregar} />` (com a mesma guarda de `!dados.campeonatoId` usada em `src/app/admin/provas/page.tsx:68`).

- [ ] **Step 3: Verificar tipos e build**

Run: `npx tsc --noEmit && npx next build` → sem erros.

- [ ] **Step 4: Verificação manual**

Rodar `npm run dev`, entrar em `/admin/baterias`, colar um CSV pequeno de teste (3–4 linhas, com um nome errado de propósito) e confirmar que a prévia mostra o erro e o botão fica desabilitado; corrigir o nome e confirmar que a importação grava e aparece em `dados.resultados`/consulta direta à tabela `baterias` no Supabase.

- [ ] **Step 5: Commit**

```bash
git add src/app/admin/baterias/page.tsx src/components/baterias/ImportarCsv.tsx
git commit -m "feat: pagina admin de baterias com importacao de CSV"
```

---

### Task 10: Edição de baterias (horários, raias, status manual, copiar raias)

**Files:**
- Create: `src/components/baterias/ListaBaterias.tsx`
- Modify: `src/app/admin/baterias/page.tsx` (troca o placeholder da aba `"baterias"`)

**Interfaces:**
- Consumes: `Bateria`, `StatusBateria` de `@/lib/agenda`; `Atleta`, `Prova` de `@/lib/ranking`.
- Produces:
  ```ts
  interface ListaBateriasProps {
    provas: Prova[]; atletas: Atleta[]; baterias: Bateria[];
    aoMudar: () => Promise<void>;
  }
  ```

- [ ] **Step 1: Estrutura e filtros**

Selects de "Prova" e, dentro dela, agrupamento por `divisao` (mesmo padrão de seletor usado em `src/app/admin/lancar/page.tsx:155-165`); para cada bateria do grupo, uma linha/cartão com: inputs `type="time"` para `aquecimento`/`inicio` (salvam em `onBlur`, via `db.from("baterias").update(...).eq("id", bateria.id)`, mesmo padrão "salva ao perder o foco" de `src/app/admin/lancar/page.tsx`); input de texto para `divisao`; 3 botões pequenos de status (`Agendada`/`Em andamento`/`Concluída`, destacando o atual, cada um chamando `.update({status})`).

- [ ] **Step 2: Edição das raias**

Para cada raia de 1 até `Math.max(4, maiorRaiaAtual)`, um `<select>` com as opções: vazio (`"—"`) + atletas cuja `divisao` bate com a da bateria; `onChange`: se escolheu atleta, `upsert` em `bateria_raias` com `onConflict: "bateria_id,raia"`; se escolheu vazio, `delete` por `bateria_id`+`raia`. Um botão "+ raia" aumenta o número de selects mostrados (sem gravar nada até escolher um atleta).

- [ ] **Step 3: Copiar raias de outra prova**

Por grupo de divisão, um `<select>` com as outras provas + botão "Copiar raias desta prova" (com confirmação em duas etapas, padrão `confirmando`/`Sim`/`Não` de `src/app/admin/provas/page.tsx:127-137`, pois sobrescreve raias existentes). Ao confirmar: ordena as baterias da divisão na prova de origem e na prova atual por `numero`; para cada par na mesma posição ordinal, `delete` das raias atuais da bateria de destino e `insert` com os mesmos `raia`/`atleta_id` da bateria de origem (baterias sem par — por quantidade diferente — são ignoradas).

- [ ] **Step 4: Ligar na página**

Em `page.tsx`, a aba `"baterias"` passa a renderizar `<ListaBaterias provas={dados.provas} atletas={dados.atletas} baterias={agenda.baterias} aoMudar={recarregar} />`.

- [ ] **Step 5: Verificar tipos e build**

Run: `npx tsc --noEmit && npx next build` → sem erros.

- [ ] **Step 6: Verificação manual**

No `/admin/baterias`, aba Baterias: editar um horário, trocar uma raia, marcar uma bateria como "Em andamento" e confirmar (recarregando a página) que tudo persistiu.

- [ ] **Step 7: Commit**

```bash
git add src/components/baterias/ListaBaterias.tsx src/app/admin/baterias/page.tsx
git commit -m "feat: edicao de horarios, raias e status das baterias"
```

---

### Task 11: Controle do evento (data, atraso, iniciar próxima bateria)

**Files:**
- Create: `src/components/baterias/ControleEvento.tsx`
- Modify: `src/app/admin/baterias/page.tsx` (troca o placeholder da aba `"controle"`)

**Interfaces:**
- Consumes: `Bateria` de `@/lib/agenda`.
- Produces:
  ```ts
  interface ControleEventoProps {
    campeonatoId: string; dataEvento: string | null; atrasoMin: number; baterias: Bateria[];
    aoMudar: () => Promise<void>;
  }
  ```

- [ ] **Step 1: Campos de data e atraso**

`<input type="date">` para `dataEvento` e `<input type="number">` para `atrasoMin`, cada um salvando em `onBlur`/submit via `db.from("campeonato").update({ data_evento, atraso_min }).eq("id", campeonatoId)` (mesmo padrão do formulário de nome do campeonato em `src/app/admin/page.tsx:14-26`).

- [ ] **Step 2: Botão "Iniciar próxima bateria"**

Botão grande (`className="btn"`, estilo destacado). Ao clicar: `atual = baterias.find(b => b.status === "em_andamento")`; `proxima = baterias.filter(b => b.status === "agendada").sort((a,b) => a.numero - b.numero)[0]`; se `atual`, `update({status:"concluida"}).eq("id", atual.id)`; se `proxima`, `update({status:"em_andamento"}).eq("id", proxima.id)`; chama `aoMudar()`. Desabilitado (com mensagem "Todas as baterias foram concluídas") quando não há `proxima`.

- [ ] **Step 3: Ligar na página**

Aba `"controle"` renderiza `<ControleEvento campeonatoId={dados.campeonatoId!} dataEvento={agenda.dataEvento} atrasoMin={agenda.atrasoMin} baterias={agenda.baterias} aoMudar={recarregar} />`.

- [ ] **Step 4: Verificar tipos e build**

Run: `npx tsc --noEmit && npx next build` → sem erros.

- [ ] **Step 5: Verificação manual**

Definir a data do evento como `2026-12-05`, o atraso como `10`, clicar "Iniciar próxima bateria" duas vezes seguidas e confirmar que a bateria 1 vira `concluida` e a 2 vira `em_andamento`.

- [ ] **Step 6: Commit**

```bash
git add src/components/baterias/ControleEvento.tsx src/app/admin/baterias/page.tsx
git commit -m "feat: controle do evento (data, atraso, iniciar proxima bateria)"
```

---

### Task 12: Gerar raias da Prova 3 por classificação

**Files:**
- Create: `src/components/baterias/GerarProva3.tsx`
- Modify: `src/app/admin/baterias/page.tsx` (troca o placeholder da aba `"prova3"`)

**Interfaces:**
- Consumes: `calcularPlacar` de `@/lib/ranking` (só consumir, não alterar); `distribuirProva3`, `ClassificacaoAtleta`, `CapacidadeBateria`, `Bateria` de `@/lib/agenda`.
- Produces:
  ```ts
  interface GerarProva3Props {
    dados: DadosCampeonato; agenda: DadosAgenda; aoMudar: () => Promise<void>;
  }
  ```

- [ ] **Step 1: Localizar a Prova 3 e as divisões**

`prova3 = dados.provas.find(p => p.ordem === 3)`; `prova1 = dados.provas.find(p => p.ordem === 1)`; sem um dos dois, mostrar `<div className="msg">Cadastre as Provas 1 e 3 antes.</div>`. `divisoes = [...new Set(agenda.baterias.filter(b => b.provaId === prova3.id).map(b => b.divisao))]`.

- [ ] **Step 2: Calcular a classificação e as capacidades por divisão**

Para cada divisão: `classificacaoBase = calcularPlacar(dados).divisoes.find(d => d.nome === divisao)?.linhas.map(l => ({ atletaId: l.atletaId, nome: l.nome, posicao: l.posicao })) ?? []`; estado local permite reordenar manualmente (botões ↑/↓ como em `src/app/admin/provas/page.tsx:22-51`, recalculando `posicao` pela nova ordem) antes de gerar; `baterias1 = agenda.baterias.filter(b => b.provaId === prova1.id && b.divisao === divisao).sort((a,b)=>a.numero-b.numero)`; `baterias3 = agenda.baterias.filter(b => b.provaId === prova3.id && b.divisao === divisao).sort((a,b)=>a.numero-b.numero)`; `capacidades = baterias3.map((b,i) => ({ numero: b.numero, capacidade: baterias1[i]?.raias.length ?? 0 }))`; `resultado = distribuirProva3(classificacaoAjustada, capacidades)`.

- [ ] **Step 3: Travar quando a Prova 3 já tem resultado**

`temResultado = dados.resultados.some(r => prova3.pontuacoes.some(p => p.id === r.pontuacaoId))` (mesmo cálculo de `resultadosPorProva` em `src/app/admin/provas/page.tsx:17-20`, aplicado à Prova 3). Se `true`, exigir uma confirmação extra e explícita (segunda etapa, texto deixando claro que resultados já foram lançados) antes de permitir regerar/gravar.

- [ ] **Step 4: Prévia e gravação**

Tabela de prévia (todas as divisões juntas): posição, nome, divisão, `bateriaNumero`, `raia`. Botão "Gerar raias da Prova 3" (com a confirmação da Step 3 quando aplicável): para as `baterias3` de cada divisão, `delete` de `bateria_raias` onde `bateria_id` está nesse conjunto, depois `insert` de uma linha por item de `resultado` (`bateria_id` resolvido pelo `bateriaNumero`, `raia`, `atleta_id`). Chama `aoMudar()`.

- [ ] **Step 5: Ligar na página**

Aba `"prova3"` renderiza `<GerarProva3 dados={dados} agenda={agenda} aoMudar={recarregar} />`.

- [ ] **Step 6: Verificar tipos e build**

Run: `npx tsc --noEmit && npx next build` → sem erros.

- [ ] **Step 7: Verificação manual**

Com resultados lançados nas Provas 1 e 2 de uma divisão de teste, gerar as raias da Prova 3 e confirmar visualmente que o 1º colocado cai na maior raia da última bateria daquela divisão.

- [ ] **Step 8: Commit**

```bash
git add src/components/baterias/GerarProva3.tsx src/app/admin/baterias/page.tsx
git commit -m "feat: geracao das raias da Prova 3 por classificacao"
```

---

### Task 13: Público — bloco "Agora e próximas"

**Files:**
- Create: `src/components/AgendaAgora.tsx`
- Modify: `src/components/Placar.tsx` (inclui o bloco e o link "Meu horário")
- Modify: `src/app/globals.css` (classes novas, mínimas, reaproveitando os tokens existentes)

**Interfaces:**
- Consumes: `deResposta`, `RespostaAgenda` de `@/lib/agenda/wire`; `proximasBaterias`, `horarioReal` de `@/lib/agenda`.
- Produces: `export default function AgendaAgora()` — sem props, auto-busca como `PlacarPublico`.

- [ ] **Step 1: Implementar `AgendaAgora.tsx`**

Mesmo padrão de busca de `src/components/Placar.tsx:71-109` (fetch a cada 10 s, `AbortController`, pausa com `document.visibilityState !== "visible"`), buscando `/api/agenda` e convertendo com `deResposta(json)`. Se `baterias.length === 0`, devolve `null` (bloco oculto). Senão: `agora = baterias.find(b => b.status === "em_andamento")` → bloco "Agora" (prova, numero, divisão, raias com nome) ou "Nenhuma bateria em andamento" quando `undefined`; `proximas = proximasBaterias(baterias, 3)`; se `baterias.every(b => b.status === "concluida")`, mostrar "Todas as baterias foram concluídas" no lugar da lista de próximas; senão, para cada uma, mostrar prova/numero/divisão, horário formatado (`horarioReal(b, dataEvento, atrasoMin).inicio`, formatado com `toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"})`, ou só a string crua `b.inicio` quando `dataEvento` é `null`) e as raias.

- [ ] **Step 2: CSS compacto para mobile**

Em `globals.css`, adicionar uma seção pequena (`.agenda-agora`, `.agenda-bateria`) reaproveitando `.painel`, `.chip`, `.mudo` como base, com `display:flex; flex-wrap:wrap; gap` e fontes um pouco menores para caber no celular — sem duplicar o que já existe.

- [ ] **Step 3: Integrar em `Placar.tsx`**

Importar `AgendaAgora` e renderizá-lo logo depois do bloco de erro/carregando e antes de `<div className="abas">` (`src/components/Placar.tsx:134-136`). No `<footer className="rodape">` (linha 158-160), adicionar, ao lado do link existente, `<a href="/meu-horario">Meu horário</a>`.

- [ ] **Step 4: Verificar tipos e build**

Run: `npx tsc --noEmit && npx next build` → sem erros.

- [ ] **Step 5: Verificação manual**

Com o admin aberto em outra aba, clicar "Iniciar próxima bateria" e confirmar que o bloco "Agora e próximas" do placar público (`/`) reflete a mudança em até ~10 s.

- [ ] **Step 6: Commit**

```bash
git add src/components/AgendaAgora.tsx src/components/Placar.tsx src/app/globals.css
git commit -m "feat: bloco publico Agora e proximas baterias"
```

---

### Task 14: Página pública `/meu-horario`

**Files:**
- Create: `src/app/meu-horario/page.tsx`

**Interfaces:**
- Consumes: `deResposta` de `@/lib/agenda/wire`; `bateriasDoAtleta`, `estadoDoAtleta`, `horarioReal` de `@/lib/agenda`; resposta de `/api/placar` (já existente, tipo local `{ nome, placar, geradoEm }` igual ao usado em `Placar.tsx`).

- [ ] **Step 1: Estrutura, busca de dados e autocomplete**

`"use client"`; cabeçalho igual ao de `src/app/entrar/page.tsx:54-62` (título "Meu horário", link "Ver placar" para `/`). Busca `/api/placar` e `/api/agenda` no mount (sem polling de 10 s aqui; um `setInterval` de 30 s só força um novo `Date.now()` em estado, para recalcular a contagem regressiva — sem refazer o fetch). Lista de atletas para autocomplete = `placar.divisoes.flatMap(d => d.linhas.map(l => ({ id: l.atletaId, nome: l.nome, divisao: d.nome })))`. Campo de busca com `<input list="lista-atletas">` + `<datalist>` mostrando `` `${nome} — ${divisao}` ``, igual ao padrão de `src/app/admin/atletas/page.tsx:140-143,193`; ao digitar um valor que combina exatamente com uma opção, resolve o `atletaId` e atualiza a seleção.

- [ ] **Step 2: Seleção por URL e `localStorage`**

No mount, ler `?atleta=` via `useSearchParams`; se ausente, tentar `localStorage.getItem("placar:meuAtleta")` dentro de um `try/catch` (nunca deixar `localStorage` indisponível quebrar a página). Ao escolher um atleta na busca, `try { localStorage.setItem("placar:meuAtleta", id) } catch {}`.

- [ ] **Step 3: Cartão de posição e próxima bateria**

Com o atleta escolhido: encontrar sua divisão/posição/total em `placar` (mesma lógica de busca usada em `Placar.tsx`); `minhasBaterias = bateriasDoAtleta(atletaId, baterias)`; `estado = estadoDoAtleta(minhasBaterias, baterias, new Date(), dataEvento, atrasoMin)`; renderizar texto conforme `estado.tipo` ("Hora de aquecer" / "Você é a próxima" / "Sua bateria está rolando" / "Bateria concluída" / "Faltam {antes} bateria(s)"), horário via `horarioReal` (ou só a string crua quando `dataEvento` é `null`, sem contagem). Quando `estado.tipo === "sem_bateria"`, mostrar uma linha avisando que o atleta ainda não tem bateria cadastrada — e, se existir alguma bateria da Prova 3 na divisão dele sem nenhuma raia preenchida, complementar com "Raia definida após as Provas 1 e 2".

- [ ] **Step 4: Lista de todas as baterias do atleta**

Para cada item de `minhasBaterias`: prova, numero, raia, status, e o resultado dele na prova correspondente (procurado em `placar`, célula da prova, quando existir).

- [ ] **Step 5: Estados sem atleta selecionado / id inválido**

Sem seleção (nem URL nem `localStorage`): só mostrar a busca. `?atleta=<id>` que não existe em `placar`: mostrar "Atleta não encontrado" em vez de renderizar cartões vazios ou lançar erro.

- [ ] **Step 6: Verificar tipos e build**

Run: `npx tsc --noEmit && npx next build` → sem erros.

- [ ] **Step 7: Verificação manual**

Abrir `/meu-horario`, buscar um atleta com bateria cadastrada, confirmar o cartão; copiar a URL com `?atleta=<id>` gerada e abrir numa aba anônima para confirmar que carrega direto.

- [ ] **Step 8: Commit**

```bash
git add src/app/meu-horario/page.tsx
git commit -m "feat: pagina publica meu horario"
```

---

### Task 15: Documentação e verificação final

**Files:**
- Modify: `README.md`
- Modify: `CONTEXTO.md`

**Interfaces:**
- Nenhuma (só documentação e checagem).

- [ ] **Step 1: Atualizar `CONTEXTO.md`**

Em "Onde está cada coisa", adicionar `supabase/baterias.sql`, `src/lib/agenda/`, `src/app/api/agenda/route.ts`, `src/components/AgendaAgora.tsx`, `src/app/admin/baterias/`, `src/app/meu-horario/`. Em "Estado atual", registrar que a agenda de baterias foi adicionada e o que falta testar manualmente (import do CSV real do evento, quando ele for fornecido).

- [ ] **Step 2: Atualizar `README.md`**

Confirmar que a seção de Supabase já cita `baterias.sql` (Task 1); adicionar à "Estrutura" as novas rotas/páginas, no mesmo formato de lista já usado.

- [ ] **Step 3: Verificação final completa**

Run: `npm test` → todos os testes (ranking + agenda) passam.
Run: `npx tsc --noEmit` → sem erros.
Run: `npx next build` → build limpo.

- [ ] **Step 4: Commit**

```bash
git add README.md CONTEXTO.md
git commit -m "docs: documentar a agenda de baterias"
```
