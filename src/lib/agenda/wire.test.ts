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
