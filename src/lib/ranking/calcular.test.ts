import { describe, expect, it } from "vitest";
import { calcularPlacar, pontosPorColocacao, pontosPorColocacaoRegulamento, rotuloPontuacao } from "./calcular";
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
const prova = (id: string, ordem: number, pontuacoes: Pontuacao[], over: Partial<Prova> = {}): Prova => ({
  id,
  nome: id,
  ordem,
  mostrarNoPlacar: true,
  pontuacoes,
  ...over,
});
const atl = (id: string, divisao = "Rx M"): Atleta => ({ id, nome: id, divisao });
const res = (
  pontuacaoId: string,
  atletaId: string,
  valor: number,
  terminou: boolean | null = null,
  over: Partial<Pick<Resultado, "ordemDesempate" | "observacaoDesempate">> = {},
): Resultado => ({
  pontuacaoId,
  atletaId,
  valor,
  terminou,
  ...over,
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

  it("ordemDesempate resolve o empate no valor de uma pontuação (menor vence) e tira a divisão de colocação", () => {
    const p = prova("p1", 1, [pont("r", "p1")]);
    const atletas = [atl("a"), atl("b"), atl("c")];
    const [div] = calcularPlacar({
      provas: [p],
      atletas,
      resultados: [
        res("r", "a", 50, null, { ordemDesempate: 2, observacaoDesempate: "menos burpees no último round" }),
        res("r", "b", 50, null, { ordemDesempate: 1 }),
        res("r", "c", 40),
      ],
    }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.b.provas.p1.colocacao).toBe(1);
    expect(m.a.provas.p1.colocacao).toBe(2);
    expect(m.c.provas.p1.colocacao).toBe(3);
    expect(m.b.posicao).toBe(1);
    expect(m.a.posicao).toBe(2);
    expect(m.a.provas.p1.itens[0].observacaoDesempate).toBe("menos burpees no último round");
    expect(m.b.provas.p1.itens[0].observacaoDesempate).toBeNull();
  });

  it("ordemDesempate vazio continua empatando (precisa preencher para quem deve vir na frente)", () => {
    const p = prova("p1", 1, [pont("r", "p1")]);
    const atletas = [atl("a"), atl("b")];
    const [div] = calcularPlacar({
      provas: [p],
      atletas,
      resultados: [res("r", "a", 50), res("r", "b", 50)],
    }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.a.provas.p1.colocacao).toBe(1);
    expect(m.b.provas.p1.colocacao).toBe(1);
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

  it("prova com mostrarNoPlacar=false fica fora do placar mesmo já tendo lançamentos", () => {
    const p1 = prova("p1", 1, [pont("a1", "p1")]);
    const p2 = prova("p2", 2, [pont("a2", "p2")], { mostrarNoPlacar: false });
    const [div] = calcularPlacar({
      provas: [p1, p2],
      atletas: [atl("x")],
      resultados: [res("a1", "x", 10), res("a2", "x", 20)],
    }).divisoes;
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

  it("atleta sem nenhum resultado lançado fica por último, não em 1º (tabela_b)", () => {
    const p = prova("p1", 1, [pont("a", "p1")]);
    const [div] = calcularPlacar({
      provas: [p],
      atletas: [atl("com"), atl("sem1"), atl("sem2")],
      resultados: [res("a", "com", 10)],
    }).divisoes;
    const porNome = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(porNome.com.posicao).toBe(1);
    expect(porNome.sem1.posicao).toBe(2);
    expect(porNome.sem2.posicao).toBe(2);
    expect(porNome.sem1.empate).toBe(true);
    expect(porNome.sem2.empate).toBe(true);
  });

  it("atleta sem nenhum resultado lançado fica por último, não em 1º (soma_colocacoes)", () => {
    // Regressão: com "menor total vence", um atleta zerado (total 0) não pode ganhar de
    // quem realmente competiu só porque nunca lançou nada.
    const p1 = prova("p1", 1, [pont("1a", "p1"), pont("1b", "p1")]);
    const p2 = prova("p2", 2, [pont("2a", "p2"), pont("2b", "p2")]);
    const p3 = prova("p3", 3, [pont("3a", "p3"), pont("3b", "p3")]);
    const atletas = [atl("competiu"), atl("zerado1"), atl("zerado2")];
    const resultados = [
      res("1a", "competiu", 10), res("1b", "competiu", 10),
      res("2a", "competiu", 10), res("2b", "competiu", 10),
      res("3a", "competiu", 10), res("3b", "competiu", 10),
    ];
    const { divisoes } = calcularPlacar({
      provas: [p1, p2, p3],
      atletas,
      resultados,
      sistemaPontuacao: "soma_colocacoes",
    });
    const porNome = Object.fromEntries(divisoes[0].linhas.map((l) => [l.nome, l]));
    expect(porNome.competiu.posicao).toBe(1);
    expect(porNome.competiu.total).toBe(6);
    expect(porNome.zerado1.posicao).toBe(2);
    expect(porNome.zerado2.posicao).toBe(2);
    expect(porNome.zerado1.empate).toBe(true);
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

describe("pontosPorColocacaoRegulamento", () => {
  it("pontos = a própria colocação", () => {
    expect(pontosPorColocacaoRegulamento(1)).toBe(1);
    expect(pontosPorColocacaoRegulamento(2)).toBe(2);
    expect(pontosPorColocacaoRegulamento(10)).toBe(10);
  });
});

describe("calcularPlacar — sistema soma_colocacoes", () => {
  it("pontos = colocação; menor total vence", () => {
    const p = prova("p1", 1, [pont("r", "p1")]);
    const atletas = [atl("a"), atl("b"), atl("c")];
    const [div] = calcularPlacar({
      provas: [p],
      atletas,
      resultados: [res("r", "a", 90), res("r", "b", 80), res("r", "c", 70)],
      sistemaPontuacao: "soma_colocacoes",
    }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.a.total).toBe(1); // 1º lugar (maior reps) -> 1 ponto
    expect(m.b.total).toBe(2);
    expect(m.c.total).toBe(3);
    expect(m.a.posicao).toBe(1); // menor total vence
    expect(m.c.posicao).toBe(3);
  });

  it("desempate geral conta por score (6 valores), não por prova (3 valores)", () => {
    const p1 = prova("p1", 1, [pont("1a", "p1", { ordem: 0 }), pont("1b", "p1", { ordem: 1 })]);
    const p2 = prova("p2", 2, [pont("2a", "p2", { ordem: 0 }), pont("2b", "p2", { ordem: 1 })]);
    const atletas = [atl("a"), atl("b")];
    const resultados = [
      res("1a", "a", 100), res("1a", "b", 90),
      res("1b", "a", 90), res("1b", "b", 100),
      res("2a", "a", 100), res("2a", "b", 90),
      res("2b", "a", 100), res("2b", "b", 90),
    ];
    const [div] = calcularPlacar({ provas: [p1, p2], atletas, resultados, sistemaPontuacao: "soma_colocacoes" }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    // "a" fica em 1º em três das quatro pontuações (1a, 2a, 2b) e em 2º só em 1b.
    expect(m.a.contagem[0]).toBe(3); // três 1ºs lugares entre os SCORES
    expect(m.a.contagem[1]).toBe(1); // um 2º lugar
    expect(m.a.contagem.reduce((s, v) => s + v, 0)).toBe(4); // soma 4 (scores), nunca 3 (provas)
  });

  it("critério de cauda 3A→3B decide por posição da prova/pontuação, não pelo nome", () => {
    const p1 = prova("p1", 1, [pont("x1", "p1")]);
    const p2 = prova("p2", 2, [pont("x2", "p2")]);
    const p3 = prova("p3", 3, [
      pont("c1", "p3", { nome: "Chipper – tempo", ordem: 0 }),
      pont("c2", "p3", { nome: "Chipper – reps", ordem: 1 }),
    ]);
    const atletas = [atl("A"), atl("B")];
    const resultados = [
      res("x1", "A", 100), res("x1", "B", 90), // A vence (1º), B 2º
      res("x2", "A", 100), res("x2", "B", 100), // empate -> ambos 1º
      res("c1", "A", 100), res("c1", "B", 100), // "3A" empata -> ambos 1º
      res("c2", "A", 90), res("c2", "B", 100), // "3B" decide: B vence
    ];
    const [div] = calcularPlacar({ provas: [p1, p2, p3], atletas, resultados, sistemaPontuacao: "soma_colocacoes" }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.A.total).toBe(5);
    expect(m.B.total).toBe(5);
    expect(m.B.posicao).toBe(1); // "melhor 3B" decide, mesmo com tudo mais empatado (inclusive 3A)
    expect(m.A.posicao).toBe(2);
  });

  it("2A↔2B: empate em 2A é resolvido pela colocação em 2B", () => {
    const pf = prova("pf", 1, [pont("f", "pf")]);
    const p2 = prova("p2", 2, [pont("2a", "p2", { ordem: 0 }), pont("2b", "p2", { ordem: 1 })]);
    const atletas = [atl("A"), atl("B")];
    const resultados = [
      res("f", "A", 1), res("f", "B", 2),
      res("2a", "A", 50), res("2a", "B", 50), // empate no valor bruto
      res("2b", "A", 10), res("2b", "B", 20), // B vence 2b
    ];
    const [div] = calcularPlacar({ provas: [pf, p2], atletas, resultados, sistemaPontuacao: "soma_colocacoes" }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.B.provas.p2.itens.find((i) => i.pontuacaoId === "2a")!.colocacao).toBe(1);
    expect(m.A.provas.p2.itens.find((i) => i.pontuacaoId === "2a")!.colocacao).toBe(2);
  });

  it("2A↔2B: empate em 2B é resolvido pela colocação em 2A", () => {
    const pf = prova("pf", 1, [pont("f", "pf")]);
    const p2 = prova("p2", 2, [pont("2a", "p2", { ordem: 0 }), pont("2b", "p2", { ordem: 1 })]);
    const atletas = [atl("A"), atl("B")];
    const resultados = [
      res("f", "A", 1), res("f", "B", 2),
      res("2a", "A", 20), res("2a", "B", 10), // A vence 2a
      res("2b", "A", 50), res("2b", "B", 50), // empate no valor bruto
    ];
    const [div] = calcularPlacar({ provas: [pf, p2], atletas, resultados, sistemaPontuacao: "soma_colocacoes" }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.A.provas.p2.itens.find((i) => i.pontuacaoId === "2b")!.colocacao).toBe(1);
    expect(m.B.provas.p2.itens.find((i) => i.pontuacaoId === "2b")!.colocacao).toBe(2);
  });

  it("3B→3A: empate em 3B é resolvido pela colocação em 3A", () => {
    const pf1 = prova("pf1", 1, [pont("f1", "pf1")]);
    const pf2 = prova("pf2", 2, [pont("f2", "pf2")]);
    const p3 = prova("p3", 3, [pont("3a", "p3", { ordem: 0 }), pont("3b", "p3", { ordem: 1 })]);
    const atletas = [atl("A"), atl("B")];
    const resultados = [
      res("f1", "A", 1), res("f1", "B", 2),
      res("f2", "A", 1), res("f2", "B", 2),
      res("3a", "A", 20), res("3a", "B", 10), // A vence 3a
      res("3b", "A", 50), res("3b", "B", 50), // empate no valor bruto de 3b
    ];
    const [div] = calcularPlacar({ provas: [pf1, pf2, p3], atletas, resultados, sistemaPontuacao: "soma_colocacoes" }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    const item3b = (nome: string) => m[nome].provas.p3.itens.find((i) => i.pontuacaoId === "3b")!;
    expect(item3b("A").colocacao).toBe(1);
    expect(item3b("B").colocacao).toBe(2);
  });

  it("3A não cai para 3B: empate em 3A permanece empatado mesmo com 3B decidido", () => {
    const pf1 = prova("pf1", 1, [pont("f1", "pf1")]);
    const pf2 = prova("pf2", 2, [pont("f2", "pf2")]);
    const p3 = prova("p3", 3, [pont("3a", "p3", { ordem: 0 }), pont("3b", "p3", { ordem: 1 })]);
    const atletas = [atl("A"), atl("B")];
    const resultados = [
      res("f1", "A", 1), res("f1", "B", 2),
      res("f2", "A", 1), res("f2", "B", 2),
      res("3a", "A", 50), res("3a", "B", 50), // empate no valor bruto de 3a
      res("3b", "A", 20), res("3b", "B", 10), // A vence 3b
    ];
    const [div] = calcularPlacar({ provas: [pf1, pf2, p3], atletas, resultados, sistemaPontuacao: "soma_colocacoes" }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    const item3a = (nome: string) => m[nome].provas.p3.itens.find((i) => i.pontuacaoId === "3a")!;
    expect(item3a("A").colocacao).toBe(1);
    expect(item3a("B").colocacao).toBe(1); // continua empatado — 3a não consulta 3b
  });

  it("exemplo do regulamento: 3 atletas, 6 scores, totais 10/12/14, classificação 1º/2º/3º", () => {
    const p1 = prova("p1", 1, [pont("1a", "p1", { ordem: 0 }), pont("1b", "p1", { ordem: 1 })]);
    const p2 = prova("p2", 2, [pont("2a", "p2", { ordem: 0 }), pont("2b", "p2", { ordem: 1 })]);
    const p3 = prova("p3", 3, [pont("3a", "p3", { ordem: 0 }), pont("3b", "p3", { ordem: 1 })]);
    const atletas = [atl("A"), atl("B"), atl("C")];
    // Valores brutos escolhidos para produzir exatamente as colocações do exemplo do
    // regulamento (1A: A=1,B=2,C=3; 1B: A=2,B=1,C=3; 2A: A=3,B=1,C=2; 2B: A=1,B=3,C=2;
    // 3A: A=2,B=3,C=1; 3B: A=1,B=2,C=3) — nenhum valor empata, então os critérios de
    // desempate cruzado/cauda não entram em ação aqui (testados à parte acima).
    const resultados = [
      res("1a", "A", 3), res("1a", "B", 2), res("1a", "C", 1),
      res("1b", "A", 2), res("1b", "B", 3), res("1b", "C", 1),
      res("2a", "A", 1), res("2a", "B", 3), res("2a", "C", 2),
      res("2b", "A", 3), res("2b", "B", 1), res("2b", "C", 2),
      res("3a", "A", 2), res("3a", "B", 1), res("3a", "C", 3),
      res("3b", "A", 3), res("3b", "B", 2), res("3b", "C", 1),
    ];
    const [div] = calcularPlacar({ provas: [p1, p2, p3], atletas, resultados, sistemaPontuacao: "soma_colocacoes" }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.A.total).toBe(10);
    expect(m.B.total).toBe(12);
    expect(m.C.total).toBe(14);
    expect(m.A.posicao).toBe(1);
    expect(m.B.posicao).toBe(2);
    expect(m.C.posicao).toBe(3);
  });
});

describe("desempate manual e flag de empate", () => {
  it("campo manual desempata um empate genuíno quando preenchido para os dois", () => {
    const p = prova("p1", 1, [pont("r", "p1")]);
    const atletas = [
      { ...atl("A"), ordemDesempateManual: 2 },
      { ...atl("B"), ordemDesempateManual: 1 },
    ];
    const [div] = calcularPlacar({ provas: [p], atletas, resultados: [res("r", "A", 50), res("r", "B", 50)] }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.B.posicao).toBe(1); // menor ordemDesempateManual vence o desempate
    expect(m.A.posicao).toBe(2);
    expect(m.B.empate).toBe(false);
    expect(m.A.empate).toBe(false);
  });

  it("valor preenchido para um só atleta promove ele; os demais continuam empatados entre si", () => {
    const p = prova("p1", 1, [pont("r", "p1")]);
    const atletas = [{ ...atl("A"), ordemDesempateManual: 1 }, atl("B"), atl("C")];
    const [div] = calcularPlacar({
      provas: [p],
      atletas,
      resultados: [res("r", "A", 50), res("r", "B", 50), res("r", "C", 50)],
    }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.A.posicao).toBe(1); // único com valor manual, vence o desempate
    expect(m.B.posicao).toBe(2);
    expect(m.C.posicao).toBe(2); // B e C continuam empatados entre si (nenhum tem valor)
    expect(m.A.empate).toBe(false);
    expect(m.B.empate).toBe(true);
    expect(m.C.empate).toBe(true);
  });

  it("empate genuíno sem desempate manual fica marcado (tabela_b)", () => {
    const p1 = prova("p1", 1, [pont("a1", "p1")]);
    const p2 = prova("p2", 2, [pont("a2", "p2")]);
    const atletas = [atl("A"), atl("B"), atl("C")];
    const resultados = [
      res("a1", "A", 30), res("a1", "B", 20), res("a1", "C", 10),
      res("a2", "A", 10), res("a2", "B", 20), res("a2", "C", 30),
    ];
    const [div] = calcularPlacar({ provas: [p1, p2], atletas, resultados }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.A.posicao).toBe(1);
    expect(m.C.posicao).toBe(1);
    expect(m.A.empate).toBe(true);
    expect(m.C.empate).toBe(true);
    expect(m.B.empate).toBe(false); // B é o único na posição 3
  });

  it("empate genuíno sem desempate manual fica marcado (soma_colocacoes)", () => {
    const p1 = prova("p1", 1, [pont("x1", "p1")]);
    const atletas = [atl("A"), atl("B")];
    const resultados = [res("x1", "A", 50), res("x1", "B", 50)];
    const [div] = calcularPlacar({ provas: [p1], atletas, resultados, sistemaPontuacao: "soma_colocacoes" }).divisoes;
    const m = Object.fromEntries(div.linhas.map((l) => [l.nome, l]));
    expect(m.A.posicao).toBe(1);
    expect(m.B.posicao).toBe(1);
    expect(m.A.empate).toBe(true);
    expect(m.B.empate).toBe(true);
  });
});

describe("rotuloPontuacao", () => {
  it("monta o rótulo posicional 'número' + 'letra'", () => {
    expect(rotuloPontuacao(1, 0)).toBe("1A");
    expect(rotuloPontuacao(1, 1)).toBe("1B");
    expect(rotuloPontuacao(2, 1)).toBe("2B");
    expect(rotuloPontuacao(3, 2)).toBe("3C");
  });
});

describe("ProvaAtiva.numero e ProvaAtiva.pontuacoes", () => {
  it("numero reflete a posição entre TODAS as provas por ordem, não só as ativas", () => {
    const p1 = prova("p1", 1, [pont("a1", "p1")]); // 1ª por ordem, sem lançamentos
    const p2 = prova("p2", 2, [pont("a2", "p2")]); // 2ª por ordem, com lançamentos
    const atletas = [atl("A"), atl("B")];
    const resultados = [res("a2", "A", 10), res("a2", "B", 20)];
    const [div] = calcularPlacar({ provas: [p1, p2], atletas, resultados }).divisoes;
    expect(div.provas).toHaveLength(1);
    expect(div.provas[0].id).toBe("p2");
    expect(div.provas[0].numero).toBe(2);
  });

  it("pontuacoes vem ordenado por ordem, mesmo cadastradas fora de ordem", () => {
    const p1 = prova("p1", 1, [pont("b", "p1", { nome: "Reps", ordem: 1 }), pont("a", "p1", { nome: "Tempo", ordem: 0 })]);
    const atletas = [atl("A")];
    const resultados = [res("a", "A", 10), res("b", "A", 5)];
    const [div] = calcularPlacar({ provas: [p1], atletas, resultados }).divisoes;
    expect(div.provas[0].pontuacoes.map((p) => p.id)).toEqual(["a", "b"]);
    expect(div.provas[0].pontuacoes.map((p) => p.nome)).toEqual(["Tempo", "Reps"]);
  });
});
