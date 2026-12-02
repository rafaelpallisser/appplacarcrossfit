import type { Bateria } from "./types";

export interface InstantesBateria {
  aquecimento: Date | null;
  inicio: Date | null;
}

/** "08:00:00" ou "08:00" -> "08:00". */
export function normalizarHora(texto: string): string {
  return texto.slice(0, 5);
}

const MS_POR_MINUTO = 60_000;

/**
 * Converte aquecimento/inicio da bateria em instantes reais, no fuso fixo -03:00.
 * O atraso do evento só é somado quando a bateria não está concluída.
 */
export function horarioReal(
  bateria: Bateria,
  dataEvento: string | null,
  atrasoMin: number,
): InstantesBateria {
  if (dataEvento === null) {
    return { aquecimento: null, inicio: null };
  }

  const ajuste = bateria.status !== "concluida" ? atrasoMin * MS_POR_MINUTO : 0;
  const montar = (hora: string): Date =>
    new Date(new Date(`${dataEvento}T${normalizarHora(hora)}:00-03:00`).getTime() + ajuste);

  return {
    aquecimento: montar(bateria.aquecimento),
    inicio: montar(bateria.inicio),
  };
}
