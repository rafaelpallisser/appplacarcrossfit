export type StatusBateria = "agendada" | "em_andamento" | "concluida";

export interface RaiaOcupada {
  raia: number;
  atletaId: string;
  nome: string;
}

export interface Bateria {
  id: string;
  campeonatoId: string;
  provaId: string;
  provaNome: string;
  numero: number;
  divisao: string;
  /** Sempre "HH:MM". */
  aquecimento: string;
  /** Sempre "HH:MM". */
  inicio: string;
  status: StatusBateria;
  raias: RaiaOcupada[];
}

export interface DadosAgenda {
  dataEvento: string | null;
  atrasoMin: number;
  baterias: Bateria[];
}
