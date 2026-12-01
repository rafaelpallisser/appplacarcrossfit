import { describe, expect, it } from "vitest";
import { lerLista } from "./lerLista";

describe("lerLista", () => {
  it("aceita ponto e vírgula, tabulação e vírgula", () => {
    expect(lerLista("João Silva; Amador Masculino\nMaria\tAmador Feminino\nAna, Rx F")).toEqual([
      { nome: "João Silva", divisao: "Amador Masculino" },
      { nome: "Maria", divisao: "Amador Feminino" },
      { nome: "Ana", divisao: "Rx F" },
    ]);
  });
  it("ponto e vírgula tem prioridade (nomes com vírgula)", () => {
    expect(lerLista("Silva, João; Rx M")).toEqual([{ nome: "Silva, João", divisao: "Rx M" }]);
  });
  it("ignora linhas vazias e aceita nome sem divisão", () => {
    expect(lerLista("\n  \nPedro\r\n")).toEqual([{ nome: "Pedro", divisao: "" }]);
  });
});
