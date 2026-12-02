import { describe, expect, it } from "vitest";
import { formatarHorario, horarioReal } from "./tempo";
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

describe("formatarHorario", () => {
  it("formata um instante conhecido no fuso fixo -03:00 (America/Sao_Paulo), não no fuso do navegador", () => {
    const data = new Date("2026-12-05T11:10:00.000Z");
    expect(formatarHorario(data, "08:00")).toBe("08:10");
  });

  it("devolve o texto cru quando a data é null", () => {
    expect(formatarHorario(null, "08:00")).toBe("08:00");
  });
});
