import { describe, expect, it } from "vitest";
import { calcularPlacar, pontosPorColocacao } from "./calcular";
import type { Atleta, Pontuacao, Prova, Resultado } from "./types";

const pont = (id: string, provaId: string, over: Partial<Pontuacao> = {}): Pontuacao => ({
  id,
  provaId,
  nome: id,
  tipo: "reps",
  melhor: "maior",
  peso: 1,
  ordem: 0,
  repsPorRound: null,
  ...over,
});
const prova = (id: string, ordem: number, pontuacoes: Pontuacao[]): Prova => ({ id, nome: id, ordem, pontuacoes });
const atl = (id: string, divisao = "Rx M"): Atleta => ({ id, nome: id, divisao });
const res = (pontuacaoId: string, atletaId: string, valor: number, terminou: boolean | null = null): Resultado => ({
  pontuacaoId,
  atletaId,
  valor,
  terminou,
});

describe("pontosPorColocacao (tabela B)", () => {
  it("100, 95, 90... com mínimo 0", () => {
    expect(pontosPorColocacao(1)).toBe(100);
    expect(pontosPorColocacao(2)).toBe(95);
    expect(pontosPorColocacao(21)).toBe(0);
    expect(pontosPorColocacao(40)).toBe(0);
  });
});

describe("calcularPlacar", () => {
  it("ranqueia reps (maior vence) e soma as provas", () => {
    const p1 = prova("p1", 1, [pont("p1a", "p1")]);
    const p2 = prova("p2", 2, [pont("p2a", "p2", { tipo: "carga" })]);
    const atletas = [atl("ana"), atl("bia"), atl("cris")];
    const resultados = [
      res("p1a", "ana", 100), res("p1a", "bia", 90), res("p1a", "cris", 80),
      res("p2a", "ana", 50), res("p2a", "bia", 60), res("p2a", "cris", 40),
    ];
    const [div] = calcularPlacar({ provas: [p1, p2], atletas, resultados }).divisoes;
    const porNome = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(porNome.ana.total).toBe(100 + 95);
    expect(porNome.bia.total).toBe(95 + 100);
    expect(porNome.cris.total).toBe(90 + 90);
    expect(porNome.cris.posicao).toBe(3);
  });

  it("tempo: menor vence", () => {
    const p = prova("p1", 1, [pont("t", "p1", { tipo: "tempo", melhor: "menor" })]);
    const atletas = [atl("a"), atl("b")];
    const [div] = calcularPlacar({ provas: [p], atletas, resultados: [res("t", "a", 400), res("t", "b", 380)] }).divisoes;
    expect(div.linhas[0].nome).toBe("b");
    expect(div.linhas[0].total).toBe(100);
    expect(div.linhas[1].total).toBe(95);
  });

  it("empate no valor dá os mesmos pontos e a colocação seguinte salta", () => {
    const p = prova("p1", 1, [pont("r", "p1")]);
    const atletas = [atl("a"), atl("b"), atl("c")];
    const [div] = calcularPlacar({
      provas: [p],
      atletas,
      resultados: [res("r", "a", 50), res("r", "b", 50), res("r", "c", 40)],
    }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.a.provas.p1.colocacao).toBe(1);
    expect(m.b.provas.p1.colocacao).toBe(1);
    expect(m.c.provas.p1.colocacao).toBe(3);
    expect(m.c.provas.p1.pontos).toBe(90);
    expect(m.a.posicao).toBe(1);
    expect(m.b.posicao).toBe(1);
    expect(m.c.posicao).toBe(3);
  });

  it("tempo ou reps: quem terminou vence quem não terminou; entre os que não terminaram, mais reps", () => {
    const p = prova("p1", 1, [pont("tr", "p1", { tipo: "tempo_ou_reps", melhor: "menor" })]);
    const atletas = [atl("lento"), atl("rapido"), atl("quase"), atl("longe")];
    const [div] = calcularPlacar({
      provas: [p],
      atletas,
      resultados: [
        res("tr", "lento", 590, true),
        res("tr", "rapido", 420, true),
        res("tr", "quase", 95, false),
        res("tr", "longe", 60, false),
      ],
    }).divisoes;
    expect(div.linhas.map((l) => l.nome)).toEqual(["rapido", "lento", "quase", "longe"]);
    expect(div.linhas.map((l) => l.total)).toEqual([100, 95, 90, 85]);
  });

  it("várias pontuações por prova somam pontos, respeitando o peso", () => {
    const p = prova("p1", 1, [
      pont("tempo", "p1", { tipo: "tempo", melhor: "menor", ordem: 1 }),
      pont("carga", "p1", { tipo: "carga", peso: 2, ordem: 2 }),
    ]);
    const atletas = [atl("a"), atl("b")];
    const [div] = calcularPlacar({
      provas: [p],
      atletas,
      resultados: [
        res("tempo", "a", 300), res("tempo", "b", 320),
        res("carga", "a", 100), res("carga", "b", 120),
      ],
    }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.a.total).toBe(100 + 95 * 2); // 290
    expect(m.b.total).toBe(95 + 100 * 2); // 295
    expect(div.linhas[0].nome).toBe("b");
    expect(m.a.provas.p1.itens).toHaveLength(2);
  });

  it("provas sem nenhum lançamento não entram", () => {
    const p1 = prova("p1", 1, [pont("a1", "p1")]);
    const p2 = prova("p2", 2, [pont("a2", "p2")]);
    const [div] = calcularPlacar({ provas: [p1, p2], atletas: [atl("x")], resultados: [res("a1", "x", 10)] }).divisoes;
    expect(div.provas.map((p) => p.id)).toEqual(["p1"]);
    expect(div.linhas[0].total).toBe(100);
  });

  it("atleta sem resultado numa prova que já tem lançamentos recebe 0 nela", () => {
    const p = prova("p1", 1, [pont("a", "p1")]);
    const [div] = calcularPlacar({
      provas: [p],
      atletas: [atl("com"), atl("sem")],
      resultados: [res("a", "com", 10)],
    }).divisoes;
    const sem = div.linhas.find((l) => l.nome === "sem")!;
    expect(sem.total).toBe(0);
    expect(sem.provas.p1.colocacao).toBeNull();
  });

  it("divisões são ranqueadas separadamente", () => {
    const p = prova("p1", 1, [pont("a", "p1")]);
    const atletas = [atl("a", "Rx M"), atl("b", "Rx F"), atl("c", "Rx F")];
    const { divisoes } = calcularPlacar({
      provas: [p],
      atletas,
      resultados: [res("a", "a", 10), res("a", "b", 99), res("a", "c", 98)],
    });
    expect(divisoes.map((d) => d.nome)).toEqual(["Rx F", "Rx M"]);
    expect(divisoes[1].linhas[0].total).toBe(100); // único da divisão
    expect(divisoes[0].linhas.map((l) => l.nome)).toEqual(["b", "c"]);
  });

  it("desempate no geral: mais 1º lugares na prova", () => {
    const p1 = prova("p1", 1, [pont("a1", "p1", { peso: 2 })]);
    const p2 = prova("p2", 2, [pont("a2", "p2")]);
    const p3 = prova("p3", 3, [pont("a3", "p3")]);
    const atletas = [atl("A"), atl("B"), atl("C")];
    const resultados = [
      res("a1", "A", 30), res("a1", "B", 20), res("a1", "C", 10),
      res("a2", "A", 10), res("a2", "B", 30), res("a2", "C", 20),
      res("a3", "A", 10), res("a3", "B", 30), res("a3", "C", 20),
    ];
    const [div] = calcularPlacar({ provas: [p1, p2, p3], atletas, resultados }).divisoes;
    expect(div.linhas[0].nome).toBe("B"); // 190 + 100 + 100 = 390 contra 200 + 90 + 90 = 380 de A
    expect(div.linhas[0].contagem[0]).toBe(2); // dois 1ºs lugares
  });

  it("empate exato em total e colocações divide a posição; empate de total é quebrado por 1ºs lugares", () => {
    const p1 = prova("p1", 1, [pont("a1", "p1")]);
    const p2 = prova("p2", 2, [pont("a2", "p2")]);
    const atletas = [atl("A"), atl("B"), atl("C")];
    const resultados = [
      res("a1", "A", 30), res("a1", "B", 20), res("a1", "C", 10),
      res("a2", "A", 10), res("a2", "B", 20), res("a2", "C", 30),
    ];
    const [div] = calcularPlacar({ provas: [p1, p2], atletas, resultados }).divisoes;
    // A: 1º e 3º (100 + 90); B: 2º e 2º (95 + 95); C: 3º e 1º (90 + 100). Todos somam 190.
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.A.total).toBe(190);
    expect(m.B.total).toBe(190);
    expect(m.C.total).toBe(190);
    // A e C têm um 1º cada (e um 3º cada) -> empatam; B não tem 1º -> fica atrás
    expect(m.A.posicao).toBe(1);
    expect(m.C.posicao).toBe(1);
    expect(m.B.posicao).toBe(3);
  });

  it("sem categoria informada cai em 'Sem categoria'", () => {
    const { divisoes } = calcularPlacar({ provas: [], atletas: [atl("x", "  ")], resultados: [] });
    expect(divisoes[0].nome).toBe("Sem categoria");
  });
});
