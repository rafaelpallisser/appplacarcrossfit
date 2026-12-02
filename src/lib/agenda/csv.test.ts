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

  it("casa atleta só dentro da divisão da bateria, mesmo com homônimo em outra divisão", () => {
    const homonimos = [
      atleta("a3", "Carlos Souza", "Amador Masculino"),
      atleta("a4", "Carlos Souza", "RX Masculino"),
    ];
    const [rx] = parseCsvBaterias("1;1;08:00;08:10;RX Masculino;Carlos Souza;;;", homonimos, provas);
    expect(rx.raias[0].atletaId).toBe("a4");
    expect(rx.erros).toEqual([]);

    const [amador] = parseCsvBaterias("1;2;08:20;08:30;Amador Masculino;Carlos Souza;;;", homonimos, provas);
    expect(amador.raias[0].atletaId).toBe("a3");
    expect(amador.erros).toEqual([]);
  });

  it("ignora linhas vazias e permite raias vazias (menos de 4)", () => {
    const linhas = parseCsvBaterias("\n1;1;08:00;08:10;Amador Masculino;João Silva;;;\n\n", atletas, provas);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].raias).toHaveLength(1);
  });
});
