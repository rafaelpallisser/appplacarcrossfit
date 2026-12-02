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
