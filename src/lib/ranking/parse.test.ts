import { describe, expect, it } from "vitest";
import { formatarTempo, formatarValor, valorParaCampo } from "./format";
import { interpretarLancamento, parseReps, parseTempo } from "./parse";
import type { Pontuacao } from "./types";

const base: Pontuacao = {
  id: "p",
  provaId: "x",
  nome: "n",
  tipo: "reps",
  melhor: "maior",
  peso: 1,
  ordem: 0,
  repsPorRound: null,
};

describe("parseTempo", () => {
  it("aceita mm:ss, h:mm:ss e decimais", () => {
    expect(parseTempo("12:34")).toBe(754);
    expect(parseTempo("1:02:03")).toBe(3723);
    expect(parseTempo("07:30,5")).toBe(450.5);
    expect(parseTempo("75:00")).toBe(4500);
  });
  it("rejeita lixo e segundos >= 60", () => {
    expect(parseTempo("75")).toBeNull();
    expect(parseTempo("12:75")).toBeNull();
    expect(parseTempo("a:bc")).toBeNull();
    expect(parseTempo("1:2:3:4")).toBeNull();
  });
});

describe("parseReps", () => {
  it("rounds+reps usa reps por round", () => {
    expect(parseReps("5+12", 15)).toBe(87);
    expect(parseReps("92", 15)).toBe(92);
    expect(parseReps("5+12", null)).toBeNull();
    expect(parseReps("5+x", 15)).toBeNull();
  });
});

describe("interpretarLancamento", () => {
  it("campo vazio = apagar", () => {
    expect(interpretarLancamento(base, "  ")).toEqual({ vazio: true });
  });
  it("tempo ou reps: ':' significa que terminou", () => {
    const p = { ...base, tipo: "tempo_ou_reps" as const, melhor: "menor" as const };
    expect(interpretarLancamento(p, "07:30")).toEqual({ vazio: false, ok: true, valor: 450, terminou: true });
    expect(interpretarLancamento(p, "92")).toEqual({ vazio: false, ok: true, valor: 92, terminou: false });
    const r = interpretarLancamento({ ...p, repsPorRound: 15 }, "5+12");
    expect(r).toEqual({ vazio: false, ok: true, valor: 87, terminou: false });
  });
  it("número com vírgula e erro amigável", () => {
    expect(interpretarLancamento({ ...base, tipo: "carga" }, "102,5")).toEqual({
      vazio: false,
      ok: true,
      valor: 102.5,
      terminou: null,
    });
    const e = interpretarLancamento({ ...base, tipo: "carga" }, "abc");
    expect(e.vazio === false && e.ok === false).toBe(true);
  });
});

describe("formatação", () => {
  it("formatarTempo", () => {
    expect(formatarTempo(754)).toBe("12:34");
    expect(formatarTempo(3723)).toBe("1:02:03");
    expect(formatarTempo(450.5)).toBe("07:30.5");
  });
  it("formatarValor por tipo", () => {
    expect(formatarValor({ ...base, tipo: "carga" }, { pontuacaoId: "p", atletaId: "a", valor: 102.5, terminou: null })).toBe("102,5 kg");
    expect(
      formatarValor({ ...base, tipo: "tempo_ou_reps" }, { pontuacaoId: "p", atletaId: "a", valor: 92, terminou: false }),
    ).toBe("92 reps");
  });
  it("valorParaCampo volta a rounds+reps quando há reps por round", () => {
    const p = { ...base, repsPorRound: 15 };
    expect(valorParaCampo(p, { pontuacaoId: "p", atletaId: "a", valor: 87, terminou: null })).toBe("5+12");
    expect(valorParaCampo(base, { pontuacaoId: "p", atletaId: "a", valor: 87, terminou: null })).toBe("87");
  });
});
