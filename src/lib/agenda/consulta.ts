import type { Bateria } from "./types";
import { horarioReal } from "./tempo";

export function proximasBaterias(baterias: Bateria[], n: number): Bateria[] {
  return baterias
    .filter((b) => b.status === "agendada")
    .sort((a, b) => a.numero - b.numero)
    .slice(0, n);
}

export function bateriasDoAtleta(atletaId: string, baterias: Bateria[]): Bateria[] {
  return baterias
    .filter((b) => b.raias.some((r) => r.atletaId === atletaId))
    .sort((a, b) => a.numero - b.numero);
}

export type EstadoAtleta =
  | { tipo: "sem_bateria" }
  | { tipo: "concluida"; bateria: Bateria }
  | { tipo: "rolando"; bateria: Bateria }
  | { tipo: "proxima"; bateria: Bateria }
  | { tipo: "aquecer"; bateria: Bateria }
  | { tipo: "aguardando"; bateria: Bateria; antes: number };

/** `minhasBaterias` deve estar ordenado por `numero` ascendente (normalmente o retorno de `bateriasDoAtleta`). */
export function estadoDoAtleta(
  minhasBaterias: Bateria[],
  todasBaterias: Bateria[],
  agora: Date,
  dataEvento: string | null,
  atrasoMin: number,
): EstadoAtleta {
  if (minhasBaterias.length === 0) {
    return { tipo: "sem_bateria" };
  }

  const pendente = minhasBaterias.find((b) => b.status !== "concluida");
  if (!pendente) {
    return { tipo: "concluida", bateria: minhasBaterias[minhasBaterias.length - 1] };
  }

  if (pendente.status === "em_andamento") {
    return { tipo: "rolando", bateria: pendente };
  }

  const antes = todasBaterias.filter(
    (b) => b.numero < pendente.numero && b.status !== "concluida",
  ).length;
  if (antes === 0) {
    return { tipo: "proxima", bateria: pendente };
  }

  const { aquecimento } = horarioReal(pendente, dataEvento, atrasoMin);
  if (aquecimento !== null && agora >= aquecimento) {
    return { tipo: "aquecer", bateria: pendente };
  }

  return { tipo: "aguardando", bateria: pendente, antes };
}
