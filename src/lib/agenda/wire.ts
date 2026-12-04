import type { Bateria, DadosAgenda, RaiaOcupada, StatusBateria } from "./types";

/* Formato JSON trafegado pela API (snake_case). */
export interface RespostaAgenda {
  data_evento: string | null;
  atraso_min: number;
  baterias: Array<{
    id: string;
    campeonato_id: string;
    numero: number;
    prova_id: string;
    prova_nome: string;
    divisao: string;
    aquecimento: string;
    inicio: string;
    status: StatusBateria;
    raias: Array<{ raia: number; atleta_id: string; nome: string; prova_id: string | null; prova_nome: string | null }>;
  }>;
}

export function paraResposta(agenda: DadosAgenda): RespostaAgenda {
  return {
    data_evento: agenda.dataEvento,
    atraso_min: agenda.atrasoMin,
    baterias: agenda.baterias.map((b) => ({
      id: b.id,
      campeonato_id: b.campeonatoId,
      numero: b.numero,
      prova_id: b.provaId,
      prova_nome: b.provaNome,
      divisao: b.divisao,
      aquecimento: b.aquecimento,
      inicio: b.inicio,
      status: b.status,
      raias: b.raias.map((r) => ({
        raia: r.raia,
        atleta_id: r.atletaId,
        nome: r.nome,
        prova_id: r.provaId,
        prova_nome: r.provaNome,
      })),
    })),
  };
}

export function deResposta(resp: RespostaAgenda): DadosAgenda {
  return {
    dataEvento: resp.data_evento,
    atrasoMin: resp.atraso_min,
    baterias: resp.baterias.map((b): Bateria => ({
      id: b.id,
      campeonatoId: b.campeonato_id,
      numero: b.numero,
      provaId: b.prova_id,
      provaNome: b.prova_nome,
      divisao: b.divisao,
      aquecimento: b.aquecimento,
      inicio: b.inicio,
      status: b.status,
      raias: b.raias.map((r): RaiaOcupada => ({
        raia: r.raia,
        atletaId: r.atleta_id,
        nome: r.nome,
        provaId: r.prova_id,
        provaNome: r.prova_nome,
      })),
    })),
  };
}
