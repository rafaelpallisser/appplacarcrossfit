import { describe, expect, it } from "vitest";
import { proximasBaterias, bateriasDoAtleta, estadoDoAtleta, provaEfetivaDaRaia } from "./consulta";
import type { Bateria } from "./types";

const b = (numero: number, status: Bateria["status"], raias: Bateria["raias"] = []): Bateria => ({
  id: `b${numero}`, campeonatoId: "c1", provaId: "p1", provaNome: "Prova 1",
  numero, divisao: "Amador", aquecimento: "08:00", inicio: "08:10", status, raias,
});
const raia = (atletaId: string, over: Partial<Bateria["raias"][number]> = {}): Bateria["raias"][number] => ({
  raia: 1, atletaId, nome: atletaId, provaId: null, provaNome: null, ...over,
});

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

describe("provaEfetivaDaRaia", () => {
  it("usa a prova da bateria quando a raia não tem override", () => {
    const bat = b(1, "agendada", [raia("ana")]);
    expect(provaEfetivaDaRaia(bat, "ana")).toEqual({ id: "p1", nome: "Prova 1" });
  });

  it("usa a prova da própria raia quando ela tem override", () => {
    const bat = b(1, "agendada", [raia("ana", { provaId: "p2", provaNome: "Prova 2" })]);
    expect(provaEfetivaDaRaia(bat, "ana")).toEqual({ id: "p2", nome: "Prova 2" });
  });

  it("usa a prova da bateria quando o atleta não está em nenhuma raia dela", () => {
    const bat = b(1, "agendada", [raia("ana")]);
    expect(provaEfetivaDaRaia(bat, "bia")).toEqual({ id: "p1", nome: "Prova 1" });
    expect(provaEfetivaDaRaia(bat, null)).toEqual({ id: "p1", nome: "Prova 1" });
  });
});
